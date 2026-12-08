import type { CaixaEdicaoPagina, EdicaoPagina } from '../types/catalogo';
import { carregarImagemDeUrl } from './melhorarNitidezService';

export function edicaoPaginaVazia(): EdicaoPagina {
  return {
    tracos: [],
    caixas: [],
    imagens: [],
  };
}

export function temEdicaoNaPagina(ed?: EdicaoPagina | null): boolean {
  if (!ed) return false;
  return (
    (ed.tracos && ed.tracos.length > 0) ||
    (ed.caixas && ed.caixas.length > 0) ||
    (ed.imagens && ed.imagens.length > 0) ||
    Boolean(ed.ocultarRodape) ||
    Boolean(ed.rodapePersonalizado?.trim())
  );
}

function hexParaRgb255(hex: string): [number, number, number] {
  const limpo = (hex || '#1D4ED8').replace('#', '').trim();
  if (limpo.length === 3) {
    return [
      parseInt(limpo[0] + limpo[0], 16) || 0,
      parseInt(limpo[1] + limpo[1], 16) || 0,
      parseInt(limpo[2] + limpo[2], 16) || 0,
    ];
  }
  const r = parseInt(limpo.slice(0, 2), 16);
  const g = parseInt(limpo.slice(2, 4), 16);
  const b = parseInt(limpo.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [29, 78, 216];
  }
  return [r, g, b];
}

/**
 * Recolore pixels escuros (textos/números/traços) dentro de um retângulo do canvas,
 * mantendo ou substituindo o fundo com anti-aliasing suave.
 * Ideal para trocar a cor de códigos e pesos impressos na imagem do catálogo sem apagar o texto!
 */
function recolorirRegiaoCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  caixa: CaixaEdicaoPagina,
): void {
  const rx = Math.max(0, Math.floor(caixa.x * w));
  const ry = Math.max(0, Math.floor(caixa.y * h));
  const rw = Math.max(1, Math.min(w - rx, Math.ceil(caixa.largura * w)));
  const rh = Math.max(1, Math.min(h - ry, Math.ceil(caixa.altura * h)));

  const img = ctx.getImageData(rx, ry, rw, rh);
  const d = img.data;

  // Estima se a região original tem fundo escuro (ex: caixa preta com texto branco) ou fundo claro
  let sumBorda = 0;
  let cntBorda = 0;
  for (let x = 0; x < rw; x++) {
    const iTop = x * 4;
    const iBot = ((rh - 1) * rw + x) * 4;
    sumBorda += 0.299 * d[iTop] + 0.587 * d[iTop + 1] + 0.114 * d[iTop + 2];
    sumBorda += 0.299 * d[iBot] + 0.587 * d[iBot + 1] + 0.114 * d[iBot + 2];
    cntBorda += 2;
  }
  const mediaBorda = cntBorda > 0 ? sumBorda / cntBorda : 255;
  const fundoEraEscuro = mediaBorda < 130;

  // Determina mínimo e máximo de luminância para preservar anti-aliasing nítido
  let lumMin = 255;
  let lumMax = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (lum < lumMin) lumMin = lum;
    if (lum > lumMax) lumMax = lum;
  }
  const span = Math.max(25, lumMax - lumMin);

  const [fgR, fgG, fgB] = hexParaRgb255(caixa.corTexto || '#FFFFFF');
  const [bgR, bgG, bgB] = hexParaRgb255(caixa.corFundo || '#1D4ED8');
  const soTexto = Boolean(caixa.soCorTexto);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // t = 1 significa letra/tinta, t = 0 significa fundo
    let t = fundoEraEscuro ? (lum - lumMin) / span : (lumMax - lum) / span;
    t = Math.max(0, Math.min(1, t));
    // Aumenta leve contraste nas bordas da letra para ficar super legível
    if (t < 0.16) t = 0;
    else if (t > 0.74) t = 1;
    else t = (t - 0.16) / (0.74 - 0.16);

    if (soTexto) {
      d[i] = Math.round(r * (1 - t) + fgR * t);
      d[i + 1] = Math.round(g * (1 - t) + fgG * t);
      d[i + 2] = Math.round(b * (1 - t) + fgB * t);
    } else {
      d[i] = Math.round(bgR * (1 - t) + fgR * t);
      d[i + 1] = Math.round(bgG * (1 - t) + fgG * t);
      d[i + 2] = Math.round(bgB * (1 - t) + fgB * t);
    }
    d[i + 3] = 255;
  }

  ctx.putImageData(img, rx, ry);
}

/**
 * Desenha uma caixa de texto / código / peso centralizada verticalmente e auto-ajustada à largura.
 */
function desenharCaixaTexto(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  caixa: CaixaEdicaoPagina,
): void {
  const rx = caixa.x * w;
  const ry = caixa.y * h;
  const rw = Math.max(8, caixa.largura * w);
  const rh = Math.max(8, caixa.altura * h);

  if (!caixa.fundoTransparente) {
    ctx.fillStyle = caixa.corFundo || (caixa.tipo === 'apagar' ? '#FFFFFF' : '#1D4ED8');
    const raio = caixa.tipo === 'apagar' ? 0 : Math.min(4, rh * 0.14);
    if (raio > 0.5) {
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, raio);
      ctx.fill();
    } else {
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  const texto = (caixa.texto ?? '').trim();
  if (!texto || caixa.tipo === 'apagar') return;

  const padX = Math.max(3, Math.min(12, rw * 0.08));
  const maxTextW = Math.max(6, rw - padX * 2);
  const pesoFonte = caixa.negrito !== false ? '700' : '500';
  const escala = Math.max(0.6, Math.min(1.8, caixa.escalaFonte ?? 1));
  let fontSize = Math.max(8, rh * 0.62 * escala);

  ctx.font = `${pesoFonte} ${fontSize}px "DM Sans", Arial, Helvetica, sans-serif`;
  const medido = ctx.measureText(texto).width;
  if (medido > maxTextW && medido > 0) {
    fontSize = Math.max(6.5, fontSize * (maxTextW / medido));
    ctx.font = `${pesoFonte} ${fontSize}px "DM Sans", Arial, Helvetica, sans-serif`;
  }

  ctx.fillStyle = caixa.corTexto || '#FFFFFF';
  ctx.textBaseline = 'middle';

  const align = caixa.alinhamento ?? (caixa.tipo === 'codigo' || caixa.tipo === 'peso' ? 'center' : 'left');
  if (align === 'center') {
    ctx.textAlign = 'center';
    ctx.fillText(texto, rx + rw / 2, ry + rh / 2 + fontSize * 0.03);
  } else if (align === 'right') {
    ctx.textAlign = 'right';
    ctx.fillText(texto, rx + rw - padX, ry + rh / 2 + fontSize * 0.03);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(texto, rx + padX, ry + rh / 2 + fontSize * 0.03);
  }
}

/**
 * Aplica todas as edições não-destrutivas (borracha, áreas apagadas, áreas recoloridas de código/peso,
 * novos textos e imagens/3D) sobre uma cópia do canvas base.
 */
export async function aplicarEdicoesNoCanvas(
  sourceCanvas: HTMLCanvasElement,
  edicao: EdicaoPagina,
): Promise<HTMLCanvasElement> {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);

  // 1) Caixas de recolorir (sem texto substituto) executam primeiro sobre os pixels reais da página
  for (const caixa of edicao.caixas ?? []) {
    if (caixa.tipo === 'recolorir' && !(caixa.texto && caixa.texto.trim())) {
      recolorirRegiaoCanvas(ctx, w, h, caixa);
    }
  }

  // 2) Caixas de apagar (retângulos limpos)
  for (const caixa of edicao.caixas ?? []) {
    if (caixa.tipo === 'apagar') {
      ctx.fillStyle = caixa.corFundo || '#FFFFFF';
      ctx.fillRect(
        caixa.x * w,
        caixa.y * h,
        Math.max(2, caixa.largura * w),
        Math.max(2, caixa.altura * h),
      );
    }
  }

  // 3) Traços livres de borracha
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const traco of edicao.tracos ?? []) {
    if (!traco.pontos || traco.pontos.length === 0) continue;
    ctx.strokeStyle = traco.cor || '#FFFFFF';
    ctx.fillStyle = traco.cor || '#FFFFFF';
    const lw = Math.max(2, traco.espessura * w);
    ctx.lineWidth = lw;
    if (traco.pontos.length === 1) {
      ctx.beginPath();
      ctx.arc(traco.pontos[0].x * w, traco.pontos[0].y * h, lw / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(traco.pontos[0].x * w, traco.pontos[0].y * h);
      for (let i = 1; i < traco.pontos.length; i++) {
        ctx.lineTo(traco.pontos[i].x * w, traco.pontos[i].y * h);
      }
      ctx.stroke();
    }
  }

  // 4) Imagens inseridas e miniaturas 3D
  for (const item of edicao.imagens ?? []) {
    try {
      const img = await carregarImagemDeUrl(item.dataUrl);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        img,
        item.x * w,
        item.y * h,
        Math.max(8, item.largura * w),
        Math.max(8, item.altura * h),
      );
    } catch {
      // Ignora imagem corrompida sem quebrar a página
    }
  }

  // 5) Caixas de texto, código, peso ou recolorir com texto editado
  for (const caixa of edicao.caixas ?? []) {
    if (caixa.tipo === 'apagar') continue;
    if (caixa.tipo === 'recolorir' && !(caixa.texto && caixa.texto.trim())) continue;
    desenharCaixaTexto(ctx, w, h, caixa);
  }

  return out;
}
