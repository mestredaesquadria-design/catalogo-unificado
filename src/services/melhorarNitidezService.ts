import type {
  BlocoTextoCabecalhoCorrigido,
  ModoCorrecaoNitidez,
} from '../types/catalogo';

export interface AnaliseNitidezImagem {
  /** Nota de 0 (muito borrada) a 100 (muito nítida) */
  notaNitidez: number;
  /** True quando a imagem/página apresenta falta de nitidez ou compressão visível */
  estaBorrada: boolean;
  /** True quando há letras/elementos vermelhos com halo/borramento típico de JPEG */
  temTextoVermelhoBorrado: boolean;
  /** Quantidade relativa de pixels de conteúdo analisados */
  proporcaoConteudo: number;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rgbParaHex(r: number, g: number, b: number): string {
  const h = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

export async function carregarImagemDeUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir esta imagem para correção.'));
    img.src = url;
  });
}

export async function canvasParaPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) {
    throw new Error('Falha ao gerar imagem nítida em PNG.');
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export function dataUrlParaBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Mede a nitidez de um canvas (variância do Laplaciano + detecção de borramento em letras vermelhas).
 * Trabalha em amostra reduzida (até 900px) para ser instantânea mesmo em PDFs grandes.
 */
export function analisarNitidezCanvas(source: HTMLCanvasElement): AnaliseNitidezImagem {
  const sw = source.width;
  const sh = source.height;
  if (sw < 16 || sh < 16) {
    return {
      notaNitidez: 100,
      estaBorrada: false,
      temTextoVermelhoBorrado: false,
      proporcaoConteudo: 0,
    };
  }

  const maxSide = 900;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(16, Math.round(sw * scale));
  const h = Math.max(16, Math.round(sh * scale));

  let data: Uint8ClampedArray;
  if (scale < 0.98) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tctx) {
      return {
        notaNitidez: 80,
        estaBorrada: false,
        temTextoVermelhoBorrado: false,
        proporcaoConteudo: 0,
      };
    }
    tctx.drawImage(source, 0, 0, w, h);
    data = tctx.getImageData(0, 0, w, h).data;
  } else {
    const sctx = source.getContext('2d', { willReadFrequently: true });
    if (!sctx) {
      return {
        notaNitidez: 80,
        estaBorrada: false,
        temTextoVermelhoBorrado: false,
        proporcaoConteudo: 0,
      };
    }
    data = sctx.getImageData(0, 0, w, h).data;
  }

  const totalPx = w * h;
  const lum = new Float32Array(totalPx);
  const redExc = new Float32Array(totalPx);

  for (let i = 0; i < totalPx; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    redExc[i] = r - Math.max(g, b);
  }

  let edgePixels = 0;
  let strongEdgePixels = 0;
  let lapSumSq = 0;
  let redCorePx = 0;
  let redHaloPx = 0;
  let redGradSum = 0;

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const c = lum[idx];
      const gx = Math.abs(lum[idx + 1] - lum[idx - 1]);
      const gy = Math.abs(lum[idx + w] - lum[idx - w]);
      const grad = gx + gy;

      if (grad > 14) {
        edgePixels++;
        const lap =
          lum[idx - 1] +
          lum[idx + 1] +
          lum[idx - w] +
          lum[idx + w] -
          4 * c;
        lapSumSq += lap * lap;
        if (Math.abs(lap) > 48) {
          strongEdgePixels++;
        }
      }

      // Detecta pixels vermelhos fortes e halos rosados/avermelhados típicos de borramento JPEG
      const re = redExc[idx];
      if (re > 58) {
        redCorePx++;
        const rGrad =
          Math.abs(redExc[idx + 1] - redExc[idx - 1]) +
          Math.abs(redExc[idx + w] - redExc[idx - w]);
        redGradSum += rGrad;
      } else if (re > 16 && re <= 58 && c > 135) {
        // Verifica se está encostado em área avermelhada (halo de compressão/borramento)
        if (
          redExc[idx - 1] > 42 ||
          redExc[idx + 1] > 42 ||
          redExc[idx - w] > 42 ||
          redExc[idx + w] > 42
        ) {
          redHaloPx++;
        }
      }
    }
  }

  const proporcaoConteudo = edgePixels / Math.max(1, totalPx);
  if (edgePixels < 40) {
    return {
      notaNitidez: 85,
      estaBorrada: false,
      temTextoVermelhoBorrado: false,
      proporcaoConteudo,
    };
  }

  const lapRms = Math.sqrt(lapSumSq / edgePixels);
  const strongRatio = strongEdgePixels / edgePixels;

  // Nota combinada (0..100): textos vetoriais nítidos ficam em 72–98; imagens borradas/JPEG ficam em 15–58
  const notaBase = clamp(lapRms * 0.72 + strongRatio * 52, 0, 100);
  const baixaResolucao = Math.max(sw, sh) < 760;
  const penalidadeRes = baixaResolucao ? 16 : 0;
  const notaNitidez = Math.round(clamp(notaBase - penalidadeRes, 0, 100));

  // Letras vermelhas borradas têm muitos pixels de halo rosado em relação ao núcleo vermelho ou gradiente suave
  const temVermelhoSignificativo = redCorePx >= Math.max(18, totalPx * 0.00025);
  const razaoHalo = redCorePx > 0 ? redHaloPx / redCorePx : 0;
  const mediaGradVermelho = redCorePx > 0 ? redGradSum / redCorePx : 100;
  const temTextoVermelhoBorrado =
    temVermelhoSignificativo && (razaoHalo > 0.22 || mediaGradVermelho < 44);

  const estaBorrada = notaNitidez < 62 || temTextoVermelhoBorrado || baixaResolucao;

  return {
    notaNitidez,
    estaBorrada,
    temTextoVermelhoBorrado,
    proporcaoConteudo,
  };
}

/**
 * Desfoque Gaussiano separável rápido (raio 1 ou 2) em buffer Float32 de canal único ou RGB.
 */
function blurSeparavelRgb(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  radius: 1 | 2,
): Float32Array {
  const len = w * h * 3;
  const tmp = new Float32Array(len);
  const dst = new Float32Array(len);

  if (radius === 1) {
    // Kernel [1, 2, 1] / 4
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < w - 1 ? x + 1 : w - 1;
        const i0 = (row + xm) * 4;
        const i1 = (row + x) * 4;
        const i2 = (row + xp) * 4;
        const o = (row + x) * 3;
        tmp[o] = (src[i0] + src[i1] * 2 + src[i2]) * 0.25;
        tmp[o + 1] = (src[i0 + 1] + src[i1 + 1] * 2 + src[i2 + 1]) * 0.25;
        tmp[o + 2] = (src[i0 + 2] + src[i1 + 2] * 2 + src[i2 + 2]) * 0.25;
      }
    }
    for (let y = 0; y < h; y++) {
      const ym = (y > 0 ? y - 1 : 0) * w;
      const y0 = y * w;
      const yp = (y < h - 1 ? y + 1 : h - 1) * w;
      for (let x = 0; x < w; x++) {
        const i0 = (ym + x) * 3;
        const i1 = (y0 + x) * 3;
        const i2 = (yp + x) * 3;
        dst[i1] = (tmp[i0] + tmp[i1] * 2 + tmp[i2]) * 0.25;
        dst[i1 + 1] = (tmp[i0 + 1] + tmp[i1 + 1] * 2 + tmp[i2 + 1]) * 0.25;
        dst[i1 + 2] = (tmp[i0 + 2] + tmp[i1 + 2] * 2 + tmp[i2 + 2]) * 0.25;
      }
    }
  } else {
    // Kernel [1, 4, 6, 4, 1] / 16
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const x0 = x > 1 ? x - 2 : 0;
        const x1 = x > 0 ? x - 1 : 0;
        const x3 = x < w - 1 ? x + 1 : w - 1;
        const x4 = x < w - 2 ? x + 2 : w - 1;
        const p0 = (row + x0) * 4;
        const p1 = (row + x1) * 4;
        const p2 = (row + x) * 4;
        const p3 = (row + x3) * 4;
        const p4 = (row + x4) * 4;
        const o = (row + x) * 3;
        tmp[o] = (src[p0] + src[p1] * 4 + src[p2] * 6 + src[p3] * 4 + src[p4]) * 0.0625;
        tmp[o + 1] =
          (src[p0 + 1] + src[p1 + 1] * 4 + src[p2 + 1] * 6 + src[p3 + 1] * 4 + src[p4 + 1]) *
          0.0625;
        tmp[o + 2] =
          (src[p0 + 2] + src[p1 + 2] * 4 + src[p2 + 2] * 6 + src[p3 + 2] * 4 + src[p4 + 2]) *
          0.0625;
      }
    }
    for (let y = 0; y < h; y++) {
      const y0 = (y > 1 ? y - 2 : 0) * w;
      const y1 = (y > 0 ? y - 1 : 0) * w;
      const y2 = y * w;
      const y3 = (y < h - 1 ? y + 1 : h - 1) * w;
      const y4 = (y < h - 2 ? y + 2 : h - 1) * w;
      for (let x = 0; x < w; x++) {
        const p0 = (y0 + x) * 3;
        const p1 = (y1 + x) * 3;
        const p2 = (y2 + x) * 3;
        const p3 = (y3 + x) * 3;
        const p4 = (y4 + x) * 3;
        dst[p2] = (tmp[p0] + tmp[p1] * 4 + tmp[p2] * 6 + tmp[p3] * 4 + tmp[p4]) * 0.0625;
        dst[p2 + 1] =
          (tmp[p0 + 1] + tmp[p1 + 1] * 4 + tmp[p2 + 1] * 6 + tmp[p3 + 1] * 4 + tmp[p4 + 1]) *
          0.0625;
        dst[p2 + 2] =
          (tmp[p0 + 2] + tmp[p1 + 2] * 4 + tmp[p2 + 2] * 6 + tmp[p3 + 2] * 4 + tmp[p4 + 2]) *
          0.0625;
      }
    }
  }

  return dst;
}

/**
 * Aplica restauração completa de nitidez em um canvas:
 * 1. Ampliação suave em alta resolução (quando a imagem for pequena)
 * 2. Remoção de halo rosado / borramento cromático em letras vermelhas e coloridas (erro típico de JPEG 4:2:0)
 * 3. Nitidez multi-escala (Unsharp Mask duplo) com proteção contra ruído em áreas lisas
 * 4. Limpeza leve de fundo amarelado/acinzentado próximo ao branco e reforço de contraste em traços finos
 */
export function restaurarNitidezCanvas(
  source: HTMLCanvasElement,
  opcoes?: {
    intensidade?: 'automatico' | 'forte';
    larguraMinima?: number;
    larguraMaxima?: number;
    focarTextoVermelho?: boolean;
  },
): HTMLCanvasElement {
  const intensidade = opcoes?.intensidade ?? 'automatico';
  const larguraMin = opcoes?.larguraMinima ?? 1400;
  const larguraMax = opcoes?.larguraMaxima ?? 2400;
  const forte = intensidade === 'forte';

  let targetW = source.width;
  let targetH = source.height;

  if (targetW < larguraMin && targetW > 0) {
    const fator = Math.min(2.2, larguraMin / targetW);
    targetW = Math.round(targetW * fator);
    targetH = Math.round(targetH * fator);
  }
  if (Math.max(targetW, targetH) > larguraMax) {
    const fator = larguraMax / Math.max(targetW, targetH);
    targetW = Math.max(1, Math.round(targetW * fator));
    targetH = Math.max(1, Math.round(targetH * fator));
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(source, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const px = imgData.data;

  // Passo 1: Desfoques para Unsharp Mask duplo (detalhe fino + bordas de letras)
  const blurFino = blurSeparavelRgb(px, targetW, targetH, 1);
  const blurMedio = blurSeparavelRgb(px, targetW, targetH, 2);

  const ganhoFino = forte ? 1.55 : 1.05;
  const ganhoMedio = forte ? 0.72 : 0.45;
  const limiarRuido = forte ? 4.5 : 6.0;
  const ganhoVermelhoExtra = opcoes?.focarTextoVermelho || forte ? 0.65 : 0.35;

  const totalPx = targetW * targetH;

  // Detecta se o fundo predominante é branco/muito claro (para limpar névoa/halo ao redor de letras vermelhas)
  let claros = 0;
  const passo = Math.max(1, Math.floor(totalPx / 2500));
  let amostras = 0;
  for (let i = 0; i < totalPx; i += passo) {
    const p = i * 4;
    if (px[p] > 230 && px[p + 1] > 230 && px[p + 2] > 230) claros++;
    amostras++;
  }
  const fundoMuitoClaro = amostras > 0 && claros / amostras > 0.38;

  for (let i = 0; i < totalPx; i++) {
    const p = i * 4;
    const b = i * 3;
    const r0 = px[p];
    const g0 = px[p + 1];
    const b0 = px[p + 2];

    const dr1 = r0 - blurFino[b];
    const dg1 = g0 - blurFino[b + 1];
    const db1 = b0 - blurFino[b + 2];

    const dr2 = r0 - blurMedio[b];
    const dg2 = g0 - blurMedio[b + 1];
    const db2 = b0 - blurMedio[b + 2];

    const maxDiff = Math.max(
      Math.abs(dr1),
      Math.abs(dg1),
      Math.abs(db1),
      Math.abs(dr2) * 0.75,
      Math.abs(dg2) * 0.75,
      Math.abs(db2) * 0.75,
    );

    let r = r0;
    let g = g0;
    let bl = b0;

    if (maxDiff > limiarRuido) {
      // Unsharp mask suave sem criar serrilhado excessivo
      const peso = Math.min(1, (maxDiff - limiarRuido) / 14);
      r = r0 + (dr1 * ganhoFino + dr2 * ganhoMedio) * peso;
      g = g0 + (dg1 * ganhoFino + dg2 * ganhoMedio) * peso;
      bl = b0 + (db1 * ganhoFino + db2 * ganhoMedio) * peso;
    }

    // Correção específica para LETRAS VERMELHAS borradas (elimina halo rosado do JPEG 4:2:0 e firma o vermelho!)
    const maxGB = Math.max(g, bl);
    const excessoVermelho = r - maxGB;
    const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
    const lumVizinho =
      0.299 * blurMedio[b] + 0.587 * blurMedio[b + 1] + 0.114 * blurMedio[b + 2];

    if (excessoVermelho > 12) {
      if (fundoMuitoClaro && lum > 224 && excessoVermelho < 44 && maxGB > 192) {
        // Halo rosado fraco vazando sobre o fundo branco -> limpa para branco puro!
        const t = clamp((lum - 224) / 24, 0, 1);
        const alvo = Math.max(lum, 248);
        r = r + (alvo - r) * t;
        g = g + (alvo - g) * t;
        bl = bl + (alvo - bl) * t;
      } else if (excessoVermelho > 42) {
        // Núcleo de letra/elemento vermelho -> reforça definição, saturação e contraste das bordas
        const ehStrokeEscuro = lum <= lumVizinho + 8;
        const boost = ehStrokeEscuro ? ganhoVermelhoExtra : ganhoVermelhoExtra * 0.35;
        // Aprofunda G e B em relação a R (deixa o vermelho mais limpo e nítido, sem aspecto lavado/borrado)
        const reducaoGB = Math.min(maxGB, (excessoVermelho - 30) * 0.26 * boost);
        g -= reducaoGB;
        bl -= reducaoGB;
        if (lum < 175 && r > 95) {
          r += Math.min(28, (225 - r) * 0.18 * boost);
        }
      }
    }

    // Correção leve para traços/textos escuros borrados sobre fundo claro (deixa preto/azul-escuro mais firme)
    if (fundoMuitoClaro && lum < 95 && Math.abs(r - bl) < 40 && excessoVermelho < 25) {
      const escurecer = forte ? 0.18 : 0.1;
      r *= 1 - escurecer;
      g *= 1 - escurecer;
      bl *= 1 - escurecer;
    }

    // Limpeza suave de ruído de compressão em áreas quase brancas
    if (fundoMuitoClaro && r > 243 && g > 243 && bl > 243) {
      r = 255;
      g = 255;
      bl = 255;
    }

    px[p] = clampByte(r);
    px[p + 1] = clampByte(g);
    px[p + 2] = clampByte(bl);
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Amostra a cor média das bordas imediatamente ao redor de um bloco de texto,
 * garantindo que ao redesenhar letras borradas o fundo se misture perfeitamente.
 */
export function amostrarCorFundoAoRedor(
  canvas: HTMLCanvasElement,
  box: { x: number; y: number; largura: number; altura: number },
  corFallback = '#FFFFFF',
): string {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return corFallback;

  const w = canvas.width;
  const h = canvas.height;
  const x0 = Math.max(0, Math.floor(box.x * w) - 3);
  const y0 = Math.max(0, Math.floor(box.y * h) - 3);
  const x1 = Math.min(w - 1, Math.ceil((box.x + box.largura) * w) + 3);
  const y1 = Math.min(h - 1, Math.ceil((box.y + box.altura) * h) + 3);

  const amostras: Array<[number, number, number]> = [];
  const data = ctx.getImageData(x0, y0, Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1)).data;
  const bw = Math.max(1, x1 - x0 + 1);
  const bh = Math.max(1, y1 - y0 + 1);

  const coletar = (lx: number, ly: number) => {
    const idx = (ly * bw + lx) * 4;
    amostras.push([data[idx], data[idx + 1], data[idx + 2]]);
  };

  for (let lx = 0; lx < bw; lx += 2) {
    coletar(lx, 0);
    coletar(lx, bh - 1);
  }
  for (let ly = 1; ly < bh - 1; ly += 2) {
    coletar(0, ly);
    coletar(bw - 1, ly);
  }

  if (amostras.length < 4) return corFallback;

  // Usa a mediana por canal para ignorar qualquer pixel de letra encostado na borda
  const rs = amostras.map((a) => a[0]).sort((a, b) => a - b);
  const gs = amostras.map((a) => a[1]).sort((a, b) => a - b);
  const bs = amostras.map((a) => a[2]).sort((a, b) => a - b);
  const mid = Math.floor(amostras.length / 2);

  return rgbParaHex(rs[mid], gs[mid], bs[mid]);
}

/**
 * Desenha os blocos de texto redesenhados com nitidez perfeita sobre uma imagem de cabeçalho
 * (usado na prévia instantânea do Passo 1 e Passo 1.5; no PDF final também desenhamos em vetor real!).
 */
export async function comporPreviewCabecalhoComTextos(
  baseImagemUrl: string,
  blocos: BlocoTextoCabecalhoCorrigido[],
): Promise<string> {
  const ativos = blocos.filter((b) => b.ativo && b.texto.trim());
  if (ativos.length === 0) return baseImagemUrl;

  const img = await carregarImagemDeUrl(baseImagemUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseImagemUrl;

  ctx.drawImage(img, 0, 0, w, h);

  for (const bloco of ativos) {
    const padX = Math.max(2, w * 0.004);
    const padY = Math.max(2, h * 0.02);
    const bx = Math.max(0, bloco.x * w - padX);
    const by = Math.max(0, bloco.y * h - padY);
    const bw = Math.min(w - bx, bloco.largura * w + padX * 2);
    const bh = Math.min(h - by, bloco.altura * h + padY * 2);

    // Cobre suavemente o texto borrado com a cor exata do fundo ao redor
    ctx.save();
    ctx.fillStyle = bloco.corFundo || '#FFFFFF';
    ctx.fillRect(bx, by, bw, bh);

    // Redesenha o texto com nitidez cristalina
    const peso = bloco.negrito ? '700' : '500';
    const estilo = bloco.italico ? 'italic' : 'normal';
    const fontFamily = '"DM Sans", "Plus Jakarta Sans", Arial, Helvetica, sans-serif';

    let fontSize = Math.max(10, Math.round(bloco.altura * h * 0.84));
    ctx.font = `${estilo} ${peso} ${fontSize}px ${fontFamily}`;

    const textoLimpo = bloco.texto.trim();
    const larguraAlvo = Math.max(16, bloco.largura * w * 1.02);
    const medido = ctx.measureText(textoLimpo).width;
    if (medido > larguraAlvo && medido > 0) {
      fontSize = Math.max(8, Math.floor(fontSize * (larguraAlvo / medido)));
      ctx.font = `${estilo} ${peso} ${fontSize}px ${fontFamily}`;
    }

    ctx.fillStyle = bloco.corTexto || '#DC2626';
    ctx.textBaseline = 'middle';

    let tx = bloco.x * w;
    if (bloco.alinhamento === 'center') {
      ctx.textAlign = 'center';
      tx = bloco.x * w + (bloco.largura * w) / 2;
    } else if (bloco.alinhamento === 'right') {
      ctx.textAlign = 'right';
      tx = bloco.x * w + bloco.largura * w;
    } else {
      ctx.textAlign = 'left';
    }

    const ty = bloco.y * h + (bloco.altura * h) / 2 + fontSize * 0.04;
    ctx.fillText(textoLimpo, tx, ty);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

/**
 * Processa uma imagem (data URL) e devolve PNG sem perdas já com nitidez melhorada
 * (incluindo remoção de borramento em letras vermelhas).
 */
export async function melhorarNitidezDeDataUrl(
  imagemUrl: string,
  modo: Extract<ModoCorrecaoNitidez, 'automatico' | 'forte'> = 'automatico',
  opcoes?: {
    larguraMinima?: number;
    larguraMaxima?: number;
    focarTextoVermelho?: boolean;
  },
): Promise<{
  pngDataUrl: string;
  analiseAntes: AnaliseNitidezImagem;
  analiseDepois: AnaliseNitidezImagem;
}> {
  const img = await carregarImagemDeUrl(imagemUrl);
  const src = document.createElement('canvas');
  src.width = img.naturalWidth || img.width;
  src.height = img.naturalHeight || img.height;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (!sctx) {
    throw new Error('Não foi possível preparar a imagem.');
  }
  sctx.fillStyle = '#FFFFFF';
  sctx.fillRect(0, 0, src.width, src.height);
  sctx.drawImage(img, 0, 0);

  const analiseAntes = analisarNitidezCanvas(src);
  const restaurado = restaurarNitidezCanvas(src, {
    intensidade: modo,
    larguraMinima: opcoes?.larguraMinima ?? 1600,
    larguraMaxima: opcoes?.larguraMaxima ?? 2400,
    focarTextoVermelho: opcoes?.focarTextoVermelho ?? analiseAntes.temTextoVermelhoBorrado,
  });
  const analiseDepois = analisarNitidezCanvas(restaurado);

  return {
    pngDataUrl: restaurado.toDataURL('image/png'),
    analiseAntes,
    analiseDepois,
  };
}

export interface AnaliseMarcaDagua {
  temMarcaDagua: boolean;
  /** Proporção (0..1) da área interna ocupada por pixels típicos de marca d'água clara/pastel */
  proporcaoMarcaDagua: number;
  /** True quando o fundo predominante da página é branco/claro (seguro para limpeza automática) */
  fundoClaro: boolean;
}

/**
 * Detecta marcas d'água cinzas, semi-transparentes ou em tons pastéis suaves (textos diagonais,
 * carimbos "RASCUNHO"/"MODELO", logotipos apagados no fundo) em páginas/imagens de fundo claro,
 * ignorando bordas de anti-aliasing encostadas em textos e desenhos técnicos escuros.
 */
export function analisarMarcaDaguaCanvas(source: HTMLCanvasElement): AnaliseMarcaDagua {
  const sw = source.width;
  const sh = source.height;
  if (sw < 24 || sh < 24) {
    return { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: true };
  }

  const maxSide = 640;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(24, Math.round(sw * scale));
  const h = Math.max(24, Math.round(sh * scale));

  let data: Uint8ClampedArray;
  if (scale < 0.98) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: true };
    tctx.drawImage(source, 0, 0, w, h);
    data = tctx.getImageData(0, 0, w, h).data;
  } else {
    const sctx = source.getContext('2d', { willReadFrequently: true });
    if (!sctx) return { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: true };
    data = sctx.getImageData(0, 0, w, h).data;
  }

  const total = w * h;
  let brancos = 0;
  const passoFundo = Math.max(1, Math.floor(total / 3000));
  let amostrasFundo = 0;
  for (let i = 0; i < total; i += passoFundo) {
    const p = i * 4;
    if (data[p] > 236 && data[p + 1] > 236 && data[p + 2] > 236) brancos++;
    amostrasFundo++;
  }
  const fundoClaro = amostrasFundo > 0 && brancos / amostrasFundo >= 0.3;
  if (!fundoClaro) {
    return { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: false };
  }

  // Analisa toda a área útil (margem mínima de 2px para checar vizinhos)
  const yIni = 2;
  const yFim = h - 2;
  const xIni = 2;
  const xFim = w - 2;
  let candidatos = 0;
  let analisados = 0;

  for (let y = yIni; y < yFim; y += 2) {
    const row = y * w;
    for (let x = xIni; x < xFim; x += 2) {
      analisados++;
      const p = (row + x) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Branco puro ou texto/traço escuro não é marca d'água
      if (lum > 246 || lum < 155) continue;

      const ehCinzaSuave = sat <= 30 && lum >= 165 && lum <= 244;
      const ehPastelSuave = sat > 30 && sat <= 68 && lum >= 192 && lum <= 245;
      if (!ehCinzaSuave && !ehPastelSuave) continue;

      // Ignora pixel de suavização imediatamente encostado em traço escuro ou cor viva
      const viz = [
        (row + x - 1) * 4,
        (row + x + 1) * 4,
        ((y - 1) * w + x) * 4,
        ((y + 1) * w + x) * 4,
      ];
      let pertoDeTraçoForte = false;
      for (const vp of viz) {
        const vr = data[vp];
        const vg = data[vp + 1];
        const vb = data[vp + 2];
        const vlum = 0.299 * vr + 0.587 * vg + 0.114 * vb;
        const vsat = Math.max(vr, vg, vb) - Math.min(vr, vg, vb);
        if (vlum < 115 || vsat > 82) {
          pertoDeTraçoForte = true;
          break;
        }
      }
      if (pertoDeTraçoForte) continue;

      candidatos++;
    }
  }

  const proporcaoMarcaDagua = analisados > 0 ? candidatos / analisados : 0;
  return {
    temMarcaDagua: proporcaoMarcaDagua >= 0.009,
    proporcaoMarcaDagua,
    fundoClaro,
  };
}

/**
 * Remove marcas d'água cinzas, semi-transparentes e pastéis suaves (textos diagonais,
 * carimbos "RASCUNHO"/"MODELO", logotipos apagados repetidos no fundo), preservando:
 * - Textos pretos/escuros e linhas técnicas finas (inclusive anti-aliasing suave)
 * - Letras vermelhas, azuis, verdes e selos coloridos vivos
 * - Páginas de fundo escuro/fotográfico (não altera se o fundo não for claro)
 */
export function removerMarcaDaguaCanvas(
  source: HTMLCanvasElement,
  opcoes?: {
    intensidade?: 'automatico' | 'forte';
    /** Quando fornecido, máscara binária (tamanho mascaraW x mascaraH) de marca d'água repetida entre páginas */
    mascaraRepetida?: { data: Uint8Array; width: number; height: number } | null;
  },
): { canvas: HTMLCanvasElement; pixelsLimpos: number; alterou: boolean } {
  const w = source.width;
  const h = source.height;
  const forte = opcoes?.intensidade === 'forte';
  const mascara = opcoes?.mascaraRepetida ?? null;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas: source, pixelsLimpos: 0, alterou: false };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  const total = w * h;

  // Confirma que a imagem tem fundo branco/claro (evita mexer em capas escuras/fotográficas)
  let brancos = 0;
  let amostras = 0;
  const passo = Math.max(1, Math.floor(total / 3500));
  for (let i = 0; i < total; i += passo) {
    const p = i * 4;
    if (px[p] > 232 && px[p + 1] > 232 && px[p + 2] > 232) brancos++;
    amostras++;
  }
  const fundoClaro = amostras > 0 && brancos / amostras >= 0.25;
  if (!fundoClaro && !mascara) {
    return { canvas: source, pixelsLimpos: 0, alterou: false };
  }

  // Pré-calcula mapa de pixels "fortes" (texto escuro, linha CAD ou cor viva como vermelho/azul)
  // para proteger suavemente a borda de 1px de anti-aliasing ao redor deles
  const forteMask = new Uint8Array(total);
  const lumArr = new Uint8Array(total);
  const satArr = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const sat = maxC - minC;
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    lumArr[i] = lum;
    satArr[i] = sat;
    // Letra/linha escura OU cor realmente saturada (ex.: vermelho do cabeçalho, selo azul)
    if (lum < (forte ? 105 : 122) || sat > (forte ? 88 : 68)) {
      forteMask[i] = 1;
    }
  }

  // Limiares calibrados para eliminar marcas d'água cinzas, azuladas, rosadas e amareladas
  const cinzaSatMax = forte ? 42 : 30;
  const cinzaInicio = forte ? 140 : 168;
  const cinzaFim = forte ? 168 : 194;

  const pastelSatMax = forte ? 82 : 62;
  const pastelInicio = forte ? 172 : 194;
  const pastelFim = forte ? 198 : 216;

  let pixelsLimpos = 0;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    const my = mascara ? Math.min(mascara.height - 1, Math.floor((y * mascara.height) / h)) : 0;
    const mRow = mascara ? my * mascara.width : 0;

    for (let x = 0; x < w; x++) {
      const idx = row + x;
      const lum = lumArr[idx];
      if (lum >= 253) continue; // já é branco puro
      if (forteMask[idx] === 1) continue; // texto escuro, linha CAD ou cor viva

      const sat = satArr[idx];
      const p = idx * 4;

      // 1) Verifica se este pixel pertence a uma marca d'água repetida entre várias páginas
      let forcaLimpeza = 0;
      if (mascara && lum >= 112) {
        const mx = Math.min(mascara.width - 1, Math.floor((x * mascara.width) / w));
        if (mascara.data[mRow + mx] === 1) {
          forcaLimpeza = 1;
        }
      }

      // 2) Limpeza adaptativa por luminosidade + baixa saturação em fundo claro
      if (forcaLimpeza < 1 && fundoClaro) {
        if (sat <= cinzaSatMax && lum >= cinzaInicio) {
          const t = clamp((lum - cinzaInicio) / Math.max(1, cinzaFim - cinzaInicio), 0, 1);
          if (t > forcaLimpeza) forcaLimpeza = t;
        } else if (sat <= pastelSatMax && lum >= pastelInicio) {
          const t = clamp((lum - pastelInicio) / Math.max(1, pastelFim - pastelInicio), 0, 1);
          // Protege levemente tons vermelhos/rosados escuros se perto de letra vermelha
          if (t > forcaLimpeza) forcaLimpeza = t;
        }
      }

      if (forcaLimpeza <= 0.02) continue;

      // Se o pixel for anti-aliasing colado em letra escura ou cor viva, reduz a força para manter borda lisa
      const tocaForte =
        (x > 0 && forteMask[idx - 1] === 1) ||
        (x < w - 1 && forteMask[idx + 1] === 1) ||
        (y > 0 && forteMask[idx - w] === 1) ||
        (y < h - 1 && forteMask[idx + w] === 1);

      if (tocaForte) {
        if (lum < 210) continue;
        forcaLimpeza *= 0.45;
      }

      const r0 = px[p];
      const g0 = px[p + 1];
      const b0 = px[p + 2];

      const nr = r0 + (255 - r0) * forcaLimpeza;
      const ng = g0 + (255 - g0) * forcaLimpeza;
      const nb = b0 + (255 - b0) * forcaLimpeza;

      if (nr - r0 + (ng - g0) + (nb - b0) > 12) {
        pixelsLimpos++;
      }

      px[p] = nr >= 251 ? 255 : clampByte(nr);
      px[p + 1] = ng >= 251 ? 255 : clampByte(ng);
      px[p + 2] = nb >= 251 ? 255 : clampByte(nb);
    }
  }

  // Só considera que alterou se limpou uma área real (> 0.08% dos pixels)
  const alterou = pixelsLimpos > Math.max(40, total * 0.0008);
  if (!alterou) {
    return { canvas: source, pixelsLimpos: 0, alterou: false };
  }

  ctx.putImageData(imgData, 0, 0);
  return { canvas: out, pixelsLimpos, alterou: true };
}

/**
 * Compara várias páginas de um mesmo catálogo (ex.: 3 a 5 miniaturas) para encontrar
 * marcas d'água/carimbos de fundo que se repetem EXATAMENTE na mesma posição em >= 75% das páginas
 * (mesmo que sejam um pouco mais escuras ou coloridas, desde que tenham luminosidade >= 122).
 * Ignora topo (cabeçalho já é coberto pelo modelo) e linhas pretas escuras.
 */
export function detectarMascaraMarcaDaguaRepetida(
  canvases: HTMLCanvasElement[],
): { data: Uint8Array; width: number; height: number; totalPixels: number } | null {
  if (canvases.length < 3) return null;

  const w = 320;
  const first = canvases[0];
  const h = Math.max(80, Math.round((first.height / Math.max(1, first.width)) * w));
  const amostras = canvases.slice(0, 6);
  const buffers: Uint8ClampedArray[] = [];

  for (const c of amostras) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(c, 0, 0, w, h);
    buffers.push(ctx.getImageData(0, 0, w, h).data);
  }

  if (buffers.length < 3) return null;

  const n = buffers.length;
  const minimoIguais = Math.ceil(n * 0.75);
  const mask = new Uint8Array(w * h);
  let totalPixels = 0;

  // Ignora faixa superior (11% - cabeçalho) e rodapé extremo (4%)
  const yStart = Math.floor(h * 0.11);
  const yEnd = Math.ceil(h * 0.96);

  for (let y = yStart; y < yEnd; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const idx = row + x;
      const p = idx * 4;

      // Usa a mediana aproximada do canal R/G/B para testar consistência
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let naoBrancos = 0;

      for (let k = 0; k < n; k++) {
        const d = buffers[k];
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const lum = (r * 77 + g * 150 + b * 29) >> 8;
        if (lum >= 122 && lum <= 246) {
          sumR += r;
          sumG += g;
          sumB += b;
          naoBrancos++;
        }
      }

      if (naoBrancos < minimoIguais) continue;

      const avgR = sumR / naoBrancos;
      const avgG = sumG / naoBrancos;
      const avgB = sumB / naoBrancos;
      const avgSat = Math.max(avgR, avgG, avgB) - Math.min(avgR, avgG, avgB);
      const avgLum = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;

      // Só marca se for cor de marca d'água (semi-transparente/clara/média-clara) e não um bloco escuro
      if (avgLum < 125 || (avgLum < 165 && avgSat > 65)) continue;

      let iguais = 0;
      for (let k = 0; k < n; k++) {
        const d = buffers[k];
        const diff =
          Math.abs(d[p] - avgR) + Math.abs(d[p + 1] - avgG) + Math.abs(d[p + 2] - avgB);
        if (diff <= 34) iguais++;
      }

      if (iguais >= minimoIguais) {
        mask[idx] = 1;
        totalPixels++;
      }
    }
  }

  // Dilata 1px suavemente para cobrir bordas da marca d'água repetida
  if (totalPixels < 60) return null;
  // Proteção: se > 45% da página for idêntica (ex.: páginas duplicadas ou fundo colorido chapado), aborta
  if (totalPixels > w * h * 0.45) return null;

  const dilatada = new Uint8Array(w * h);
  for (let y = yStart; y < yEnd; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (
        mask[idx] ||
        mask[idx - 1] ||
        mask[idx + 1] ||
        mask[idx - w] ||
        mask[idx + w]
      ) {
        dilatada[idx] = 1;
      }
    }
  }

  return { data: dilatada, width: w, height: h, totalPixels };
}

