import type { CanvasElement } from '../types/studio';

export const SNAP_TOLERANCE_DEFAULT = 5;
export const SNAP_MARGIN_DEFAULT_PT = 36;

export type OrigemGuiaSnap = 'pagina' | 'margem' | 'centro' | 'elemento';

export interface GuiaSnap {
  orientacao: 'vertical' | 'horizontal';
  /** Coordenada em pontos PDF (x se vertical, y se horizontal) */
  posicao: number;
  /** Limite inicial da linha guia no eixo perpendicular (pt) */
  inicio: number;
  /** Limite final da linha guia no eixo perpendicular (pt) */
  fim: number;
  origem: OrigemGuiaSnap;
  rotulo?: string;
}

export interface CaixaRetangular {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ResultadoSnap {
  left: number;
  top: number;
  snappedX: boolean;
  snappedY: boolean;
  guias: GuiaSnap[];
}

export interface MargensPagina {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function obterMargensPagina(
  pageWidth: number,
  pageHeight: number,
  margemCustomPt?: number,
): MargensPagina {
  const base =
    typeof margemCustomPt === 'number' && margemCustomPt >= 0
      ? margemCustomPt
      : Math.round(Math.min(SNAP_MARGIN_DEFAULT_PT, Math.min(pageWidth, pageHeight) * 0.065));
  return {
    top: base,
    right: pageWidth - base,
    bottom: pageHeight - base,
    left: base,
  };
}

interface CandidatoSnap {
  delta: number;
  absDelta: number;
  posicao: number;
  inicio: number;
  fim: number;
  origem: OrigemGuiaSnap;
  rotulo?: string;
}

/**
 * Calcula o encaixe magnético (snap) de uma caixa em movimento contra:
 * - Bordas e centro da página
 * - Margens seguras de impressão
 * - Bordas e centros de todos os elementos irmãos visíveis
 */
export function calcularGuiasSnap(params: {
  alvo: CaixaRetangular;
  elementos: CanvasElement[];
  ignorarIds: Set<string>;
  pageWidth: number;
  pageHeight: number;
  tolerancia?: number;
  margemPt?: number;
  ativo?: boolean;
}): ResultadoSnap {
  const {
    alvo,
    elementos,
    ignorarIds,
    pageWidth,
    pageHeight,
    tolerancia = SNAP_TOLERANCE_DEFAULT,
    margemPt,
    ativo = true,
  } = params;

  if (!ativo) {
    return {
      left: alvo.left,
      top: alvo.top,
      snappedX: false,
      snappedY: false,
      guias: [],
    };
  }

  const margens = obterMargensPagina(pageWidth, pageHeight, margemPt);

  const targetX = [
    { valor: alvo.left, tipo: 'left' },
    { valor: alvo.left + alvo.width / 2, tipo: 'center' },
    { valor: alvo.left + alvo.width, tipo: 'right' },
  ];
  const targetY = [
    { valor: alvo.top, tipo: 'top' },
    { valor: alvo.top + alvo.height / 2, tipo: 'middle' },
    { valor: alvo.top + alvo.height, tipo: 'bottom' },
  ];

  // Referências verticais (eixo X)
  const refsX: Array<{
    pos: number;
    inicio: number;
    fim: number;
    origem: OrigemGuiaSnap;
    rotulo?: string;
  }> = [
    { pos: 0, inicio: 0, fim: pageHeight, origem: 'pagina' },
    { pos: pageWidth / 2, inicio: 0, fim: pageHeight, origem: 'centro', rotulo: 'Centro' },
    { pos: pageWidth, inicio: 0, fim: pageHeight, origem: 'pagina' },
    { pos: margens.left, inicio: 0, fim: pageHeight, origem: 'margem', rotulo: 'Margem' },
    { pos: margens.right, inicio: 0, fim: pageHeight, origem: 'margem', rotulo: 'Margem' },
  ];

  // Referências horizontais (eixo Y)
  const refsY: Array<{
    pos: number;
    inicio: number;
    fim: number;
    origem: OrigemGuiaSnap;
    rotulo?: string;
  }> = [
    { pos: 0, inicio: 0, fim: pageWidth, origem: 'pagina' },
    { pos: pageHeight / 2, inicio: 0, fim: pageWidth, origem: 'centro', rotulo: 'Centro' },
    { pos: pageHeight, inicio: 0, fim: pageWidth, origem: 'pagina' },
    { pos: margens.top, inicio: 0, fim: pageWidth, origem: 'margem', rotulo: 'Margem' },
    { pos: margens.bottom, inicio: 0, fim: pageWidth, origem: 'margem', rotulo: 'Margem' },
  ];

  for (const el of elementos) {
    if (ignorarIds.has(el.id) || el.visible === false) continue;

    const minY = Math.min(alvo.top, el.y) - 10;
    const maxY = Math.max(alvo.top + alvo.height, el.y + el.height) + 10;
    refsX.push(
      { pos: el.x, inicio: Math.max(0, minY), fim: Math.min(pageHeight, maxY), origem: 'elemento' },
      {
        pos: el.x + el.width / 2,
        inicio: Math.max(0, minY),
        fim: Math.min(pageHeight, maxY),
        origem: 'elemento',
      },
      {
        pos: el.x + el.width,
        inicio: Math.max(0, minY),
        fim: Math.min(pageHeight, maxY),
        origem: 'elemento',
      },
    );

    const minX = Math.min(alvo.left, el.x) - 10;
    const maxX = Math.max(alvo.left + alvo.width, el.x + el.width) + 10;
    refsY.push(
      { pos: el.y, inicio: Math.max(0, minX), fim: Math.min(pageWidth, maxX), origem: 'elemento' },
      {
        pos: el.y + el.height / 2,
        inicio: Math.max(0, minX),
        fim: Math.min(pageWidth, maxX),
        origem: 'elemento',
      },
      {
        pos: el.y + el.height,
        inicio: Math.max(0, minX),
        fim: Math.min(pageWidth, maxX),
        origem: 'elemento',
      },
    );
  }

  let melhorX: CandidatoSnap | null = null;
  for (const ponto of targetX) {
    for (const ref of refsX) {
      const delta = ref.pos - ponto.valor;
      const absDelta = Math.abs(delta);
      if (absDelta <= tolerancia && (!melhorX || absDelta < melhorX.absDelta)) {
        melhorX = {
          delta,
          absDelta,
          posicao: ref.pos,
          inicio: ref.inicio,
          fim: ref.fim,
          origem: ref.origem,
          rotulo: ref.rotulo,
        };
      }
    }
  }

  let melhorY: CandidatoSnap | null = null;
  for (const ponto of targetY) {
    for (const ref of refsY) {
      const delta = ref.pos - ponto.valor;
      const absDelta = Math.abs(delta);
      if (absDelta <= tolerancia && (!melhorY || absDelta < melhorY.absDelta)) {
        melhorY = {
          delta,
          absDelta,
          posicao: ref.pos,
          inicio: ref.inicio,
          fim: ref.fim,
          origem: ref.origem,
          rotulo: ref.rotulo,
        };
      }
    }
  }

  const finalLeft = melhorX ? alvo.left + melhorX.delta : alvo.left;
  const finalTop = melhorY ? alvo.top + melhorY.delta : alvo.top;

  const guias: GuiaSnap[] = [];
  if (melhorX) {
    // Reúne todas as linhas coincidentes no eixo X após o snap
    const vistasX = new Set<string>();
    for (const ponto of [finalLeft, finalLeft + alvo.width / 2, finalLeft + alvo.width]) {
      for (const ref of refsX) {
        if (Math.abs(ref.pos - ponto) <= 0.35) {
          const key = `${Math.round(ref.pos * 10)}_${ref.origem}`;
          if (!vistasX.has(key)) {
            vistasX.add(key);
            guias.push({
              orientacao: 'vertical',
              posicao: ref.pos,
              inicio: ref.inicio,
              fim: ref.fim,
              origem: ref.origem,
              rotulo: ref.rotulo,
            });
          }
        }
      }
    }
  }

  if (melhorY) {
    const vistasY = new Set<string>();
    for (const ponto of [finalTop, finalTop + alvo.height / 2, finalTop + alvo.height]) {
      for (const ref of refsY) {
        if (Math.abs(ref.pos - ponto) <= 0.35) {
          const key = `${Math.round(ref.pos * 10)}_${ref.origem}`;
          if (!vistasY.has(key)) {
            vistasY.add(key);
            guias.push({
              orientacao: 'horizontal',
              posicao: ref.pos,
              inicio: ref.inicio,
              fim: ref.fim,
              origem: ref.origem,
              rotulo: ref.rotulo,
            });
          }
        }
      }
    }
  }

  return {
    left: Math.round(finalLeft * 10) / 10,
    top: Math.round(finalTop * 10) / 10,
    snappedX: Boolean(melhorX),
    snappedY: Boolean(melhorY),
    guias,
  };
}

/**
 * Desenha as guias de alinhamento diretamente em um contexto Canvas 2D
 * (utilizado no evento `after:render` do Fabric.js).
 */
export function desenharGuiasNoCanvas(
  ctx: CanvasRenderingContext2D,
  guias: GuiaSnap[],
  zoom: number,
): void {
  if (!guias.length) return;
  ctx.save();
  ctx.scale(zoom, zoom);

  const lineWidth = 1 / Math.max(0.25, zoom);
  ctx.lineWidth = lineWidth;

  for (const guia of guias) {
    const isMargem = guia.origem === 'margem';
    const isCentro = guia.origem === 'centro';

    ctx.strokeStyle = isMargem ? '#0284C7' : isCentro ? '#E11D48' : '#1D4ED8';
    ctx.setLineDash(isMargem ? [4 / zoom, 3 / zoom] : isCentro ? [5 / zoom, 3 / zoom] : []);

    ctx.beginPath();
    if (guia.orientacao === 'vertical') {
      ctx.moveTo(guia.posicao, guia.inicio);
      ctx.lineTo(guia.posicao, guia.fim);
    } else {
      ctx.moveTo(guia.inicio, guia.posicao);
      ctx.lineTo(guia.fim, guia.posicao);
    }
    ctx.stroke();

    if (guia.rotulo) {
      ctx.setLineDash([]);
      const fontSize = Math.max(8, 10 / zoom);
      ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
      const padX = 4 / zoom;
      const padY = 2 / zoom;
      const textW = ctx.measureText(guia.rotulo).width;
      const boxW = textW + padX * 2;
      const boxH = fontSize + padY * 2;

      const bx = guia.orientacao === 'vertical' ? guia.posicao + 4 / zoom : 6 / zoom;
      const by = guia.orientacao === 'vertical' ? 6 / zoom : guia.posicao + 4 / zoom;

      ctx.fillStyle = isMargem ? '#0284C7' : '#E11D48';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'top';
      ctx.fillText(guia.rotulo, bx + padX, by + padY);
    }
  }

  ctx.restore();
}
