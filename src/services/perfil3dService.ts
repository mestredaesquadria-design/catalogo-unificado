import type { AcabamentoPerfil3d } from '../types/catalogo';

interface PaletaAcabamento {
  nome: string;
  frente: [number, number, number];
  bordaFrente: [number, number, number];
  topoClaro: [number, number, number];
  lateralMedia: [number, number, number];
  lateralEscura: [number, number, number];
  brilho: [number, number, number];
}

export const ACABAMENTOS_3D: Record<AcabamentoPerfil3d, PaletaAcabamento> = {
  aluminio: {
    nome: 'Alumínio natural',
    frente: [204, 213, 224],
    bordaFrente: [45, 58, 76],
    topoClaro: [236, 241, 247],
    lateralMedia: [164, 177, 194],
    lateralEscura: [110, 124, 142],
    brilho: [248, 250, 253],
  },
  preto: {
    nome: 'Preto fosco',
    frente: [52, 58, 68],
    bordaFrente: [16, 20, 26],
    topoClaro: [92, 100, 114],
    lateralMedia: [40, 46, 54],
    lateralEscura: [20, 24, 30],
    brilho: [130, 140, 155],
  },
  branco: {
    nome: 'Branco',
    frente: [242, 245, 249],
    bordaFrente: [98, 112, 130],
    topoClaro: [252, 253, 255],
    lateralMedia: [212, 220, 230],
    lateralEscura: [176, 186, 200],
    brilho: [255, 255, 255],
  },
  bronze: {
    nome: 'Bronze',
    frente: [112, 86, 66],
    bordaFrente: [48, 34, 24],
    topoClaro: [158, 126, 100],
    lateralMedia: [92, 68, 50],
    lateralEscura: [58, 42, 30],
    brilho: [192, 162, 134],
  },
  champanhe: {
    nome: 'Champanhe',
    frente: [206, 191, 166],
    bordaFrente: [92, 78, 58],
    topoClaro: [236, 225, 204],
    lateralMedia: [174, 156, 130],
    lateralEscura: [130, 114, 92],
    brilho: [248, 242, 230],
  },
};

export interface ResultadoPerfil3d {
  dataUrl: string;
  /** Posição sugerida normalizada (0..1) ao lado do perfil */
  xSugerido: number;
  ySugerido: number;
  larguraSugerida: number;
  alturaSugerida: number;
}

/**
 * Localiza automaticamente a região mais provável do corte técnico de um perfil
 * quando o usuário não desenhou um retângulo manual.
 */
function detectarRegiaoPerfilAutomatica(
  source: HTMLCanvasElement,
): { x: number; y: number; w: number; h: number } {
  const sw = source.width;
  const sh = source.height;
  const scale = Math.min(1, 320 / Math.max(sw, sh));
  const gw = Math.max(40, Math.round(sw * scale));
  const gh = Math.max(40, Math.round(sh * scale));

  const tmp = document.createElement('canvas');
  tmp.width = gw;
  tmp.height = gh;
  const ctx = tmp.getContext('2d');
  if (!ctx) {
    return {
      x: Math.round(sw * 0.14),
      y: Math.round(sh * 0.24),
      w: Math.round(sw * 0.44),
      h: Math.round(sh * 0.36),
    };
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, gw, gh);
  ctx.drawImage(source, 0, 0, gw, gh);
  const { data } = ctx.getImageData(0, 0, gw, gh);

  // Ignora faixa do cabeçalho (17%) e rodapé (10%)
  const yIni = Math.floor(gh * 0.17);
  const yFim = Math.floor(gh * 0.88);
  const xIni = Math.floor(gw * 0.06);
  const xFim = Math.floor(gw * 0.94);

  // Grade 16x16 de densidade de pixels escuros (traços técnicos)
  const cols = 16;
  const rows = 16;
  const cellW = (xFim - xIni) / cols;
  const cellH = (yFim - yIni) / rows;
  const density = new Float32Array(cols * rows);

  for (let y = yIni; y < yFim; y++) {
    const r = Math.min(rows - 1, Math.floor((y - yIni) / cellH));
    for (let x = xIni; x < xFim; x++) {
      const i = (y * gw + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 135) {
        const c = Math.min(cols - 1, Math.floor((x - xIni) / cellW));
        density[r * cols + c] += 1;
      }
    }
  }

  // Encontra janela 5x5 ou 6x5 com maior concentração moderada (evita blocos de texto puros se possível)
  let bestScore = -1;
  let bestC = 2;
  let bestR = 2;
  const winC = 6;
  const winR = 5;
  const areaCel = Math.max(1, cellW * cellH);

  for (let r = 0; r <= rows - winR; r++) {
    for (let c = 0; c <= cols - winC; c++) {
      let sum = 0;
      let filled = 0;
      for (let dr = 0; dr < winR; dr++) {
        for (let dc = 0; dc < winC; dc++) {
          const d = density[(r + dr) * cols + (c + dc)] / areaCel;
          if (d > 0.025 && d < 0.72) {
            sum += d;
            filled++;
          } else if (d >= 0.72) {
            sum += 0.25;
            filled++;
          }
        }
      }
      // Leve preferência por região superior/central-esquerda (onde costumam ficar os perfis)
      const bias = 1 + (1 - r / rows) * 0.12;
      const score = sum * (0.5 + filled / (winC * winR)) * bias;
      if (score > bestScore) {
        bestScore = score;
        bestC = c;
        bestR = r;
      }
    }
  }

  const rx = xIni + bestC * cellW;
  const ry = yIni + bestR * cellH;
  const rw = winC * cellW;
  const rh = winR * cellH;

  return {
    x: Math.max(0, Math.round(rx / scale)),
    y: Math.max(0, Math.round(ry / scale)),
    w: Math.min(sw, Math.max(40, Math.round(rw / scale))),
    h: Math.min(sh, Math.max(40, Math.round(rh / scale))),
  };
}

/**
 * Gera uma mini-imagem 3D (extrusão isométrica metálica realista) diretamente
 * a partir da silhueta do corte técnico de um perfil na página.
 * Funciona instantaneamente no navegador, sem depender de serviço externo.
 */
export function gerarMiniaturaPerfil3d(
  sourceCanvas: HTMLCanvasElement,
  opcoes?: {
    /** Área normalizada (0..1) selecionada pelo usuário ao redor do desenho do perfil */
    area?: { x: number; y: number; largura: number; altura: number } | null;
    acabamento?: AcabamentoPerfil3d;
    profundidade?: number;
  },
): ResultadoPerfil3d | null {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (sw < 30 || sh < 30) return null;

  const acabamento = opcoes?.acabamento ?? 'aluminio';
  const pal = ACABAMENTOS_3D[acabamento] ?? ACABAMENTOS_3D.aluminio;

  const box = opcoes?.area
    ? {
        x: Math.max(0, Math.round(opcoes.area.x * sw)),
        y: Math.max(0, Math.round(opcoes.area.y * sh)),
        w: Math.max(20, Math.min(sw, Math.round(opcoes.area.largura * sw))),
        h: Math.max(20, Math.min(sh, Math.round(opcoes.area.altura * sh))),
      }
    : detectarRegiaoPerfilAutomatica(sourceCanvas);

  // Recorta em resolução de trabalho limpa
  const workMax = 210;
  const scale = Math.min(1, workMax / Math.max(box.w, box.h));
  const cw = Math.max(32, Math.round(box.w * scale));
  const ch = Math.max(32, Math.round(box.h * scale));

  const crop = document.createElement('canvas');
  crop.width = cw;
  crop.height = ch;
  const cCtx = crop.getContext('2d');
  if (!cCtx) return null;
  cCtx.fillStyle = '#FFFFFF';
  cCtx.fillRect(0, 0, cw, ch);
  cCtx.drawImage(sourceCanvas, box.x, box.y, box.w, box.h, 0, 0, cw, ch);

  const img = cCtx.getImageData(0, 0, cw, ch);
  const data = img.data;

  // Cria máscara binária dos traços/paredes do perfil (pixels escuros ou saturados fortes)
  const mask = new Uint8Array(cw * ch);
  let totalEscuros = 0;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      // Ignora marcas azuis/vermelhas muito claras de cota e foca no perfil preto/cinza escuro
      if (lum < 148 && (sat < 65 || lum < 95)) {
        mask[y * cw + x] = 1;
        totalEscuros++;
      }
    }
  }

  // Se houver poucos traços escuros, tenta limiar um pouco mais sensível
  if (totalEscuros < 18) {
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const i = (y * cw + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (lum < 190) {
          mask[y * cw + x] = 1;
          totalEscuros++;
        }
      }
    }
  }

  if (totalEscuros < 10) return null;

  // Dilatação leve (1px) se os traços forem muito finos (CAD) para a extrusão ficar sólida e encorpada
  const ratio = totalEscuros / (cw * ch);
  let solid = mask;
  if (ratio < 0.14) {
    solid = new Uint8Array(cw * ch);
    for (let y = 1; y < ch - 1; y++) {
      for (let x = 1; x < cw - 1; x++) {
        const idx = y * cw + x;
        if (
          mask[idx] ||
          mask[idx - 1] ||
          mask[idx + 1] ||
          mask[idx - cw] ||
          mask[idx + cw]
        ) {
          solid[idx] = 1;
        }
      }
    }
  }

  // Ajusta bounding box justo da silhueta
  let minX = cw;
  let minY = ch;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (solid[y * cw + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return null;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;

  // Pré-calcula bordas da face frontal e normais simples para sombreamento metálico
  const edge = new Uint8Array(bw * bh);
  const normalY = new Int8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const gx = minX + x;
      const gy = minY + y;
      if (!solid[gy * cw + gx]) continue;
      const up = gy > 0 ? solid[(gy - 1) * cw + gx] : 0;
      const dn = gy < ch - 1 ? solid[(gy + 1) * cw + gx] : 0;
      const lt = gx > 0 ? solid[gy * cw + (gx - 1)] : 0;
      const rt = gx < cw - 1 ? solid[gy * cw + (gx + 1)] : 0;
      if (!up || !dn || !lt || !rt) {
        edge[y * bw + x] = 1;
        normalY[y * bw + x] = !up ? 1 : !rt ? 0 : -1;
      }
    }
  }

  // Canvas de saída em alta nitidez (extrusão inclinada para cima-direita)
  const depth = opcoes?.profundidade ?? Math.round(Math.max(46, Math.min(82, Math.max(bw, bh) * 0.56)));
  const dxStep = 0.86;
  const dyStep = -0.5;
  const shiftX = Math.ceil(depth * dxStep);
  const shiftY = Math.ceil(Math.abs(depth * dyStep));
  const pad = 22;

  const outW = bw + shiftX + pad * 2;
  const outH = bh + shiftY + pad * 2;
  const out = document.createElement('canvas');
  out.width = outW * 2;
  out.height = outH * 2;
  const oCtx = out.getContext('2d');
  if (!oCtx) return null;

  // Cartão sutil branco/cinza-gelo com borda fina e sombra leve para ficar super profissional no PDF
  oCtx.scale(2, 2);
  oCtx.fillStyle = '#F8FAFC';
  oCtx.fillRect(0, 0, outW, outH);
  oCtx.strokeStyle = '#CBD5E1';
  oCtx.lineWidth = 1;
  oCtx.strokeRect(0.5, 0.5, outW - 1, outH - 1);

  // Renderiza o sólido extrudado em um ImageData separado
  const raw = document.createElement('canvas');
  raw.width = outW;
  raw.height = outH;
  const rCtx = raw.getContext('2d');
  if (!rCtx) return null;
  const rImg = rCtx.createImageData(outW, outH);
  const rd = rImg.data;

  const baseOffX = pad;
  const baseOffY = pad + shiftY;

  const setPixel = (px: number, py: number, r: number, g: number, b: number, a = 255) => {
    if (px < 1 || py < 1 || px >= outW - 1 || py >= outH - 1) return;
    const idx = (py * outW + px) * 4;
    rd[idx] = r;
    rd[idx + 1] = g;
    rd[idx + 2] = b;
    rd[idx + 3] = a;
  };

  // 1) Sombra suave projetada abaixo do perfil
  for (let d = depth; d >= 0; d -= 2) {
    const ox = Math.round(baseOffX + d * dxStep + 4);
    const oy = Math.round(baseOffY + d * dyStep + 8);
    for (let y = 0; y < bh; y += 2) {
      for (let x = 0; x < bw; x += 2) {
        if (!solid[(minY + y) * cw + (minX + x)]) continue;
        const px = ox + x;
        const py = oy + y;
        if (px < 2 || py < 2 || px >= outW - 2 || py >= outH - 2) continue;
        const idx = (py * outW + px) * 4;
        if (rd[idx + 3] === 0) {
          rd[idx] = 148;
          rd[idx + 1] = 163;
          rd[idx + 2] = 184;
          rd[idx + 3] = 36;
        }
      }
    }
  }

  // 2) Camadas da extrusão (do fundo d=depth até a frente d=1) com reflexo metálico longitudinal
  for (let d = depth; d >= 1; d--) {
    const t = d / depth; // 1 = fundo, 0 = frente
    const fade = 1 - t * 0.24;
    // Reflexo suave de alumínio escovado ao longo do comprimento
    const spec = Math.exp(-Math.pow((t - 0.34) / 0.16, 2)) * 0.22;
    const ox = Math.round(baseOffX + d * dxStep);
    const oy = Math.round(baseOffY + d * dyStep);

    for (let y = 0; y < bh; y++) {
      const yFrac = y / Math.max(1, bh);
      for (let x = 0; x < bw; x++) {
        if (!solid[(minY + y) * cw + (minX + x)]) continue;
        const n = normalY[y * bw + x];
        let baseCol = pal.lateralMedia;
        if (n > 0) {
          baseCol = pal.topoClaro;
        } else if (n < 0 || yFrac > 0.65) {
          baseCol = pal.lateralEscura;
        }
        const rr = Math.min(255, Math.round(baseCol[0] * fade + pal.brilho[0] * spec));
        const gg = Math.min(255, Math.round(baseCol[1] * fade + pal.brilho[1] * spec));
        const bb = Math.min(255, Math.round(baseCol[2] * fade + pal.brilho[2] * spec));
        setPixel(ox + x, oy + y, rr, gg, bb, 255);
      }
    }
  }

  // 3) Face frontal (corte técnico limpo e destacado)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (!solid[(minY + y) * cw + (minX + x)]) continue;
      const isEdge = edge[y * bw + x] === 1;
      const col = isEdge ? pal.bordaFrente : pal.frente;
      setPixel(baseOffX + x, baseOffY + y, col[0], col[1], col[2], 255);
    }
  }

  rCtx.putImageData(rImg, 0, 0);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(raw, 0, 0);

  // Pequena legenda discreta "3D" no canto inferior esquerdo
  oCtx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  oCtx.font = 'bold 8.5px sans-serif';
  oCtx.fillText('3D', 6, outH - 5);

  // Sugere posição ao lado direito do perfil (ou esquerdo se o perfil já estiver à direita)
  const boxCenterX = (box.x + box.w / 2) / sw;
  const aspect = outH / Math.max(1, outW);
  const pageAspect = sh / Math.max(1, sw);
  const largSug = 0.21;
  const altSug = Math.min(0.24, Math.max(0.08, (largSug * aspect) / Math.max(0.4, pageAspect)));

  const xSug =
    boxCenterX < 0.58
      ? Math.min(0.96 - largSug, Math.max(0.04, (box.x + box.w) / sw + 0.02))
      : Math.max(0.04, box.x / sw - largSug - 0.02);
  const ySug = Math.min(
    0.88 - altSug,
    Math.max(0.18, (box.y + box.h / 2) / sh - altSug / 2),
  );

  return {
    dataUrl: out.toDataURL('image/png'),
    xSugerido: Number(xSug.toFixed(4)),
    ySugerido: Number(ySug.toFixed(4)),
    larguraSugerida: Number(largSug.toFixed(4)),
    alturaSugerida: Number(altSug.toFixed(4)),
  };
}
