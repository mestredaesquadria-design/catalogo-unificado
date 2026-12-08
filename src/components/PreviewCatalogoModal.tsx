import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  GripVertical,
  Loader2,
  Pencil,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CatalogoImportado,
  ConfigFormatoLinha,
  ConfigRodape,
  DadosIdentificacaoPagina,
  EdicaoPagina,
  ModeloPdf,
  PaginaReservada,
} from '../types/catalogo';
import {
  calcularQuantidadePaginasSumario,
  formatarTextoRodape,
  limparNomeLinha,
  resolverLinhaPagina,
  resolverRodape,
  resolverSeloCodigo,
} from '../services/catalogoBuilderService';
import { renderizarPaginaEmCanvas } from '../services/catalogoPdfService';
import { edicaoPaginaVazia, temEdicaoNaPagina } from '../services/edicaoPaginaService';
import { PageCanvasEditor, type AreaNormalizada } from './PageCanvasEditor';

interface SlidePreview {
  chave: string;
  tipo: 'capa' | 'sumario' | 'perfil' | 'reservada';
  numeroFinal: number;
  titulo: string;
  subtitulo: string;
  pageId?: string;
  catalogoId?: string;
  numeroOriginal?: number;
  miniaturaUrl?: string;
  indiceSumario?: number;
  observacaoReservada?: string;
  ordemIdx?: number;
}

interface PreviewCatalogoModalProps {
  aberto: boolean;
  modelo: ModeloPdf | null;
  formato: ConfigFormatoLinha;
  tituloCatalogo: string;
  catalogos: CatalogoImportado[];
  idsSelecionados: string[];
  paginasReservadas: PaginaReservada[];
  identificacoes: Record<string, DadosIdentificacaoPagina>;
  edicoesPorPagina: Record<string, EdicaoPagina>;
  paginasCorrigidasPng: Record<string, Uint8Array>;
  paginaInicialId?: string | null;
  modoEditarInicial?: boolean;
  ocupadoAssistente?: boolean;
  onFechar: () => void;
  onAtualizarEdicao: (pageId: string, nova: EdicaoPagina) => void;
  onAtualizarTipologia: (pageId: string, novaTipologia: string) => void;
  onAtualizarRodapeGlobal: (rodape: ConfigRodape) => void;
  onExcluirPagina: (pageId: string, catalogoId?: string) => void;
  onReordenarSelecionadas?: (novaOrdem: string[]) => void;
  onDetectarEColorirIa: (
    pageId: string,
    alvo: 'codigo' | 'peso' | 'ambos',
    cores: {
      corCodFundo: string;
      corCodTexto: string;
      corPesoFundo: string;
      corPesoTexto: string;
      soCorTexto: boolean;
    },
  ) => Promise<void>;
  onEnviarAssistentePagina: (
    texto: string,
    pageId: string,
    area: AreaNormalizada | null,
  ) => Promise<string>;
  onGerarAgora: () => void;
}

export const PreviewCatalogoModal: React.FC<PreviewCatalogoModalProps> = ({
  aberto,
  modelo,
  formato,
  tituloCatalogo,
  catalogos,
  idsSelecionados,
  paginasReservadas,
  identificacoes,
  edicoesPorPagina,
  paginasCorrigidasPng,
  paginaInicialId,
  modoEditarInicial = false,
  ocupadoAssistente = false,
  onFechar,
  onAtualizarEdicao,
  onAtualizarTipologia,
  onAtualizarRodapeGlobal,
  onExcluirPagina,
  onReordenarSelecionadas,
  onDetectarEColorirIa,
  onEnviarAssistentePagina,
  onGerarAgora,
}) => {
  const [indiceAtual, setIndiceAtual] = useState(0);
  const [modoEditar, setModoEditar] = useState(modoEditarInicial);
  const [mostrarPainelRodape, setMostrarPainelRodape] = useState(false);
  const [areaSelecionada, setAreaSelecionada] = useState<AreaNormalizada | null>(null);
  const [pedidoIa, setPedidoIa] = useState('');
  const [enviandoIa, setEnviandoIa] = useState(false);
  const [respostaIaRapida, setRespostaIaRapida] = useState('');
  const [confirmandoExcluirId, setConfirmandoExcluirId] = useState<string | null>(null);

  const canvasCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const [baseCanvas, setBaseCanvas] = useState<HTMLCanvasElement | null>(null);
  const [carregandoCanvas, setCarregandoCanvas] = useState(false);

  const rodapeCfg = useMemo(() => resolverRodape(formato.rodape), [formato.rodape]);
  const seloCfg = useMemo(() => resolverSeloCodigo(formato.seloCodigo), [formato.seloCodigo]);

  const sidebarRef = useRef<HTMLElement | null>(null);
  const [dragSlide, setDragSlide] = useState<{
    deIdx: number;
    paraIdx: number;
    titulo: string;
    x: number;
    y: number;
  } | null>(null);
  const dragSlideRef = useRef<{
    deIdx: number;
    paraIdx: number;
    titulo: string;
    pageId: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    ativo: boolean;
    pointerId: number;
  } | null>(null);
  const suprimirCliqueSlideRef = useRef(false);
  const acompanharChaveRef = useRef<string | null>(null);

  const idsValidosSelecionados = useMemo(() => {
    const resSet = new Set(paginasReservadas.map((r) => r.id));
    const pagSet = new Set<string>();
    for (const c of catalogos) {
      for (const p of c.paginas) pagSet.add(p.id);
    }
    const vistos = new Set<string>();
    const lista: string[] = [];
    for (const id of idsSelecionados) {
      if (vistos.has(id)) continue;
      if (resSet.has(id) || pagSet.has(id)) {
        vistos.add(id);
        lista.push(id);
      }
    }
    return lista;
  }, [idsSelecionados, paginasReservadas, catalogos]);

  const paginasSumario = useMemo(() => {
    if (!modelo) return 1;
    return calcularQuantidadePaginasSumario(idsValidosSelecionados.length, modelo, formato);
  }, [modelo, idsValidosSelecionados.length, formato]);

  const slides: SlidePreview[] = useMemo(() => {
    const lista: SlidePreview[] = [];
    if (modelo) {
      lista.push({
        chave: 'capa',
        tipo: 'capa',
        numeroFinal: 1,
        titulo: 'Capa',
        subtitulo: modelo.nomeArquivo,
        miniaturaUrl: modelo.capaImagemUrl,
      });
    }
    const baseSum = modelo ? 2 : 1;
    for (let s = 0; s < paginasSumario; s++) {
      lista.push({
        chave: `sum_${s}`,
        tipo: 'sumario',
        numeroFinal: baseSum + s,
        titulo: paginasSumario > 1 ? `Sumário (${s + 1}/${paginasSumario})` : 'Sumário',
        subtitulo: `${idsValidosSelecionados.length} ${idsValidosSelecionados.length === 1 ? 'item' : 'itens'}`,
        indiceSumario: s,
      });
    }

    const resMap = new Map(paginasReservadas.map((r) => [r.id, r]));
    const pagMap = new Map<
      string,
      { cat: CatalogoImportado; pag: CatalogoImportado['paginas'][number] }
    >();
    for (const c of catalogos) {
      for (const p of c.paginas) {
        pagMap.set(p.id, { cat: c, pag: p });
      }
    }

    let contagemPerfis = 0;
    idsValidosSelecionados.forEach((id, ordemIdx) => {
      const res = resMap.get(id);
      if (res) {
        contagemPerfis++;
        const numeroFinal = (modelo ? 1 : 0) + paginasSumario + contagemPerfis;
        lista.push({
          chave: id,
          tipo: 'reservada',
          numeroFinal,
          titulo: res.titulo || 'Página reservada',
          subtitulo: 'Reservada (futura)',
          pageId: id,
          observacaoReservada: res.observacao,
          ordemIdx,
        });
        return;
      }
      const found = pagMap.get(id);
      if (!found) return;
      contagemPerfis++;
      const numeroFinal = (modelo ? 1 : 0) + paginasSumario + contagemPerfis;
      const ident = identificacoes[id];
      lista.push({
        chave: id,
        tipo: 'perfil',
        numeroFinal,
        titulo: ident?.perfil?.trim() || `Página ${found.pag.numeroPagina}`,
        subtitulo: found.cat.nomeExibicao,
        pageId: id,
        catalogoId: found.cat.id,
        numeroOriginal: found.pag.numeroPagina,
        miniaturaUrl: found.pag.miniaturaUrl,
        ordemIdx,
      });
    });

    return lista;
  }, [modelo, paginasSumario, idsValidosSelecionados, paginasReservadas, catalogos, identificacoes]);

  const idsValidosRef = useRef<string[]>(idsValidosSelecionados);
  idsValidosRef.current = idsValidosSelecionados;
  const onReordenarRef = useRef(onReordenarSelecionadas);
  onReordenarRef.current = onReordenarSelecionadas;

  const moverSlideOrdem = (de: number, para: number, focarPageId?: string) => {
    const fn = onReordenarRef.current;
    if (!fn) return;
    const lista = idsValidosRef.current;
    if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return;
    const copia = [...lista];
    const [item] = copia.splice(de, 1);
    copia.splice(para, 0, item);
    if (focarPageId) {
      acompanharChaveRef.current = focarPageId;
    }
    fn(copia);
  };

  useEffect(() => {
    const alvo = acompanharChaveRef.current;
    if (!alvo) return;
    const novoIdx = slides.findIndex((s) => s.chave === alvo);
    acompanharChaveRef.current = null;
    if (novoIdx >= 0) {
      setIndiceAtual(novoIdx);
    }
  }, [slides]);

  useEffect(() => {
    if (!aberto) return;
    let rafId = 0;

    const autoScrollSidebar = () => {
      const p = dragSlideRef.current;
      const el = sidebarRef.current;
      if (!p || !p.ativo || !el) {
        rafId = 0;
        return;
      }
      const r = el.getBoundingClientRect();
      const margem = 52;
      if (p.y < r.top + margem) {
        el.scrollTop -= 9;
      } else if (p.y > r.bottom - margem) {
        el.scrollTop += 9;
      }
      rafId = window.requestAnimationFrame(autoScrollSidebar);
    };

    const encontrarAlvoSidebar = (clientY: number, fallback: number): number => {
      const nos = Array.from(document.querySelectorAll<HTMLElement>('[data-preview-sort-idx]'));
      if (nos.length === 0) return fallback;
      let melhorIdx = fallback;
      let melhorDist = Infinity;
      for (const no of nos) {
        const idx = Number(no.getAttribute('data-preview-sort-idx'));
        if (!Number.isInteger(idx) || idx < 0) continue;
        const r = no.getBoundingClientRect();
        if (clientY >= r.top && clientY <= r.bottom) return idx;
        const cy = (r.top + r.bottom) / 2;
        const d = Math.abs(clientY - cy);
        if (d < melhorDist) {
          melhorDist = d;
          melhorIdx = idx;
        }
      }
      return melhorIdx;
    };

    const onMove = (e: PointerEvent) => {
      const p = dragSlideRef.current;
      if (!p || e.pointerId !== p.pointerId) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (!p.ativo) {
        if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 6) return;
        p.ativo = true;
        suprimirCliqueSlideRef.current = true;
        document.body.style.userSelect = 'none';
        if (!rafId) rafId = window.requestAnimationFrame(autoScrollSidebar);
      }
      if (e.cancelable) e.preventDefault();
      const novoAlvo = encontrarAlvoSidebar(e.clientY, p.paraIdx);
      p.paraIdx = novoAlvo;
      setDragSlide({
        deIdx: p.deIdx,
        paraIdx: novoAlvo,
        titulo: p.titulo,
        x: e.clientX,
        y: e.clientY,
      });
    };

    const encerrar = (aplicar: boolean, pointerId?: number) => {
      const p = dragSlideRef.current;
      if (!p) return;
      if (pointerId !== undefined && pointerId !== p.pointerId) return;
      dragSlideRef.current = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.body.style.userSelect = '';
      if (p.ativo) {
        if (aplicar && p.deIdx !== p.paraIdx) {
          moverSlideOrdem(p.deIdx, p.paraIdx, p.pageId);
        }
        setDragSlide(null);
        window.setTimeout(() => {
          suprimirCliqueSlideRef.current = false;
        }, 80);
      }
    };

    const onUp = (e: PointerEvent) => encerrar(true, e.pointerId);
    const onCancel = (e: PointerEvent) => encerrar(false, e.pointerId);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragSlideRef.current?.ativo) encerrar(false);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    };
  }, [aberto]);

  // Posiciona na página solicitada ao abrir
  useEffect(() => {
    if (!aberto) return;
    setModoEditar(modoEditarInicial);
    setRespostaIaRapida('');
    setConfirmandoExcluirId(null);
    if (paginaInicialId) {
      const idx = slides.findIndex((s) => s.pageId === paginaInicialId);
      setIndiceAtual(idx >= 0 ? idx : 0);
    } else {
      setIndiceAtual(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, paginaInicialId, modoEditarInicial]);

  useEffect(() => {
    if (indiceAtual >= slides.length && slides.length > 0) {
      setIndiceAtual(slides.length - 1);
    }
  }, [slides.length, indiceAtual]);

  const slideAtual = slides[indiceAtual] ?? null;

  // Renderiza canvas em alta nitidez da página atual
  useEffect(() => {
    if (!aberto || !slideAtual || slideAtual.tipo !== 'perfil' || !slideAtual.pageId) {
      setBaseCanvas(null);
      return;
    }
    const pageId = slideAtual.pageId;
    const pngOverride = paginasCorrigidasPng[pageId];
    const cacheKey = `${pageId}::${pngOverride ? pngOverride.byteLength : 'orig'}`;
    const cached = canvasCacheRef.current.get(cacheKey);
    if (cached) {
      setBaseCanvas(cached);
      setCarregandoCanvas(false);
      return;
    }

    let cancelado = false;
    setCarregandoCanvas(true);

    const carregar = async () => {
      try {
        let canvas: HTMLCanvasElement;
        if (pngOverride) {
          const blob = new Blob([new Uint8Array(pngOverride)], { type: 'image/png' });
          const url = URL.createObjectURL(blob);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Erro ao abrir imagem.'));
              el.src = url;
            });
            canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            if (ctx) ctx.drawImage(img, 0, 0);
          } finally {
            URL.revokeObjectURL(url);
          }
        } else {
          const cat = catalogos.find((c) => c.id === slideAtual.catalogoId);
          if (!cat || !slideAtual.numeroOriginal) return;
          canvas = await renderizarPaginaEmCanvas(cat.bytes, slideAtual.numeroOriginal, 1300);
        }
        if (cancelado) return;
        // Limita cache a 16 páginas para manter memória leve
        if (canvasCacheRef.current.size > 16) {
          const firstKey = canvasCacheRef.current.keys().next().value;
          if (firstKey) canvasCacheRef.current.delete(firstKey);
        }
        canvasCacheRef.current.set(cacheKey, canvas);
        setBaseCanvas(canvas);
      } catch {
        if (!cancelado) setBaseCanvas(null);
      } finally {
        if (!cancelado) setCarregandoCanvas(false);
      }
    };

    void carregar();
    return () => {
      cancelado = true;
    };
  }, [aberto, slideAtual, catalogos, paginasCorrigidasPng]);

  if (!aberto) return null;

  const itensSumario = slides.filter((s) => s.tipo === 'perfil' || s.tipo === 'reservada');
  const linhasPorSum = Math.max(6, Math.ceil(itensSumario.length / Math.max(1, paginasSumario)));

  const handleEnviarPedidoIa = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = pedidoIa.trim();
    if (!msg || !slideAtual?.pageId || enviandoIa) return;
    setEnviandoIa(true);
    setRespostaIaRapida('');
    acompanharChaveRef.current = slideAtual.pageId;
    try {
      const resp = await onEnviarAssistentePagina(msg, slideAtual.pageId, areaSelecionada);
      setRespostaIaRapida(resp);
      setPedidoIa('');
    } catch (err) {
      setRespostaIaRapida(
        err instanceof Error ? err.message : 'Não foi possível aplicar esse ajuste agora.',
      );
    } finally {
      setEnviandoIa(false);
    }
  };

  const tipologiaAtual =
    slideAtual?.pageId && slideAtual.tipo === 'perfil'
      ? identificacoes[slideAtual.pageId]?.perfil ?? ''
      : slideAtual?.titulo ?? '';

  const linhaCabAtual =
    slideAtual?.pageId && slideAtual.tipo === 'perfil'
      ? resolverLinhaPagina(
          formato.padrao,
          identificacoes[slideAtual.pageId],
          slideAtual.subtitulo,
          slideAtual.numeroFinal,
          tipologiaAtual,
        )
      : tipologiaAtual;

  return (
    <div className="fixed inset-0 z-50 bg-[#F6F7F9] flex flex-col">
      {/* Barra superior */}
      <div className="bg-white border-b border-[#E2E6EC] px-3 sm:px-5 py-2.5 flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onFechar}
          className="px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#1E293B] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>

        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
            Visualizar catálogo antes de gerar
          </h2>
          <p className="text-[11px] text-[#64748B] tabular-nums">
            Página {indiceAtual + 1} de {slides.length} • {slideAtual?.titulo}
          </p>
        </div>

        <div className="flex items-center gap-1 ml-auto sm:ml-2">
          <button
            type="button"
            disabled={indiceAtual <= 0}
            onClick={() => setIndiceAtual((i) => Math.max(0, i - 1))}
            className="p-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
            title="Página anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={indiceAtual >= slides.length - 1}
            onClick={() => setIndiceAtual((i) => Math.min(slides.length - 1, i + 1))}
            className="p-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
            title="Próxima página"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {slideAtual?.tipo === 'perfil' && (
          <div className="inline-flex rounded-lg border border-[#CBD5E1] overflow-hidden bg-[#F8FAFC]">
            <button
              type="button"
              onClick={() => setModoEditar(false)}
              className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                !modoEditar ? 'bg-[#0F172A] text-white' : 'text-[#334155] hover:bg-[#E2E8F0]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Visualizar
            </button>
            <button
              type="button"
              onClick={() => setModoEditar(true)}
              className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                modoEditar ? 'bg-[#1D4ED8] text-white' : 'text-[#334155] hover:bg-[#E2E8F0]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar / Borracha / 3D
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setMostrarPainelRodape((v) => !v)}
          className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
            mostrarPainelRodape
              ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
              : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
          }`}
        >
          Rodapé
        </button>

        <button
          type="button"
          onClick={() => {
            onFechar();
            onGerarAgora();
          }}
          disabled={!modelo || idsSelecionados.length === 0}
          className="px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          GERAR CATÁLOGO
        </button>
      </div>

      {/* Painel rápido de Rodapé (quando aberto) */}
      {mostrarPainelRodape && (
        <div className="bg-[#F8FAFC] border-b border-[#E2E6EC] px-4 py-3 shrink-0">
          <div className="max-w-6xl mx-auto flex flex-wrap items-end gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer py-1.5">
              <input
                type="checkbox"
                checked={rodapeCfg.cobrirRodapeAntigo}
                onChange={(e) =>
                  onAtualizarRodapeGlobal({ ...rodapeCfg, cobrirRodapeAntigo: e.target.checked })
                }
              />
              Apagar número antigo do rodapé
            </label>
            <label className="flex items-center gap-2 text-xs text-[#334155]">
              Altura ({rodapeCfg.alturaCoberturaPct}%)
              <input
                type="range"
                min={2}
                max={15}
                step={0.5}
                value={rodapeCfg.alturaCoberturaPct}
                onChange={(e) =>
                  onAtualizarRodapeGlobal({
                    ...rodapeCfg,
                    alturaCoberturaPct: Number(e.target.value),
                  })
                }
                className="w-24"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer py-1.5">
              <input
                type="checkbox"
                checked={rodapeCfg.mostrarContato}
                onChange={(e) =>
                  onAtualizarRodapeGlobal({ ...rodapeCfg, mostrarContato: e.target.checked })
                }
              />
              Linha de contato
            </label>
            {rodapeCfg.mostrarContato && (
              <>
                <input
                  type="text"
                  value={rodapeCfg.telefone}
                  onChange={(e) =>
                    onAtualizarRodapeGlobal({ ...rodapeCfg, telefone: e.target.value })
                  }
                  placeholder="Telefone / WhatsApp"
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs w-40"
                />
                <input
                  type="text"
                  value={rodapeCfg.email}
                  onChange={(e) =>
                    onAtualizarRodapeGlobal({ ...rodapeCfg, email: e.target.value })
                  }
                  placeholder="E-mail"
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs w-44"
                />
                <input
                  type="text"
                  value={rodapeCfg.endereco}
                  onChange={(e) =>
                    onAtualizarRodapeGlobal({ ...rodapeCfg, endereco: e.target.value })
                  }
                  placeholder="Endereço"
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs w-52"
                />
                <label className="flex items-center gap-1.5 text-xs text-[#334155]">
                  Letra
                  <select
                    value={rodapeCfg.tamanhoFonte}
                    onChange={(e) =>
                      onAtualizarRodapeGlobal({
                        ...rodapeCfg,
                        tamanhoFonte: Number(e.target.value),
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                  >
                    <option value={7}>Pequena (7)</option>
                    <option value={8.5}>Normal (8,5)</option>
                    <option value={10}>Média (10)</option>
                    <option value={12}>Grande (12)</option>
                  </select>
                </label>
              </>
            )}
            <label className="flex items-center gap-1.5 text-xs text-[#334155] cursor-pointer py-1.5">
              <input
                type="checkbox"
                checked={rodapeCfg.mostrarNumeroPagina}
                onChange={(e) =>
                  onAtualizarRodapeGlobal({
                    ...rodapeCfg,
                    mostrarNumeroPagina: e.target.checked,
                  })
                }
              />
              Nova numeração
            </label>
          </div>
        </div>
      )}

      {/* Corpo: lista lateral de páginas + área principal */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Lista lateral de miniaturas (com arrastar e soltar + setas para reordenar) */}
        <aside
          ref={sidebarRef}
          className="w-48 sm:w-60 bg-white border-r border-[#E2E6EC] overflow-y-auto p-2.5 space-y-2 shrink-0 hidden md:block"
        >
          {onReordenarSelecionadas && idsValidosSelecionados.length > 1 && (
            <p className="text-[10.5px] font-medium text-[#64748B] px-1 pb-1 border-b border-[#F1F5F9]">
              Arraste as páginas ou use ↑ ↓ para mudar a ordem
            </p>
          )}
          {slides.map((s, idx) => {
            const ativo = idx === indiceAtual;
            const editada = s.pageId ? temEdicaoNaPagina(edicoesPorPagina[s.pageId]) : false;
            const podeReordenar =
              Boolean(onReordenarSelecionadas) &&
              s.ordemIdx !== undefined &&
              Boolean(s.pageId) &&
              idsValidosSelecionados.length > 1;
            const estaArrastando = podeReordenar && dragSlide?.deIdx === s.ordemIdx;
            const ehAlvo =
              podeReordenar &&
              dragSlide !== null &&
              dragSlide.paraIdx === s.ordemIdx &&
              dragSlide.deIdx !== s.ordemIdx;

            return (
              <div
                key={s.chave}
                data-preview-sort-idx={podeReordenar ? s.ordemIdx : undefined}
                onPointerDown={(e) => {
                  if (!podeReordenar || s.ordemIdx === undefined || !s.pageId) return;
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  const alvo = e.target as HTMLElement | null;
                  if (alvo?.closest('select, input, option, [data-no-drag]')) return;
                  if (e.pointerType === 'touch' && !alvo?.closest('[data-preview-handle]')) return;
                  dragSlideRef.current = {
                    deIdx: s.ordemIdx,
                    paraIdx: s.ordemIdx,
                    titulo: s.titulo,
                    pageId: s.pageId,
                    startX: e.clientX,
                    startY: e.clientY,
                    x: e.clientX,
                    y: e.clientY,
                    ativo: false,
                    pointerId: e.pointerId,
                  };
                }}
                className={`relative rounded-lg border-2 p-1.5 transition-all select-none ${
                  ehAlvo
                    ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25 bg-[#EFF6FF]'
                    : ativo
                      ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                      : 'border-[#E2E6EC] bg-white hover:border-[#CBD5E1]'
                } ${podeReordenar ? 'cursor-grab active:cursor-grabbing' : ''} ${
                  estaArrastando ? 'opacity-40 border-dashed border-[#1D4ED8]' : ''
                }`}
              >
                {ehAlvo && s.ordemIdx !== undefined && (
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white text-[9.5px] font-bold whitespace-nowrap">
                    Soltar em {s.ordemIdx + 1}º
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (suprimirCliqueSlideRef.current) return;
                    setIndiceAtual(idx);
                  }}
                  className="w-full text-left flex items-center gap-1.5 cursor-pointer"
                >
                  {podeReordenar && (
                    <span
                      data-preview-handle
                      className="text-[#94A3B8] hover:text-[#1D4ED8] shrink-0 touch-none"
                      title="Arrastar página"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <div className="w-10 h-13 rounded border border-[#E2E6EC] bg-[#F8FAFC] overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-[#64748B]">
                    {s.miniaturaUrl ? (
                      <img
                        src={s.miniaturaUrl}
                        alt={s.titulo}
                        className="w-full h-full object-cover pointer-events-none"
                        draggable={false}
                      />
                    ) : s.tipo === 'sumario' ? (
                      'SUM'
                    ) : (
                      'RES'
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-[#1D4ED8] tabular-nums">
                        Pág. {s.numeroFinal}
                      </span>
                      {editada && (
                        <span className="text-[9px] font-bold text-[#15803D] bg-[#DCFCE7] px-1 rounded">
                          Editada
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#0F172A] truncate">{s.titulo}</p>
                    <p className="text-[10px] text-[#64748B] truncate">{s.subtitulo}</p>
                  </div>
                </button>

                {s.pageId && (
                  <div className="mt-1.5 pt-1 border-t border-[#F1F5F9] flex items-center justify-between gap-1">
                    {podeReordenar && s.ordemIdx !== undefined ? (
                      <div className="flex items-center gap-0.5" data-no-drag>
                        <button
                          type="button"
                          data-no-drag
                          disabled={s.ordemIdx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            moverSlideOrdem(s.ordemIdx!, s.ordemIdx! - 1, s.pageId);
                          }}
                          title="Mover para cima"
                          className="w-5 h-5 rounded border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-no-drag
                          disabled={s.ordemIdx === idsValidosSelecionados.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            moverSlideOrdem(s.ordemIdx!, s.ordemIdx! + 1, s.pageId);
                          }}
                          title="Mover para baixo"
                          className="w-5 h-5 rounded border border-[#CBD5E1] bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <select
                          value={s.ordemIdx}
                          aria-label={`Posição de ${s.titulo}`}
                          onChange={(e) => {
                            e.stopPropagation();
                            moverSlideOrdem(s.ordemIdx!, Number(e.target.value), s.pageId);
                          }}
                          className="h-5 px-0.5 rounded border border-[#CBD5E1] bg-white text-[10px] font-bold text-[#0F172A] tabular-nums cursor-pointer"
                        >
                          {idsValidosSelecionados.map((_, pos) => (
                            <option key={pos} value={pos}>
                              {pos + 1}º
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <span />
                    )}

                    {confirmandoExcluirId === s.pageId ? (
                      <div className="flex items-center gap-1" data-no-drag>
                        <button
                          type="button"
                          data-no-drag
                          onClick={() => {
                            onExcluirPagina(s.pageId!, s.catalogoId);
                            setConfirmandoExcluirId(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          data-no-drag
                          onClick={() => setConfirmandoExcluirId(null)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[10px] text-[#334155] cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-no-drag
                        onClick={() => setConfirmandoExcluirId(s.pageId!)}
                        className="text-[10px] text-[#B91C1C] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Excluir
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </aside>

        {/* Área central */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-5xl mx-auto space-y-3">
            {/* Barra manual de tipologia (canto esquerdo do cabeçalho) */}
            {slideAtual?.tipo === 'perfil' && slideAtual.pageId && (
              <div className="bg-white border border-[#E2E6EC] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-bold text-[#0F172A] shrink-0">
                  Tipologia (canto esquerdo do cabeçalho):
                </label>
                <input
                  type="text"
                  value={tipologiaAtual}
                  onChange={(e) => onAtualizarTipologia(slideAtual.pageId!, e.target.value)}
                  placeholder="Ex: VENEZIANA, CORRER, MAXIM-AR..."
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-sm font-semibold text-[#0F172A]"
                />
                {onReordenarSelecionadas &&
                  slideAtual.ordemIdx !== undefined &&
                  idsValidosSelecionados.length > 1 && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] shrink-0">
                      <span>Ordem:</span>
                      <select
                        value={slideAtual.ordemIdx}
                        onChange={(e) =>
                          moverSlideOrdem(
                            slideAtual.ordemIdx!,
                            Number(e.target.value),
                            slideAtual.pageId,
                          )
                        }
                        className="px-2 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold text-[#1D4ED8] tabular-nums cursor-pointer"
                      >
                        {idsValidosSelecionados.map((_, pos) => (
                          <option key={pos} value={pos}>
                            {pos + 1}º de {idsValidosSelecionados.length}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                {confirmandoExcluirId === slideAtual.pageId ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onExcluirPagina(slideAtual.pageId!, slideAtual.catalogoId);
                        setConfirmandoExcluirId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                    >
                      Sim, excluir página
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoExcluirId(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmandoExcluirId(slideAtual.pageId!)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir página
                  </button>
                )}
              </div>
            )}

            {/* CAPA */}
            {slideAtual?.tipo === 'capa' && modelo && (
              <div className="flex justify-center">
                <div className="w-full max-w-[580px] bg-white border border-[#CBD5E1] shadow-sm">
                  <img
                    src={modelo.capaImagemUrl}
                    alt="Capa do catálogo"
                    className="w-full h-auto block"
                  />
                </div>
              </div>
            )}

            {/* SUMÁRIO */}
            {slideAtual?.tipo === 'sumario' && (
              <div className="flex justify-center">
                <div className="w-full max-w-[620px] aspect-[595/842] bg-white border border-[#CBD5E1] shadow-sm flex flex-col overflow-hidden">
                  {modelo && (
                    <img
                      src={modelo.cabecalhoRecorteUrl}
                      alt="Cabeçalho"
                      className="w-full max-h-[16%] object-cover object-top"
                    />
                  )}
                  <div className="flex-1 px-8 py-6 flex flex-col min-h-0">
                    <h3 className="text-xl font-bold text-[#0F172A]">
                      {(slideAtual.indiceSumario ?? 0) === 0
                        ? 'SUMÁRIO'
                        : 'SUMÁRIO (continuação)'}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 pb-3 border-b border-[#CBD5E1]">
                      {itensSumario.length}{' '}
                      {itensSumario.length === 1 ? 'item incluído' : 'itens incluídos'}
                    </p>
                    <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9] mt-2">
                      {itensSumario
                        .slice(
                          (slideAtual.indiceSumario ?? 0) * linhasPorSum,
                          ((slideAtual.indiceSumario ?? 0) + 1) * linhasPorSum,
                        )
                        .map((item) => {
                          const ident = item.pageId ? identificacoes[item.pageId] : undefined;
                          const linhaL = limparNomeLinha(ident?.linha);
                          return (
                            <button
                              key={item.chave}
                              type="button"
                              onClick={() => {
                                const targetIdx = slides.findIndex((x) => x.chave === item.chave);
                                if (targetIdx >= 0) setIndiceAtual(targetIdx);
                              }}
                              className="w-full py-1.5 px-1 flex items-center gap-2 text-left hover:bg-[#EFF6FF] rounded cursor-pointer"
                            >
                              <span className="text-xs font-semibold text-[#0F172A] truncate flex-1">
                                {item.titulo}
                                {item.tipo === 'reservada' ? ' (futura)' : ''}
                              </span>
                              <span className="text-[11px] text-[#64748B] truncate max-w-[35%]">
                                {linhaL ? `Linha ${linhaL}` : item.subtitulo}
                              </span>
                              <span className="text-xs font-bold text-[#1D4ED8] tabular-nums w-8 text-right">
                                {item.numeroFinal}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  <div className="px-8 py-3 border-t border-[#E2E6EC] flex items-center justify-between text-[11px] text-[#475569]">
                    <span className="truncate">
                      {rodapeCfg.mostrarContato
                        ? formatarTextoRodape(rodapeCfg)
                        : tituloCatalogo || 'Catálogo Geral'}
                    </span>
                    <span className="tabular-nums shrink-0 ml-2">
                      Página {slideAtual.numeroFinal}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* RESERVADA */}
            {slideAtual?.tipo === 'reservada' && (
              <div className="flex justify-center">
                <div className="w-full max-w-[620px] aspect-[595/842] bg-white border border-[#CBD5E1] shadow-sm flex flex-col overflow-hidden">
                  {modelo && (
                    <div>
                      <img
                        src={modelo.cabecalhoRecorteUrl}
                        alt="Cabeçalho"
                        className="w-full max-h-[110px] object-cover object-top"
                      />
                      <div
                        style={{ backgroundColor: modelo.estilo.corFundoFaixa }}
                        className="px-6 py-1.5 border-b border-[#E2E6EC]"
                      >
                        <span
                          style={{ backgroundColor: seloCfg.corFundo, color: seloCfg.corTexto }}
                          className="px-2 py-0.5 text-xs font-bold"
                        >
                          {slideAtual.titulo}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="flex-1 p-10 flex items-center justify-center">
                    <div className="w-full h-full border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] flex flex-col items-center justify-center text-center p-6">
                      <p className="text-xs font-bold tracking-wider uppercase text-[#64748B]">
                        Página reservada para conteúdo futuro
                      </p>
                      <p className="text-2xl font-bold text-[#0F172A] mt-2">{slideAtual.titulo}</p>
                      {slideAtual.observacaoReservada && (
                        <p className="text-sm text-[#64748B] mt-2">
                          {slideAtual.observacaoReservada}
                        </p>
                      )}
                    </div>
                  </div>
                  {(rodapeCfg.mostrarContato || rodapeCfg.mostrarNumeroPagina) && (
                    <div className="px-8 py-2.5 border-t border-[#E2E6EC] text-center text-[11px] text-[#475569]">
                      {rodapeCfg.mostrarContato ? formatarTextoRodape(rodapeCfg) : ''}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Barra compacta do Assistente direto nesta página (acima da página, longe do rodapé) */}
            {slideAtual?.tipo === 'perfil' && slideAtual.pageId && (
              <div className="bg-white border border-[#E2E6EC] rounded-xl px-3 py-2 space-y-1.5">
                {respostaIaRapida && (
                  <div className="text-xs bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] rounded-lg px-2.5 py-1 flex items-center justify-between gap-2">
                    <span>{respostaIaRapida}</span>
                    <button
                      type="button"
                      onClick={() => setRespostaIaRapida('')}
                      className="font-bold cursor-pointer px-1"
                    >
                      ×
                    </button>
                  </div>
                )}
                <form onSubmit={handleEnviarPedidoIa} className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="text"
                    value={pedidoIa}
                    onChange={(e) => setPedidoIa(e.target.value)}
                    disabled={enviandoIa}
                    placeholder={
                      areaSelecionada
                        ? 'Corrigir área selecionada (ex: mudar cor para azul, apagar)...'
                        : 'Pedir correção nesta página (ex: colorir código/peso, gerar 3D)...'
                    }
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    disabled={enviandoIa || !pedidoIa.trim()}
                    className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {enviandoIa ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Enviar</span>
                  </button>
                </form>
              </div>
            )}

            {/* PÁGINA DE PERFIL */}
            {slideAtual?.tipo === 'perfil' && slideAtual.pageId && (
              <PageCanvasEditor
                pageId={slideAtual.pageId}
                baseCanvas={baseCanvas}
                carregandoBase={carregandoCanvas}
                modelo={modelo}
                formato={formato}
                tipologiaTexto={tipologiaAtual}
                linhaCabecalhoTexto={linhaCabAtual}
                numeroPaginaFinal={slideAtual.numeroFinal}
                edicao={edicoesPorPagina[slideAtual.pageId] ?? edicaoPaginaVazia()}
                modoEditar={modoEditar}
                ocupadoIa={ocupadoAssistente || enviandoIa}
                onAtualizarEdicao={(nova) => onAtualizarEdicao(slideAtual.pageId!, nova)}
                onAreaSelecionadaChange={setAreaSelecionada}
                onDetectarEColorirIa={(alvo, cores) =>
                  onDetectarEColorirIa(slideAtual.pageId!, alvo, cores)
                }
              />
            )}
          </div>
        </main>
      </div>
      {dragSlide && (
        <div
          className="fixed z-50 pointer-events-none -translate-y-1/2 translate-x-3 px-3 py-1.5 rounded-lg border-2 border-[#1D4ED8] bg-white shadow-xl max-w-[220px]"
          style={{ left: dragSlide.x, top: dragSlide.y }}
        >
          <p className="text-[10.5px] font-bold text-[#1D4ED8] tabular-nums">
            {dragSlide.deIdx + 1}º → {dragSlide.paraIdx + 1}º
          </p>
          <p className="text-xs font-semibold text-[#0F172A] truncate">{dragSlide.titulo}</p>
        </div>
      )}
    </div>
  );
};
