import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SavedProjectMeta, StudioProject } from '../types/studio';
import { ptToMm, sanitizeFilename, triggerBlobDownload } from './layoutUtils';

interface PdfStudioDB extends DBSchema {
  projects: {
    key: string;
    value: {
      project: StudioProject;
      thumbnail?: string;
    };
  };
  pdfSources: {
    key: string;
    value: {
      id: string;
      name: string;
      bytes: Uint8Array;
      createdAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<PdfStudioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<PdfStudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PdfStudioDB>('pdf-design-pro-studio', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects');
        }
        if (!db.objectStoreNames.contains('pdfSources')) {
          db.createObjectStore('pdfSources', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function savePdfSourceBytes(
  id: string,
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  const db = await getDb();
  await db.put('pdfSources', {
    id,
    name,
    bytes: new Uint8Array(bytes),
    createdAt: Date.now(),
  });
}

export async function loadPdfSourceBytes(id: string): Promise<Uint8Array | null> {
  const db = await getDb();
  const rec = await db.get('pdfSources', id);
  return rec ? new Uint8Array(rec.bytes) : null;
}

export async function saveProjectToDb(
  project: StudioProject,
  thumbnail?: string,
): Promise<void> {
  const db = await getDb();
  await db.put('projects', { project, thumbnail }, project.id);
}

export async function listSavedProjects(): Promise<SavedProjectMeta[]> {
  const db = await getDb();
  const keys = await db.getAllKeys('projects');
  const results: SavedProjectMeta[] = [];

  for (const key of keys) {
    const entry = await db.get('projects', key);
    if (!entry?.project) continue;
    const first = entry.project.pages[0];
    const dims = first
      ? `${ptToMm(first.width)}×${ptToMm(first.height)} mm`
      : 'A4';
    results.push({
      id: entry.project.id,
      name: entry.project.name,
      pageCount: entry.project.pages.length,
      updatedAt: entry.project.updatedAt,
      thumbnail: entry.thumbnail,
      dimensionsLabel: dims,
    });
  }

  return results.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProjectFromDb(id: string): Promise<StudioProject | null> {
  const db = await getDb();
  const entry = await db.get('projects', id);
  return entry?.project ?? null;
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function downloadProjectFile(
  project: StudioProject,
  pdfSourcesMap: Map<string, Uint8Array>,
): Promise<void> {
  const embeddedSources: Record<string, string> = {};
  for (const srcId of project.pdfSourceIds || []) {
    const bytes = pdfSourcesMap.get(srcId) || (await loadPdfSourceBytes(srcId));
    if (bytes) {
      embeddedSources[srcId] = uint8ToBase64(bytes);
    }
  }

  const payload = {
    format: 'pdf-design-pro-project',
    version: 1,
    project,
    pdfSources: embeddedSources,
  };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  triggerBlobDownload(blob, sanitizeFilename(project.name, 'pdfpro.json'));
}

function isSafeMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function parseProjectFile(
  file: File,
): Promise<{ project: StudioProject; pdfSources: Map<string, Uint8Array> }> {
  const text = await file.text();
  const data = JSON.parse(text);
  if (
    !data ||
    data.format !== 'pdf-design-pro-project' ||
    !data.project ||
    !Array.isArray(data.project.pages)
  ) {
    throw new Error('Arquivo de projeto inválido. Selecione um arquivo .pdfpro.json.');
  }

  const map = new Map<string, Uint8Array>();
  if (data.pdfSources && typeof data.pdfSources === 'object') {
    for (const [id, b64] of Object.entries(data.pdfSources)) {
      if (typeof b64 === 'string') {
        const bytes = base64ToUint8(b64);
        map.set(id, bytes);
        await savePdfSourceBytes(id, `${id}.pdf`, bytes);
      }
    }
  }

  const rawProject = data.project as StudioProject;
  const sanitizedPages = rawProject.pages.map((page) => ({
    ...page,
    backgroundImage: isSafeMediaUrl(page.backgroundImage) ? page.backgroundImage : undefined,
    pdfRasterUrl: isSafeMediaUrl(page.pdfRasterUrl) ? page.pdfRasterUrl : undefined,
    elements: Array.isArray(page.elements)
      ? page.elements.map((el) => ({
          ...el,
          src: el.type === 'image' ? (isSafeMediaUrl(el.src) ? el.src : undefined) : undefined,
        }))
      : [],
  }));

  return {
    project: {
      ...rawProject,
      name: typeof rawProject.name === 'string' ? rawProject.name.slice(0, 120) : 'Projeto importado',
      pages: sanitizedPages,
    },
    pdfSources: map,
  };
}
