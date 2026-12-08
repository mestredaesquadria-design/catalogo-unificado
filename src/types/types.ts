import type {
  CanvasElement,
  ElementType,
  FontWeight,
  LineStyle,
  NativePdfTextBlock,
  ShapeKind,
  StudioPage,
  StudioProject,
  TextAlign,
} from './studio';

export type TipoElemento = ElementType;
export type TipoForma = ShapeKind;
export type EstiloLinha = LineStyle;
export type AlinhamentoTexto = TextAlign;
export type PesoFonte = FontWeight;

export type RotacaoPagina = 0 | 90 | 180 | 270;

export type OrigemDocumento = 'modelo' | 'branco' | 'arquivo-local' | 'url' | 'projeto-salvo';

export type BlocoTextoPdfNativo = NativePdfTextBlock;

export type Elemento = CanvasElement;

export type Pagina = StudioPage;

export interface MetadadosPdf {
  titulo?: string;
  autor?: string;
  assunto?: string;
  produtor?: string;
  tamanhoBytes?: number;
  urlOrigem?: string;
}

export interface Documento {
  id: string;
  nome: string;
  origem: OrigemDocumento;
  totalPaginas: number;
  paginas: Pagina[];
  fontesPdfIds: string[];
  metadados?: MetadadosPdf;
  carregadoEm: number;
}

export interface Projeto extends StudioProject {
  origem?: OrigemDocumento;
  metadados?: MetadadosPdf;
}

export interface PosicaoPan {
  x: number;
  y: number;
}

export interface EstadoCarregamentoPdf {
  ativo: boolean;
  etapa: 'ocioso' | 'baixando' | 'processando' | 'concluido' | 'erro';
  mensagem: string;
  paginaAtual: number;
  totalPaginas: number;
  bytesRecebidos: number;
  totalBytes: number | null;
  progressoPercentual: number;
}

export interface OpcoesRenderizacaoCanvas {
  zoom: number;
  pixelRatio?: number;
  rotacao?: RotacaoPagina;
  corFundo?: string;
}

export interface ResultadoImportacaoPdf {
  sourceId: string;
  documento: Documento;
  paginas: Pagina[];
  cleanBytes: Uint8Array;
  totalBlocosTextoNativo: number;
}

export interface ResultadoDownloadPdf {
  bytes: Uint8Array;
  filename: string;
  tamanhoBytes: number;
  urlOrigem: string;
}

export type ModoImportacaoPdf = 'replace' | 'merge';

export interface ArquivoExtraidoDrop {
  pdfs: File[];
  imagens: File[];
  projetos: File[];
  ignorados: File[];
}

export function criarDocumentoDeProjeto(projeto: Projeto): Documento {
  return {
    id: projeto.id,
    nome: projeto.name,
    origem: projeto.origem ?? (projeto.pdfSourceIds.length > 0 ? 'arquivo-local' : 'modelo'),
    totalPaginas: projeto.pages.length,
    paginas: projeto.pages,
    fontesPdfIds: projeto.pdfSourceIds,
    metadados: projeto.metadados,
    carregadoEm: projeto.updatedAt,
  };
}

export function indexarElementosPorPagina(paginas: Pagina[]): Record<string, Elemento[]> {
  const mapa: Record<string, Elemento[]> = {};
  for (const pagina of paginas) {
    mapa[pagina.id] = pagina.elements;
  }
  return mapa;
}
