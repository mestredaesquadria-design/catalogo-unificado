import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type {
  CanvasElement,
  ExportOptions,
  FontWeight,
  NativePdfTextBlock,
  StudioPage,
  StudioProject,
} from '../types/studio';
import { createId } from '../data/templates';
import {
  parseHexRgb,
  parsePageRange,
  sanitizeFilename,
  triggerBlobDownload,
} from './layoutUtils';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function sampleBackgroundColor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  canvasW: number,
  canvasH: number,
): string {
  try {
    const px = Math.max(0, Math.min(canvasW - 1, Math.round(x)));
    const py = Math.max(0, Math.min(canvasH - 1, Math.round(y)));
    const pw = Math.max(1, Math.min(canvasW - px, Math.round(w)));
    const ph = Math.max(1, Math.min(canvasH - py, Math.round(h)));

    // Sample 4 corner border pixels just outside/at edge of the text block
    const coords = [
      [Math.max(0, px - 2), Math.max(0, py - 2)],
      [Math.min(canvasW - 1, px + pw + 2), Math.max(0, py - 2)],
      [Math.max(0, px - 2), Math.min(canvasH - 1, py + ph + 2)],
      [Math.min(canvasW - 1, px + pw + 2), Math.min(canvasH - 1, py + ph + 2)],
    ];
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (const [cx, cy] of coords) {
      const d = ctx.getImageData(cx, cy, 1, 1).data;
      rSum += d[0];
      gSum += d[1];
      bSum += d[2];
    }
    const r = Math.round(rSum / 4);
    const g = Math.round(gSum / 4);
    const b = Math.round(bSum / 4);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  } catch {
    return '#FFFFFF';
  }
}

function guessFontFamily(pdfFontName: string): { family: string; weight: FontWeight } {
  const lower = (pdfFontName || '').toLowerCase();
  const isBold = lower.includes('bold') || lower.includes('black') || lower.includes('heavy');
  const isSemi = lower.includes('semi') || lower.includes('medium');
  const weight: FontWeight = isBold ? '700' : isSemi ? '600' : '400';

  if (lower.includes('mono') || lower.includes('courier')) {
    return { family: 'JetBrains Mono', weight };
  }
  if (lower.includes('times') || lower.includes('serif') || lower.includes('garamond') || lower.includes('georgia')) {
    return { family: 'Lora', weight };
  }
  return { family: 'DM Sans', weight };
}

interface RawSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
}

function groupSpansIntoBlocks(
  spans: RawSpan[],
  ctx: CanvasRenderingContext2D,
  renderScale: number,
  canvasW: number,
  canvasH: number,
): NativePdfTextBlock[] {
  const filtered = spans.filter((s) => s.str.trim().length > 0 && s.width > 0.5 && s.height > 0.5);
  if (!filtered.length) return [];

  // Sort top-to-bottom, left-to-right
  filtered.sort((a, b) => {
    const dy = a.y - b.y;
    if (Math.abs(dy) > Math.min(a.fontSize, b.fontSize) * 0.45) return dy;
    return a.x - b.x;
  });

  const lines: RawSpan[][] = [];
  for (const span of filtered) {
    const lastLine = lines[lines.length - 1];
    if (!lastLine) {
      lines.push([span]);
      continue;
    }
    const prev = lastLine[lastLine.length - 1];
    const sameRow = Math.abs(span.y - prev.y) <= Math.max(prev.fontSize, span.fontSize) * 0.45;
    const sameSize = Math.abs(span.fontSize - prev.fontSize) <= Math.max(2, prev.fontSize * 0.25);
    const horizontalGap = span.x - (prev.x + prev.width);
    const closeEnough = horizontalGap >= -prev.fontSize * 0.6 && horizontalGap <= prev.fontSize * 2.4;

    if (sameRow && sameSize && closeEnough) {
      lastLine.push(span);
    } else {
      lines.push([span]);
    }
  }

  return lines.map((line) => {
    let text = '';
    for (let i = 0; i < line.length; i++) {
      const cur = line[i];
      if (i > 0) {
        const prev = line[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        if (gap > cur.fontSize * 0.22 && !text.endsWith(' ') && !cur.str.startsWith(' ')) {
          text += ' ';
        }
      }
      text += cur.str;
    }
    const minX = Math.min(...line.map((s) => s.x));
    const minY = Math.min(...line.map((s) => s.y));
    const maxX = Math.max(...line.map((s) => s.x + s.width));
    const maxY = Math.max(...line.map((s) => s.y + s.height));
    const fontSize = Math.round(Math.max(...line.map((s) => s.fontSize)) * 10) / 10;
    const { family, weight } = guessFontFamily(line[0].fontName);
    const bgColor = sampleBackgroundColor(
      ctx,
      minX * renderScale,
      minY * renderScale,
      (maxX - minX) * renderScale,
      (maxY - minY) * renderScale,
      canvasW,
      canvasH,
    );

    const bgRgb = parseHexRgb(bgColor);
    const luminance = bgRgb ? 0.299 * bgRgb.r + 0.587 * bgRgb.g + 0.114 * bgRgb.b : 1;
    const textColor = luminance < 0.45 ? '#FFFFFF' : '#111827';

    return {
      id: createId('pdftxt'),
      text: text.trim(),
      x: Math.max(0, Math.round(minX * 10) / 10),
      y: Math.max(0, Math.round(minY * 10) / 10),
      width: Math.max(18, Math.round((maxX - minX + 6) * 10) / 10),
      height: Math.max(12, Math.round((maxY - minY + 4) * 10) / 10),
      fontSize: Math.max(6, Math.min(120, Math.round(fontSize))),
      fontFamily: family,
      fontWeight: weight,
      color: textColor,
      bgColor,
      edited: false,
    };
  });
}

export async function importPdfBytes(
  rawBytes: Uint8Array,
  sourceName: string,
  onProgress?: (current: number, total: number) => void,
): Promise<{
  sourceId: string;
  pages: StudioPage[];
  cleanBytes: Uint8Array;
}> {
  // Keep an unmodified copy for pdf-lib export (pdf.js may detach ArrayBuffer)
  const cleanBytes = new Uint8Array(rawBytes);
  const workerCopy = new Uint8Array(rawBytes);
  const sourceId = createId('pdfsrc');

  const loadingTask = pdfjsLib.getDocument({ data: workerCopy });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const pages: StudioPage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress?.(pageNum, totalPages);
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderScale = Math.min(2.2, 1500 / Math.max(baseViewport.width, baseViewport.height));
    const renderViewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(renderViewport.width);
    canvas.height = Math.round(renderViewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    const rasterUrl = canvas.toDataURL('image/jpeg', 0.92);

    // Extract native text spans with exact viewport bounding boxes
    let nativeTextBlocks: NativePdfTextBlock[] = [];
    try {
      const textContent = await page.getTextContent();
      const rawSpans: RawSpan[] = [];
      for (const item of textContent.items) {
        if (!('str' in item) || !item.str) continue;
        const tx = pdfjsLib.Util.transform(baseViewport.transform, item.transform);
        const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 11;
        const x = tx[4];
        const yBaseline = tx[5];
        const yTop = yBaseline - fontHeight * 0.88;
        const width = (item.width || fontHeight * item.str.length * 0.5) * 1;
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
      nativeTextBlocks = groupSpansIntoBlocks(
        rawSpans,
        ctx,
        renderScale,
        canvas.width,
        canvas.height,
      );
    } catch {
      nativeTextBlocks = [];
    }

    const baseTitle = sourceName.replace(/\.pdf$/i, '');
    pages.push({
      id: createId('page'),
      name: totalPages === 1 ? baseTitle : `${baseTitle} — Pág. ${pageNum}`,
      width: Math.round(baseViewport.width),
      height: Math.round(baseViewport.height),
      rotation: 0,
      backgroundColor: '#FFFFFF',
      pdfSourceId: sourceId,
      pdfPageIndex: pageNum - 1,
      pdfRasterUrl: rasterUrl,
      nativeTextBlocks,
      elements: [],
    });
  }

  return { sourceId, pages, cleanBytes };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar imagem: ${src}`));
    img.src = src;
  });
}

function parseLinearGradient(
  css: string,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): CanvasGradient | null {
  const match = css.match(/linear-gradient\(\s*([0-9.-]+)deg\s*,\s*(#[0-9a-fA-F]{3,6})\s*[^,]*,\s*(#[0-9a-fA-F]{3,6})/i);
  if (!match) return null;
  const angleDeg = Number(match[1]) || 135;
  const c1 = match[2];
  const c2 = match[3];
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.hypot(w, h) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * r,
    cy - Math.sin(rad) * r,
    cx + Math.cos(rad) * r,
    cy + Math.sin(rad) * r,
  );
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  return grad;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5,
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function renderPageToCanvas(
  page: StudioPage,
  scale = 2,
  opts?: { includeBleedMarks?: boolean },
): Promise<HTMLCanvasElement> {
  try {
    await document.fonts.ready;
  } catch {
    // ignore font ready timeout
  }

  const bleedPt = opts?.includeBleedMarks ? 24 : 0;
  const rotated = page.rotation === 90 || page.rotation === 270;
  const pageOutW = rotated ? page.height : page.width;
  const pageOutH = rotated ? page.width : page.height;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((pageOutW + bleedPt * 2) * scale));
  canvas.height = Math.max(1, Math.round((pageOutH + bleedPt * 2) * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  ctx.save();
  ctx.scale(scale, scale);

  if (bleedPt > 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageOutW + bleedPt * 2, pageOutH + bleedPt * 2);
  }

  ctx.translate(bleedPt, bleedPt);

  // Clip to page bounds
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, pageOutW, pageOutH);
  ctx.clip();

  // Apply rotation transform
  if (page.rotation === 90) {
    ctx.translate(pageOutW, 0);
    ctx.rotate(Math.PI / 2);
  } else if (page.rotation === 180) {
    ctx.translate(pageOutW, pageOutH);
    ctx.rotate(Math.PI);
  } else if (page.rotation === 270) {
    ctx.translate(0, pageOutH);
    ctx.rotate(-Math.PI / 2);
  }

  // 1. Background fill / gradient
  ctx.fillStyle = page.backgroundColor || '#FFFFFF';
  ctx.fillRect(0, 0, page.width, page.height);

  if (page.backgroundGradient) {
    const grad = parseLinearGradient(page.backgroundGradient, ctx, page.width, page.height);
    if (grad) {
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, page.width, page.height);
    }
  }

  // 2. Background image
  if (page.backgroundImage) {
    try {
      const bgImg = await loadHtmlImage(page.backgroundImage);
      ctx.save();
      ctx.globalAlpha = page.backgroundOpacity ?? 1;
      const ratio = Math.max(page.width / bgImg.width, page.height / bgImg.height);
      const dw = bgImg.width * ratio;
      const dh = bgImg.height * ratio;
      ctx.drawImage(bgImg, (page.width - dw) / 2, (page.height - dh) / 2, dw, dh);
      ctx.restore();
    } catch {
      // skip broken background image
    }
  }

  // 3. Imported PDF base raster
  if (page.pdfRasterUrl) {
    try {
      const pdfImg = await loadHtmlImage(page.pdfRasterUrl);
      ctx.drawImage(pdfImg, 0, 0, page.width, page.height);
    } catch {
      // skip
    }
  }

  // 4. Mask original native PDF text rects for edited blocks first
  for (const el of page.elements) {
    if (el.visible === false) continue;
    if (el.isNativePdfEdit && el.maskRect) {
      ctx.save();
      ctx.fillStyle = el.maskRect.color || '#FFFFFF';
      ctx.fillRect(
        el.maskRect.x - 1.5,
        el.maskRect.y - 1.5,
        el.maskRect.width + 3,
        el.maskRect.height + 3,
      );
      ctx.restore();
    }
  }

  // 5. Render elements in z-order
  for (const el of page.elements) {
    if (el.visible === false) continue;
    await drawElementOnCanvas(ctx, el);
  }

  ctx.restore();

  // Optional print crop marks (marcas de corte e sangria)
  if (bleedPt > 0) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 0.5;
    const len = 14;
    const gap = 5;
    const marks: Array<[number, number, number, number]> = [
      // Top-left
      [-gap - len, 0, -gap, 0],
      [0, -gap - len, 0, -gap],
      // Top-right
      [pageOutW + gap, 0, pageOutW + gap + len, 0],
      [pageOutW, -gap - len, pageOutW, -gap],
      // Bottom-left
      [-gap - len, pageOutH, -gap, pageOutH],
      [0, pageOutH + gap, 0, pageOutH + gap + len],
      // Bottom-right
      [pageOutW + gap, pageOutH, pageOutW + gap + len, pageOutH],
      [pageOutW, pageOutH + gap, pageOutW, pageOutH + gap + len],
    ];
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of marks) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }

  ctx.restore();
  return canvas;
}

async function drawElementOnCanvas(ctx: CanvasRenderingContext2D, el: CanvasElement) {
  ctx.save();
  ctx.globalAlpha = el.opacity ?? 1;

  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  if (el.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((el.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  if (el.shadow) {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
  }

  if (el.type === 'shape') {
    const kind = el.shapeKind || 'rect';
    if (kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, el.width / 2), Math.max(1, el.height / 2), 0, 0, Math.PI * 2);
      ctx.closePath();
    } else if (kind === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(el.x + el.width / 2, el.y);
      ctx.lineTo(el.x + el.width, el.y + el.height);
      ctx.lineTo(el.x, el.y + el.height);
      ctx.closePath();
    } else if (kind === 'star') {
      const r = Math.min(el.width, el.height) / 2;
      drawStarPath(ctx, cx, cy, r, r * 0.45, 5);
    } else if (kind === 'arrow') {
      const headW = Math.min(el.width * 0.35, el.height * 0.9);
      const shaftH = el.height * 0.38;
      const topShaft = el.y + (el.height - shaftH) / 2;
      ctx.beginPath();
      ctx.moveTo(el.x, topShaft);
      ctx.lineTo(el.x + el.width - headW, topShaft);
      ctx.lineTo(el.x + el.width - headW, el.y);
      ctx.lineTo(el.x + el.width, cy);
      ctx.lineTo(el.x + el.width - headW, el.y + el.height);
      ctx.lineTo(el.x + el.width - headW, topShaft + shaftH);
      ctx.lineTo(el.x, topShaft + shaftH);
      ctx.closePath();
    } else {
      const r = el.borderRadius ?? (kind === 'rounded' ? 8 : 0);
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, r);
    }

    if (el.fill && el.fill !== 'transparent') {
      ctx.fillStyle = el.fill;
      ctx.fill();
    }
    if (el.stroke && el.stroke !== 'transparent' && (el.strokeWidth ?? 0) > 0) {
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = el.stroke;
      ctx.lineWidth = el.strokeWidth ?? 1;
      ctx.stroke();
    }
  } else if (el.type === 'line') {
    ctx.beginPath();
    if (el.lineStyle === 'dashed') ctx.setLineDash([8, 5]);
    else if (el.lineStyle === 'dotted') ctx.setLineDash([2, 4]);
    ctx.moveTo(el.x, el.y + el.height / 2);
    ctx.lineTo(el.x + el.width, el.y + el.height / 2);
    ctx.strokeStyle = el.stroke || '#0F172A';
    ctx.lineWidth = el.strokeWidth ?? 2;
    ctx.stroke();
  } else if (el.type === 'image' && el.src) {
    try {
      const img = await loadHtmlImage(el.src);
      const radius = el.borderRadius ?? 0;
      if (el.shadow) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.shadowColor = 'transparent';
      }
      ctx.save();
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      ctx.clip();

      const bright = el.brightness ?? 100;
      const contrast = el.contrast ?? 100;
      const gray = el.grayscale ?? 0;
      ctx.filter = `brightness(${bright}%) contrast(${contrast}%) grayscale(${gray}%)`;

      if (el.objectFit === 'contain') {
        const scale = Math.min(el.width / img.width, el.height / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, el.x + (el.width - dw) / 2, el.y + (el.height - dh) / 2, dw, dh);
      } else {
        const scale = Math.max(el.width / img.width, el.height / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, el.x + (el.width - dw) / 2, el.y + (el.height - dh) / 2, dw, dh);
      }
      ctx.restore();

      if (el.stroke && el.stroke !== 'transparent' && (el.strokeWidth ?? 0) > 0) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = el.strokeWidth ?? 1;
        ctx.stroke();
      }
    } catch {
      // skip missing image gracefully
    }
  } else if (el.type === 'text') {
    const pad = el.textPadding ?? 0;
    if (el.textBackground && el.textBackground !== 'transparent') {
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 2);
      ctx.fillStyle = el.textBackground;
      ctx.fill();
    }
    ctx.shadowColor = 'transparent';
    const fontSize = el.fontSize ?? 14;
    const fontWeight = el.fontWeight ?? '400';
    const fontStyle = el.fontStyle ?? 'normal';
    const fontFamily = el.fontFamily || 'DM Sans';
    const lineHeight = (el.lineHeight ?? 1.35) * fontSize;
    const align = el.textAlign ?? 'left';

    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
    ctx.fillStyle = el.color || '#111827';
    ctx.textBaseline = 'top';
    const innerW = Math.max(10, el.width - pad * 2);
    const lines = wrapCanvasText(ctx, el.text || '', innerW);

    if ('letterSpacing' in ctx && typeof el.letterSpacing === 'number') {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${el.letterSpacing}px`;
    }

    let cursorY = el.y + pad;
    for (const line of lines) {
      const measuredW = ctx.measureText(line).width;
      let drawX = el.x + pad;
      if (align === 'center') drawX = el.x + pad + (innerW - measuredW) / 2;
      else if (align === 'right') drawX = el.x + el.width - pad - measuredW;
      ctx.fillText(line, drawX, cursorY);

      if (el.textDecoration === 'underline' && line.trim()) {
        ctx.fillRect(drawX, cursorY + fontSize * 1.05, measuredW, Math.max(1, fontSize * 0.06));
      }
      cursorY += lineHeight;
    }
  }

  ctx.restore();
}

function sanitizeWinAnsi(str: string): string {
  // Replace non-WinAnsi glyphs safely while preserving all Portuguese accented characters
  return str
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '·')
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapPdfLibText(font: PDFFont, text: string, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(text);
  const paragraphs = safe.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let cur = '';
    for (const word of words) {
      const candidate = cur ? `${cur} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth || !cur) {
        cur = candidate;
      } else {
        lines.push(cur);
        cur = word;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

async function fetchImageAsBytes(src: string): Promise<{ bytes: Uint8Array; isPng: boolean } | null> {
  try {
    if (src.startsWith('data:image/png')) {
      const res = await fetch(src);
      return { bytes: new Uint8Array(await res.arrayBuffer()), isPng: true };
    }
    if (src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg')) {
      const res = await fetch(src);
      return { bytes: new Uint8Array(await res.arrayBuffer()), isPng: false };
    }
    // Rasterize any webp/svg/local asset through canvas to reliable PNG/JPG
    const img = await loadHtmlImage(src);
    const c = document.createElement('canvas');
    c.width = Math.min(2400, img.naturalWidth || 800);
    c.height = Math.min(2400, img.naturalHeight || 600);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const isJpg = /\.jpe?g(\?|$)/i.test(src);
    const dataUrl = isJpg ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png');
    const res = await fetch(dataUrl);
    return { bytes: new Uint8Array(await res.arrayBuffer()), isPng: !isJpg };
  } catch {
    return null;
  }
}

async function buildSinglePdfBytes(
  pages: StudioPage[],
  mode: 'pdf-vector' | 'pdf-print',
  dpi: number,
  includeBleedMarks: boolean,
  pdfSources: Map<string, Uint8Array>,
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  outDoc.setProducer('PDF Design Pro');
  outDoc.setCreator('PDF Design Pro');

  if (mode === 'pdf-print') {
    const scale = dpi / 72;
    for (const page of pages) {
      const rendered = await renderPageToCanvas(page, Math.min(3.5, scale), { includeBleedMarks });
      const dataUrl = rendered.toDataURL('image/jpeg', 0.95);
      const imgBytes = new Uint8Array(await (await fetch(dataUrl)).arrayBuffer());
      const embedded = await outDoc.embedJpg(imgBytes);
      const bleedPt = includeBleedMarks ? 24 : 0;
      const rotated = page.rotation === 90 || page.rotation === 270;
      const w = (rotated ? page.height : page.width) + bleedPt * 2;
      const h = (rotated ? page.width : page.height) + bleedPt * 2;
      const pdfPage = outDoc.addPage([w, h]);
      pdfPage.drawImage(embedded, { x: 0, y: 0, width: w, height: h });
    }
    return outDoc.save();
  }

  // Vector editable PDF mode (native pdf-lib copyPages + selectable Latin-1 text + crisp vectors)
  const loadedSources = new Map<string, PDFDocument>();
  const fontHelv = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontHelvBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const fontHelvItalic = await outDoc.embedFont(StandardFonts.HelveticaOblique);
  const fontTimes = await outDoc.embedFont(StandardFonts.TimesRoman);
  const fontTimesBold = await outDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontCourier = await outDoc.embedFont(StandardFonts.Courier);
  const fontCourierBold = await outDoc.embedFont(StandardFonts.CourierBold);

  const pickFont = (el: CanvasElement): PDFFont => {
    const fam = (el.fontFamily || '').toLowerCase();
    const bold = Number(el.fontWeight || 400) >= 600;
    const italic = el.fontStyle === 'italic';
    if (fam.includes('mono') || fam.includes('courier')) return bold ? fontCourierBold : fontCourier;
    if (fam.includes('playfair') || fam.includes('fraunces') || fam.includes('lora') || fam.includes('cormorant')) {
      return bold ? fontTimesBold : fontTimes;
    }
    if (bold) return fontHelvBold;
    if (italic) return fontHelvItalic;
    return fontHelv;
  };

  for (const page of pages) {
    let pdfPage: PDFPage;

    if (page.pdfSourceId && typeof page.pdfPageIndex === 'number') {
      const srcBytes = pdfSources.get(page.pdfSourceId);
      if (srcBytes) {
        let srcDoc = loadedSources.get(page.pdfSourceId);
        if (!srcDoc) {
          srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
          loadedSources.set(page.pdfSourceId, srcDoc);
        }
        const [copied] = await outDoc.copyPages(srcDoc, [page.pdfPageIndex]);
        pdfPage = outDoc.addPage(copied);
      } else {
        pdfPage = outDoc.addPage([page.width, page.height]);
      }
    } else {
      pdfPage = outDoc.addPage([page.width, page.height]);
      const bg = parseHexRgb(page.backgroundColor);
      if (bg) {
        pdfPage.drawRectangle({
          x: 0,
          y: 0,
          width: page.width,
          height: page.height,
          color: rgb(bg.r, bg.g, bg.b),
        });
      }
      if (page.backgroundImage) {
        const bgImgData = await fetchImageAsBytes(page.backgroundImage);
        if (bgImgData) {
          const embedded = bgImgData.isPng
            ? await outDoc.embedPng(bgImgData.bytes)
            : await outDoc.embedJpg(bgImgData.bytes);
          pdfPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: page.width,
            height: page.height,
            opacity: page.backgroundOpacity ?? 1,
          });
        }
      }
    }

    const pH = pdfPage.getHeight();
    const scaleX = pdfPage.getWidth() / page.width;
    const scaleY = pH / page.height;

    // Mask edited native PDF text blocks
    for (const el of page.elements) {
      if (el.visible === false || !el.isNativePdfEdit || !el.maskRect) continue;
      const mc = parseHexRgb(el.maskRect.color) ?? { r: 1, g: 1, b: 1 };
      const mw = (el.maskRect.width + 3) * scaleX;
      const mh = (el.maskRect.height + 3) * scaleY;
      pdfPage.drawRectangle({
        x: (el.maskRect.x - 1.5) * scaleX,
        y: pH - (el.maskRect.y - 1.5) * scaleY - mh,
        width: mw,
        height: mh,
        color: rgb(mc.r, mc.g, mc.b),
      });
    }

    // Draw added/edited elements
    for (const el of page.elements) {
      if (el.visible === false) continue;
      const opacity = el.opacity ?? 1;
      const x = el.x * scaleX;
      const w = el.width * scaleX;
      const h = el.height * scaleY;
      const yBottom = pH - el.y * scaleY - h;

      if (el.type === 'shape') {
        const fillRgb = parseHexRgb(el.fill);
        const strokeRgb = parseHexRgb(el.stroke);
        if (el.shapeKind === 'circle') {
          pdfPage.drawEllipse({
            x: x + w / 2,
            y: yBottom + h / 2,
            xScale: w / 2,
            yScale: h / 2,
            color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
            borderColor: strokeRgb ? rgb(strokeRgb.r, strokeRgb.g, strokeRgb.b) : undefined,
            borderWidth: strokeRgb ? el.strokeWidth ?? 1 : 0,
            opacity,
          });
        } else {
          pdfPage.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
            borderColor: strokeRgb ? rgb(strokeRgb.r, strokeRgb.g, strokeRgb.b) : undefined,
            borderWidth: strokeRgb ? el.strokeWidth ?? 1 : 0,
            opacity,
            rotate: el.rotation ? degrees(-el.rotation) : undefined,
          });
        }
      } else if (el.type === 'line') {
        const sc = parseHexRgb(el.stroke) ?? { r: 0.06, g: 0.09, b: 0.16 };
        const midY = yBottom + h / 2;
        pdfPage.drawLine({
          start: { x, y: midY },
          end: { x: x + w, y: midY },
          thickness: el.strokeWidth ?? 1.5,
          color: rgb(sc.r, sc.g, sc.b),
          opacity,
          dashArray: el.lineStyle === 'dashed' ? [6, 4] : el.lineStyle === 'dotted' ? [2, 3] : undefined,
        });
      } else if (el.type === 'image' && el.src) {
        const imgData = await fetchImageAsBytes(el.src);
        if (imgData) {
          const embedded = imgData.isPng
            ? await outDoc.embedPng(imgData.bytes)
            : await outDoc.embedJpg(imgData.bytes);
          pdfPage.drawImage(embedded, {
            x,
            y: yBottom,
            width: w,
            height: h,
            opacity,
          });
        }
      } else if (el.type === 'text' && el.text) {
        const pad = (el.textPadding ?? 0) * scaleX;
        const bgRgb = parseHexRgb(el.textBackground);
        if (bgRgb) {
          pdfPage.drawRectangle({
            x,
            y: yBottom,
            width: w,
            height: h,
            color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
            opacity,
          });
        }
        const font = pickFont(el);
        const fontSize = (el.fontSize ?? 13) * Math.min(scaleX, scaleY);
        const lineHeight = fontSize * (el.lineHeight ?? 1.35);
        const colorRgb = parseHexRgb(el.color) ?? { r: 0.07, g: 0.09, b: 0.15 };
        const innerW = Math.max(12, w - pad * 2);
        const lines = wrapPdfLibText(font, el.text, fontSize, innerW);

        let cursorY = pH - (el.y * scaleY + pad) - fontSize * 0.92;
        for (const line of lines) {
          const lw = font.widthOfTextAtSize(line, fontSize);
          let drawX = x + pad;
          if (el.textAlign === 'center') drawX = x + pad + (innerW - lw) / 2;
          else if (el.textAlign === 'right') drawX = x + w - pad - lw;
          pdfPage.drawText(line, {
            x: drawX,
            y: cursorY,
            size: fontSize,
            font,
            color: rgb(colorRgb.r, colorRgb.g, colorRgb.b),
            opacity,
          });
          cursorY -= lineHeight;
        }
      }
    }

    if (page.rotation) {
      const existing = pdfPage.getRotation().angle;
      pdfPage.setRotation(degrees((existing + page.rotation) % 360));
    }
  }

  return outDoc.save();
}

export async function exportProject(
  project: StudioProject,
  activePageId: string,
  options: ExportOptions,
  pdfSources: Map<string, Uint8Array>,
): Promise<number> {
  let targetPages: StudioPage[] = [];
  if (options.scope === 'all') {
    targetPages = project.pages;
  } else if (options.scope === 'current') {
    const found = project.pages.find((p) => p.id === activePageId);
    targetPages = found ? [found] : project.pages.slice(0, 1);
  } else if (options.scope === 'selected') {
    const set = new Set(options.selectedPageIds);
    targetPages = project.pages.filter((p) => set.has(p.id));
  } else if (options.scope === 'range') {
    const idxs = parsePageRange(options.rangeText, project.pages.length);
    targetPages = idxs.map((i) => project.pages[i]).filter(Boolean);
  }

  if (!targetPages.length) {
    throw new Error('Nenhuma página selecionada para exportação.');
  }

  const baseName = options.filename.trim() || project.name || 'documento';

  if (options.format === 'png' || options.format === 'jpg') {
    const scale = Math.min(3.5, options.dpi / 72);
    const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
    for (let i = 0; i < targetPages.length; i++) {
      const canvas = await renderPageToCanvas(targetPages[i], scale, {
        includeBleedMarks: options.includeBleedMarks,
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime, options.jpgQuality),
      );
      if (!blob) continue;
      const suffix = targetPages.length > 1 ? `_pag-${i + 1}` : '';
      triggerBlobDownload(blob, sanitizeFilename(`${baseName}${suffix}`, options.format));
    }
    return targetPages.length;
  }

  // PDF export
  if (options.separateFiles && targetPages.length > 1) {
    for (let i = 0; i < targetPages.length; i++) {
      const bytes = await buildSinglePdfBytes(
        [targetPages[i]],
        options.format,
        options.dpi,
        options.includeBleedMarks,
        pdfSources,
      );
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      triggerBlobDownload(blob, sanitizeFilename(`${baseName}_pag-${i + 1}`, 'pdf'));
    }
    return targetPages.length;
  }

  const bytes = await buildSinglePdfBytes(
    targetPages,
    options.format,
    options.dpi,
    options.includeBleedMarks,
    pdfSources,
  );
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  triggerBlobDownload(blob, sanitizeFilename(baseName, 'pdf'));
  return 1;
}

export async function generateThumbnailDataUrl(page: StudioPage): Promise<string> {
  const maxDim = 220;
  const scale = maxDim / Math.max(page.width, page.height);
  const canvas = await renderPageToCanvas(page, Math.max(0.2, scale));
  return canvas.toDataURL('image/jpeg', 0.78);
}
