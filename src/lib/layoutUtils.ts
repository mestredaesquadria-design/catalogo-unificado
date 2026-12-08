import type { CanvasElement, StudioPage } from '../types/studio';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ptToMm(pt: number): number {
  return Math.round((pt * 25.4) / 72);
}

export function sanitizeFilename(name: string, ext: string): string {
  const clean = name
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 80);
  const base = clean || 'documento';
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`;
}

export function parseHexRgb(hex?: string): { r: number; g: number; b: number } | null {
  if (!hex || hex === 'transparent') return null;
  const cleaned = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16) / 255;
    const g = parseInt(cleaned[1] + cleaned[1], 16) / 255;
    const b = parseInt(cleaned[2] + cleaned[2], 16) / 255;
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16) / 255;
    const g = parseInt(cleaned.slice(2, 4), 16) / 255;
    const b = parseInt(cleaned.slice(4, 6), 16) / 255;
    return { r, g, b };
  }
  return null;
}

export function parsePageRange(rangeText: string, totalPages: number): number[] {
  const result = new Set<number>();
  const parts = rangeText
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [aRaw, bRaw] = part.split('-').map((n) => parseInt(n.trim(), 10));
      if (!Number.isNaN(aRaw) && !Number.isNaN(bRaw)) {
        const start = clamp(Math.min(aRaw, bRaw), 1, totalPages);
        const end = clamp(Math.max(aRaw, bRaw), 1, totalPages);
        for (let i = start; i <= end; i++) result.add(i - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= totalPages) {
        result.add(n - 1);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export type AlignMode =
  | 'left'
  | 'centerH'
  | 'right'
  | 'top'
  | 'centerV'
  | 'bottom'
  | 'distH'
  | 'distV';

export function alignElements(
  elements: CanvasElement[],
  selectedIds: string[],
  pageWidth: number,
  pageHeight: number,
  mode: AlignMode,
): CanvasElement[] {
  if (!selectedIds.length) return elements;
  const selected = elements.filter((e) => selectedIds.includes(e.id) && !e.locked);
  if (!selected.length) return elements;

  const updates = new Map<string, Partial<CanvasElement>>();

  if (selected.length === 1) {
    const el = selected[0];
    const margin = Math.round(Math.min(pageWidth, pageHeight) * 0.06);
    switch (mode) {
      case 'left':
        updates.set(el.id, { x: margin });
        break;
      case 'centerH':
        updates.set(el.id, { x: Math.round((pageWidth - el.width) / 2) });
        break;
      case 'right':
        updates.set(el.id, { x: Math.round(pageWidth - el.width - margin) });
        break;
      case 'top':
        updates.set(el.id, { y: margin });
        break;
      case 'centerV':
        updates.set(el.id, { y: Math.round((pageHeight - el.height) / 2) });
        break;
      case 'bottom':
        updates.set(el.id, { y: Math.round(pageHeight - el.height - margin) });
        break;
      default:
        break;
    }
  } else {
    const minX = Math.min(...selected.map((e) => e.x));
    const maxX = Math.max(...selected.map((e) => e.x + e.width));
    const minY = Math.min(...selected.map((e) => e.y));
    const maxY = Math.max(...selected.map((e) => e.y + e.height));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    if (mode === 'left') {
      selected.forEach((e) => updates.set(e.id, { x: Math.round(minX) }));
    } else if (mode === 'right') {
      selected.forEach((e) => updates.set(e.id, { x: Math.round(maxX - e.width) }));
    } else if (mode === 'centerH') {
      selected.forEach((e) => updates.set(e.id, { x: Math.round(midX - e.width / 2) }));
    } else if (mode === 'top') {
      selected.forEach((e) => updates.set(e.id, { y: Math.round(minY) }));
    } else if (mode === 'bottom') {
      selected.forEach((e) => updates.set(e.id, { y: Math.round(maxY - e.height) }));
    } else if (mode === 'centerV') {
      selected.forEach((e) => updates.set(e.id, { y: Math.round(midY - e.height / 2) }));
    } else if (mode === 'distH' && selected.length >= 3) {
      const sorted = [...selected].sort((a, b) => a.x - b.x);
      const totalWidth = sorted.reduce((acc, e) => acc + e.width, 0);
      const gap = (maxX - minX - totalWidth) / (sorted.length - 1);
      let cursor = minX;
      sorted.forEach((e) => {
        updates.set(e.id, { x: Math.round(cursor) });
        cursor += e.width + gap;
      });
    } else if (mode === 'distV' && selected.length >= 3) {
      const sorted = [...selected].sort((a, b) => a.y - b.y);
      const totalHeight = sorted.reduce((acc, e) => acc + e.height, 0);
      const gap = (maxY - minY - totalHeight) / (sorted.length - 1);
      let cursor = minY;
      sorted.forEach((e) => {
        updates.set(e.id, { y: Math.round(cursor) });
        cursor += e.height + gap;
      });
    }
  }

  return elements.map((el) => {
    const patch = updates.get(el.id);
    return patch ? { ...el, ...patch } : el;
  });
}

export function getEffectivePageSize(page: StudioPage): { width: number; height: number } {
  if (page.rotation === 90 || page.rotation === 270) {
    return { width: page.height, height: page.width };
  }
  return { width: page.width, height: page.height };
}

export function applyColorPaletteToPage(
  page: StudioPage,
  palette: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
    mutedText: string;
  },
): StudioPage {
  const nextElements = page.elements.map((el, idx) => {
    if (el.locked || el.isNativePdfEdit) return el;
    if (el.type === 'text') {
      const fs = el.fontSize ?? 12;
      if (fs >= 24) {
        return { ...el, color: palette.primary };
      }
      if (fs <= 10.5) {
        return { ...el, color: palette.mutedText };
      }
      return { ...el, color: palette.text };
    }
    if (el.type === 'shape') {
      const area = el.width * el.height;
      const pageArea = page.width * page.height;
      if (area < pageArea * 0.04) {
        return { ...el, fill: palette.accent };
      }
      if (idx % 3 === 2) {
        return { ...el, fill: palette.primary, stroke: palette.primary };
      }
      return { ...el, fill: palette.surface, stroke: palette.mutedText };
    }
    if (el.type === 'line') {
      return { ...el, stroke: palette.accent };
    }
    return el;
  });

  return {
    ...page,
    backgroundColor: palette.background,
    backgroundGradient: '',
    elements: nextElements,
  };
}

export function isValidHexColor(str?: string): boolean {
  if (!str) return false;
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(str.trim());
}

export function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'agora mesmo';
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
