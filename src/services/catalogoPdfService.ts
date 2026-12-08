import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDict, PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import type {
  AreaCabecalho,
  CatalogoImportado,
  EstiloCabecalho,
  FamiliaFontePadrao,
  ModeloPdf,
  PaginaCatalogo,
} from '../types/catalogo';
import {
  analisarMarcaDaguaCanvas,
  analisarNitidezCanvas,
  canvasParaPngBytes,
  detectarMascaraMarcaDaguaRepetida,
  removerMarcaDaguaCanvas,
  restaurarNitidezCanvas,
  type AnaliseNitidezImagem,
} from './melhorarNitidezService';

/**
 * Remove anotações estruturais de marca d'água e carimbo (/Watermark, /Stamp, /PrinterMark)
 * de uma página PDF sem alterar o conteúdo vetorial principal.
 */
export function removerAnotacoesMarcaDaguaDaPagina(
  doc: PDFDocument,
  page: ReturnType<PDFDocument['getPage']>,
): boolean {
  try {
    const annots = page.node.Annots();
    if (!annots) return false;
    let removeu = false;
    for (let idx = annots.size() - 1; idx >= 0; idx--) {
      const ref = annots.get(idx);
      const dict = doc.context.lookupMaybe(ref, PDFDict);
      if (!dict) continue;
      const subtype = dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() ?? '';
      if (subtype === 'Watermark' || subtype === 'Stamp' || subtype === 'PrinterMark') {
        annots.remove(idx);
        removeu = true;
      }
    }
    return removeu;
  } catch {
    return false;
  }
}

function temAssinaturaPdf(bytes: Uint8Array): boolean {
  const limite = Math.min(bytes.length, 1024);
  let trecho = '';
  for (let i = 0; i < limite; i++) {
    trecho += String.fromCharCode(bytes[i]);
  }
  return trecho.includes('%PDF-');
}

function temAssinaturaPng(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function temAssinaturaJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function imagemFileParaCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
      el.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) {
      throw new Error('Imagem vazia ou inválida.');
    }
    const maxDim = 2600;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Não foi possível preparar a imagem.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Lê qualquer arquivo PDF (mesmo com extensão maiúscula .PDF, sem extensão ou tipo diferente)
 * e também aceita imagens (JPG, PNG, WEBP, GIF, BMP), detectando e corrigindo automaticamente
 * imagens e letras vermelhas borradas antes de converter para PNG sem perdas no PDF.
 */
export async function arquivoParaPdfBytes(
  file: File,
  modo: 'pagina-a4' | 'faixa-cabecalho' = 'pagina-a4',
  opcoes?: { corrigirAutomatico?: boolean; removerMarcaDagua?: boolean },
): Promise<{
  bytes: Uint8Array;
  nomeArquivo: string;
  eraImagem: boolean;
  corrigiuNitidez?: boolean;
  removeuMarcaDagua?: boolean;
}> {
  const buf = await file.arrayBuffer();
  const raw = new Uint8Array(buf);

  if (raw.byteLength === 0) {
    throw new Error(`O arquivo "${file.name}" está vazio.`);
  }

  // 1) É um PDF real (verificado pela assinatura interna %PDF-, independente do nome/MIME)
  if (temAssinaturaPdf(raw)) {
    const nome = file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`;
    return {
      bytes: raw,
      nomeArquivo: nome,
      eraImagem: false,
      corrigiuNitidez: false,
      removeuMarcaDagua: false,
    };
  }

  // 2) É uma imagem (PNG, JPEG, WEBP, BMP, GIF)
  const extImagem = /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
  const ehJpeg = temAssinaturaJpeg(raw) || /\.jpe?g$/i.test(file.name);
  const ehImagem =
    file.type.startsWith('image/') ||
    extImagem ||
    temAssinaturaPng(raw) ||
    ehJpeg;

  if (ehImagem) {
    const doc = await PDFDocument.create();
    const corrigirAuto = opcoes?.corrigirAutomatico !== false;
    const removerMd = opcoes?.removerMarcaDagua !== false;
    let corrigiuNitidez = false;
    let removeuMarcaDagua = false;
    let imgEmbed;

    if (corrigirAuto || removerMd) {
      let canvasTrabalho = await imagemFileParaCanvas(file);
      const analise = analisarNitidezCanvas(canvasTrabalho);

      // Passo A: Remove marca d'água clara/pastel ANTES de aplicar nitidez (para não reforçar a marca)
      if (removerMd) {
        const mdAnalise = analisarMarcaDaguaCanvas(canvasTrabalho);
        if (mdAnalise.temMarcaDagua) {
          const limpo = removerMarcaDaguaCanvas(canvasTrabalho, { intensidade: 'automatico' });
          if (limpo.alterou) {
            canvasTrabalho = limpo.canvas;
            removeuMarcaDagua = true;
          }
        }
      }

      // Passo B: Corrige borramento / letras vermelhas
      const precisaMelhorar =
        corrigirAuto &&
        (analise.estaBorrada ||
          analise.temTextoVermelhoBorrado ||
          (ehJpeg && modo === 'faixa-cabecalho'));

      if (precisaMelhorar) {
        const restaurado = restaurarNitidezCanvas(canvasTrabalho, {
          intensidade: analise.notaNitidez < 40 ? 'forte' : 'automatico',
          larguraMinima: modo === 'faixa-cabecalho' ? 1800 : 1500,
          larguraMaxima: 2500,
          focarTextoVermelho: analise.temTextoVermelhoBorrado || modo === 'faixa-cabecalho',
        });
        const pngBytes = await canvasParaPngBytes(restaurado);
        imgEmbed = await doc.embedPng(pngBytes);
        corrigiuNitidez = true;
      } else if (removeuMarcaDagua) {
        const pngBytes = await canvasParaPngBytes(canvasTrabalho);
        imgEmbed = await doc.embedPng(pngBytes);
      } else if (temAssinaturaPng(raw)) {
        imgEmbed = await doc.embedPng(raw);
      } else {
        // Converte para PNG sem perdas para evitar re-compressão de letras vermelhas
        const pngBytes = await canvasParaPngBytes(canvasTrabalho);
        imgEmbed = await doc.embedPng(pngBytes);
      }
    } else if (temAssinaturaPng(raw)) {
      imgEmbed = await doc.embedPng(raw);
    } else if (ehJpeg) {
      imgEmbed = await doc.embedJpg(raw);
    } else {
      const canvasOrig = await imagemFileParaCanvas(file);
      const pngBytes = await canvasParaPngBytes(canvasOrig);
      imgEmbed = await doc.embedPng(pngBytes);
    }

    const pageW = 595.28;
    const pageH = 841.89;
    const page = doc.addPage([pageW, pageH]);
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });

    if (modo === 'faixa-cabecalho') {
      // Se o usuário enviou uma imagem recortada de faixa de cabeçalho (mais larga que alta),
      // posiciona no topo da página A4 ocupando toda a largura.
      const proporcao = imgEmbed.height / Math.max(1, imgEmbed.width);
      if (proporcao <= 0.45) {
        const drawH = Math.min(pageH * 0.35, pageW * proporcao);
        page.drawImage(imgEmbed, {
          x: 0,
          y: pageH - drawH,
          width: pageW,
          height: drawH,
        });
      } else {
        // Imagem de página inteira contendo o cabeçalho no topo
        const escala = Math.min(pageW / imgEmbed.width, pageH / imgEmbed.height);
        const drawW = imgEmbed.width * escala;
        const drawH = imgEmbed.height * escala;
        page.drawImage(imgEmbed, {
          x: (pageW - drawW) / 2,
          y: pageH - drawH,
          width: drawW,
          height: drawH,
        });
      }
    } else {
      // Capa ou página de catálogo: preenche a página mantendo proporção sem distorcer
      const escala = Math.min(pageW / imgEmbed.width, pageH / imgEmbed.height);
      const drawW = imgEmbed.width * escala;
      const drawH = imgEmbed.height * escala;
      page.drawImage(imgEmbed, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    const pdfBytes = await doc.save();
    return {
      bytes: pdfBytes,
      nomeArquivo: file.name,
      eraImagem: true,
      corrigiuNitidez,
      removeuMarcaDagua,
    };
  }

  throw new Error(
    `Não conseguimos abrir "${file.name}". Envie um arquivo PDF ou uma imagem (JPG ou PNG).`,
  );
}

/**
 * Cria um PDF de 2 páginas combinando um arquivo de CAPA (página 1)
 * e um arquivo de CABEÇALHO (página 2), mantendo qualidade original.
 */
export async function combinarCapaECabecalhoPdf(
  capaBytes: Uint8Array,
  cabecalhoBytes: Uint8Array,
  indicePaginaCabecalho = 0,
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const capaDoc = await PDFDocument.load(new Uint8Array(capaBytes), {
    ignoreEncryption: true,
  });
  const cabDoc = await PDFDocument.load(new Uint8Array(cabecalhoBytes), {
    ignoreEncryption: true,
  });

  const [capaPag] = await out.copyPages(capaDoc, [0]);
  out.addPage(capaPag);

  const idxSeguro = Math.max(
    0,
    Math.min(cabDoc.getPageCount() - 1, indicePaginaCabecalho),
  );
  const [cabPag] = await out.copyPages(cabDoc, [idxSeguro]);
  out.addPage(cabPag);

  return out.save();
}

/**
 * Cria uma capa limpa em branco (A4) quando o usuário envia primeiro só o cabeçalho.
 */
export async function criarCapaSimplesPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const w = 595.28;
  const h = 841.89;
  const page = doc.addPage([w, h]);
  page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(0.97, 0.98, 0.99) });
  page.drawText('CATÁLOGO GERAL', {
    x: 64,
    y: h / 2 + 24,
    size: 34,
    font: fontBold,
    color: rgb(0.12, 0.16, 0.24),
  });
  page.drawText('Você pode enviar sua capa própria clicando em "Trocar só a capa".', {
    x: 64,
    y: h / 2 - 14,
    size: 12,
    font: fontReg,
    color: rgb(0.42, 0.48, 0.56),
  });
  return doc.save();
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(
  c1: [number, number, number],
  c2: [number, number, number],
): number {
  const l1 = relativeLuminance(c1[0], c1[1], c1[2]);
  const l2 = relativeLuminance(c2[0], c2[1], c2[2]);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function colorDistance(
  c1: [number, number, number],
  c2: [number, number, number],
): number {
  const dr = c1[0] - c2[0];
  const dg = c1[1] - c2[1];
  const db = c1[2] - c2[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function mixRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  weightC2: number,
): [number, number, number] {
  const w = clamp(weightC2, 0, 1);
  return [
    c1[0] * (1 - w) + c2[0] * w,
    c1[1] * (1 - w) + c2[1] * w,
    c1[2] * (1 - w) + c2[2] * w,
  ];
}

export function formatarNomeAmigavel(nomeArquivo: string): string {
  const semExtensao = nomeArquivo.replace(/\.pdf$/i, '').trim();
  const limpo = semExtensao.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return limpo || 'Catálogo';
}

export function formatarTamanhoLegivel(totalBytes: number): string {
  if (totalBytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(totalBytes / 1024))} KB`;
  }
  return `${(totalBytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function detectarFamiliaFonte(fontName: string, styleFamily?: string): {
  familia: FamiliaFontePadrao;
  amigavel: string;
  negrito: boolean;
} {
  const combinado = `${fontName} ${styleFamily ?? ''}`.toLowerCase();
  const negrito =
    combinado.includes('bold') ||
    combinado.includes('black') ||
    combinado.includes('heavy') ||
    combinado.includes('semibold') ||
    combinado.includes('demi') ||
    combinado.includes('700') ||
    combinado.includes('800');

  if (
    combinado.includes('courier') ||
    combinado.includes('mono') ||
    combinado.includes('consolas') ||
    combinado.includes('code')
  ) {
    return { familia: 'mono', amigavel: 'Monoespaçada', negrito };
  }

  if (
    combinado.includes('times') ||
    combinado.includes('serif') ||
    combinado.includes('garamond') ||
    combinado.includes('georgia') ||
    combinado.includes('cambria') ||
    combinado.includes('palatino') ||
    combinado.includes('lora')
  ) {
    if (!combinado.includes('sans-serif') && !combinado.includes('sans')) {
      return { familia: 'serif', amigavel: 'Clássica (com serifa)', negrito };
    }
  }

  return { familia: 'sans', amigavel: 'Moderna (sem serifa)', negrito };
}

async function renderizarPaginaParaCanvas(
  pdfDoc: pdfjsLib.PDFDocumentProxy,
  numeroPagina: number,
  larguraAlvo: number,
): Promise<{ canvas: HTMLCanvasElement; larguraBase: number; alturaBase: number }> {
  const page = await pdfDoc.getPage(numeroPagina);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = clamp(larguraAlvo / Math.max(1, baseViewport.width), 0.25, 3.6);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Não foi possível preparar a visualização da página.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  return {
    canvas,
    larguraBase: baseViewport.width,
    alturaBase: baseViewport.height,
  };
}

function extrairCanvasRecorte(
  sourceCanvas: HTMLCanvasElement,
  area: AreaCabecalho,
): HTMLCanvasElement {
  const sx = Math.round(clamp(area.x, 0, 0.95) * sourceCanvas.width);
  const sy = Math.round(clamp(area.y, 0, 0.95) * sourceCanvas.height);
  const sw = Math.max(
    12,
    Math.round(clamp(area.largura, 0.05, 1 - area.x) * sourceCanvas.width),
  );
  const sh = Math.max(
    12,
    Math.round(clamp(area.altura, 0.03, 1 - area.y) * sourceCanvas.height),
  );

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return sourceCanvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

function recortarImagemCanvas(
  sourceCanvas: HTMLCanvasElement,
  area: AreaCabecalho,
): string {
  return extrairCanvasRecorte(sourceCanvas, area).toDataURL('image/png');
}

export async function recortarCabecalhoDeImagemUrl(
  imagemUrl: string,
  area: AreaCabecalho,
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imagemUrl);
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(recortarImagemCanvas(canvas, area));
    };
    img.onerror = () => resolve(imagemUrl);
    img.src = imagemUrl;
  });
}

/**
 * Recorta o cabeçalho diretamente dos bytes do PDF em alta resolução (PNG sem perdas),
 * evitando qualquer borramento de JPEG em letras vermelhas ou pequenas.
 */
export async function recortarCabecalhoAltaResolucaoDoPdf(
  bytes: Uint8Array,
  paginaCabecalho: number,
  area: AreaCabecalho,
  larguraAlvo = 1800,
): Promise<{
  originalPngUrl: string;
  canvas: HTMLCanvasElement;
  analise: AnaliseNitidezImagem;
}> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const pagSegura = clamp(paginaCabecalho, 1, pdfDoc.numPages);
    const { canvas: fullCanvas } = await renderizarPaginaParaCanvas(
      pdfDoc,
      pagSegura,
      larguraAlvo,
    );
    const cropCanvas = extrairCanvasRecorte(fullCanvas, area);
    const analise = analisarNitidezCanvas(cropCanvas);
    return {
      originalPngUrl: cropCanvas.toDataURL('image/png'),
      canvas: cropCanvas,
      analise,
    };
  } finally {
    await task.destroy();
  }
}

/**
 * Analisa até 5 páginas distribuídas de um catálogo para detectar marcas d'água repetidas
 * exatamente na mesma posição em várias páginas (ex.: logotipo de fundo do fornecedor).
 */
export async function calcularMascaraMarcaDaguaCatalogo(
  bytes: Uint8Array,
): Promise<{ data: Uint8Array; width: number; height: number; totalPixels: number } | null> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const total = pdfDoc.numPages;
    if (total < 3) return null;

    const indices: number[] = [];
    const qtdAmostras = Math.min(5, total);
    for (let i = 0; i < qtdAmostras; i++) {
      const p = Math.min(total, Math.max(1, Math.round(1 + (i * (total - 1)) / Math.max(1, qtdAmostras - 1))));
      if (!indices.includes(p)) indices.push(p);
    }
    if (indices.length < 3) return null;

    const canvases: HTMLCanvasElement[] = [];
    for (const p of indices) {
      const { canvas } = await renderizarPaginaParaCanvas(pdfDoc, p, 340);
      canvases.push(canvas);
    }
    return detectarMascaraMarcaDaguaRepetida(canvases);
  } catch {
    return null;
  } finally {
    await task.destroy();
  }
}

/**
 * Restaura a nitidez (e opcionalmente remove marca d'água) da capa (página 1 do modelo) em PNG sem perdas.
 */
export async function restaurarCapaPdfComoPng(
  bytes: Uint8Array,
  intensidade: 'automatico' | 'forte' = 'automatico',
  larguraAlvo = 1550,
  opcoes?: { removerMarcaDagua?: boolean; intensidadeMarcaDagua?: 'automatico' | 'forte' },
): Promise<{
  pngDataUrl: string;
  analiseAntes: AnaliseNitidezImagem;
  analiseDepois: AnaliseNitidezImagem;
  removeuMarcaDagua: boolean;
}> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const { canvas } = await renderizarPaginaParaCanvas(pdfDoc, 1, larguraAlvo);
    const analiseAntes = analisarNitidezCanvas(canvas);

    let baseCanvas = canvas;
    let removeuMarcaDagua = false;
    if (opcoes?.removerMarcaDagua) {
      const limpo = removerMarcaDaguaCanvas(canvas, {
        intensidade: opcoes.intensidadeMarcaDagua ?? intensidade,
      });
      if (limpo.alterou) {
        baseCanvas = limpo.canvas;
        removeuMarcaDagua = true;
      }
    }

    const restaurado = restaurarNitidezCanvas(baseCanvas, {
      intensidade,
      larguraMinima: 1400,
      larguraMaxima: 2200,
      focarTextoVermelho: analiseAntes.temTextoVermelhoBorrado,
    });
    const analiseDepois = analisarNitidezCanvas(restaurado);
    return {
      pngDataUrl: restaurado.toDataURL('image/png'),
      analiseAntes,
      analiseDepois,
      removeuMarcaDagua,
    };
  } finally {
    await task.destroy();
  }
}

/**
 * Avalia e restaura uma página de catálogo PDF em PNG nítido (melhora nitidez e/ou remove marcas d'água).
 */
export async function restaurarPaginaPdfComoPng(
  bytes: Uint8Array,
  numeroPagina: number,
  opcoes?: {
    intensidade?: 'automatico' | 'forte';
    larguraAlvo?: number;
    forcar?: boolean;
    aplicarNitidez?: boolean;
    removerMarcaDagua?: boolean;
    intensidadeMarcaDagua?: 'automatico' | 'forte';
    forcarMarcaDagua?: boolean;
    mascaraRepetida?: { data: Uint8Array; width: number; height: number } | null;
  },
): Promise<{
  aplicouCorrecao: boolean;
  aplicouNitidez: boolean;
  removeuMarcaDagua: boolean;
  pngBytes?: Uint8Array;
  miniaturaUrl?: string;
  analiseAntes: AnaliseNitidezImagem;
  analiseDepois?: AnaliseNitidezImagem;
}> {
  const intensidade = opcoes?.intensidade ?? 'automatico';
  const larguraAlvo = opcoes?.larguraAlvo ?? 1550;
  const deveAplicarNitidez = opcoes?.aplicarNitidez !== false;
  const deveRemoverMd = Boolean(opcoes?.removerMarcaDagua);
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const pagNum = clamp(numeroPagina, 1, pdfDoc.numPages);
    const { canvas } = await renderizarPaginaParaCanvas(pdfDoc, pagNum, larguraAlvo);
    const analiseAntes = analisarNitidezCanvas(canvas);

    let trabalho = canvas;
    let removeuMarcaDagua = false;

    // 1) Remove marcas d'água ANTES de aplicar nitidez (evita reforçar o carimbo/marca apagada!)
    if (deveRemoverMd) {
      const analiseMd = analisarMarcaDaguaCanvas(trabalho);
      if (opcoes?.forcarMarcaDagua || opcoes?.mascaraRepetida || analiseMd.temMarcaDagua) {
        const resMd = removerMarcaDaguaCanvas(trabalho, {
          intensidade: opcoes?.intensidadeMarcaDagua ?? intensidade,
          mascaraRepetida: opcoes?.mascaraRepetida ?? null,
        });
        if (resMd.alterou) {
          trabalho = resMd.canvas;
          removeuMarcaDagua = true;
        }
      }
    }

    // 2) Aplica nitidez se a página estiver borrada, tiver vermelho borrado ou foi forçada
    const precisaNitidez =
      deveAplicarNitidez &&
      (Boolean(opcoes?.forcar) ||
        analiseAntes.estaBorrada ||
        analiseAntes.temTextoVermelhoBorrado);

    let aplicouNitidez = false;
    if (precisaNitidez) {
      trabalho = restaurarNitidezCanvas(trabalho, {
        intensidade,
        larguraMinima: 1350,
        larguraMaxima: 2200,
        focarTextoVermelho: analiseAntes.temTextoVermelhoBorrado || intensidade === 'forte',
      });
      aplicouNitidez = true;
    }

    if (!removeuMarcaDagua && !aplicouNitidez) {
      return {
        aplicouCorrecao: false,
        aplicouNitidez: false,
        removeuMarcaDagua: false,
        analiseAntes,
      };
    }

    const analiseDepois = analisarNitidezCanvas(trabalho);
    const pngBytes = await canvasParaPngBytes(trabalho);

    // Gera miniatura nítida atualizada (~460px)
    const miniW = 460;
    const miniH = Math.max(
      1,
      Math.round((trabalho.height / Math.max(1, trabalho.width)) * miniW),
    );
    const miniCanvas = document.createElement('canvas');
    miniCanvas.width = miniW;
    miniCanvas.height = miniH;
    const mctx = miniCanvas.getContext('2d');
    if (mctx) {
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = 'high';
      mctx.drawImage(trabalho, 0, 0, miniW, miniH);
    }
    const miniaturaUrl = mctx
      ? miniCanvas.toDataURL('image/png')
      : trabalho.toDataURL('image/png');

    return {
      aplicouCorrecao: true,
      aplicouNitidez,
      removeuMarcaDagua,
      pngBytes,
      miniaturaUrl,
      analiseAntes,
      analiseDepois,
    };
  } finally {
    await task.destroy();
  }
}

function detectarCoresDaFaixa(
  canvas: HTMLCanvasElement,
  area: AreaCabecalho,
): { bg: [number, number, number]; fg: [number, number, number] } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { bg: [255, 255, 255], fg: [15, 23, 42] };
  }

  const sx = Math.round(clamp(area.x, 0, 0.95) * canvas.width);
  const sy = Math.round(clamp(area.y, 0, 0.95) * canvas.height);
  const sw = Math.max(8, Math.round(clamp(area.largura, 0.05, 1 - area.x) * canvas.width));
  const sh = Math.max(8, Math.round(clamp(area.altura, 0.03, 1 - area.y) * canvas.height));

  const imgData = ctx.getImageData(sx, sy, sw, sh).data;

  // Quantiza cores em baldes de 16 para achar o fundo predominante
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const step = Math.max(1, Math.floor((sw * sh) / 6000));

  for (let i = 0; i < sw * sh; i += step) {
    const idx = i * 4;
    const r = imgData[idx];
    const g = imgData[idx + 1];
    const b = imgData[idx + 2];
    const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.count++;
      entry.r += r;
      entry.g += g;
      entry.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  let bestBg = { count: 0, r: 255, g: 255, b: 255 };
  for (const b of buckets.values()) {
    if (b.count > bestBg.count) bestBg = b;
  }

  const bg: [number, number, number] =
    bestBg.count > 0
      ? [bestBg.r / bestBg.count, bestBg.g / bestBg.count, bestBg.b / bestBg.count]
      : [255, 255, 255];

  // Procura cor de texto predominante com bom contraste em relação ao fundo
  let bestFg: { score: number; rgb: [number, number, number] } | null = null;
  for (const b of buckets.values()) {
    if (b.count < 3) continue;
    const candidate: [number, number, number] = [b.r / b.count, b.g / b.count, b.b / b.count];
    const dist = colorDistance(bg, candidate);
    const ratio = contrastRatio(bg, candidate);
    if (dist > 60 && ratio >= 3.8) {
      const score = b.count * ratio;
      if (!bestFg || score > bestFg.score) {
        bestFg = { score, rgb: candidate };
      }
    }
  }

  const bgLum = relativeLuminance(bg[0], bg[1], bg[2]);
  let fg: [number, number, number] = bestFg
    ? bestFg.rgb
    : bgLum < 0.4
      ? [255, 255, 255]
      : [15, 23, 42];

  if (contrastRatio(bg, fg) < 4.5) {
    fg = bgLum < 0.4 ? [255, 255, 255] : [15, 23, 42];
  }

  return { bg, fg };
}

function detectarFaixaCabecalhoAutomatica(
  canvas: HTMLCanvasElement,
  alturasTextoNormalizadas: Array<{ top: number; bottom: number }>,
): AreaCabecalho {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const fallback: AreaCabecalho = { x: 0, y: 0, largura: 1, altura: 0.13 };
  if (!ctx) return fallback;

  const w = canvas.width;
  const h = canvas.height;
  const maxScanY = Math.round(h * 0.28);
  const data = ctx.getImageData(0, 0, w, maxScanY).data;

  // Detecta se há uma faixa colorida contínua começando no topo (ex: cabeçalho azul/cinza)
  const topLeft: [number, number, number] = [data[0], data[1], data[2]];
  const topoEhColorido =
    colorDistance(topLeft, [255, 255, 255]) > 18;

  if (topoEhColorido) {
    let fimFaixa = 0;
    for (let y = 0; y < maxScanY; y++) {
      let similares = 0;
      const amostras = 24;
      for (let s = 0; s < amostras; s++) {
        const x = Math.min(w - 1, Math.round((s / (amostras - 1)) * (w - 1)));
        const idx = (y * w + x) * 4;
        const px: [number, number, number] = [data[idx], data[idx + 1], data[idx + 2]];
        if (colorDistance(px, topLeft) < 35) similares++;
      }
      if (similares / amostras >= 0.45) {
        fimFaixa = y;
      } else if (y > h * 0.05) {
        break;
      }
    }
    const ratio = fimFaixa / h;
    if (ratio >= 0.055 && ratio <= 0.26) {
      return { x: 0, y: 0, largura: 1, altura: Number(clamp(ratio + 0.004, 0.07, 0.27).toFixed(4)) };
    }
  }

  // Detecta linha horizontal divisória no topo (entre 6% e 24% da página)
  let linhaDivisoriaY = -1;
  for (let y = Math.round(h * 0.06); y < Math.round(h * 0.24); y++) {
    let naoBrancos = 0;
    for (let x = Math.round(w * 0.08); x < Math.round(w * 0.92); x += 2) {
      const idx = (y * w + x) * 4;
      if (data[idx] < 225 || data[idx + 1] < 225 || data[idx + 2] < 225) {
        naoBrancos++;
      }
    }
    const totalAmostras = Math.floor((w * 0.84) / 2);
    if (totalAmostras > 0 && naoBrancos / totalAmostras > 0.72) {
      linhaDivisoriaY = y;
    }
  }

  if (linhaDivisoriaY > 0) {
    return {
      x: 0,
      y: 0,
      largura: 1,
      altura: Number(clamp((linhaDivisoriaY + 6) / h, 0.07, 0.26).toFixed(4)),
    };
  }

  // Caso contrário, usa os blocos de texto encontrados no terço superior buscando uma folga em branco
  const itensTopo = alturasTextoNormalizadas
    .filter((t) => t.top < 0.22)
    .sort((a, b) => a.top - b.top);

  if (itensTopo.length > 0) {
    let ultimoBottom = itensTopo[0].bottom;
    for (let i = 1; i < itensTopo.length; i++) {
      const gap = itensTopo[i].top - ultimoBottom;
      if (gap > 0.032 && ultimoBottom >= 0.055) {
        break;
      }
      ultimoBottom = Math.max(ultimoBottom, itensTopo[i].bottom);
    }
    if (ultimoBottom >= 0.05 && ultimoBottom <= 0.22) {
      return {
        x: 0,
        y: 0,
        largura: 1,
        altura: Number(clamp(ultimoBottom + 0.02, 0.08, 0.24).toFixed(4)),
      };
    }
  }

  return fallback;
}

export async function extrairEstiloCabecalho(
  bytes: Uint8Array,
  paginaCabecalho: number,
  area: AreaCabecalho,
  canvasJaRenderizado?: HTMLCanvasElement,
): Promise<EstiloCabecalho> {
  const copy = new Uint8Array(bytes);
  const task = pdfjsLib.getDocument({ data: copy });
  try {
    const pdfDoc = await task.promise;
    const pageNum = clamp(paginaCabecalho, 1, pdfDoc.numPages);
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const canvas =
      canvasJaRenderizado ??
      (await renderizarPaginaParaCanvas(pdfDoc, pageNum, 900)).canvas;

    const { bg, fg } = detectarCoresDaFaixa(canvas, area);

    const fontesContagem = new Map<string, number>();
    const tamanhos: number[] = [];

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
      const texto = rawItem.str.trim();
      if (!texto) continue;

      const transform = rawItem.transform;
      const fontSize = Math.hypot(transform[0], transform[1]) || rawItem.height || 10;
      const tx = transform[4];
      const ty = transform[5];
      const normX = tx / Math.max(1, baseViewport.width);
      const normY = 1 - ty / Math.max(1, baseViewport.height);

      const dentroX = normX >= area.x - 0.02 && normX <= area.x + area.largura + 0.02;
      const dentroY = normY >= area.y - 0.01 && normY <= area.y + area.altura + 0.03;

      if (dentroX && dentroY) {
        const fontName = rawItem.fontName || 'Helvetica';
        fontesContagem.set(fontName, (fontesContagem.get(fontName) ?? 0) + texto.length);
        tamanhos.push(fontSize);
      }
    }

    let fontePrincipal = 'Helvetica';
    let maiorPeso = 0;
    for (const [fn, peso] of fontesContagem.entries()) {
      if (peso > maiorPeso) {
        maiorPeso = peso;
        fontePrincipal = fn;
      }
    }

    const stylesMap = (textContent.styles ?? {}) as Record<
      string,
      { fontFamily?: string } | undefined
    >;
    const styleFamily = stylesMap[fontePrincipal]?.fontFamily;
    const infoFonte = detectarFamiliaFonte(fontePrincipal, styleFamily);

    // Se houver título grande + subtítulo, escolhe um tamanho confortável para a linha de identificação
    let tamanhoFonte = 9.5;
    if (tamanhos.length > 0) {
      const ordenados = [...tamanhos].sort((a, b) => a - b);
      const medianoMenor = ordenados[Math.floor(ordenados.length * 0.35)];
      tamanhoFonte = Number(clamp(medianoMenor, 8.5, 12.5).toFixed(1));
    }

    const bgLum = relativeLuminance(bg[0], bg[1], bg[2]);
    // Cor complementar para a faixa discreta logo abaixo do cabeçalho (quando o usuário usar 'faixa-abaixo')
    const corFundoFaixaRgb: [number, number, number] =
      bgLum < 0.35 ? mixRgb(bg, [255, 255, 255], 0.14) : mixRgb(bg, [15, 23, 42], 0.05);
    const corBordaFaixaRgb: [number, number, number] =
      bgLum < 0.35 ? mixRgb(bg, [255, 255, 255], 0.28) : mixRgb(bg, [15, 23, 42], 0.14);

    return {
      familiaFonte: infoFonte.familia,
      nomeFonteAmigavel: infoFonte.amigavel,
      negrito: infoFonte.negrito,
      tamanhoFonte,
      corTexto: rgbToHex(fg[0], fg[1], fg[2]),
      corFundo: rgbToHex(bg[0], bg[1], bg[2]),
      corFundoFaixa: rgbToHex(corFundoFaixaRgb[0], corFundoFaixaRgb[1], corFundoFaixaRgb[2]),
      corBordaFaixa: rgbToHex(corBordaFaixaRgb[0], corBordaFaixaRgb[1], corBordaFaixaRgb[2]),
    };
  } finally {
    await task.destroy();
  }
}

export async function carregarModeloPdf(
  bytesOriginais: Uint8Array,
  nomeArquivo: string,
  ehExemplo = false,
  paginaReferencia?: number,
  opcoes?: { removerMarcaDagua?: boolean; corrigirNitidez?: boolean },
): Promise<ModeloPdf> {
  const bytes = new Uint8Array(bytesOriginais);
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  const removerMd = opcoes?.removerMarcaDagua !== false;
  const corrigirNit = opcoes?.corrigirNitidez !== false;

  try {
    const pdfDoc = await task.promise;
    const totalPaginas = pdfDoc.numPages;
    if (totalPaginas < 1) {
      throw new Error('O arquivo PDF escolhido não tem nenhuma página.');
    }

    // Capa é sempre a página 1 — renderizada em alta nitidez (PNG sem perdas para preservar textos vermelhos)
    const capaRender = await renderizarPaginaParaCanvas(pdfDoc, 1, 960);
    const capaOriginalImagemUrl = capaRender.canvas.toDataURL('image/png');
    const analiseCapa = ehExemplo
      ? { notaNitidez: 95, estaBorrada: false, temTextoVermelhoBorrado: false, proporcaoConteudo: 0.2 }
      : analisarNitidezCanvas(capaRender.canvas);
    const analiseMdCapa = ehExemplo
      ? { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: false }
      : analisarMarcaDaguaCanvas(capaRender.canvas);

    let capaImagemUrl = capaOriginalImagemUrl;
    let capaCorrigidaPngBase64: string | undefined;
    let capaNitidezAtiva = false;
    let capaMarcaDaguaRemovida = false;

    const precisaLimparCapaMd = !ehExemplo && removerMd && analiseMdCapa.temMarcaDagua;
    const precisaNitidezCapa =
      !ehExemplo && corrigirNit && (analiseCapa.estaBorrada || analiseCapa.temTextoVermelhoBorrado);

    if (precisaLimparCapaMd || precisaNitidezCapa) {
      const capaAlta = await renderizarPaginaParaCanvas(pdfDoc, 1, 1450);
      let canvasCapa = capaAlta.canvas;
      if (precisaLimparCapaMd) {
        const limpo = removerMarcaDaguaCanvas(canvasCapa, { intensidade: 'automatico' });
        if (limpo.alterou) {
          canvasCapa = limpo.canvas;
          capaMarcaDaguaRemovida = true;
        }
      }
      if (precisaNitidezCapa) {
        canvasCapa = restaurarNitidezCanvas(canvasCapa, {
          intensidade: analiseCapa.notaNitidez < 40 ? 'forte' : 'automatico',
          larguraMinima: 1350,
          larguraMaxima: 2100,
          focarTextoVermelho: analiseCapa.temTextoVermelhoBorrado,
        });
      }
      if (capaMarcaDaguaRemovida || precisaNitidezCapa) {
        capaCorrigidaPngBase64 = canvasCapa.toDataURL('image/png');
        capaImagemUrl = capaCorrigidaPngBase64;
        capaNitidezAtiva = true;
      }
    }

    // Cabeçalho vem da página 2 (ou página 1 se o modelo tiver só 1 página)
    const paginaCabecalho = clamp(
      paginaReferencia ?? (totalPaginas >= 2 ? 2 : 1),
      1,
      totalPaginas,
    );

    // Render em alta resolução (1500px PNG sem perdas) para nunca borrar letras vermelhas
    const headerRender = await renderizarPaginaParaCanvas(pdfDoc, paginaCabecalho, 1500);
    const headerPage = await pdfDoc.getPage(paginaCabecalho);
    const headerViewport = headerPage.getViewport({ scale: 1 });
    let textContentItems: unknown[] = [];
    try {
      const tc = await headerPage.getTextContent();
      textContentItems = tc.items as unknown[];
    } catch {
      textContentItems = [];
    }

    const alturasTexto: Array<{ top: number; bottom: number }> = [];
    for (const rawItem of textContentItems) {
      if (
        !rawItem ||
        typeof rawItem !== 'object' ||
        !('str' in rawItem) ||
        typeof (rawItem as { str: unknown }).str !== 'string'
      ) {
        continue;
      }
      const item = rawItem as { str: string; transform: number[]; height?: number };
      if (!item.str.trim()) continue;
      const h = Math.hypot(item.transform[0], item.transform[1]) || item.height || 10;
      const ty = item.transform[5];
      const bottom = 1 - ty / Math.max(1, headerViewport.height);
      const top = clamp(bottom - h / Math.max(1, headerViewport.height), 0, 1);
      alturasTexto.push({ top, bottom: clamp(bottom, 0, 1) });
    }

    const areaAutomatica = detectarFaixaCabecalhoAutomatica(headerRender.canvas, alturasTexto);
    const paginaCabecalhoImagemUrl = headerRender.canvas.toDataURL('image/png');
    const cropCanvas = extrairCanvasRecorte(headerRender.canvas, areaAutomatica);
    const cabecalhoOriginalRecorteUrl = cropCanvas.toDataURL('image/png');

    // Análise automática de nitidez + letras vermelhas borradas + marca d'água no cabeçalho
    const analiseCab = ehExemplo
      ? { notaNitidez: 95, estaBorrada: false, temTextoVermelhoBorrado: false, proporcaoConteudo: 0.2 }
      : analisarNitidezCanvas(cropCanvas);
    const analiseMdCab = ehExemplo
      ? { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: false }
      : analisarMarcaDaguaCanvas(cropCanvas);

    let cabecalhoRecorteUrl = cabecalhoOriginalRecorteUrl;
    let cabecalhoCorrigidoPngBase64: string | undefined;
    let cabecalhoNitidezAtiva = false;
    let cabecalhoMarcaDaguaRemovida = false;
    let cabecalhoModoCorrecao: ModeloPdf['cabecalhoModoCorrecao'] = 'nenhum';

    const precisaLimparCabMd = !ehExemplo && removerMd && analiseMdCab.temMarcaDagua;
    const precisaNitidezCab =
      !ehExemplo && corrigirNit && (analiseCab.estaBorrada || analiseCab.temTextoVermelhoBorrado);

    if (precisaLimparCabMd || precisaNitidezCab) {
      let baseCab = cropCanvas;
      if (precisaLimparCabMd) {
        const limpo = removerMarcaDaguaCanvas(baseCab, { intensidade: 'automatico' });
        if (limpo.alterou) {
          baseCab = limpo.canvas;
          cabecalhoMarcaDaguaRemovida = true;
        }
      }
      if (precisaNitidezCab) {
        baseCab = restaurarNitidezCanvas(baseCab, {
          intensidade: analiseCab.notaNitidez < 40 ? 'forte' : 'automatico',
          larguraMinima: 1800,
          larguraMaxima: 2400,
          focarTextoVermelho: analiseCab.temTextoVermelhoBorrado,
        });
      }
      if (cabecalhoMarcaDaguaRemovida || precisaNitidezCab) {
        cabecalhoCorrigidoPngBase64 = baseCab.toDataURL('image/png');
        cabecalhoRecorteUrl = cabecalhoCorrigidoPngBase64;
        cabecalhoNitidezAtiva = true;
        cabecalhoModoCorrecao =
          precisaNitidezCab && analiseCab.notaNitidez < 40 ? 'forte' : 'automatico';
      }
    }

    const estilo = await extrairEstiloCabecalho(
      bytes,
      paginaCabecalho,
      areaAutomatica,
      headerRender.canvas,
    );

    return {
      nomeArquivo,
      totalPaginas,
      bytes,
      ehExemplo,
      capaImagemUrl,
      capaOriginalImagemUrl,
      capaCorrigidaPngBase64,
      capaNitidezAtiva,
      capaMarcaDaguaRemovida,
      capaNotaOriginal: analiseCapa.notaNitidez,
      capaLargura: capaRender.larguraBase,
      capaAltura: capaRender.alturaBase,
      paginaCabecalho,
      paginaCabecalhoImagemUrl,
      paginaCabecalhoLargura: headerRender.larguraBase,
      paginaCabecalhoAltura: headerRender.alturaBase,
      areaAutomatica,
      areaCabecalho: { ...areaAutomatica },
      cabecalhoRecorteUrl,
      cabecalhoOriginalRecorteUrl,
      cabecalhoCorrigidoPngBase64,
      cabecalhoNitidezAtiva,
      cabecalhoModoCorrecao,
      cabecalhoNotaOriginal: analiseCab.notaNitidez,
      cabecalhoTemVermelhoBorrado: analiseCab.temTextoVermelhoBorrado,
      cabecalhoTemMarcaDagua: analiseMdCab.temMarcaDagua,
      cabecalhoMarcaDaguaRemovida,
      cabecalhoTextosCorrigidos: [],
      estilo,
    };
  } finally {
    await task.destroy();
  }
}

export async function carregarCatalogoPdf(
  bytesOriginais: Uint8Array,
  nomeArquivo: string,
  ehExemplo = false,
  onProgresso?: (atual: number, total: number) => void,
  opcoes?: { removerMarcaDagua?: boolean },
): Promise<CatalogoImportado> {
  const bytes = new Uint8Array(bytesOriginais);
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  const catalogoId = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const removerMd = opcoes?.removerMarcaDagua !== false;

  try {
    const pdfDoc = await task.promise;
    const totalPaginas = pdfDoc.numPages;

    const brutos: Array<{
      numeroPagina: number;
      canvas: HTMLCanvasElement;
      largura: number;
      altura: number;
      textoExtraido: string;
    }> = [];

    for (let p = 1; p <= totalPaginas; p++) {
      onProgresso?.(p, totalPaginas);
      const rendered = await renderizarPaginaParaCanvas(pdfDoc, p, 480);

      const page = await pdfDoc.getPage(p);
      const partesTexto: string[] = [];
      try {
        const textContent = await page.getTextContent();
        for (const rawItem of textContent.items) {
          if ('str' in rawItem && typeof rawItem.str === 'string') {
            const s = rawItem.str.trim();
            if (s) partesTexto.push(s);
          }
        }
      } catch {
        // Alguns PDFs têm fontes fora do padrão; seguimos com a miniatura normalmente.
      } finally {
        try {
          page.cleanup();
        } catch {
          // noop
        }
      }

      brutos.push({
        numeroPagina: p,
        canvas: rendered.canvas,
        largura: rendered.larguraBase,
        altura: rendered.alturaBase,
        textoExtraido: partesTexto.join(' ').slice(0, 5000),
      });
    }

    // Se o catálogo tiver 3+ páginas, detecta também marca d'água repetida na mesma posição
    let mascaraRepetida: { data: Uint8Array; width: number; height: number } | null = null;
    if (!ehExemplo && brutos.length >= 3) {
      const amostras: HTMLCanvasElement[] = [];
      const qtd = Math.min(5, brutos.length);
      for (let i = 0; i < qtd; i++) {
        const idx = Math.min(
          brutos.length - 1,
          Math.round((i * (brutos.length - 1)) / Math.max(1, qtd - 1)),
        );
        amostras.push(brutos[idx].canvas);
      }
      mascaraRepetida = detectarMascaraMarcaDaguaRepetida(amostras);
    }

    const paginas: PaginaCatalogo[] = [];
    for (const item of brutos) {
      const analise = ehExemplo
        ? { notaNitidez: 94, estaBorrada: false, temTextoVermelhoBorrado: false, proporcaoConteudo: 0.2 }
        : analisarNitidezCanvas(item.canvas);
      const analiseMd = ehExemplo
        ? { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: false }
        : analisarMarcaDaguaCanvas(item.canvas);

      const temMarcaDagua = !ehExemplo && (analiseMd.temMarcaDagua || Boolean(mascaraRepetida));

      let canvasMini = item.canvas;
      let marcaDaguaLimpaMini = false;
      if (temMarcaDagua && removerMd) {
        const resLimpo = removerMarcaDaguaCanvas(item.canvas, {
          intensidade: 'automatico',
          mascaraRepetida,
        });
        if (resLimpo.alterou) {
          canvasMini = resLimpo.canvas;
          marcaDaguaLimpaMini = true;
        }
      }

      // Páginas escaneadas/imagem (pouco texto digital) ou com texto vermelho borrado recebem sinalização de borramento
      const ehProvavelImagem = item.textoExtraido.length < 35;
      const estaBorrada =
        !ehExemplo &&
        (analise.temTextoVermelhoBorrado ||
          (ehProvavelImagem && analise.notaNitidez < 62) ||
          analise.notaNitidez < 44);

      const miniaturaUrl =
        analise.temTextoVermelhoBorrado || estaBorrada || marcaDaguaLimpaMini
          ? canvasMini.toDataURL('image/png')
          : canvasMini.toDataURL('image/jpeg', 0.88);

      paginas.push({
        id: `${catalogoId}::${item.numeroPagina}`,
        catalogoId,
        numeroPagina: item.numeroPagina,
        miniaturaUrl,
        largura: item.largura,
        altura: item.altura,
        textoExtraido: item.textoExtraido,
        notaNitidez: analise.notaNitidez,
        estaBorrada,
        temVermelhoBorrado: analise.temTextoVermelhoBorrado,
        nitidezCorrigida: false,
        temMarcaDagua,
        marcaDaguaRemovida: false,
      });
    }

    return {
      id: catalogoId,
      nomeArquivo,
      nomeExibicao: formatarNomeAmigavel(nomeArquivo),
      totalPaginas,
      bytes,
      paginas,
      ehExemplo,
    };
  } finally {
    await task.destroy();
  }
}

export async function renderizarPaginaParaLeituraIa(
  bytes: Uint8Array,
  numeroPagina: number,
  larguraAlvo = 820,
): Promise<string> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const { canvas } = await renderizarPaginaParaCanvas(
      pdfDoc,
      clamp(numeroPagina, 1, pdfDoc.numPages),
      larguraAlvo,
    );
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    await task.destroy();
  }
}

export async function renderizarPreviewsPdfGerado(
  bytes: Uint8Array,
  maxPaginas = 4,
  paginasSumario = 1,
): Promise<Array<{ titulo: string; imagemUrl: string }>> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const total = Math.min(pdfDoc.numPages, maxPaginas);
    const result: Array<{ titulo: string; imagemUrl: string }> = [];

    for (let p = 1; p <= total; p++) {
      const { canvas } = await renderizarPaginaParaCanvas(pdfDoc, p, 640);
      let titulo = `Página ${p}`;
      if (p === 1) {
        titulo = 'Capa (pág. 1)';
      } else if (p <= 1 + paginasSumario) {
        titulo =
          paginasSumario > 1
            ? `Sumário ${p - 1} (pág. ${p})`
            : `Sumário (pág. ${p})`;
      } else {
        titulo = `Perfil (pág. ${p})`;
      }
      result.push({ titulo, imagemUrl: canvas.toDataURL('image/png') });
    }
    return result;
  } finally {
    await task.destroy();
  }
}

/**
 * Gera um PDF de MODELO de exemplo (capa profissional + página interna com cabeçalho)
 * para quem quiser testar o sistema antes de enviar o próprio arquivo.
 */
export async function gerarModeloExemploPdf(): Promise<{
  bytes: Uint8Array;
  nomeArquivo: string;
}> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const w = 595.28;
  const h = 841.89;

  // Página 1 — CAPA
  const capa = doc.addPage([w, h]);
  capa.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(0.08, 0.14, 0.26) });
  capa.drawRectangle({ x: 0, y: 0, width: 28, height: h, color: rgb(0.15, 0.45, 0.85) });
  capa.drawRectangle({ x: 64, y: 540, width: 88, height: 5, color: rgb(0.38, 0.72, 0.98) });

  // Desenho técnico decorativo discreto na capa
  capa.drawRectangle({
    x: 340,
    y: 120,
    width: 195,
    height: 195,
    borderColor: rgb(0.24, 0.36, 0.56),
    borderWidth: 1.5,
  });
  capa.drawRectangle({
    x: 372,
    y: 152,
    width: 131,
    height: 131,
    borderColor: rgb(0.32, 0.52, 0.78),
    borderWidth: 1.2,
  });
  capa.drawLine({
    start: { x: 340, y: 217 },
    end: { x: 535, y: 217 },
    color: rgb(0.24, 0.36, 0.56),
    thickness: 1,
  });
  capa.drawLine({
    start: { x: 437, y: 120 },
    end: { x: 437, y: 315 },
    color: rgb(0.24, 0.36, 0.56),
    thickness: 1,
  });

  capa.drawText('ALUMÍNIO HORIZONTE', {
    x: 64,
    y: 742,
    size: 13,
    font: fontBold,
    color: rgb(0.68, 0.84, 0.99),
  });
  capa.drawText('SOLUÇÕES EM PERFIS E ESQUADRIAS', {
    x: 64,
    y: 724,
    size: 8.5,
    font: fontReg,
    color: rgb(0.62, 0.7, 0.82),
  });

  capa.drawText('CATÁLOGO', {
    x: 64,
    y: 472,
    size: 46,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  capa.drawText('GERAL DE PERFIS', {
    x: 64,
    y: 420,
    size: 42,
    font: fontBold,
    color: rgb(0.68, 0.84, 0.99),
  });

  capa.drawText('Edição Unificada • Especificações Técnicas e Referências', {
    x: 64,
    y: 372,
    size: 14,
    font: fontReg,
    color: rgb(0.84, 0.89, 0.96),
  });

  capa.drawText('www.aluminiohorizonte.com.br  •  Atendimento Técnico Comercial', {
    x: 64,
    y: 66,
    size: 10,
    font: fontReg,
    color: rgb(0.65, 0.74, 0.86),
  });

  // Página 2 — PÁGINA INTERNA COM CABEÇALHO DO MODELO
  const interna = doc.addPage([w, h]);
  const headerH = 74;
  interna.drawRectangle({
    x: 0,
    y: h - headerH,
    width: w,
    height: headerH,
    color: rgb(0.08, 0.14, 0.26),
  });
  interna.drawRectangle({
    x: 0,
    y: h - headerH,
    width: w,
    height: 3.5,
    color: rgb(0.15, 0.45, 0.85),
  });
  // Marca geométrica simples à esquerda
  interna.drawRectangle({
    x: 36,
    y: h - 49,
    width: 24,
    height: 24,
    borderColor: rgb(0.68, 0.84, 0.99),
    borderWidth: 2,
  });
  interna.drawRectangle({
    x: 42,
    y: h - 43,
    width: 12,
    height: 12,
    color: rgb(0.15, 0.45, 0.85),
  });
  interna.drawText('ALUMÍNIO HORIZONTE', {
    x: 72,
    y: h - 35,
    size: 13.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  interna.drawText('CATÁLOGO GERAL DE PERFIS', {
    x: 72,
    y: h - 50,
    size: 8.5,
    font: fontReg,
    color: rgb(0.76, 0.85, 0.96),
  });
  interna.drawText('EDIÇÃO UNIFICADA', {
    x: w - 134,
    y: h - 41,
    size: 8.5,
    font: fontBold,
    color: rgb(0.76, 0.85, 0.96),
  });

  // Corpo demonstrativo em branco da página modelo
  interna.drawText('Área reservada para o conteúdo das páginas dos catálogos importados.', {
    x: 118,
    y: h / 2,
    size: 11,
    font: fontReg,
    color: rgb(0.55, 0.6, 0.68),
  });

  const bytes = await doc.save();
  return { bytes, nomeArquivo: 'Modelo_Aluminio_Horizonte.pdf' };
}

/**
 * Gera um segundo PDF de MODELO de exemplo (visual novo em verde-grafite com
 * cabeçalho mais alto) para testar a troca de modelo (Passo 1.1) e o recálculo
 * automático da área de conteúdo das páginas.
 */
export async function gerarModeloAlternativoExemploPdf(): Promise<{
  bytes: Uint8Array;
  nomeArquivo: string;
}> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const w = 595.28;
  const h = 841.89;

  // Página 1 — NOVA CAPA (verde escuro e grafite)
  const capa = doc.addPage([w, h]);
  capa.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(0.07, 0.21, 0.19) });
  capa.drawRectangle({ x: 0, y: h - 18, width: w, height: 18, color: rgb(0.16, 0.62, 0.48) });
  capa.drawRectangle({ x: 0, y: 0, width: w, height: 112, color: rgb(0.05, 0.15, 0.14) });

  capa.drawRectangle({
    x: 64,
    y: 590,
    width: 110,
    height: 6,
    color: rgb(0.32, 0.82, 0.65),
  });

  capa.drawText('ALUMÍNIO HORIZONTE • NOVA IDENTIDADE', {
    x: 64,
    y: 742,
    size: 12,
    font: fontBold,
    color: rgb(0.55, 0.92, 0.78),
  });

  capa.drawText('CATÁLOGO', {
    x: 64,
    y: 515,
    size: 48,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  capa.drawText('TÉCNICO 2027', {
    x: 64,
    y: 460,
    size: 44,
    font: fontBold,
    color: rgb(0.45, 0.88, 0.72),
  });
  capa.drawText('Nova Edição Unificada • Perfis e Especificações Atualizadas', {
    x: 64,
    y: 412,
    size: 13.5,
    font: fontReg,
    color: rgb(0.84, 0.94, 0.9),
  });

  capa.drawText('contato@aluminiohorizonte.com.br  •  (11) 4000-1234', {
    x: 64,
    y: 52,
    size: 10.5,
    font: fontReg,
    color: rgb(0.72, 0.86, 0.81),
  });

  // Página 2 — NOVO CABEÇALHO MAIS ALTO (124 pt ~ 14.7% da página, para demonstrar recálculo)
  const interna = doc.addPage([w, h]);
  const headerH = 124;
  interna.drawRectangle({
    x: 0,
    y: h - headerH,
    width: w,
    height: headerH,
    color: rgb(0.07, 0.21, 0.19),
  });
  interna.drawRectangle({
    x: 0,
    y: h - headerH,
    width: w,
    height: 5,
    color: rgb(0.22, 0.72, 0.56),
  });

  // Emblema geométrico maior
  interna.drawRectangle({
    x: 38,
    y: h - 78,
    width: 38,
    height: 38,
    borderColor: rgb(0.45, 0.88, 0.72),
    borderWidth: 2.5,
  });
  interna.drawRectangle({
    x: 47,
    y: h - 69,
    width: 20,
    height: 20,
    color: rgb(0.22, 0.72, 0.56),
  });

  interna.drawText('ALUMÍNIO HORIZONTE', {
    x: 90,
    y: h - 54,
    size: 17,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  interna.drawText('CATÁLOGO TÉCNICO UNIFICADO • EDIÇÃO 2027', {
    x: 90,
    y: h - 73,
    size: 9.5,
    font: fontReg,
    color: rgb(0.74, 0.92, 0.85),
  });
  interna.drawText('Qualidade Certificada NBR • Atendimento Nacional', {
    x: 90,
    y: h - 94,
    size: 8.5,
    font: fontReg,
    color: rgb(0.58, 0.78, 0.72),
  });

  interna.drawText('Área reservada para o conteúdo das páginas dos catálogos.', {
    x: 136,
    y: h / 2,
    size: 11,
    font: fontReg,
    color: rgb(0.55, 0.6, 0.68),
  });

  const bytes = await doc.save();
  return { bytes, nomeArquivo: 'Modelo_Horizonte_2027_Novo.pdf' };
}

interface PerfilExemploDef {
  codigo: string;
  nome: string;
  peso: string;
  larguraMm: string;
  alturaMm: string;
  espessura: string;
  aplicacao: string;
  tipoDesenho: 'u' | 'tubo' | 'marco' | 'trilho';
  semCodigo?: boolean;
}

async function criarCatalogoExemplo(
  tituloCatalogo: string,
  corTopo: [number, number, number],
  perfis: PerfilExemploDef[],
): Promise<{ bytes: Uint8Array; nomeArquivo: string }> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const w = 595.28;
  const h = 841.89;

  for (let i = 0; i < perfis.length; i++) {
    const p = perfis[i];
    const page = doc.addPage([w, h]);

    // Cabeçalho antigo do fornecedor (será coberto automaticamente pelo cabeçalho do modelo!)
    page.drawRectangle({
      x: 0,
      y: h - 62,
      width: w,
      height: 62,
      color: rgb(corTopo[0], corTopo[1], corTopo[2]),
    });
    page.drawText(`FORNECEDOR ANTIGO • ${tituloCatalogo.toUpperCase()}`, {
      x: 36,
      y: h - 38,
      size: 11,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`Pág. original ${i + 1}`, {
      x: w - 110,
      y: h - 38,
      size: 9,
      font: fontReg,
      color: rgb(0.92, 0.92, 0.92),
    });

    if (p.semCodigo) {
      // Página institucional proposital sem código de perfil (para demonstrar destaque manual no Passo 4)
      page.drawText('NOTAS GERAIS DE ARMAZENAMENTO E ACABAMENTO', {
        x: 56,
        y: h - 180,
        size: 18,
        font: fontBold,
        color: rgb(0.14, 0.18, 0.24),
      });
      page.drawText(
        'Armazene as barras em local coberto, seco e ventilado, afastadas do solo.',
        { x: 56, y: h - 224, size: 12, font: fontReg, color: rgb(0.3, 0.35, 0.42) },
      );
      page.drawText(
        'Evite contato direto com argamassa, cimento ou produtos químicos abrasivos.',
        { x: 56, y: h - 248, size: 12, font: fontReg, color: rgb(0.3, 0.35, 0.42) },
      );
      page.drawRectangle({
        x: 56,
        y: h - 420,
        width: w - 112,
        height: 130,
        color: rgb(0.96, 0.97, 0.98),
        borderColor: rgb(0.84, 0.87, 0.91),
        borderWidth: 1,
      });
      page.drawText('Página informativa (sem código de perfil específico).', {
        x: 145,
        y: h - 360,
        size: 12,
        font: fontBold,
        color: rgb(0.35, 0.4, 0.48),
      });
      continue;
    }

    // Título do perfil
    page.drawText('FICHA TÉCNICA DE PERFIL', {
      x: 48,
      y: h - 134,
      size: 9.5,
      font: fontBold,
      color: rgb(0.35, 0.42, 0.52),
    });
    page.drawText(`${p.codigo} — ${p.nome}`, {
      x: 48,
      y: h - 166,
      size: 24,
      font: fontBold,
      color: rgb(0.08, 0.12, 0.19),
    });
    page.drawLine({
      start: { x: 48, y: h - 182 },
      end: { x: w - 48, y: h - 182 },
      color: rgb(0.84, 0.87, 0.91),
      thickness: 1,
    });

    // Caixa do desenho técnico da seção transversal
    const boxX = 48;
    const boxY = h - 490;
    const boxW = w - 96;
    const boxH = 280;
    page.drawRectangle({
      x: boxX,
      y: boxY,
      width: boxW,
      height: boxH,
      color: rgb(0.97, 0.98, 0.99),
      borderColor: rgb(0.82, 0.86, 0.91),
      borderWidth: 1,
    });

    const cx = boxX + boxW / 2;
    const cy = boxY + boxH / 2;
    const metalColor = rgb(0.16, 0.24, 0.36);

    if (p.tipoDesenho === 'u') {
      page.drawRectangle({ x: cx - 80, y: cy - 60, width: 160, height: 18, color: metalColor });
      page.drawRectangle({ x: cx - 80, y: cy - 60, width: 18, height: 120, color: metalColor });
      page.drawRectangle({ x: cx + 62, y: cy - 60, width: 18, height: 120, color: metalColor });
    } else if (p.tipoDesenho === 'tubo') {
      page.drawRectangle({
        x: cx - 95,
        y: cy - 55,
        width: 190,
        height: 110,
        borderColor: metalColor,
        borderWidth: 14,
      });
      page.drawLine({
        start: { x: cx, y: cy - 55 },
        end: { x: cx, y: cy + 55 },
        color: metalColor,
        thickness: 8,
      });
    } else if (p.tipoDesenho === 'trilho') {
      page.drawRectangle({ x: cx - 120, y: cy - 45, width: 240, height: 16, color: metalColor });
      page.drawRectangle({ x: cx - 120, y: cy - 45, width: 14, height: 80, color: metalColor });
      page.drawRectangle({ x: cx - 32, y: cy - 45, width: 12, height: 92, color: metalColor });
      page.drawRectangle({ x: cx + 20, y: cy - 45, width: 12, height: 92, color: metalColor });
      page.drawRectangle({ x: cx + 106, y: cy - 45, width: 14, height: 80, color: metalColor });
    } else {
      page.drawRectangle({ x: cx - 85, y: cy - 60, width: 170, height: 120, borderColor: metalColor, borderWidth: 12 });
      page.drawRectangle({ x: cx - 35, y: cy - 25, width: 70, height: 50, color: rgb(0.97, 0.98, 0.99), borderColor: metalColor, borderWidth: 6 });
      page.drawRectangle({ x: cx + 78, y: cy - 60, width: 32, height: 16, color: metalColor });
    }

    page.drawText(`Largura: ${p.larguraMm}   •   Altura: ${p.alturaMm}`, {
      x: boxX + 20,
      y: boxY + 18,
      size: 10,
      font: fontReg,
      color: rgb(0.35, 0.42, 0.52),
    });

    // Tabela de especificações
    const linhas: Array<[string, string]> = [
      ['Código do Perfil', p.codigo],
      ['Descrição', p.nome],
      ['Dimensões nominais', `${p.larguraMm} × ${p.alturaMm}`],
      ['Espessura de parede', p.espessura],
      ['Peso linear aproximado', p.peso],
      ['Aplicação principal', p.aplicacao],
      ['Liga / Têmpera', '6060-T5 • Comprimento padrão 6,00 m'],
    ];

    let yRow = h - 540;
    for (let r = 0; r < linhas.length; r++) {
      const [label, val] = linhas[r];
      if (r % 2 === 0) {
        page.drawRectangle({
          x: 48,
          y: yRow - 8,
          width: w - 96,
          height: 28,
          color: rgb(0.96, 0.97, 0.985),
        });
      }
      page.drawText(label, {
        x: 62,
        y: yRow,
        size: 10.5,
        font: fontBold,
        color: rgb(0.28, 0.34, 0.42),
      });
      page.drawText(val, {
        x: 260,
        y: yRow,
        size: 10.5,
        font: fontReg,
        color: rgb(0.1, 0.14, 0.2),
      });
      yRow -= 28;
    }

    page.drawText(`${tituloCatalogo}  •  Escala 1:1 ilustrativa`, {
      x: 48,
      y: 42,
      size: 8.5,
      font: fontReg,
      color: rgb(0.52, 0.57, 0.64),
    });
  }

  const nomeArquivo = `${tituloCatalogo.replace(/\s+/g, '_')}.pdf`;
  return { bytes: await doc.save(), nomeArquivo };
}

/**
 * Gera 2 catálogos de exemplo com perfis realistas (incluindo 1 perfil fora de ordem
 * e 1 duplicado entre catálogos para demonstrar os avisos inteligentes no Passo 4).
 */
export async function gerarCatalogosExemploPdfs(): Promise<
  Array<{ bytes: Uint8Array; nomeArquivo: string }>
> {
  const suprema = await criarCatalogoExemplo('Linha Suprema', [0.22, 0.28, 0.34], [
    {
      codigo: 'SU-045',
      nome: 'Marco Lateral 2 Folhas',
      peso: '0,684 kg/m',
      larguraMm: '52,0 mm',
      alturaMm: '28,5 mm',
      espessura: '1,4 mm',
      aplicacao: 'Janelas e portas de correr linha 25',
      tipoDesenho: 'marco',
    },
    {
      codigo: 'SU-012',
      nome: 'Trilho Inferior Duplo',
      peso: '0,812 kg/m',
      larguraMm: '66,0 mm',
      alturaMm: '34,0 mm',
      espessura: '1,6 mm',
      aplicacao: 'Base para esquadrias de correr',
      tipoDesenho: 'trilho',
    },
    {
      codigo: 'SU-039',
      nome: 'Travessa Intermediária',
      peso: '0,528 kg/m',
      larguraMm: '42,0 mm',
      alturaMm: '25,0 mm',
      espessura: '1,3 mm',
      aplicacao: 'Reforço de folhas com vidro temperado',
      tipoDesenho: 'tubo',
    },
  ]);

  const gold = await criarCatalogoExemplo('Linha Gold', [0.42, 0.32, 0.16], [
    {
      codigo: 'GL-108',
      nome: 'Perfil U de Arremate',
      peso: '0,415 kg/m',
      larguraMm: '32,0 mm',
      alturaMm: '30,0 mm',
      espessura: '1,5 mm',
      aplicacao: 'Acabamento de vidro laminado 8 a 10 mm',
      tipoDesenho: 'u',
    },
    {
      codigo: 'SU-039',
      nome: 'Travessa Intermediária',
      peso: '0,528 kg/m',
      larguraMm: '42,0 mm',
      alturaMm: '25,0 mm',
      espessura: '1,3 mm',
      aplicacao: 'Perfil compartilhado entre linhas',
      tipoDesenho: 'tubo',
    },
    {
      codigo: '',
      nome: '',
      peso: '',
      larguraMm: '',
      alturaMm: '',
      espessura: '',
      aplicacao: '',
      tipoDesenho: 'u',
      semCodigo: true,
    },
  ]);

  return [suprema, gold];
}

/**
 * Conta rapidamente quantas páginas um PDF tem sem renderizar miniaturas.
 * Ideal para detectar catálogos grandes (ex.: 400 páginas) sem travar o navegador.
 */
export async function contarPaginasPdf(bytes: Uint8Array): Promise<number> {
  try {
    const doc = await PDFDocument.load(new Uint8Array(bytes), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return doc.getPageCount();
  } catch {
    const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
    try {
      const pdfDoc = await task.promise;
      return pdfDoc.numPages;
    } finally {
      await task.destroy();
    }
  }
}

/**
 * Interpreta intervalos de páginas escritos em linguagem natural:
 * ex.: "12, 15, 20-35", "5 a 10", "3; 7 9-11". Retorna números únicos (1-based) ordenados.
 */
export function interpretarIntervaloPaginasPdf(texto: string, maxPagina: number): number[] {
  const resultado: number[] = [];
  const vistos = new Set<number>();
  const limpo = texto
    .toLowerCase()
    .replace(/\bat[eé]\b/g, '-')
    .replace(/\ba\b/g, '-')
    .replace(/[;|\n]+/g, ',');

  const partes = limpo.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean);
  for (let i = 0; i < partes.length; i++) {
    const parte = partes[i];
    if (parte.includes('-')) {
      const [iniStr, fimStr] = parte.split('-');
      const ini = parseInt(iniStr, 10);
      const fim = parseInt(fimStr, 10);
      if (Number.isFinite(ini) && Number.isFinite(fim)) {
        const inicioSeguro = Math.max(1, Math.min(maxPagina, ini));
        const fimSeguro = Math.max(1, Math.min(maxPagina, fim));
        const passo = inicioSeguro <= fimSeguro ? 1 : -1;
        for (
          let p = inicioSeguro;
          passo > 0 ? p <= fimSeguro : p >= fimSeguro;
          p += passo
        ) {
          if (!vistos.has(p)) {
            vistos.add(p);
            resultado.push(p);
          }
        }
      }
      continue;
    }
    const num = parseInt(parte, 10);
    if (Number.isFinite(num) && num >= 1 && num <= maxPagina && !vistos.has(num)) {
      vistos.add(num);
      resultado.push(num);
    }
  }
  return resultado;
}

/**
 * Extrai somente as páginas solicitadas (1-based) de um PDF grande, gerando um novo PDF leve.
 */
export async function extrairPaginasPdf(
  bytes: Uint8Array,
  numerosPaginas: number[],
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(new Uint8Array(bytes), {
    ignoreEncryption: true,
  });
  const total = srcDoc.getPageCount();
  const indices = numerosPaginas
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= total)
    .map((n) => n - 1);

  if (indices.length === 0) {
    throw new Error('Nenhuma página válida foi informada para importar.');
  }

  const out = await PDFDocument.create();
  const copiadas = await out.copyPages(srcDoc, indices);
  for (const pag of copiadas) {
    out.addPage(pag);
  }
  return out.save();
}

/**
 * Anexa um ou mais PDFs ao final de um PDF base, preservando a numeração das páginas antigas.
 */
export async function anexarPdfsBytes(
  baseBytes: Uint8Array,
  extrasBytes: Uint8Array[],
): Promise<{ bytes: Uint8Array; paginaInicialAnexada: number; totalPaginas: number }> {
  const baseDoc = await PDFDocument.load(new Uint8Array(baseBytes), {
    ignoreEncryption: true,
  });
  const paginaInicialAnexada = baseDoc.getPageCount() + 1;

  for (const extra of extrasBytes) {
    const extraDoc = await PDFDocument.load(new Uint8Array(extra), {
      ignoreEncryption: true,
    });
    const count = extraDoc.getPageCount();
    if (count === 0) continue;
    const indices = Array.from({ length: count }, (_, i) => i);
    const copiadas = await baseDoc.copyPages(extraDoc, indices);
    for (const pag of copiadas) {
      baseDoc.addPage(pag);
    }
  }

  const totalPaginas = baseDoc.getPageCount();
  const bytes = await baseDoc.save();
  return { bytes, paginaInicialAnexada, totalPaginas };
}

/**
 * Renderiza uma única página do PDF em HTMLCanvasElement na largura desejada (para editor/3D/composição).
 */
export async function renderizarPaginaEmCanvas(
  bytes: Uint8Array,
  numeroPagina: number,
  larguraAlvo = 1400,
): Promise<HTMLCanvasElement> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  try {
    const pdfDoc = await task.promise;
    const pagSegura = clamp(numeroPagina, 1, pdfDoc.numPages);
    const { canvas } = await renderizarPaginaParaCanvas(pdfDoc, pagSegura, larguraAlvo);
    return canvas;
  } finally {
    await task.destroy();
  }
}

/**
 * Gera os metadados + miniaturas apenas para um intervalo de páginas recém-anexadas
 * a um catálogo já existente, preservando os IDs das páginas antigas.
 */
export async function carregarPaginasIntervaloDoCatalogo(
  bytes: Uint8Array,
  catalogoId: string,
  paginaInicial: number,
  paginaFinal: number,
  opcoes?: { removerMarcaDagua?: boolean },
): Promise<PaginaCatalogo[]> {
  const task = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  const removerMd = opcoes?.removerMarcaDagua !== false;
  try {
    const pdfDoc = await task.promise;
    const ini = clamp(paginaInicial, 1, pdfDoc.numPages);
    const fim = clamp(paginaFinal, ini, pdfDoc.numPages);
    const paginas: PaginaCatalogo[] = [];

    for (let p = ini; p <= fim; p++) {
      const rendered = await renderizarPaginaParaCanvas(pdfDoc, p, 480);
      const page = await pdfDoc.getPage(p);
      const partesTexto: string[] = [];
      try {
        const textContent = await page.getTextContent();
        for (const rawItem of textContent.items) {
          if ('str' in rawItem && typeof rawItem.str === 'string') {
            const s = rawItem.str.trim();
            if (s) partesTexto.push(s);
          }
        }
      } catch {
        // noop
      } finally {
        try {
          page.cleanup();
        } catch {
          // noop
        }
      }

      const analise = analisarNitidezCanvas(rendered.canvas);
      const analiseMd = analisarMarcaDaguaCanvas(rendered.canvas);
      let canvasMini = rendered.canvas;
      let mdLimpa = false;
      if (analiseMd.temMarcaDagua && removerMd) {
        const resLimpo = removerMarcaDaguaCanvas(rendered.canvas, { intensidade: 'automatico' });
        if (resLimpo.alterou) {
          canvasMini = resLimpo.canvas;
          mdLimpa = true;
        }
      }
      const textoExtraido = partesTexto.join(' ').slice(0, 5000);
      const estaBorrada =
        analise.temTextoVermelhoBorrado ||
        (textoExtraido.length < 35 && analise.notaNitidez < 62) ||
        analise.notaNitidez < 44;

      paginas.push({
        id: `${catalogoId}::${p}`,
        catalogoId,
        numeroPagina: p,
        miniaturaUrl:
          analise.temTextoVermelhoBorrado || estaBorrada || mdLimpa
            ? canvasMini.toDataURL('image/png')
            : canvasMini.toDataURL('image/jpeg', 0.88),
        largura: rendered.larguraBase,
        altura: rendered.alturaBase,
        textoExtraido,
        notaNitidez: analise.notaNitidez,
        estaBorrada,
        temVermelhoBorrado: analise.temTextoVermelhoBorrado,
        nitidezCorrigida: false,
        temMarcaDagua: analiseMd.temMarcaDagua,
        marcaDaguaRemovida: false,
      });
    }

    return paginas;
  } finally {
    await task.destroy();
  }
}

/**
 * Converte uma imagem em Data URL (ex.: print colado ou capturado da tela) em PDF A4 de 1 página.
 */
export async function imagemDataUrlParaPdfBytes(
  dataUrl: string,
  opcoes?: { corrigirAutomatico?: boolean; removerMarcaDagua?: boolean },
): Promise<Uint8Array> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Não foi possível ler o print capturado.'));
    el.src = dataUrl;
  });
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Print vazio ou inválido.');

  const maxDim = 2400;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  let canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Não foi possível preparar a imagem do print.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (opcoes?.removerMarcaDagua !== false) {
    const md = analisarMarcaDaguaCanvas(canvas);
    if (md.temMarcaDagua) {
      const limpo = removerMarcaDaguaCanvas(canvas, { intensidade: 'automatico' });
      if (limpo.alterou) canvas = limpo.canvas;
    }
  }
  if (opcoes?.corrigirAutomatico !== false) {
    const nit = analisarNitidezCanvas(canvas);
    if (nit.estaBorrada || nit.temTextoVermelhoBorrado) {
      canvas = restaurarNitidezCanvas(canvas, {
        intensidade: nit.notaNitidez < 40 ? 'forte' : 'automatico',
        larguraMinima: 1500,
        larguraMaxima: 2400,
        focarTextoVermelho: nit.temTextoVermelhoBorrado,
      });
    }
  }

  const pngBytes = await canvasParaPngBytes(canvas);
  const doc = await PDFDocument.create();
  const imgEmbed = await doc.embedPng(pngBytes);
  const pageW = 595.28;
  const pageH = 841.89;
  const page = doc.addPage([pageW, pageH]);
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  const margem = 12;
  const escala = Math.min((pageW - margem * 2) / imgEmbed.width, (pageH - margem * 2) / imgEmbed.height);
  const drawW = imgEmbed.width * escala;
  const drawH = imgEmbed.height * escala;
  page.drawImage(imgEmbed, {
    x: (pageW - drawW) / 2,
    y: (pageH - drawH) / 2,
    width: drawW,
    height: drawH,
  });
  return doc.save();
}

