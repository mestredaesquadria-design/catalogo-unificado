import { create } from 'zustand';
import { buildProposalTemplate, createBlankPage, createId } from '../data/templates';
import { alignElements, type AlignMode } from '../lib/layoutUtils';
import { SNAP_MARGIN_DEFAULT_PT } from '../lib/snapGuides';
import {
  calcularProximoZoom,
  liberarCachePdfJs,
  limitarZoom,
  obterPaginaAnterior,
  obterProximaPagina,
} from '../services/pdfService';
import type { ToolPanelId } from '../types/studio';
import {
  criarDocumentoDeProjeto,
  indexarElementosPorPagina,
  type Documento,
  type Elemento,
  type OrigemDocumento,
  type Pagina,
  type PosicaoPan,
  type Projeto,
  type RotacaoPagina,
} from '../types/types';

const MAX_HISTORY = 40;
const STORAGE_KEY_ELEMENTS_PREFIX = 'pdf-design-pro:elementos:v1:';
const STORAGE_KEY_LAST_PROJECT = 'pdf-design-pro:ultimo-projeto:v1';

export type FerramentaAtiva = ToolPanelId;

function clonarPaginas(paginas: Pagina[]): Pagina[] {
  return structuredClone(paginas);
}

function criarProjetoInicial(): Projeto {
  const agora = Date.now();
  const paginas = buildProposalTemplate();
  return {
    id: createId('proj'),
    name: 'Proposta Edifício Horizonte',
    createdAt: agora,
    updatedAt: agora,
    pages: paginas,
    pdfSourceIds: [],
    origem: 'modelo',
  };
}

function salvarElementosNoStorage(
  projetoId: string,
  elementosPorPagina: Record<string, Elemento[]>,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const payload = JSON.stringify({
      projetoId,
      atualizadoEm: Date.now(),
      elementosPorPagina,
    });
    // Evita ultrapassar cota de localStorage quando há imagens base64 muito grandes
    if (payload.length <= 3_500_000) {
      window.localStorage.setItem(`${STORAGE_KEY_ELEMENTS_PREFIX}${projetoId}`, payload);
      window.localStorage.setItem(STORAGE_KEY_LAST_PROJECT, projetoId);
    }
  } catch {
    // Ignora silenciosamente se localStorage estiver indisponível ou cheio
  }
}

function lerElementosDoStorage(projetoId: string): Record<string, Elemento[]> | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_ELEMENTS_PREFIX}${projetoId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      projetoId?: string;
      elementosPorPagina?: Record<string, Elemento[]>;
    };
    if (
      parsed &&
      parsed.projetoId === projetoId &&
      parsed.elementosPorPagina &&
      typeof parsed.elementosPorPagina === 'object'
    ) {
      return parsed.elementosPorPagina;
    }
  } catch {
    // ignora JSON inválido
  }
  return null;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function agendarPersistenciaPorPagina(
  projetoId: string,
  elementosPorPagina: Record<string, Elemento[]>,
): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    salvarElementosNoStorage(projetoId, elementosPorPagina);
    persistTimer = null;
  }, 280);
}

export interface StudioStoreState {
  // Documento / Projeto aberto
  projeto: Projeto;
  documento: Documento;
  paginaAtualId: string;
  paginaAtualIndex: number;
  elementosPorPagina: Record<string, Elemento[]>;
  selecionadosIds: string[];

  // Ferramenta ativa, Snap e Viewport (Zoom e Pan)
  ferramentaAtiva: FerramentaAtiva;
  snapAtivo: boolean;
  margemSnapPt: number;
  zoom: number;
  pan: PosicaoPan;
  modoPan: boolean;

  // Controle de alterações e fontes PDF em memória
  dirty: boolean;
  ultimoAutoSaveEm: number | null;
  fontesPdf: Record<string, Uint8Array>;

  // Histórico Undo / Redo
  historico: Pagina[][];
  indiceHistorico: number;

  // Ações de Projeto / Documento
  definirProjeto: (
    projeto: Projeto,
    opcoes?: { dirty?: boolean; limparFontes?: boolean; restaurarElementosSalvos?: boolean },
  ) => void;
  renomearProjeto: (nome: string) => void;
  marcarSalvo: (updatedAt?: number) => void;
  registrarFontePdf: (sourceId: string, bytes: Uint8Array) => void;
  mesclarPaginasPdf: (sourceId: string, bytes: Uint8Array, novasPaginas: Pagina[]) => void;
  criarNovoEmBranco: (width: number, height: number, label: string) => void;
  abrirDocumentoImportado: (params: {
    nome: string;
    paginas: Pagina[];
    sourceId: string;
    bytes: Uint8Array;
    origem: OrigemDocumento;
    urlOrigem?: string;
  }) => void;

  // Persistência por página
  persistirElementosAgora: () => void;
  restaurarElementosDaPagina: (projetoId?: string) => boolean;
  limparPersistenciaProjeto: (projetoId?: string) => void;
  obterElementosDaPagina: (pageId: string) => Elemento[];

  // Ações de Páginas e Navegação
  atualizarPaginas: (updater: (paginas: Pagina[]) => Pagina[], commit?: boolean) => void;
  atualizarPaginaAtual: (updater: (pagina: Pagina) => Pagina, commit?: boolean) => void;
  definirFundoPagina: (
    patch: Partial<
      Pick<Pagina, 'backgroundColor' | 'backgroundGradient' | 'backgroundImage' | 'backgroundOpacity'>
    >,
    commit?: boolean,
  ) => void;
  irParaPagina: (index: number) => void;
  irParaPaginaPorId: (pageId: string) => void;
  proximaPagina: () => void;
  paginaAnterior: () => void;
  adicionarPaginaEmBranco: () => Pagina;
  duplicarPagina: (pageId: string) => string | null;
  girarPaginas: (pageIds: string[]) => void;
  excluirPaginas: (pageIds: string[]) => boolean;
  reordenarPaginas: (fromIndex: number, toIndex: number) => void;

  // Ações de Elementos por Página
  definirSelecionados: (ids: string[]) => void;
  definirElementosDaPagina: (pageId: string, elementos: Elemento[], commit?: boolean) => void;
  adicionarElementos: (novos: Elemento[], selecionar?: boolean) => void;
  atualizarElemento: (id: string, patch: Partial<Elemento>, commit?: boolean) => void;
  atualizarMultiplosElementos: (
    patches: Array<{ id: string; patch: Partial<Elemento> }>,
    commit?: boolean,
  ) => void;
  removerElementos: (ids: string[]) => void;
  duplicarSelecionados: () => Elemento[];
  alternarBloqueioElemento: (id: string) => void;
  alternarVisibilidadeElemento: (id: string) => void;
  alinharSelecionados: (mode: AlignMode) => void;
  reordenarCamada: (id: string, direcao: 'front' | 'back' | 'up' | 'down') => void;
  moverElementoParaIndice: (id: string, novoIndice: number) => void;

  // Ações de Ferramenta, Snap, Zoom e Pan
  setFerramentaAtiva: (ferramenta: FerramentaAtiva) => void;
  setSnapAtivo: (ativo: boolean) => void;
  setMargemSnapPt: (margem: number) => void;
  setZoom: (zoom: number) => void;
  zoomIn: (passo?: number) => void;
  zoomOut: (passo?: number) => void;
  setPan: (pan: PosicaoPan) => void;
  moverPan: (dx: number, dy: number) => void;
  resetPan: () => void;
  setModoPan: (ativo: boolean) => void;

  // Histórico
  desfazer: () => void;
  refazer: () => void;
}

const projetoInicial = criarProjetoInicial();

function empurrarHistorico(
  historico: Pagina[][],
  indice: number,
  proximasPaginas: Pagina[],
): { historico: Pagina[][]; indiceHistorico: number } {
  const cortado = historico.slice(0, indice + 1);
  cortado.push(clonarPaginas(proximasPaginas));
  if (cortado.length > MAX_HISTORY) {
    cortado.shift();
  }
  return {
    historico: cortado,
    indiceHistorico: cortado.length - 1,
  };
}

function resolverIndicePagina(paginas: Pagina[], pageId: string): { id: string; index: number } {
  if (!paginas.length) return { id: '', index: 0 };
  const idx = paginas.findIndex((p) => p.id === pageId);
  if (idx >= 0) return { id: paginas[idx].id, index: idx };
  return { id: paginas[0].id, index: 0 };
}

export const useStudioStore = create<StudioStoreState>((set, get) => ({
  projeto: projetoInicial,
  documento: criarDocumentoDeProjeto(projetoInicial),
  paginaAtualId: projetoInicial.pages[0]?.id ?? '',
  paginaAtualIndex: 0,
  elementosPorPagina: indexarElementosPorPagina(projetoInicial.pages),
  selecionadosIds: [],

  ferramentaAtiva: 'templates',
  snapAtivo: true,
  margemSnapPt: SNAP_MARGIN_DEFAULT_PT,
  zoom: 0.78,
  pan: { x: 0, y: 0 },
  modoPan: false,

  dirty: false,
  ultimoAutoSaveEm: null,
  fontesPdf: {},

  historico: [clonarPaginas(projetoInicial.pages)],
  indiceHistorico: 0,

  definirProjeto: (projetoEntrada, opcoes) =>
    set((state) => {
      if (opcoes?.limparFontes) {
        liberarCachePdfJs();
      }
      let projeto = projetoEntrada;
      if (opcoes?.restaurarElementosSalvos) {
        const salvos = lerElementosDoStorage(projetoEntrada.id);
        if (salvos) {
          projeto = {
            ...projetoEntrada,
            pages: projetoEntrada.pages.map((p) =>
              Array.isArray(salvos[p.id]) ? { ...p, elements: salvos[p.id] } : p,
            ),
          };
        }
      }
      const firstId = projeto.pages[0]?.id ?? '';
      const mapa = indexarElementosPorPagina(projeto.pages);
      agendarPersistenciaPorPagina(projeto.id, mapa);
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: firstId,
        paginaAtualIndex: 0,
        elementosPorPagina: mapa,
        selecionadosIds: [],
        pan: { x: 0, y: 0 },
        dirty: opcoes?.dirty ?? false,
        fontesPdf: opcoes?.limparFontes ? {} : state.fontesPdf,
        historico: [clonarPaginas(projeto.pages)],
        indiceHistorico: 0,
      };
    }),

  renomearProjeto: (nome) =>
    set((state) => {
      const limpo = nome.trim();
      if (!limpo) return state;
      const projeto: Projeto = { ...state.projeto, name: limpo, updatedAt: Date.now() };
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        dirty: true,
      };
    }),

  marcarSalvo: (updatedAt) =>
    set((state) => {
      const ts = updatedAt ?? Date.now();
      const projeto: Projeto = {
        ...state.projeto,
        updatedAt: ts,
      };
      salvarElementosNoStorage(projeto.id, state.elementosPorPagina);
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        dirty: false,
        ultimoAutoSaveEm: ts,
      };
    }),

  registrarFontePdf: (sourceId, bytes) =>
    set((state) => ({
      fontesPdf: { ...state.fontesPdf, [sourceId]: new Uint8Array(bytes) },
    })),

  abrirDocumentoImportado: ({ nome, paginas, sourceId, bytes, origem, urlOrigem }) =>
    set((state) => {
      const agora = Date.now();
      const projeto: Projeto = {
        id: createId('proj'),
        name: nome,
        createdAt: agora,
        updatedAt: agora,
        pages: paginas,
        pdfSourceIds: [sourceId],
        origem,
        metadados: {
          tamanhoBytes: bytes.byteLength,
          urlOrigem,
        },
      };
      const mapa = indexarElementosPorPagina(paginas);
      agendarPersistenciaPorPagina(projeto.id, mapa);
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: paginas[0]?.id ?? '',
        paginaAtualIndex: 0,
        elementosPorPagina: mapa,
        selecionadosIds: [],
        pan: { x: 0, y: 0 },
        dirty: true,
        fontesPdf: { ...state.fontesPdf, [sourceId]: new Uint8Array(bytes) },
        historico: [clonarPaginas(paginas)],
        indiceHistorico: 0,
      };
    }),

  mesclarPaginasPdf: (sourceId, bytes, novasPaginas) =>
    set((state) => {
      if (!novasPaginas.length) return state;
      const mergedPages = [...state.projeto.pages, ...novasPaginas];
      const nextSourceIds = state.projeto.pdfSourceIds.includes(sourceId)
        ? state.projeto.pdfSourceIds
        : [...state.projeto.pdfSourceIds, sourceId];
      const projeto: Projeto = {
        ...state.projeto,
        pages: mergedPages,
        pdfSourceIds: nextSourceIds,
        updatedAt: Date.now(),
      };
      const hist = empurrarHistorico(state.historico, state.indiceHistorico, mergedPages);
      const destinoId = novasPaginas[0].id;
      const destinoIdx = state.projeto.pages.length;
      const mapa = indexarElementosPorPagina(mergedPages);
      agendarPersistenciaPorPagina(projeto.id, mapa);

      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: destinoId,
        paginaAtualIndex: destinoIdx,
        elementosPorPagina: mapa,
        selecionadosIds: [],
        pan: { x: 0, y: 0 },
        dirty: true,
        fontesPdf: { ...state.fontesPdf, [sourceId]: new Uint8Array(bytes) },
        ...hist,
      };
    }),

  criarNovoEmBranco: (width, height, label) => {
    const pagina = createBlankPage(width, height, 'Página 1');
    const agora = Date.now();
    get().definirProjeto(
      {
        id: createId('proj'),
        name: `Novo ${label}`,
        createdAt: agora,
        updatedAt: agora,
        pages: [pagina],
        pdfSourceIds: [],
        origem: 'branco',
      },
      { dirty: true },
    );
  },

  persistirElementosAgora: () => {
    const { projeto, elementosPorPagina } = get();
    salvarElementosNoStorage(projeto.id, elementosPorPagina);
    set({ ultimoAutoSaveEm: Date.now() });
  },

  restaurarElementosDaPagina: (projetoId) => {
    const state = get();
    const idAlvo = projetoId ?? state.projeto.id;
    const salvos = lerElementosDoStorage(idAlvo);
    if (!salvos) return false;
    state.atualizarPaginas(
      (paginas) =>
        paginas.map((p) => (Array.isArray(salvos[p.id]) ? { ...p, elements: salvos[p.id] } : p)),
      true,
    );
    return true;
  },

  limparPersistenciaProjeto: (projetoId) => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const idAlvo = projetoId ?? get().projeto.id;
    try {
      window.localStorage.removeItem(`${STORAGE_KEY_ELEMENTS_PREFIX}${idAlvo}`);
    } catch {
      // ignora
    }
  },

  obterElementosDaPagina: (pageId) => {
    return get().elementosPorPagina[pageId] ?? [];
  },

  atualizarPaginas: (updater, commit = true) =>
    set((state) => {
      const proximas = updater(state.projeto.pages);
      const projeto: Projeto = {
        ...state.projeto,
        pages: proximas,
        updatedAt: Date.now(),
      };
      const atual = resolverIndicePagina(proximas, state.paginaAtualId);
      const mapa = indexarElementosPorPagina(proximas);
      const hist = commit
        ? empurrarHistorico(state.historico, state.indiceHistorico, proximas)
        : { historico: state.historico, indiceHistorico: state.indiceHistorico };

      if (commit) {
        agendarPersistenciaPorPagina(projeto.id, mapa);
      }

      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: atual.id,
        paginaAtualIndex: atual.index,
        elementosPorPagina: mapa,
        dirty: true,
        ...hist,
      };
    }),

  atualizarPaginaAtual: (updater, commit = true) => {
    const { paginaAtualId, atualizarPaginas } = get();
    atualizarPaginas(
      (paginas) => paginas.map((p) => (p.id === paginaAtualId ? updater(p) : p)),
      commit,
    );
  },

  definirFundoPagina: (patch, commit = true) => {
    get().atualizarPaginaAtual((pagina) => ({ ...pagina, ...patch }), commit);
  },

  irParaPagina: (index) =>
    set((state) => {
      const total = state.projeto.pages.length;
      if (total === 0) return state;
      const safeIndex = Math.max(0, Math.min(total - 1, index));
      const target = state.projeto.pages[safeIndex];
      return {
        paginaAtualId: target.id,
        paginaAtualIndex: safeIndex,
        selecionadosIds: [],
        pan: { x: 0, y: 0 },
      };
    }),

  irParaPaginaPorId: (pageId) =>
    set((state) => {
      const idx = state.projeto.pages.findIndex((p) => p.id === pageId);
      if (idx < 0) return state;
      return {
        paginaAtualId: pageId,
        paginaAtualIndex: idx,
        selecionadosIds: [],
        pan: { x: 0, y: 0 },
      };
    }),

  proximaPagina: () => {
    const { paginaAtualIndex, projeto, irParaPagina } = get();
    const proximo = obterProximaPagina(paginaAtualIndex, projeto.pages.length);
    if (proximo !== paginaAtualIndex) irParaPagina(proximo);
  },

  paginaAnterior: () => {
    const { paginaAtualIndex, irParaPagina } = get();
    const anterior = obterPaginaAnterior(paginaAtualIndex);
    if (anterior !== paginaAtualIndex) irParaPagina(anterior);
  },

  adicionarPaginaEmBranco: () => {
    const { projeto, paginaAtualIndex, atualizarPaginas, irParaPaginaPorId } = get();
    const ref = projeto.pages[paginaAtualIndex] ?? projeto.pages[0];
    const nova = createBlankPage(
      ref?.width ?? 595,
      ref?.height ?? 842,
      `Página ${projeto.pages.length + 1}`,
    );
    atualizarPaginas((paginas) => [...paginas, nova], true);
    irParaPaginaPorId(nova.id);
    return nova;
  },

  duplicarPagina: (pageId) => {
    const novoId = createId('page');
    let criada = false;
    get().atualizarPaginas((paginas) => {
      const idx = paginas.findIndex((p) => p.id === pageId);
      if (idx < 0) return paginas;
      const copia = structuredClone(paginas[idx]);
      copia.id = novoId;
      copia.name = `${copia.name} (cópia)`;
      copia.elements = copia.elements.map((e) => ({ ...e, id: createId() }));
      const next = [...paginas];
      next.splice(idx + 1, 0, copia);
      criada = true;
      return next;
    }, true);
    if (criada) {
      get().irParaPaginaPorId(novoId);
      return novoId;
    }
    return null;
  },

  girarPaginas: (pageIds) => {
    const setIds = new Set(pageIds);
    get().atualizarPaginas(
      (paginas) =>
        paginas.map((p) =>
          setIds.has(p.id)
            ? { ...p, rotation: ((p.rotation + 90) % 360) as RotacaoPagina }
            : p,
        ),
      true,
    );
  },

  excluirPaginas: (pageIds) => {
    const { projeto, paginaAtualId, atualizarPaginas } = get();
    const setIds = new Set(pageIds);
    if (projeto.pages.length - setIds.size < 1) return false;
    const restantes = projeto.pages.filter((p) => !setIds.has(p.id));
    atualizarPaginas(() => restantes, true);
    if (setIds.has(paginaAtualId)) {
      set({
        paginaAtualId: restantes[0].id,
        paginaAtualIndex: 0,
        selecionadosIds: [],
      });
    } else {
      set({ selecionadosIds: [] });
    }
    return true;
  },

  reordenarPaginas: (fromIndex, toIndex) => {
    get().atualizarPaginas((paginas) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= paginas.length ||
        toIndex >= paginas.length ||
        fromIndex === toIndex
      ) {
        return paginas;
      }
      const next = [...paginas];
      const [movida] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, movida);
      return next;
    }, true);
  },

  definirSelecionados: (ids) => set({ selecionadosIds: ids }),

  definirElementosDaPagina: (pageId, elementos, commit = true) => {
    get().atualizarPaginas(
      (paginas) => paginas.map((p) => (p.id === pageId ? { ...p, elements: elementos } : p)),
      commit,
    );
  },

  adicionarElementos: (novos, selecionar = true) => {
    if (!novos.length) return;
    get().atualizarPaginaAtual(
      (pagina) => ({ ...pagina, elements: [...pagina.elements, ...novos] }),
      true,
    );
    if (selecionar) {
      set({ selecionadosIds: novos.map((e) => e.id) });
    }
  },

  atualizarElemento: (id, patch, commit = true) => {
    get().atualizarPaginaAtual(
      (pagina) => ({
        ...pagina,
        elements: pagina.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
      }),
      commit,
    );
  },

  atualizarMultiplosElementos: (patches, commit = true) => {
    const mapa = new Map(patches.map((item) => [item.id, item.patch]));
    get().atualizarPaginaAtual(
      (pagina) => ({
        ...pagina,
        elements: pagina.elements.map((el) => {
          const patch = mapa.get(el.id);
          return patch ? { ...el, ...patch } : el;
        }),
      }),
      commit,
    );
  },

  removerElementos: (ids) => {
    if (!ids.length) return;
    const delSet = new Set(ids);
    get().atualizarPaginaAtual((pagina) => {
      const restaurar = new Set(
        pagina.elements
          .filter((e) => delSet.has(e.id) && e.originalPdfBlockId)
          .map((e) => e.originalPdfBlockId!),
      );
      return {
        ...pagina,
        nativeTextBlocks: pagina.nativeTextBlocks?.map((b) =>
          restaurar.has(b.id) ? { ...b, edited: false } : b,
        ),
        elements: pagina.elements.filter((e) => !delSet.has(e.id)),
      };
    }, true);
    set((state) => ({
      selecionadosIds: state.selecionadosIds.filter((x) => !delSet.has(x)),
    }));
  },

  duplicarSelecionados: () => {
    const { projeto, paginaAtualIndex, selecionadosIds, adicionarElementos } = get();
    const pagina = projeto.pages[paginaAtualIndex];
    if (!pagina || !selecionadosIds.length) return [];
    const copias: Elemento[] = [];
    for (const el of pagina.elements) {
      if (selecionadosIds.includes(el.id)) {
        copias.push({
          ...structuredClone(el),
          id: createId(),
          name: `${el.name} (cópia)`,
          x: Math.round(el.x + 18),
          y: Math.round(el.y + 18),
          isNativePdfEdit: false,
          originalPdfBlockId: undefined,
          maskRect: undefined,
          locked: false,
        });
      }
    }
    if (copias.length) {
      adicionarElementos(copias, true);
    }
    return copias;
  },

  alternarBloqueioElemento: (id) => {
    get().atualizarPaginaAtual(
      (pagina) => ({
        ...pagina,
        elements: pagina.elements.map((el) =>
          el.id === id ? { ...el, locked: !el.locked } : el,
        ),
      }),
      true,
    );
  },

  alternarVisibilidadeElemento: (id) => {
    get().atualizarPaginaAtual(
      (pagina) => ({
        ...pagina,
        elements: pagina.elements.map((el) =>
          el.id === id ? { ...el, visible: el.visible === false ? true : false } : el,
        ),
      }),
      true,
    );
  },

  alinharSelecionados: (mode) => {
    const { selecionadosIds, atualizarPaginaAtual } = get();
    if (!selecionadosIds.length) return;
    atualizarPaginaAtual(
      (pagina) => ({
        ...pagina,
        elements: alignElements(pagina.elements, selecionadosIds, pagina.width, pagina.height, mode),
      }),
      true,
    );
  },

  reordenarCamada: (id, direcao) => {
    get().atualizarPaginaAtual((pagina) => {
      const lista = [...pagina.elements];
      const idx = lista.findIndex((e) => e.id === id);
      if (idx < 0) return pagina;
      const [item] = lista.splice(idx, 1);
      if (direcao === 'front') lista.push(item);
      else if (direcao === 'back') lista.unshift(item);
      else if (direcao === 'up') lista.splice(Math.min(lista.length, idx + 1), 0, item);
      else lista.splice(Math.max(0, idx - 1), 0, item);
      return { ...pagina, elements: lista };
    }, true);
  },

  moverElementoParaIndice: (id, novoIndice) => {
    get().atualizarPaginaAtual((pagina) => {
      const lista = [...pagina.elements];
      const idx = lista.findIndex((e) => e.id === id);
      if (idx < 0) return pagina;
      const destino = Math.max(0, Math.min(lista.length - 1, novoIndice));
      if (idx === destino) return pagina;
      const [item] = lista.splice(idx, 1);
      lista.splice(destino, 0, item);
      return { ...pagina, elements: lista };
    }, true);
  },

  setFerramentaAtiva: (ferramenta) =>
    set({
      ferramentaAtiva: ferramenta,
      modoPan: ferramenta === 'hand',
    }),

  setSnapAtivo: (ativo) => set({ snapAtivo: ativo }),

  setMargemSnapPt: (margem) =>
    set({ margemSnapPt: Math.max(0, Math.min(144, Math.round(margem))) }),

  setZoom: (zoom) => set({ zoom: limitarZoom(zoom) }),

  zoomIn: (passo) =>
    set((state) => ({ zoom: calcularProximoZoom(state.zoom, 'in', passo) })),

  zoomOut: (passo) =>
    set((state) => ({ zoom: calcularProximoZoom(state.zoom, 'out', passo) })),

  setPan: (pan) => set({ pan: { x: Math.round(pan.x), y: Math.round(pan.y) } }),

  moverPan: (dx, dy) =>
    set((state) => ({
      pan: {
        x: Math.round(state.pan.x + dx),
        y: Math.round(state.pan.y + dy),
      },
    })),

  resetPan: () => set({ pan: { x: 0, y: 0 } }),

  setModoPan: (ativo) =>
    set((state) => ({
      modoPan: ativo,
      ferramentaAtiva: ativo ? 'hand' : state.ferramentaAtiva === 'hand' ? 'select' : state.ferramentaAtiva,
    })),

  desfazer: () =>
    set((state) => {
      if (state.indiceHistorico <= 0) return state;
      const proximoIndice = state.indiceHistorico - 1;
      const snapshot = clonarPaginas(state.historico[proximoIndice]);
      const projeto: Projeto = {
        ...state.projeto,
        pages: snapshot,
        updatedAt: Date.now(),
      };
      const atual = resolverIndicePagina(snapshot, state.paginaAtualId);
      const mapa = indexarElementosPorPagina(snapshot);
      agendarPersistenciaPorPagina(projeto.id, mapa);
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: atual.id,
        paginaAtualIndex: atual.index,
        elementosPorPagina: mapa,
        selecionadosIds: [],
        indiceHistorico: proximoIndice,
        dirty: true,
      };
    }),

  refazer: () =>
    set((state) => {
      if (state.indiceHistorico >= state.historico.length - 1) return state;
      const proximoIndice = state.indiceHistorico + 1;
      const snapshot = clonarPaginas(state.historico[proximoIndice]);
      const projeto: Projeto = {
        ...state.projeto,
        pages: snapshot,
        updatedAt: Date.now(),
      };
      const atual = resolverIndicePagina(snapshot, state.paginaAtualId);
      const mapa = indexarElementosPorPagina(snapshot);
      agendarPersistenciaPorPagina(projeto.id, mapa);
      return {
        projeto,
        documento: criarDocumentoDeProjeto(projeto),
        paginaAtualId: atual.id,
        paginaAtualIndex: atual.index,
        elementosPorPagina: mapa,
        selecionadosIds: [],
        indiceHistorico: proximoIndice,
        dirty: true,
      };
    }),
}));
