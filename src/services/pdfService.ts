import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import { createId } from '../data/templates';
import { clamp, parseHexRgb } from '../lib/layoutUtils';
import type {
  ArquivoExtraidoDrop,
  BlocoTextoPdfNativo,
  Documento,
  MetadadosPdf,
  OpcoesRenderizacaoCanvas,
  OrigemDocumento,
  Pagina,
  PesoFonte,
  PosicaoPan,
  ResultadoImportacaoPdf,
} from '../types/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 3.0;
export const ZOOM_STEP = 0.1;
export const TAMANHO_MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB

const documentCache = new Map<
  string,
  { doc: PDFDocumentProxy; destroy: () => Promise<void> }
>();
const activeRenderTasks = new WeakMap<HTMLCanvasElement, RenderTask>();

interface RawTextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
}

export function validarArquivoPdf(file: File): { valido: boolean; erro?: string } {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime && !isPdfExt) {
    return { valido: false, erro: `O arquivo "${file.name}" não é um PDF válido.` };
  }
  if (file.size === 0) {
    return { valido: false, erro: `O arquivo "${file.name}" está vazio.` };
  }
  if (file.size > TAMANHO_MAX_PDF_BYTES) {
    return {
      valido: false,
      erro: `O arquivo "${file.name}" ultrapassa o limite de 25 MB.`,
    };
  }
  return { valido: true };
}

export function classificarArquivos(files: FileList | File[]): ArquivoExtraidoDrop {
  const lista = Array.from(files);
  const resultado: ArquivoExtraidoDrop = {
    pdfs: [],
    imagens: [],
    projetos: [],
    ignorados: [],
  };

  for (const file of lista) {
    const lower = file.name.toLowerCase();
    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      resultado.pdfs.push(file);
    } else if (file.type.startsWith('image/')) {
      resultado.imagens.push(file);
    } else if (lower.endsWith('.pdfpro.json') || lower.endsWith('.json')) {
      resultado.projetos.push(file);
    } else {
      resultado.ignorados.push(file);
    }
  }
  return resultado;
}

export function extrairArquivosPdfDeInput(input: HTMLInputElement): File[] {
  if (!input.files || input.files.length === 0) return [];
  return classificarArquivos(input.files).pdfs;
}

export function extrairArquivosDeDrop(dataTransfer: DataTransfer | null): ArquivoExtraidoDrop {
  if (!dataTransfer?.files || dataTransfer.files.length === 0) {
    return { pdfs: [], imagens: [], projetos: [], ignorados: [] };
  }
  return classificarArquivos(dataTransfer.files);
}

export function verificarAssinaturaPdf(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 5) return false;
  const limit = Math.min(bytes.byteLength, 1024);
  let header = '';
  for (let i = 0; i < limit; i++) {
    header += String.fromCharCode(bytes[i]);
  }
  return header.includes('%PDF-');
}

export async function obterDocumentoPdfJs(
  sourceId: string,
  bytes: Uint8Array,
): Promise<PDFDocumentProxy> {
  const cached = documentCache.get(sourceId);
  if (cached) return cached.doc;

  const copy = new Uint8Array(bytes);
  const task = pdfjsLib.getDocument({ data: copy });
  const doc = await task.promise;
  documentCache.set(sourceId, {
    doc,
    destroy: () => task.destroy(),
  });
  return doc;
}

export function liberarCachePdfJs(sourceId?: string): void {
  if (sourceId) {
    const entry = documentCache.get(sourceId);
    if (entry) {
      entry.destroy().catch(() => undefined);
      documentCache.delete(sourceId);
    }
    return;
  }
  documentCache.forEach((entry) => {
    entry.destroy().catch(() => undefined);
  });
  documentCache.clear();
}

function amostrarCorDeFundo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  canvasW: number,
  canvasH: number,
): string {
  try {
    const px = clamp(Math.round(x), 0, canvasW - 1);
    const py = clamp(Math.round(y), 0, canvasH - 1);
    const pw = clamp(Math.round(w), 1, canvasW - px);
    const ph = clamp(Math.round(h), 1, canvasH - py);

    const pontos: Array<[number, number]> = [
      [Math.max(0, px - 2), Math.max(0, py - 2)],
      [Math.min(canvasW - 1, px + pw + 2), Math.max(0, py - 2)],
      [Math.max(0, px - 2), Math.min(canvasH - 1, py + ph + 2)],
      [Math.min(canvasW - 1, px + pw + 2), Math.min(canvasH - 1, py + ph + 2)],
    ];

    let r = 0;
    let g = 0;
    let b = 0;
    for (const [cx, cy] of pontos) {
      const data = ctx.getImageData(cx, cy, 1, 1).data;
      r += data[0];
      g += data[1];
      b += data[2];
    }
    const rm = Math.round(r / pontos.length);
    const gm = Math.round(g / pontos.length);
    const bm = Math.round(b / pontos.length);
    return `#${((1 << 24) + (rm << 16) + (gm << 8) + bm).toString(16).slice(1)}`;
  } catch {
    return '#FFFFFF';
  }
}

function mapearFontePdf(pdfFontName: string): { family: string; weight: PesoFonte } {
  const lower = (pdfFontName || '').toLowerCase();
  const isBold = lower.includes('bold') || lower.includes('black') || lower.includes('heavy');
  const isSemi = lower.includes('semi') || lower.includes('medium');
  const weight: PesoFonte = isBold ? '700' : isSemi ? '600' : '400';

  if (lower.includes('mono') || lower.includes('courier')) {
    return { family: 'JetBrains Mono', weight };
  }
  if (
    lower.includes('times') ||
    lower.includes('serif') ||
    lower.includes('garamond') ||
    lower.includes('georgia')
  ) {
    return { family: 'Lora', weight };
  }
  return { family: 'DM Sans', weight };
}

function agruparSpansEmBlocos(
  spans: RawTextSpan[],
  ctx: CanvasRenderingContext2D,
  renderScale: number,
  canvasW: number,
  canvasH: number,
): BlocoTextoPdfNativo[] {
  const validos = spans.filter((s) => s.str.trim().length > 0 && s.width > 0.5 && s.height > 0.5);
  if (!validos.length) return [];

  validos.sort((a, b) => {
    const dy = a.y - b.y;
    if (Math.abs(dy) > Math.min(a.fontSize, b.fontSize) * 0.45) return dy;
    return a.x - b.x;
  });

  const linhas: RawTextSpan[][] = [];
  for (const span of validos) {
    const ultimaLinha = linhas[linhas.length - 1];
    if (!ultimaLinha) {
      linhas.push([span]);
      continue;
    }
    const anterior = ultimaLinha[ultimaLinha.length - 1];
    const mesmaLinha =
      Math.abs(span.y - anterior.y) <= Math.max(anterior.fontSize, span.fontSize) * 0.45;
    const mesmoTamanho =
      Math.abs(span.fontSize - anterior.fontSize) <= Math.max(2, anterior.fontSize * 0.25);
    const distanciaX = span.x - (anterior.x + anterior.width);
    const proximo = distanciaX >= -anterior.fontSize * 0.6 && distanciaX <= anterior.fontSize * 2.4;

    if (mesmaLinha && mesmoTamanho && proximo) {
      ultimaLinha.push(span);
    } else {
      linhas.push([span]);
    }
  }

  return linhas.map((linha) => {
    let texto = '';
    for (let i = 0; i < linha.length; i++) {
      const atual = linha[i];
      if (i > 0) {
        const ant = linha[i - 1];
        const gap = atual.x - (ant.x + ant.width);
        if (gap > atual.fontSize * 0.22 && !texto.endsWith(' ') && !atual.str.startsWith(' ')) {
          texto += ' ';
        }
      }
      texto += atual.str;
    }

    const minX = Math.min(...linha.map((s) => s.x));
    const minY = Math.min(...linha.map((s) => s.y));
    const maxX = Math.max(...linha.map((s) => s.x + s.width));
    const maxY = Math.max(...linha.map((s) => s.y + s.height));
    const fontSize = Math.max(6, Math.min(120, Math.round(Math.max(...linha.map((s) => s.fontSize)))));
    const { family, weight } = mapearFontePdf(linha[0].fontName);
    const bgColor = amostrarCorDeFundo(
      ctx,
      minX * renderScale,
      minY * renderScale,
      (maxX - minX) * renderScale,
      (maxY - minY) * renderScale,
      canvasW,
      canvasH,
    );
    const rgb = parseHexRgb(bgColor);
    const luminancia = rgb ? 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b : 1;

    return {
      id: createId('pdftxt'),
      text: texto.trim(),
      x: Math.max(0, Math.round(minX * 10) / 10),
      y: Math.max(0, Math.round(minY * 10) / 10),
      width: Math.max(18, Math.round((maxX - minX + 6) * 10) / 10),
      height: Math.max(12, Math.round((maxY - minY + 4) * 10) / 10),
      fontSize,
      fontFamily: family,
      fontWeight: weight,
      color: luminancia < 0.45 ? '#FFFFFF' : '#111827',
      bgColor,
      edited: false,
    };
  });
}

async function extrairMetadadosPdf(
  pdfDoc: PDFDocumentProxy,
  tamanhoBytes: number,
  urlOrigem?: string,
): Promise<MetadadosPdf> {
  try {
    const meta = await pdfDoc.getMetadata();
    const info = (meta.info || {}) as Record<string, unknown>;
    return {
      titulo: typeof info.Title === 'string' && info.Title.trim() ? info.Title.trim() : undefined,
      autor: typeof info.Author === 'string' && info.Author.trim() ? info.Author.trim() : undefined,
      assunto: typeof info.Subject === 'string' && info.Subject.trim() ? info.Subject.trim() : undefined,
      produtor: typeof info.Producer === 'string' && info.Producer.trim() ? info.Producer.trim() : undefined,
      tamanhoBytes,
      urlOrigem,
    };
  } catch {
    return { tamanhoBytes, urlOrigem };
  }
}

export async function carregarPdfDeBytes(
  rawBytes: Uint8Array,
  nomeArquivo: string,
  opcoes?: {
    origem?: OrigemDocumento;
    urlOrigem?: string;
    onProgress?: (paginaAtual: number, totalPaginas: number) => void;
    signal?: AbortSignal;
  },
): Promise<ResultadoImportacaoPdf> {
  if (!verificarAssinaturaPdf(rawBytes)) {
    throw new Error('O conteúdo informado não corresponde a um arquivo PDF válido.');
  }

  const cleanBytes = new Uint8Array(rawBytes);
  const sourceId = createId('pdfsrc');
  const pdfDoc = await obterDocumentoPdfJs(sourceId, cleanBytes);
  const totalPaginas = pdfDoc.numPages;
  const metadados = await extrairMetadadosPdf(pdfDoc, cleanBytes.byteLength, opcoes?.urlOrigem);

  const paginas: Pagina[] = [];
  let totalBlocosTextoNativo = 0;
  const nomeBase = nomeArquivo.replace(/\.pdf$/i, '') || 'Documento PDF';

  for (let num = 1; num <= totalPaginas; num++) {
    if (opcoes?.signal?.aborted) {
      liberarCachePdfJs(sourceId);
      throw new DOMException('Importação cancelada pelo usuário.', 'AbortError');
    }

    opcoes?.onProgress?.(num, totalPaginas);
    const page = await pdfDoc.getPage(num);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderScale = clamp(1600 / Math.max(baseViewport.width, baseViewport.height), 1.2, 2.5);
    const renderViewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    const rasterUrl = canvas.toDataURL('image/jpeg', 0.93);

    let blocosNativos: BlocoTextoPdfNativo[] = [];
    try {
      const textContent = await page.getTextContent();
      const rawSpans: RawTextSpan[] = [];
      for (const item of textContent.items) {
        if (!('str' in item) || !item.str) continue;
        const tx = pdfjsLib.Util.transform(baseViewport.transform, item.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 11;
        const x = tx[4];
        const yTop = tx[5] - fontHeight * 0.88;
        const width = item.width || fontHeight * item.str.length * 0.5;
        rawSpans.push({
          str: item.str,
          x,
          y: yTop,
          width,
          height: fontHeight * 1.18,
          fontSize: fontHeight,
          fontName: item.fontName || '',
        });
      }
      blocosNativos = agruparSpansEmBlocos(
        rawSpans,
        ctx,
        renderScale,
        canvas.width,
        canvas.height,
      );
      totalBlocosTextoNativo += blocosNativos.length;
    } catch {
      blocosNativos = [];
    }

    paginas.push({
      id: createId('page'),
      name: totalPaginas === 1 ? nomeBase : `${nomeBase} — Pág. ${num}`,
      width: Math.round(baseViewport.width),
      height: Math.round(baseViewport.height),
      rotation: 0,
      backgroundColor: '#FFFFFF',
      pdfSourceId: sourceId,
      pdfPageIndex: num - 1,
      pdfRasterUrl: rasterUrl,
      nativeTextBlocks: blocosNativos,
      elements: [],
    });
  }

  const documento: Documento = {
    id: createId('doc'),
    nome: nomeBase,
    origem: opcoes?.origem ?? 'arquivo-local',
    totalPaginas: paginas.length,
    paginas,
    fontesPdfIds: [sourceId],
    metadados,
    carregadoEm: Date.now(),
  };

  return {
    sourceId,
    documento,
    paginas,
    cleanBytes,
    totalBlocosTextoNativo,
  };
}

export async function carregarPdfDeArquivo(
  file: File,
  opcoes?: {
    onProgress?: (paginaAtual: number, totalPaginas: number) => void;
    signal?: AbortSignal;
  },
): Promise<ResultadoImportacaoPdf> {
  const validacao = validarArquivoPdf(file);
  if (!validacao.valido) {
    throw new Error(validacao.erro || 'Arquivo PDF inválido.');
  }
  const buffer = await file.arrayBuffer();
  return carregarPdfDeBytes(new Uint8Array(buffer), file.name, {
    origem: 'arquivo-local',
    onProgress: opcoes?.onProgress,
    signal: opcoes?.signal,
  });
}

/**
 * Renderiza uma página do PDF diretamente em um elemento <canvas> em alta resolução
 * (considerando zoom atual + devicePixelRatio), cancelando qualquer renderização anterior.
 */
export async function renderizarPaginaNoCanvas(
  canvas: HTMLCanvasElement,
  sourceId: string,
  bytes: Uint8Array,
  pageIndexZeroBased: number,
  opcoes: OpcoesRenderizacaoCanvas,
): Promise<void> {
  const anterior = activeRenderTasks.get(canvas);
  if (anterior) {
    try {
      anterior.cancel();
    } catch {
      // ignora cancelamento já concluído
    }
    activeRenderTasks.delete(canvas);
  }

  const pdfDoc = await obterDocumentoPdfJs(sourceId, bytes);
  const pageNumber = clamp(pageIndexZeroBased + 1, 1, pdfDoc.numPages);
  const page = await pdfDoc.getPage(pageNumber);

  const dpr = Math.min(3, opcoes.pixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
  const safeZoom = limitarZoom(opcoes.zoom);
  // Limita o lado máximo para evitar estourar memória de GPU em telas 4K com zoom 300%
  const baseVp = page.getViewport({ scale: 1, rotation: opcoes.rotacao ?? 0 });
  const desiredScale = safeZoom * dpr;
  const maxScaleByMemory = 4096 / Math.max(baseVp.width, baseVp.height, 1);
  const finalScale = Math.max(0.5, Math.min(desiredScale, maxScaleByMemory));

  const viewport = page.getViewport({
    scale: finalScale,
    rotation: opcoes.rotacao ?? 0,
  });

  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = opcoes.corFundo || '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  const renderTask = page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  });
  activeRenderTasks.set(canvas, renderTask);

  try {
    await renderTask.promise;
  } catch (err) {
    const isCancelled =
      err instanceof Error &&
      (err.name === 'RenderingCancelledException' || err.message.includes('Rendering cancelled'));
    if (!isCancelled) throw err;
  } finally {
    if (activeRenderTasks.get(canvas) === renderTask) {
      activeRenderTasks.delete(canvas);
    }
  }
}

export async function gerarMiniaturaPaginaPdf(
  sourceId: string,
  bytes: Uint8Array,
  pageIndexZeroBased: number,
  maxLadoPx = 220,
): Promise<string> {
  const pdfDoc = await obterDocumentoPdfJs(sourceId, bytes);
  const page = await pdfDoc.getPage(clamp(pageIndexZeroBased + 1, 1, pdfDoc.numPages));
  const baseVp = page.getViewport({ scale: 1 });
  const scale = Math.max(0.15, maxLadoPx / Math.max(baseVp.width, baseVp.height, 1));
  const vp = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vp.width));
  canvas.height = Math.max(1, Math.round(vp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  return canvas.toDataURL('image/jpeg', 0.8);
}

/* ---------------- Utilitários de Zoom, Pan e Navegação ---------------- */

export function limitarZoom(valor: number): number {
  return Math.round(clamp(valor, ZOOM_MIN, ZOOM_MAX) * 100) / 100;
}

export function calcularProximoZoom(atual: number, direcao: 'in' | 'out', passo = ZOOM_STEP): number {
  return limitarZoom(direcao === 'in' ? atual + passo : atual - passo);
}

export function obterDimensoesEfetivas(pagina: Pick<Pagina, 'width' | 'height' | 'rotation'>): {
  width: number;
  height: number;
} {
  if (pagina.rotation === 90 || pagina.rotation === 270) {
    return { width: pagina.height, height: pagina.width };
  }
  return { width: pagina.width, height: pagina.height };
}

export function calcularZoomAjuste(
  pagina: Pick<Pagina, 'width' | 'height' | 'rotation'>,
  viewportWidth: number,
  viewportHeight: number,
  paddingX = 84,
  paddingY = 64,
): number {
  const { width, height } = obterDimensoesEfetivas(pagina);
  const availW = Math.max(200, viewportWidth - paddingX);
  const availH = Math.max(200, viewportHeight - paddingY);
  return limitarZoom(Math.min(availW / width, availH / height, 1.8));
}

export function calcularLimitesPan(
  pan: PosicaoPan,
  pagina: Pick<Pagina, 'width' | 'height' | 'rotation'>,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
): PosicaoPan {
  const { width, height } = obterDimensoesEfetivas(pagina);
  const maxX = Math.max(160, Math.round((width * zoom + viewportWidth * 0.5) / 2));
  const maxY = Math.max(160, Math.round((height * zoom + viewportHeight * 0.5) / 2));
  return {
    x: Math.round(clamp(pan.x, -maxX, maxX)),
    y: Math.round(clamp(pan.y, -maxY, maxY)),
  };
}

export function obterProximaPagina(indiceAtual: number, totalPaginas: number): number {
  if (totalPaginas <= 0) return 0;
  return Math.min(totalPaginas - 1, indiceAtual + 1);
}

export function obterPaginaAnterior(indiceAtual: number): number {
  return Math.max(0, indiceAtual - 1);
}

export const pdfService = {
  ZOOM_MIN,
  ZOOM_MAX,
  ZOOM_STEP,
  TAMANHO_MAX_PDF_BYTES,
  validarArquivoPdf,
  classificarArquivos,
  extrairArquivosPdfDeInput,
  extrairArquivosDeDrop,
  verificarAssinaturaPdf,
  obterDocumentoPdfJs,
  liberarCachePdfJs,
  carregarPdfDeBytes,
  carregarPdfDeArquivo,
  renderizarPaginaNoCanvas,
  gerarMiniaturaPaginaPdf,
  limitarZoom,
  calcularProximoZoom,
  obterDimensoesEfetivas,
  calcularZoomAjuste,
  calcularLimitesPan,
  obterProximaPagina,
  obterPaginaAnterior,
};
