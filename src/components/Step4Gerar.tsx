import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  Bot,
  Box,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  Eye,
  FileCheck2,
  FilePlus2,
  GripVertical,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Palette,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  calcularQuantidadePaginasSumario,
  extrairCodigoPerfil,
  inferirLinhaDoCatalogo,
  resolverLinhaPagina,
  resolverRodape,
  resolverSeloCodigo,
} from '../services/catalogoBuilderService';
import { temEdicaoNaPagina } from '../services/edicaoPaginaService';
import type {
  AnaliseOrdemIa,
  CatalogoImportado,
  ConfigFormatoLinha,
  ConfigRodape,
  DadosIdentificacaoPagina,
  EdicaoPagina,
  ModeloPdf,
  PaginaCatalogo,
  PaginaReservada,
} from '../types/catalogo';

interface Step4GerarProps {
  modelo: ModeloPdf | null;
  formato: ConfigFormatoLinha;
  catalogos: CatalogoImportado[];
  paginasReservadas: PaginaReservada[];
  idsSelecionados: string[];
  identificacoes: Record<string, DadosIdentificacaoPagina>;
  lendoIa: boolean;
  progressoIa: { atual: number; total: number };
  erroGeralIa: string | null;
  analisandoOrdem: boolean;
  analiseOrdem: AnaliseOrdemIa | null;
  tituloCatalogo: string;
  gerandoPdf: boolean;
  progressoGeracao: { mensagem: string; percentual: number };
  erroGeracao: string | null;
  onChangeTituloCatalogo: (novo: string) => void;
  onAtualizarIdentificacao: (
    pageId: string,
    patch: Partial<DadosIdentificacaoPagina>,
  ) => void;
  onReanalisarTodas: () => void;
  onReanalisarPagina: (pageId: string) => void;
  onAplicarOrdemSugerida: (novaOrdem: string[]) => void;
  onReordenarSelecionadas?: (novaOrdem: string[]) => void;
  onRemoverPaginasDuplicadas: (pageIdsParaRemover: string[]) => void;
  onAplicarLinhaTodas?: (nomeLinha: string) => void;
  onAbrirFormato?: () => void;
  correcaoAutomaticaBorrao?: boolean;
  corrigindoPaginas?: boolean;
  onAlternarCorrecaoAutomatica?: (ativo: boolean) => void;
  onCorrigirTodasBorradasAgora?: () => void;
  onCorrigirPaginaAgora?: (pageId: string) => void;
  removerMarcaDaguaAutomatico?: boolean;
  onAlternarRemoverMarcaDagua?: (ativo: boolean) => void;
  onRemoverMarcasDaguaAgora?: (intensidade: 'automatico' | 'forte') => void;
  onLimparMarcaDaguaPagina?: (pageId: string) => void;
  edicoesPorPagina?: Record<string, EdicaoPagina>;
  ocupadoElementosIa?: boolean;
  onAbrirPreview?: (pageId?: string | null, abrirEmEdicao?: boolean) => void;
  onAbrirPrint?: () => void;
  onExcluirPagina?: (pageId: string, catalogoId?: string) => void;
  onColorirCodigosEPesosTodas?: () => void;
  onGerar3dTodas?: () => void;
  onUsarSoTipologia?: () => void;
  onAtualizarRodape?: (rodape: ConfigRodape) => void;
  onIrParaModelo: () => void;
  onIrParaCatalogos: () => void;
  onIrParaSelecionar: () => void;
  onAbrirAssistente: () => void;
  onVoltar: () => void;
  onGerarCatalogo: () => void;
}

export function Step4Gerar({
  modelo,
  formato,
  catalogos,
  paginasReservadas,
  idsSelecionados,
  identificacoes,
  lendoIa,
  progressoIa,
  erroGeralIa,
  analisandoOrdem,
  analiseOrdem,
  tituloCatalogo,
  gerandoPdf,
  progressoGeracao,
  erroGeracao,
  onChangeTituloCatalogo,
  onAtualizarIdentificacao,
  onReanalisarTodas,
  onReanalisarPagina,
  onAplicarOrdemSugerida,
  onReordenarSelecionadas,
  onRemoverPaginasDuplicadas,
  onAplicarLinhaTodas,
  onAbrirFormato,
  correcaoAutomaticaBorrao = true,
  corrigindoPaginas = false,
  onAlternarCorrecaoAutomatica,
  onCorrigirTodasBorradasAgora,
  onCorrigirPaginaAgora,
  removerMarcaDaguaAutomatico = true,
  onAlternarRemoverMarcaDagua,
  onRemoverMarcasDaguaAgora,
  onLimparMarcaDaguaPagina,
  edicoesPorPagina,
  ocupadoElementosIa = false,
  onAbrirPreview,
  onAbrirPrint,
  onExcluirPagina,
  onColorirCodigosEPesosTodas,
  onGerar3dTodas,
  onUsarSoTipologia,
  onAtualizarRodape,
  onIrParaModelo,
  onIrParaCatalogos,
  onIrParaSelecionar,
  onAbrirAssistente,
  onVoltar,
  onGerarCatalogo,
}: Step4GerarProps) {
  const [zoomPagina, setZoomPagina] = useState<{
    imagemUrl: string;
    titulo: string;
  } | null>(null);
  const [confirmarComPendentes, setConfirmarComPendentes] = useState(false);
  const [confirmarExcluirPaginaId, setConfirmarExcluirPaginaId] = useState<string | null>(null);
  const [mostrarPainelRodape, setMostrarPainelRodape] = useState(false);
  const [linhaLote, setLinhaLote] = useState('');
  const selo = useMemo(() => resolverSeloCodigo(formato.seloCodigo), [formato.seloCodigo]);
  const rodape = useMemo(() => resolverRodape(formato.rodape), [formato.rodape]);
  const temLinhaNoFormato = useMemo(() => /\{linha\}/i.test(formato.padrao), [formato.padrao]);
  const ehSoTipologia = useMemo(
    () => formato.padrao.trim().toLowerCase() === '{perfil}',
    [formato.padrao],
  );

  const mapaPaginas = useMemo(() => {
    const mapa = new Map<string, { pagina: PaginaCatalogo; catalogoNome: string }>();
    for (const cat of catalogos) {
      for (const pag of cat.paginas) {
        mapa.set(pag.id, { pagina: pag, catalogoNome: cat.nomeExibicao });
      }
    }
    return mapa;
  }, [catalogos]);

  const mapaReservadas = useMemo(
    () => new Map(paginasReservadas.map((r) => [r.id, r])),
    [paginasReservadas],
  );

  const idsValidosSelecionados = useMemo(() => {
    const vistos = new Set<string>();
    const lista: string[] = [];
    for (const id of idsSelecionados) {
      if (vistos.has(id)) continue;
      if (mapaPaginas.has(id) || mapaReservadas.has(id)) {
        vistos.add(id);
        lista.push(id);
      }
    }
    return lista;
  }, [idsSelecionados, mapaPaginas, mapaReservadas]);

  const [dragCard, setDragCard] = useState<{
    deIdx: number;
    paraIdx: number;
    rotulo: string;
    x: number;
    y: number;
  } | null>(null);
  const dragCardRef = useRef<{
    deIdx: number;
    paraIdx: number;
    rotulo: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    ativo: boolean;
    pointerId: number;
  } | null>(null);
  const idsValidosRef = useRef<string[]>(idsValidosSelecionados);
  idsValidosRef.current = idsValidosSelecionados;
  const onReordenarRef = useRef(onReordenarSelecionadas);
  onReordenarRef.current = onReordenarSelecionadas;

  const moverCard = (de: number, para: number) => {
    const fn = onReordenarRef.current;
    if (!fn) return;
    const lista = idsValidosRef.current;
    if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return;
    const copia = [...lista];
    const [item] = copia.splice(de, 1);
    copia.splice(para, 0, item);
    fn(copia);
  };

  useEffect(() => {
    let rafId = 0;

    const autoScroll = () => {
      const p = dragCardRef.current;
      if (!p || !p.ativo) {
        rafId = 0;
        return;
      }
      const margem = 78;
      if (p.y < margem) {
        window.scrollBy(0, -14);
      } else if (p.y > window.innerHeight - margem) {
        window.scrollBy(0, 14);
      }
      rafId = window.requestAnimationFrame(autoScroll);
    };

    const encontrarAlvoVertical = (clientY: number, fallback: number): number => {
      const nos = Array.from(document.querySelectorAll<HTMLElement>('[data-step4-sort-idx]'));
      if (nos.length === 0) return fallback;
      let melhorIdx = fallback;
      let melhorDist = Infinity;
      for (const no of nos) {
        const idx = Number(no.getAttribute('data-step4-sort-idx'));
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
      const p = dragCardRef.current;
      if (!p || e.pointerId !== p.pointerId) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (!p.ativo) {
        if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 6) return;
        p.ativo = true;
        document.body.style.userSelect = 'none';
        if (!rafId) rafId = window.requestAnimationFrame(autoScroll);
      }
      if (e.cancelable) e.preventDefault();
      const novoAlvo = encontrarAlvoVertical(e.clientY, p.paraIdx);
      p.paraIdx = novoAlvo;
      setDragCard({
        deIdx: p.deIdx,
        paraIdx: novoAlvo,
        rotulo: p.rotulo,
        x: e.clientX,
        y: e.clientY,
      });
    };

    const encerrar = (aplicar: boolean, pointerId?: number) => {
      const p = dragCardRef.current;
      if (!p) return;
      if (pointerId !== undefined && pointerId !== p.pointerId) return;
      dragCardRef.current = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.body.style.userSelect = '';
      if (p.ativo) {
        if (aplicar && p.deIdx !== p.paraIdx) {
          moverCard(p.deIdx, p.paraIdx);
        }
        setDragCard(null);
      }
    };

    const onUp = (e: PointerEvent) => encerrar(true, e.pointerId);
    const onCancel = (e: PointerEvent) => encerrar(false, e.pointerId);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragCardRef.current?.ativo) encerrar(false);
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
  }, []);

  const iniciarDragCard = (e: React.PointerEvent, idx: number, rotulo: string) => {
    if (!onReordenarSelecionadas || idsValidosSelecionados.length < 2 || gerandoPdf) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragCardRef.current = {
      deIdx: idx,
      paraIdx: idx,
      rotulo,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      ativo: false,
      pointerId: e.pointerId,
    };
  };

  const paginasSumario = useMemo(
    () =>
      modelo
        ? calcularQuantidadePaginasSumario(idsValidosSelecionados.length, modelo, formato)
        : Math.max(1, Math.ceil(Math.max(1, idsValidosSelecionados.length) / 24)),
    [idsValidosSelecionados.length, modelo, formato],
  );

  const idsPendentes = useMemo(() => {
    return idsValidosSelecionados.filter((id) => {
      if (mapaReservadas.has(id)) return false;
      const d = identificacoes[id];
      if (!d) return true;
      if (d.usarLinhaManual && d.linhaManualCompleta.trim()) return false;
      return !d.perfil.trim();
    });
  }, [idsValidosSelecionados, identificacoes, mapaReservadas]);

  const idsDuplicadosSet = useMemo(() => {
    const s = new Set<string>();
    if (!analiseOrdem) return s;
    for (const grp of analiseOrdem.duplicados) {
      for (const pid of grp.pageIds) s.add(pid);
    }
    return s;
  }, [analiseOrdem]);

  const totalFinal = 1 + paginasSumario + idsValidosSelecionados.length;

  const {
    totalBorradasPendentes,
    totalCorrigidas,
    totalMdPendentes,
    totalMdRemovidas,
  } = useMemo(() => {
    let pendentes = 0;
    let corrigidas = 0;
    let mdPendentes = 0;
    let mdRemovidas = 0;
    for (const id of idsValidosSelecionados) {
      const info = mapaPaginas.get(id);
      if (!info) continue;
      if (info.pagina.nitidezCorrigida) {
        corrigidas++;
      } else if (info.pagina.estaBorrada || info.pagina.temVermelhoBorrado) {
        pendentes++;
      }
      if (info.pagina.marcaDaguaRemovida) {
        mdRemovidas++;
      } else if (info.pagina.temMarcaDagua) {
        mdPendentes++;
      }
    }
    return {
      totalBorradasPendentes: pendentes,
      totalCorrigidas: corrigidas,
      totalMdPendentes: mdPendentes,
      totalMdRemovidas: mdRemovidas,
    };
  }, [idsValidosSelecionados, mapaPaginas]);

  const rolarParaPrimeiraPendente = () => {
    const first = idsPendentes[0];
    if (!first) return;
    const el = document.getElementById(`card-pagina-${first}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const input = el?.querySelector('input');
    if (input instanceof HTMLInputElement) {
      setTimeout(() => input.focus(), 350);
    }
  };

  const clicarGerar = () => {
    if (idsPendentes.length > 0 && !confirmarComPendentes) {
      setConfirmarComPendentes(true);
      return;
    }
    setConfirmarComPendentes(false);
    onGerarCatalogo();
  };

  const pctLeitura =
    progressoIa.total > 0
      ? Math.round((progressoIa.atual / progressoIa.total) * 100)
      : 0;

  return (
    <section className="space-y-6">
      {/* Título do passo */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Passo 4 de 5
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Identificação dos perfis e geração
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Conferimos cada página para escrever o nome do perfil no cabeçalho e montar o sumário. Se quiser, você pode corrigir qualquer texto clicando nele.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-end shrink-0">
          <button
            type="button"
            disabled={gerandoPdf}
            onClick={onVoltar}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          {onAbrirPreview && idsSelecionados.length > 0 && (
            <button
              type="button"
              disabled={gerandoPdf}
              onClick={() => onAbrirPreview(null, false)}
              className="min-h-[42px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Visualizar catálogo</span>
            </button>
          )}

          <button
            type="button"
            disabled={lendoIa || gerandoPdf || idsSelecionados.length === 0}
            onClick={onReanalisarTodas}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-[14px] font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${lendoIa ? 'animate-spin' : ''}`} />
            <span>Ler todas novamente</span>
          </button>

          <button
            type="button"
            onClick={onAbrirAssistente}
            className="min-h-[42px] px-4 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>Pedir ajuda</span>
          </button>
        </div>
      </div>

      {/* Aviso quando falta o modelo (Passo 1) */}
      {!modelo && (
        <div className="bg-white border border-amber-300 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <LayoutTemplate className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[14.5px] text-slate-800">
              <p className="font-semibold text-slate-900">
                Falta enviar o modelo (capa e cabeçalho) para gerar o PDF final
              </p>
              <p className="text-slate-600">
                Você já pode ler e revisar os nomes dos perfis abaixo normalmente.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onIrParaModelo}
            className="self-start sm:self-center min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Ir para Passo 1
          </button>
        </div>
      )}

      {/* Estado vazio quando nenhuma página foi selecionada ainda */}
      {idsSelecionados.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
            {catalogos.length === 0 ? (
              <FilePlus2 className="w-6 h-6" />
            ) : (
              <LayoutGrid className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-[19px] font-bold text-slate-900">
              {catalogos.length === 0
                ? 'Adicione seus catálogos primeiro'
                : 'Nenhuma página selecionada ainda'}
            </h2>
            <p className="text-[14.5px] text-slate-600">
              {catalogos.length === 0
                ? 'Envie os PDFs ou fotos no Passo 2 e escolha as páginas no Passo 3 para a IA identificar os perfis.'
                : 'Escolha quais páginas devem entrar no catálogo geral no Passo 3.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {catalogos.length === 0 ? (
              <button
                type="button"
                onClick={onIrParaCatalogos}
                className="min-h-[50px] px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <FilePlus2 className="w-5 h-5" />
                <span>Ir para Passo 2 — Adicionar catálogo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onIrParaSelecionar}
                className="min-h-[50px] px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <LayoutGrid className="w-5 h-5" />
                <span>Ir para Passo 3 — Escolher páginas</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Progresso da leitura automática */}
      {lendoIa && (
        <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-[15.5px]">
              <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
              <span className="tabular-nums">
                Identificando página {Math.max(1, progressoIa.atual)} de {progressoIa.total}...
              </span>
            </div>
            <span className="text-[14px] font-mono text-[#1D4ED8] font-semibold tabular-nums">
              {pctLeitura}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8] transition-all duration-300"
              style={{ width: `${Math.max(6, pctLeitura)}%` }}
            />
          </div>
        </div>
      )}

      {/* Erro geral de leitura (ex: chave ausente ou limite) */}
      {erroGeralIa && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-[14.5px] text-amber-950 space-y-1"
        >
          <p className="font-semibold">
            A leitura automática encontrou um problema temporário.
          </p>
          <p>{erroGeralIa} Você pode digitar o nome dos perfis manualmente nos campos abaixo e gerar seu catálogo normalmente.</p>
        </div>
      )}

      {/* Aviso de páginas pendentes (que a IA não conseguiu ler) */}
      {!lendoIa && idsPendentes.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-[14.5px] text-amber-950">
              <p className="font-semibold tabular-nums">
                {idsPendentes.length === 1
                  ? '1 página precisa da sua ajuda'
                  : `${idsPendentes.length} páginas precisam da sua ajuda`}
              </p>
              <p>
                Destacamos em amarelo onde não foi possível encontrar o nome do perfil. Basta digitar só nessas páginas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={rolarParaPrimeiraPendente}
            className="min-h-[40px] px-4 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Ir para a página
          </button>
        </div>
      )}

      {/* Avisos inteligentes: Perfis duplicados e ordem das páginas */}
      {analisandoOrdem && !lendoIa && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex items-center gap-2.5 text-[14px] text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Verificando se há perfis repetidos ou páginas fora de ordem...</span>
        </div>
      )}

      {!lendoIa && analiseOrdem && analiseOrdem.duplicados.length > 0 && (
        <div className="bg-white border border-amber-300 rounded-xl p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <Copy className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900">
                {analiseOrdem.duplicados.length === 1
                  ? 'Encontramos 1 perfil repetido'
                  : `Encontramos ${analiseOrdem.duplicados.length} perfis repetidos`}
              </h2>
              <p className="text-[14px] text-slate-600">
                Você pode manter todos ou remover a cópia extra com um clique.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {analiseOrdem.duplicados.map((grp) => {
              const extras = grp.pageIds.slice(1);
              return (
                <div
                  key={`${grp.perfil}-${grp.pageIds.join('-')}`}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="text-[14.5px]">
                    <span className="font-bold text-slate-900">{grp.perfil}</span>
                    <span className="text-slate-600"> — {grp.explicacao}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoverPaginasDuplicadas(extras)}
                    className="self-start sm:self-center min-h-[38px] px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {extras.length === 1
                        ? 'Remover cópia repetida'
                        : `Remover ${extras.length} cópias repetidas`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!lendoIa && analiseOrdem && analiseOrdem.foraDeOrdem && (
        <div className="bg-white border border-blue-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ArrowDownUp className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900">
                Sugestão de ordem melhor para as páginas
              </h2>
              <p className="text-[14px] text-slate-600">
                {analiseOrdem.motivoOrdem ||
                  'Podemos organizar os perfis em ordem crescente para facilitar a busca no sumário.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAplicarOrdemSugerida(analiseOrdem.ordemSugeridaIds)}
            className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Organizar automaticamente
          </button>
        </div>
      )}

      {/* Barra rápida: ferramentas do catálogo + nome da linha + rodapé */}
      {idsSelecionados.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {onAbrirPreview && (
              <button
                type="button"
                disabled={gerandoPdf}
                onClick={() => onAbrirPreview(null, false)}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#EFF6FF] border border-[#1D4ED8] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Visualizar e corrigir páginas</span>
              </button>
            )}

            {onAbrirPrint && (
              <button
                type="button"
                disabled={gerandoPdf}
                onClick={onAbrirPrint}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-slate-600" />
                <span>+ Print</span>
              </button>
            )}

            {onColorirCodigosEPesosTodas && (
              <button
                type="button"
                disabled={gerandoPdf || ocupadoElementosIa}
                onClick={onColorirCodigosEPesosTodas}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-[#1D4ED8] disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {ocupadoElementosIa ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
                )}
                <span>Colorir códigos e pesos (IA)</span>
              </button>
            )}

            {onGerar3dTodas && (
              <button
                type="button"
                disabled={gerandoPdf || ocupadoElementosIa}
                onClick={onGerar3dTodas}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Box className="w-4 h-4 text-slate-600" />
                <span>Gerar 3D em todas</span>
              </button>
            )}

            {onAtualizarRodape && (
              <button
                type="button"
                onClick={() => setMostrarPainelRodape((v) => !v)}
                className={[
                  'min-h-[40px] px-3.5 rounded-lg border text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                  mostrarPainelRodape
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800',
                ].join(' ')}
              >
                <span>
                  Configurar rodapé{rodape.cobrirRodapeAntigo ? ' · N° antigo apagado' : ''}
                </span>
              </button>
            )}

            {!ehSoTipologia && onUsarSoTipologia && (
              <button
                type="button"
                onClick={onUsarSoTipologia}
                className="min-h-[40px] px-3.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[13px] font-semibold transition-colors cursor-pointer"
              >
                Usar só a tipologia no cabeçalho
              </button>
            )}
          </div>

          {mostrarPainelRodape && onAtualizarRodape && (
            <div className="pt-3 border-t border-slate-100 space-y-3 bg-slate-50/70 rounded-xl p-3.5">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rodape.cobrirRodapeAntigo}
                    onChange={(e) =>
                      onAtualizarRodape({ ...rodape, cobrirRodapeAntigo: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#1D4ED8]"
                  />
                  <span>Apagar número antigo da página</span>
                </label>

                <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rodape.mostrarContato}
                    onChange={(e) =>
                      onAtualizarRodape({ ...rodape, mostrarContato: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#1D4ED8]"
                  />
                  <span>Mostrar 1 linha de contato</span>
                </label>

                {rodape.cobrirRodapeAntigo && (
                  <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-slate-700">
                    <span>Faixa: {rodape.alturaCoberturaPct}%</span>
                    <input
                      type="range"
                      min={2}
                      max={15}
                      step={1}
                      value={rodape.alturaCoberturaPct}
                      onChange={(e) =>
                        onAtualizarRodape({
                          ...rodape,
                          alturaCoberturaPct: Number(e.target.value),
                        })
                      }
                      className="w-24 accent-[#1D4ED8]"
                    />
                  </label>
                )}
              </div>

              {rodape.mostrarContato && (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={rodape.email}
                    onChange={(e) => onAtualizarRodape({ ...rodape, email: e.target.value })}
                    placeholder="E-mail"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-slate-900"
                  />
                  <input
                    type="text"
                    value={rodape.telefone}
                    onChange={(e) => onAtualizarRodape({ ...rodape, telefone: e.target.value })}
                    placeholder="Telefone / WhatsApp"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-slate-900"
                  />
                  <input
                    type="text"
                    value={rodape.endereco}
                    onChange={(e) => onAtualizarRodape({ ...rodape, endereco: e.target.value })}
                    placeholder="Endereço"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-slate-900"
                  />
                  <label className="flex items-center gap-2 px-3 rounded-lg border border-slate-200 bg-white text-[12.5px] text-slate-700">
                    <span className="whitespace-nowrap">Tam. {rodape.tamanhoFonte}</span>
                    <input
                      type="range"
                      min={7}
                      max={13}
                      step={0.5}
                      value={rodape.tamanhoFonte}
                      onChange={(e) =>
                        onAtualizarRodape({ ...rodape, tamanhoFonte: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#1D4ED8]"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const valor = linhaLote.trim();
                if (!valor || !onAplicarLinhaTodas) return;
                onAplicarLinhaTodas(valor);
                setLinhaLote('');
              }}
              className="flex-1 flex flex-col sm:flex-row sm:items-end gap-2.5"
            >
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="campo-linha-lote"
                  className="block text-[13.5px] font-semibold text-slate-800"
                >
                  Aplicar nome da linha em todas as páginas (opcional)
                </label>
                <input
                  id="campo-linha-lote"
                  type="text"
                  value={linhaLote}
                  onChange={(e) => setLinhaLote(e.target.value)}
                  placeholder="Ex: Suprema, Gold, Integrada..."
                  className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white text-[14.5px] text-slate-900 placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                disabled={!linhaLote.trim() || !onAplicarLinhaTodas}
                className="min-h-[42px] px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Aplicar em todas
              </button>
            </form>

            {onAbrirFormato && (
              <button
                type="button"
                onClick={onAbrirFormato}
                className="self-start lg:self-end min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Palette className="w-4 h-4 text-slate-600" />
                <span>Cores e formato</span>
                {selo.ativo && (
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-slate-300"
                    style={{ backgroundColor: selo.corFundo }}
                  />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Barra de correções automáticas: nitidez + remoção de marca d'água */}
      {idsSelecionados.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          <div className="px-4 py-3.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Wand2 className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-1" />
              <div className="text-[13.5px] text-slate-700 space-y-0.5">
                <p className="font-semibold text-slate-900">
                  Nitidez automática:{' '}
                  <span className={correcaoAutomaticaBorrao ? 'text-[#15803D]' : 'text-slate-500'}>
                    {correcaoAutomaticaBorrao ? 'Ativada' : 'Desativada'}
                  </span>
                </p>
                <p className="text-slate-600 tabular-nums">
                  {totalBorradasPendentes > 0
                    ? `${totalBorradasPendentes} ${totalBorradasPendentes === 1 ? 'página com imagem ou letra borrada' : 'páginas com imagem ou letra borrada'}${correcaoAutomaticaBorrao ? ' (será corrigida ao gerar)' : ''}`
                    : totalCorrigidas > 0
                      ? `${totalCorrigidas} ${totalCorrigidas === 1 ? 'página já está' : 'páginas já estão'} com nitidez corrigida`
                      : 'Qualquer imagem ou letra vermelha borrada é melhorada automaticamente'}
                  {modelo?.cabecalhoNitidezAtiva ||
                  (modelo?.cabecalhoTextosCorrigidos?.some((b) => b.ativo) ?? false)
                    ? ' · Cabeçalho corrigido'
                    : modelo?.cabecalhoTemVermelhoBorrado
                      ? ' · Cabeçalho tem letras vermelhas para melhorar'
                      : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAlternarCorrecaoAutomatica && (
                <button
                  type="button"
                  disabled={gerandoPdf || corrigindoPaginas}
                  onClick={() => onAlternarCorrecaoAutomatica(!correcaoAutomaticaBorrao)}
                  className={[
                    'min-h-[38px] px-3 rounded-lg border text-[13px] font-semibold transition-colors whitespace-nowrap',
                    correcaoAutomaticaBorrao
                      ? 'border-green-300 bg-green-50 text-[#15803D] hover:bg-green-100'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  {correcaoAutomaticaBorrao ? 'Ativada' : 'Desativada'}
                </button>
              )}

              {onCorrigirTodasBorradasAgora && (
                <button
                  type="button"
                  disabled={gerandoPdf || corrigindoPaginas}
                  onClick={onCorrigirTodasBorradasAgora}
                  className="min-h-[38px] px-3.5 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  {corrigindoPaginas ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {corrigindoPaginas
                      ? 'Corrigindo...'
                      : 'Corrigir imagens agora'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="px-4 py-3.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Eraser className="w-4 h-4 text-[#15803D] shrink-0 mt-1" />
              <div className="text-[13.5px] text-slate-700 space-y-0.5">
                <p className="font-semibold text-slate-900">
                  Remover marca d&apos;água:{' '}
                  <span className={removerMarcaDaguaAutomatico ? 'text-[#15803D]' : 'text-slate-500'}>
                    {removerMarcaDaguaAutomatico ? 'Ativada' : 'Desativada'}
                  </span>
                </p>
                <p className="text-slate-600 tabular-nums">
                  {totalMdPendentes > 0
                    ? `${totalMdPendentes} ${totalMdPendentes === 1 ? "página com marca d'água detectada" : "páginas com marca d'água detectada"}${removerMarcaDaguaAutomatico ? ' (será removida ao gerar)' : ''}`
                    : totalMdRemovidas > 0
                      ? `${totalMdRemovidas} ${totalMdRemovidas === 1 ? "página já está sem marca d'água" : "páginas já estão sem marca d'água"}`
                      : "Elimina automaticamente carimbos, textos de fundo e logotipos repetidos."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onAlternarRemoverMarcaDagua && (
                <button
                  type="button"
                  disabled={gerandoPdf || corrigindoPaginas}
                  onClick={() => onAlternarRemoverMarcaDagua(!removerMarcaDaguaAutomatico)}
                  className={[
                    'min-h-[38px] px-3 rounded-lg border text-[13px] font-semibold transition-colors whitespace-nowrap',
                    removerMarcaDaguaAutomatico
                      ? 'border-green-300 bg-green-50 text-[#15803D] hover:bg-green-100'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  {removerMarcaDaguaAutomatico ? 'Ativada' : 'Desativada'}
                </button>
              )}

              {onRemoverMarcasDaguaAgora && (
                <>
                  <button
                    type="button"
                    disabled={gerandoPdf || corrigindoPaginas}
                    onClick={() => onRemoverMarcasDaguaAgora('automatico')}
                    className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-green-50 hover:border-green-300 hover:text-[#15803D] disabled:opacity-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    {corrigindoPaginas ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eraser className="w-3.5 h-3.5" />
                    )}
                    <span>Remover marcas d&apos;água</span>
                  </button>
                  <button
                    type="button"
                    disabled={gerandoPdf || corrigindoPaginas}
                    onClick={() => onRemoverMarcasDaguaAgora('forte')}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-[13px] font-medium whitespace-nowrap transition-colors"
                  >
                    Modo forte
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lista de páginas selecionadas com reordenação (arrastar + setas + posição), perfil e prévia */}
      {idsValidosSelecionados.length > 1 && onReordenarSelecionadas && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <GripVertical className="w-4 h-4 text-[#1D4ED8]" />
            Ordem do catálogo ({idsValidosSelecionados.length} páginas) — arraste pela alça à esquerda, use ↑ ↓ ou escolha a posição.
          </span>
          <span className="text-slate-500">O PDF final segue exatamente esta ordem.</span>
        </div>
      )}

      <div className="space-y-3">
        {idsValidosSelecionados.map((id, idx) => {
          const info = mapaPaginas.get(id);
          const reservada = mapaReservadas.get(id);
          if (!info && !reservada) return null;

          const catalogoLabel = reservada
            ? reservada.catalogoRotulo || 'Página reservada'
            : info!.catalogoNome;
          const linhaInferida = reservada ? '' : inferirLinhaDoCatalogo(catalogoLabel);

          const dados = identificacoes[id] ?? {
            status: reservada ? ('manual' as const) : ('pendente' as const),
            perfil: reservada ? reservada.titulo : '',
            linha: linhaInferida,
            linhaManualCompleta: '',
            usarLinhaManual: false,
          };

          const paginaFinal = 1 + paginasSumario + idx + 1;
          const precisaManual =
            !reservada &&
            !lendoIa &&
            dados.status !== 'lendo' &&
            !(dados.usarLinhaManual && dados.linhaManualCompleta.trim()) &&
            !dados.perfil.trim();
          const ehDuplicada = !reservada && idsDuplicadosSet.has(id);

          const previewLinha = resolverLinhaPagina(
            formato.padrao,
            dados,
            catalogoLabel,
            paginaFinal,
            reservada?.titulo ?? '',
            linhaInferida,
          );
          const codigoSelo = extrairCodigoPerfil(dados.perfil || reservada?.titulo || '');
          const valorCampoLinha =
            dados.linha !== undefined ? dados.linha : linhaInferida;

          const estaArrastando = dragCard?.deIdx === idx;
          const ehDestinoArraste =
            dragCard !== null && dragCard.paraIdx === idx && dragCard.deIdx !== idx;
          const rotuloArraste =
            dados.perfil?.trim() ||
            (reservada ? reservada.titulo : `Pág. orig. ${info!.pagina.numeroPagina}`);

          return (
            <div
              key={id}
              id={`card-pagina-${id}`}
              data-step4-sort-idx={idx}
              className={[
                'relative rounded-xl border-2 p-4 sm:p-5 transition-all flex flex-col sm:flex-row gap-4',
                ehDestinoArraste
                  ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25 bg-[#EFF6FF]'
                  : precisaManual
                    ? 'border-amber-400 bg-amber-50/70'
                    : reservada
                      ? 'border-dashed border-slate-300 bg-slate-50/70'
                      : 'border-slate-200 bg-white',
                estaArrastando ? 'opacity-40 border-dashed border-[#1D4ED8]' : '',
              ].join(' ')}
            >
              {ehDestinoArraste && (
                <div className="absolute -top-3 left-6 z-10 px-2.5 py-0.5 rounded bg-[#1D4ED8] text-white text-[11px] font-bold shadow-xs tabular-nums">
                  Soltar aqui ({idx + 1}º · Pág. final {paginaFinal})
                </div>
              )}

              {/* Alça de arrastar + setas rápidas */}
              {onReordenarSelecionadas && idsValidosSelecionados.length > 1 && (
                <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-1.5 shrink-0 sm:pr-2 sm:border-r border-b sm:border-b-0 border-slate-200 pb-2 sm:pb-0">
                  <div
                    onPointerDown={(e) => iniciarDragCard(e, idx, rotuloArraste)}
                    title="Segure e arraste para mudar a ordem"
                    className="flex sm:flex-col items-center gap-1 px-2 py-1.5 sm:px-1.5 sm:py-2 rounded-lg bg-slate-100 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-slate-600 cursor-grab active:cursor-grabbing select-none touch-none transition-colors"
                  >
                    <GripVertical className="w-4 h-4" />
                    <span className="text-[11px] font-bold font-mono tabular-nums text-[#1D4ED8]">
                      {idx + 1}º
                    </span>
                  </div>

                  <div className="flex sm:flex-col items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || gerandoPdf}
                      onClick={() => moverCard(idx, idx - 1)}
                      title="Subir uma posição"
                      aria-label="Mover página para cima"
                      className="w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <select
                      value={idx}
                      disabled={gerandoPdf}
                      aria-label={`Posição de ${rotuloArraste}`}
                      onChange={(e) => moverCard(idx, Number(e.target.value))}
                      className="h-7 px-1 rounded-md border border-slate-200 bg-white text-[11px] font-bold text-slate-800 text-center tabular-nums cursor-pointer"
                    >
                      {idsValidosSelecionados.map((_, pos) => (
                        <option key={pos} value={pos}>
                          {pos + 1}º
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={idx === idsValidosSelecionados.length - 1 || gerandoPdf}
                      onClick={() => moverCard(idx, idx + 1)}
                      title="Descer uma posição"
                      aria-label="Mover página para baixo"
                      className="w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Miniatura clicável para ampliar (ou marcador de página reservada) */}
              {reservada ? (
                <div className="shrink-0 w-24 sm:w-28 self-start rounded-lg border border-dashed border-slate-300 bg-white aspect-[1/1.41] flex flex-col items-center justify-center p-2 text-center">
                  <CalendarClock className="w-6 h-6 text-slate-400 mb-1.5" />
                  <span className="text-[11px] font-semibold text-slate-600 leading-tight">
                    Página reservada
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setZoomPagina({
                      imagemUrl: info!.pagina.miniaturaUrl,
                      titulo: `${info!.catalogoNome} — Página original ${info!.pagina.numeroPagina}`,
                    })
                  }
                  className="group relative shrink-0 w-24 sm:w-28 self-start rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-[1/1.41]"
                  title="Clique para ver a página maior"
                >
                  <img
                    src={info!.pagina.miniaturaUrl}
                    alt={`Miniatura página ${info!.pagina.numeroPagina}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                    <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </button>
              )}

              {/* Campos e status */}
              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13.5px] text-slate-600 tabular-nums">
                    <span className="font-bold text-slate-900">
                      Página final {paginaFinal}
                    </span>{' '}
                    ·{' '}
                    {reservada
                      ? 'Página reservada (futura · mantida ao trocar modelo)'
                      : `${info!.catalogoNome} (pág. original ${info!.pagina.numeroPagina})`}
                    {ehDuplicada && (
                      <span className="text-amber-800 font-semibold">
                        {' '}
                        · Perfil repetido
                      </span>
                    )}
                    {!reservada && info!.pagina.nitidezCorrigida && (
                      <span className="text-[#15803D] font-medium">
                        {' '}
                        · Nitidez corrigida
                      </span>
                    )}
                    {!reservada &&
                      !info!.pagina.nitidezCorrigida &&
                      (info!.pagina.estaBorrada || info!.pagina.temVermelhoBorrado) && (
                        <span className="text-amber-800 font-medium">
                          {' '}
                          · {info!.pagina.temVermelhoBorrado ? 'Letra/imagem borrada' : 'Imagem borrada'}
                          {correcaoAutomaticaBorrao ? ' (será corrigida)' : ''}
                          {onCorrigirPaginaAgora && (
                            <>
                              {' '}
                              <button
                                type="button"
                                disabled={corrigindoPaginas || gerandoPdf}
                                onClick={() => onCorrigirPaginaAgora(id)}
                                className="text-[#1D4ED8] hover:underline font-semibold disabled:opacity-50"
                              >
                                Corrigir agora
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    {!reservada && info!.pagina.marcaDaguaRemovida && (
                      <span className="text-[#15803D] font-medium">
                        {' '}
                        · Marca d&apos;água removida
                      </span>
                    )}
                    {!reservada &&
                      !info!.pagina.marcaDaguaRemovida &&
                      info!.pagina.temMarcaDagua && (
                        <span className="text-amber-800 font-medium">
                          {' '}
                          · Marca d&apos;água
                          {removerMarcaDaguaAutomatico ? ' (será removida)' : ''}
                          {onLimparMarcaDaguaPagina && (
                            <>
                              {' '}
                              <button
                                type="button"
                                disabled={corrigindoPaginas || gerandoPdf}
                                onClick={() => onLimparMarcaDaguaPagina(id)}
                                className="text-[#1D4ED8] hover:underline font-semibold disabled:opacity-50"
                              >
                                Limpar agora
                              </button>
                            </>
                          )}
                        </span>
                      )}
                  </p>

                  <div className="flex items-center gap-3 text-[13px]">
                    {reservada ? (
                      <span className="text-slate-600 font-medium">Reservada</span>
                    ) : (
                      <>
                        {dados.status === 'lendo' && (
                          <span className="inline-flex items-center gap-1.5 text-[#1D4ED8] font-medium">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Lendo...
                          </span>
                        )}
                        {!precisaManual && dados.status !== 'lendo' && (
                          <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                            <CheckCircle2 className="w-4 h-4" />
                            {dados.status === 'manual' ? 'Editado por você' : 'Identificado'}
                          </span>
                        )}
                        {precisaManual && (
                          <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                            <AlertTriangle className="w-4 h-4" />
                            Digite manualmente
                          </span>
                        )}
                        {dados.status !== 'lendo' && !lendoIa && (
                          <button
                            type="button"
                            onClick={() => onReanalisarPagina(id)}
                            className="text-slate-500 hover:text-[#1D4ED8] underline-offset-2 hover:underline"
                          >
                            Reler
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Campos principais: Perfil + Nome da linha */}
                {!dados.usarLinhaManual ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={[
                          'text-[14px] font-semibold',
                          precisaManual ? 'text-amber-950' : 'text-slate-800',
                        ].join(' ')}
                      >
                        {precisaManual
                          ? 'Não conseguimos ler o perfil desta página. Digite o nome ou código:'
                          : 'Perfil e linha desta página'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmarComPendentes(false);
                          onAtualizarIdentificacao(id, {
                            usarLinhaManual: true,
                            linhaManualCompleta:
                              dados.linhaManualCompleta || previewLinha,
                          });
                        }}
                        className="text-[12.5px] text-[#1D4ED8] hover:underline font-medium"
                      >
                        Digitar linha inteira nesta página
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-7 space-y-1">
                        <label
                          htmlFor={`perfil-${id}`}
                          className="block text-[12px] font-semibold text-slate-700"
                        >
                          Tipologia no cabeçalho (canto esquerdo — manual)
                        </label>
                        <input
                          id={`perfil-${id}`}
                          type="text"
                          value={dados.perfil}
                          onChange={(e) => {
                            setConfirmarComPendentes(false);
                            onAtualizarIdentificacao(id, {
                              perfil: e.target.value,
                              status: e.target.value.trim() ? 'manual' : 'nao-encontrado',
                            });
                          }}
                          placeholder="Ex: VENEZIANA, CORRER, MAXIM-AR..."
                          className={[
                            'w-full min-h-[44px] px-3.5 rounded-lg border text-[15px] font-medium bg-white text-slate-900 placeholder:text-slate-400',
                            precisaManual ? 'border-amber-500' : 'border-slate-300',
                          ].join(' ')}
                        />
                      </div>

                      <div className="md:col-span-5 space-y-1">
                        <label
                          htmlFor={`nome-linha-${id}`}
                          className="block text-[12px] font-medium text-slate-600"
                        >
                          Nome da linha{' '}
                          {!temLinhaNoFormato && (
                            <span className="text-slate-400">(ative no Passo 1.5)</span>
                          )}
                        </label>
                        <input
                          id={`nome-linha-${id}`}
                          type="text"
                          value={valorCampoLinha}
                          onChange={(e) => {
                            onAtualizarIdentificacao(id, {
                              linha: e.target.value,
                              status: dados.perfil.trim() ? 'manual' : dados.status,
                            });
                          }}
                          placeholder={
                            linhaInferida ? `Ex: ${linhaInferida}` : 'Ex: Suprema, Gold'
                          }
                          className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-[15px] font-medium bg-white text-slate-900 placeholder:text-slate-400"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`linha-${id}`}
                        className="text-[14px] font-semibold text-slate-800"
                      >
                        Linha personalizada apenas para esta página
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onAtualizarIdentificacao(id, { usarLinhaManual: false })
                        }
                        className="text-[12.5px] text-slate-600 hover:text-slate-900 hover:underline font-medium"
                      >
                        Voltar ao formato padrão
                      </button>
                    </div>
                    <input
                      id={`linha-${id}`}
                      type="text"
                      value={dados.linhaManualCompleta}
                      onChange={(e) => {
                        setConfirmarComPendentes(false);
                        onAtualizarIdentificacao(id, {
                          linhaManualCompleta: e.target.value,
                          status: e.target.value.trim() ? 'manual' : 'nao-encontrado',
                        });
                      }}
                      placeholder="Digite exatamente o texto que vai aparecer no topo desta página"
                      className="w-full min-h-[46px] px-3.5 rounded-lg border border-slate-300 text-[15.5px] font-medium bg-white text-slate-900"
                    />
                  </div>
                )}

                {/* Prévia do cabeçalho (sem duplicar palavra) + ações rápidas da página */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px] text-slate-600">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="font-medium text-slate-500 shrink-0">No cabeçalho:</span>
                    <div
                      className={[
                        'flex-1 min-w-0 flex items-center gap-2',
                        selo.posicao === 'direita' ? 'flex-row-reverse justify-between' : 'flex-row',
                      ].join(' ')}
                    >
                      {selo.ativo && (ehSoTipologia ? (dados.perfil || reservada?.titulo || '').trim() : codigoSelo) && (
                        <span
                          className="shrink-0 px-2.5 py-0.5 rounded-xs text-[11.5px] font-bold tracking-wide whitespace-nowrap max-w-full truncate"
                          style={{
                            backgroundColor: selo.corFundo,
                            color: selo.corTexto,
                          }}
                        >
                          {ehSoTipologia
                            ? (dados.perfil || reservada?.titulo || '').trim()
                            : codigoSelo}
                        </span>
                      )}
                      {!(
                        selo.ativo &&
                        !dados.usarLinhaManual &&
                        (ehSoTipologia ||
                          (codigoSelo &&
                            previewLinha.trim().toLowerCase() ===
                              codigoSelo.trim().toLowerCase()))
                      ) && (
                        <span className="font-semibold text-slate-800 truncate">
                          {previewLinha}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {temEdicaoNaPagina(edicoesPorPagina?.[id]) && (
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-[#1D4ED8] text-[11.5px] font-semibold">
                        Editada
                      </span>
                    )}

                    {!reservada && onAbrirPreview && (
                      <button
                        type="button"
                        disabled={gerandoPdf}
                        onClick={() => onAbrirPreview(id, true)}
                        className="min-h-[32px] px-2.5 rounded-lg border border-blue-200 bg-white hover:bg-[#EFF6FF] text-[#1D4ED8] text-[12px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar / Borracha / 3D</span>
                      </button>
                    )}

                    {onExcluirPagina && (
                      confirmarExcluirPaginaId === id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmarExcluirPaginaId(null);
                              onExcluirPagina(id, info?.pagina.catalogoId);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold cursor-pointer"
                          >
                            Apagar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmarExcluirPaginaId(null)}
                            className="min-h-[32px] px-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-[12px] cursor-pointer"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={gerandoPdf}
                          onClick={() => setConfirmarExcluirPaginaId(id)}
                          className="min-h-[32px] px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-[12px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir página</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Caixa final: nome do arquivo + botão verde GERAR CATÁLOGO GERAL */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
          <div className="md:col-span-7 space-y-1.5">
            <label
              htmlFor="nome-catalogo-final"
              className="block text-[15px] font-semibold text-slate-900"
            >
              Nome do seu catálogo geral
            </label>
            <input
              id="nome-catalogo-final"
              type="text"
              value={tituloCatalogo}
              onChange={(e) => onChangeTituloCatalogo(e.target.value)}
              placeholder="Catálogo Geral de Perfis"
              className="w-full min-h-[50px] px-4 rounded-xl border border-slate-300 text-[16px] font-medium text-slate-900"
            />
          </div>

          <div className="md:col-span-5 text-[14px] text-slate-600 md:text-right tabular-nums pb-1">
            <p className="font-semibold text-slate-900">
              Total final: {totalFinal} {totalFinal === 1 ? 'página' : 'páginas'}
            </p>
            <p>
              1 capa · {paginasSumario}{' '}
              {paginasSumario === 1 ? 'pág. de sumário' : 'págs. de sumário'} ·{' '}
              {idsValidosSelecionados.length}{' '}
              {idsValidosSelecionados.length === 1 ? 'perfil' : 'perfis'}
            </p>
          </div>
        </div>

        {confirmarComPendentes && idsPendentes.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[14.5px] text-amber-950 font-medium tabular-nums">
              Ainda {idsPendentes.length === 1 ? 'falta 1 página' : `faltam ${idsPendentes.length} páginas`} sem perfil preenchido. Deseja preencher antes ou gerar mesmo assim?
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmarComPendentes(false);
                  rolarParaPrimeiraPendente();
                }}
                className="min-h-[40px] px-3.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 text-[13.5px] font-semibold"
              >
                Preencher agora
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmarComPendentes(false);
                  onGerarCatalogo();
                }}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[13.5px] font-semibold"
              >
                Gerar mesmo assim
              </button>
            </div>
          </div>
        )}

        {erroGeracao && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14.5px] text-red-800"
          >
            {erroGeracao}
          </div>
        )}

        {gerandoPdf && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[14px] font-medium text-slate-700">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" />
                {progressoGeracao.mensagem || 'Montando seu PDF...'}
              </span>
              <span className="font-mono tabular-nums">{progressoGeracao.percentual}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#15803D] transition-all duration-200"
                style={{ width: `${Math.max(8, progressoGeracao.percentual)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={gerandoPdf}
            onClick={onVoltar}
            className="min-h-[54px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-[15.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar às páginas</span>
          </button>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {onAbrirPreview && (
              <button
                type="button"
                disabled={gerandoPdf || idsSelecionados.length === 0}
                onClick={() => onAbrirPreview(null, false)}
                className="min-h-[58px] px-6 rounded-xl border-2 border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 text-[#1D4ED8] text-[15.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Eye className="w-5 h-5" />
                <span>Visualizar antes de gerar</span>
              </button>
            )}

            <button
              type="button"
              disabled={!modelo || gerandoPdf || lendoIa || idsSelecionados.length === 0}
              onClick={clicarGerar}
              className="min-h-[60px] px-9 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[17px] font-bold tracking-wide inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              {gerandoPdf ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>GERANDO CATÁLOGO...</span>
                </>
              ) : (
                <>
                  <FileCheck2 className="w-5 h-5" />
                  <span>GERAR CATÁLOGO GERAL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Etiqueta flutuante acompanhando o cursor ao arrastar uma página */}
      {dragCard && (
        <div
          className="fixed z-50 pointer-events-none -translate-y-1/2 translate-x-3 px-3.5 py-2 rounded-xl border-2 border-[#1D4ED8] bg-white shadow-xl flex items-center gap-2 max-w-[260px]"
          style={{ left: dragCard.x, top: dragCard.y }}
        >
          <GripVertical className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#1D4ED8] tabular-nums">
              Movendo: {dragCard.deIdx + 1}º → {dragCard.paraIdx + 1}º
            </p>
            <p className="text-[12.5px] font-semibold text-slate-900 truncate">
              {dragCard.rotulo}
            </p>
          </div>
        </div>
      )}

      {/* Modal simples para ampliar uma miniatura */}
      {zoomPagina && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setZoomPagina(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <p className="text-[15px] font-semibold text-slate-900 truncate">
                {zoomPagina.titulo}
              </p>
              <button
                type="button"
                onClick={() => setZoomPagina(null)}
                aria-label="Fechar visualização"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 overflow-auto flex justify-center">
              <img
                src={zoomPagina.imagemUrl}
                alt={zoomPagina.titulo}
                className="max-h-[75vh] w-auto object-contain rounded border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
