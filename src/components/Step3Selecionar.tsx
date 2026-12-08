import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Eye,
  FilePlus2,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  CatalogoImportado,
  PaginaCatalogo,
  PaginaReservada,
} from '../types/catalogo';

interface Step3SelecionarProps {
  catalogos: CatalogoImportado[];
  paginasReservadas: PaginaReservada[];
  idsSelecionados: string[];
  carregandoCatalogos: boolean;
  progressoImportacao: string;
  erroCatalogos: string | null;
  onAdicionarArquivos: (arquivos: File[]) => void;
  onAdicionarArquivosAoCatalogo?: (catalogoId: string, arquivos: File[]) => void;
  onAbrirPrint?: (destinoCatId?: string) => void;
  onAbrirPreview?: (pageId?: string, editar?: boolean) => void;
  onExcluirPaginaCatalogo?: (catalogoId: string, pageId: string) => void;
  onAdicionarExemplos: () => void;
  onAlternarPagina: (pageId: string) => void;
  onMarcarPaginas: (pageIds: string[]) => void;
  onAdicionarPaginaReservada: (titulo: string, observacao: string) => void;
  onRemoverPaginaReservada: (id: string) => void;
  onSelecionarTodas: () => void;
  onSelecionarCatalogo: (catalogoId: string) => void;
  onRemoverCatalogo?: (catalogoId: string) => void;
  onLimparSelecao: () => void;
  onReordenarSelecionadas: (novaOrdem: string[]) => void;
  onIrParaCatalogos: () => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

/** Interpreta texto como "1, 3, 5-8" ou "2 a 6" em números de página válidos (1..maxPagina). */
function interpretarIntervaloPaginas(texto: string, maxPagina: number): number[] {
  const resultado: number[] = [];
  const vistos = new Set<number>();
  const partes = texto
    .replace(/\ba\b/gi, '-')
    .replace(/[;.\s]+/g, ',')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const parte of partes) {
    const matchRange = /^(\d+)\s*[-–—]\s*(\d+)$/.exec(parte);
    if (matchRange) {
      const iniBruto = Number(matchRange[1]);
      const fimBruto = Number(matchRange[2]);
      if (maxPagina >= 1 && Number.isFinite(iniBruto) && Number.isFinite(fimBruto)) {
        const inicioSeguro = Math.max(1, Math.min(maxPagina, iniBruto));
        const fimSeguro = Math.max(1, Math.min(maxPagina, fimBruto));
        const passo = inicioSeguro <= fimSeguro ? 1 : -1;
        for (
          let n = inicioSeguro;
          passo > 0 ? n <= fimSeguro : n >= fimSeguro;
          n += passo
        ) {
          if (!vistos.has(n)) {
            vistos.add(n);
            resultado.push(n);
          }
        }
      }
      continue;
    }
    const num = Number(parte);
    if (Number.isInteger(num) && num >= 1 && num <= maxPagina && !vistos.has(num)) {
      vistos.add(num);
      resultado.push(num);
    }
  }
  return resultado;
}

export function Step3Selecionar({
  catalogos,
  paginasReservadas,
  idsSelecionados,
  carregandoCatalogos,
  progressoImportacao,
  erroCatalogos,
  onAdicionarArquivos,
  onAdicionarArquivosAoCatalogo,
  onAbrirPrint,
  onAbrirPreview,
  onExcluirPaginaCatalogo,
  onAdicionarExemplos,
  onAlternarPagina,
  onMarcarPaginas,
  onAdicionarPaginaReservada,
  onRemoverPaginaReservada,
  onSelecionarTodas,
  onSelecionarCatalogo,
  onRemoverCatalogo,
  onLimparSelecao,
  onReordenarSelecionadas,
  onIrParaCatalogos,
  onVoltar,
  onAvancar,
}: Step3SelecionarProps) {
  const [filtroCatalogo, setFiltroCatalogo] = useState<string>('todos');
  const [confirmandoExcluirCatId, setConfirmandoExcluirCatId] = useState<string | null>(null);
  const [confirmandoExcluirPagId, setConfirmandoExcluirPagId] = useState<string | null>(null);
  const [modoGradeOrdem, setModoGradeOrdem] = useState(false);
  const [dragAtivo, setDragAtivo] = useState<{
    origem: 'faixa' | 'grade';
    deIdx: number;
    paraIdx: number;
    pageId: string;
    rotulo: string;
    subtitulo: string;
    miniaturaUrl?: string;
    x: number;
    y: number;
  } | null>(null);
  const faixaOrdemRef = useRef<HTMLDivElement | null>(null);
  const suprimirCliqueGridRef = useRef(false);
  const dragPendenteRef = useRef<{
    origem: 'faixa' | 'grade';
    deIdx: number;
    paraIdx: number;
    pageId: string;
    rotulo: string;
    subtitulo: string;
    miniaturaUrl?: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    ativo: boolean;
    pointerId: number;
  } | null>(null);

  const [mostrandoFormReservada, setMostrandoFormReservada] = useState(false);
  const [tituloReservada, setTituloReservada] = useState('');
  const [obsReservada, setObsReservada] = useState('');

  const [intervaloPorCatalogo, setIntervaloPorCatalogo] = useState<Record<string, string>>({});
  const [avisoIntervalo, setAvisoIntervalo] = useState<Record<string, string>>({});

  const [paginaAmpliada, setPaginaAmpliada] = useState<{
    pageId: string;
    catalogoNome: string;
    numeroPagina: number;
    imagemUrl: string;
  } | null>(null);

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

  // Mantém apenas IDs que existem nos catálogos ou nas páginas reservadas (sem duplicados)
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

  const ordemPorId = useMemo(() => {
    const m = new Map<string, number>();
    idsValidosSelecionados.forEach((id, idx) => m.set(id, idx + 1));
    return m;
  }, [idsValidosSelecionados]);

  const totalDisponiveis = useMemo(
    () => catalogos.reduce((acc, c) => acc + c.paginas.length, 0),
    [catalogos],
  );

  const qtdCatalogoSelecionadas = useMemo(
    () => idsValidosSelecionados.filter((id) => mapaPaginas.has(id)).length,
    [idsValidosSelecionados, mapaPaginas],
  );

  const qtdReservadasSelecionadas = useMemo(
    () => idsValidosSelecionados.filter((id) => mapaReservadas.has(id)).length,
    [idsValidosSelecionados, mapaReservadas],
  );

  // Evita filtro preso em um catálogo que foi removido
  const filtroEfetivo =
    filtroCatalogo === 'todos' ||
    catalogos.length <= 1 ||
    !catalogos.some((c) => c.id === filtroCatalogo)
      ? 'todos'
      : filtroCatalogo;

  const catalogosVisiveis = useMemo(
    () =>
      filtroEfetivo === 'todos'
        ? catalogos
        : catalogos.filter((c) => c.id === filtroEfetivo),
    [catalogos, filtroEfetivo],
  );

  const idsValidosRef = useRef<string[]>(idsValidosSelecionados);
  idsValidosRef.current = idsValidosSelecionados;
  const onReordenarRef = useRef(onReordenarSelecionadas);
  onReordenarRef.current = onReordenarSelecionadas;

  const moverItem = (de: number, para: number) => {
    const listaAtual = idsValidosRef.current;
    if (de === para || de < 0 || para < 0) return;
    if (de >= listaAtual.length || para >= listaAtual.length) return;
    const copia = [...listaAtual];
    const [item] = copia.splice(de, 1);
    copia.splice(para, 0, item);
    onReordenarRef.current(copia);
  };

  const encontrarIndiceAlvo = (
    origem: 'faixa' | 'grade',
    clientX: number,
    clientY: number,
    fallback: number,
  ): number => {
    const seletor = origem === 'faixa' ? '[data-sort-idx]' : '[data-grid-selected-idx]';
    const attr = origem === 'faixa' ? 'data-sort-idx' : 'data-grid-selected-idx';
    const nos = Array.from(document.querySelectorAll<HTMLElement>(seletor));
    if (nos.length === 0) return fallback;

    let melhorIdx = fallback;
    let melhorDist = Infinity;

    for (const no of nos) {
      const idx = Number(no.getAttribute(attr));
      if (!Number.isInteger(idx) || idx < 0) continue;
      const r = no.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return idx;
      }
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      if (dist < melhorDist) {
        melhorDist = dist;
        melhorIdx = idx;
      }
    }

    return melhorDist <= 180 ? melhorIdx : fallback;
  };

  useEffect(() => {
    let rafId = 0;

    const autoScrollLoop = () => {
      const p = dragPendenteRef.current;
      if (!p || !p.ativo) {
        rafId = 0;
        return;
      }
      if (p.origem === 'faixa' && faixaOrdemRef.current && !modoGradeOrdem) {
        const cont = faixaOrdemRef.current;
        const rect = cont.getBoundingClientRect();
        const margem = 68;
        if (p.x < rect.left + margem) {
          const forca = Math.max(4, Math.round(((rect.left + margem - p.x) / margem) * 16));
          cont.scrollLeft -= forca;
        } else if (p.x > rect.right - margem) {
          const forca = Math.max(4, Math.round(((p.x - (rect.right - margem)) / margem) * 16));
          cont.scrollLeft += forca;
        }
      }
      const margemV = 64;
      if (p.y < margemV) {
        window.scrollBy(0, -10);
      } else if (p.y > window.innerHeight - margemV) {
        window.scrollBy(0, 10);
      }
      rafId = window.requestAnimationFrame(autoScrollLoop);
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = dragPendenteRef.current;
      if (!p || e.pointerId !== p.pointerId) return;
      p.x = e.clientX;
      p.y = e.clientY;

      if (!p.ativo) {
        const limite = p.origem === 'grade' ? 9 : 6;
        if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < limite) return;
        p.ativo = true;
        if (p.origem === 'grade') {
          suprimirCliqueGridRef.current = true;
        }
        document.body.style.userSelect = 'none';
        if (!rafId) rafId = window.requestAnimationFrame(autoScrollLoop);
      }

      if (e.cancelable) e.preventDefault();
      const novoAlvo = encontrarIndiceAlvo(p.origem, e.clientX, e.clientY, p.paraIdx);
      p.paraIdx = novoAlvo;
      setDragAtivo({
        origem: p.origem,
        deIdx: p.deIdx,
        paraIdx: novoAlvo,
        pageId: p.pageId,
        rotulo: p.rotulo,
        subtitulo: p.subtitulo,
        miniaturaUrl: p.miniaturaUrl,
        x: e.clientX,
        y: e.clientY,
      });
    };

    const finalizarDrag = (aplicar: boolean, pointerId?: number) => {
      const p = dragPendenteRef.current;
      if (!p) return;
      if (pointerId !== undefined && eMatches(pointerId, p.pointerId) === false) return;
      dragPendenteRef.current = null;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.body.style.userSelect = '';
      if (p.ativo) {
        if (aplicar && p.deIdx !== p.paraIdx) {
          moverItem(p.deIdx, p.paraIdx);
        }
        setDragAtivo(null);
        if (p.origem === 'grade') {
          window.setTimeout(() => {
            suprimirCliqueGridRef.current = false;
          }, 80);
        }
      }
    };

    const eMatches = (a: number, b: number) => a === b;
    const onPointerUp = (e: PointerEvent) => finalizarDrag(true, e.pointerId);
    const onPointerCancel = (e: PointerEvent) => finalizarDrag(false, e.pointerId);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragPendenteRef.current?.ativo) {
        finalizarDrag(false);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modoGradeOrdem]);

  const iniciarDrag = (
    e: React.PointerEvent,
    opts: {
      origem: 'faixa' | 'grade';
      deIdx: number;
      pageId: string;
      rotulo: string;
      subtitulo: string;
      miniaturaUrl?: string;
      somenteAlcaNoToque?: boolean;
    },
  ) => {
    if (idsValidosSelecionados.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const alvo = e.target as HTMLElement | null;
    if (alvo?.closest('button, select, input, option, a, label')) return;
    if (
      opts.somenteAlcaNoToque &&
      e.pointerType === 'touch' &&
      !alvo?.closest('[data-drag-handle]')
    ) {
      return;
    }
    dragPendenteRef.current = {
      origem: opts.origem,
      deIdx: opts.deIdx,
      paraIdx: opts.deIdx,
      pageId: opts.pageId,
      rotulo: opts.rotulo,
      subtitulo: opts.subtitulo,
      miniaturaUrl: opts.miniaturaUrl,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      ativo: false,
      pointerId: e.pointerId,
    };
  };

  const salvarNovaReservada = (e: React.FormEvent) => {
    e.preventDefault();
    const tit = tituloReservada.trim() || 'Novo perfil (em breve)';
    onAdicionarPaginaReservada(tit, obsReservada.trim());
    setTituloReservada('');
    setObsReservada('');
    setMostrandoFormReservada(false);
  };

  const aplicarIntervaloCatalogo = (cat: CatalogoImportado) => {
    const bruto = (intervaloPorCatalogo[cat.id] ?? '').trim();
    if (!bruto) {
      setAvisoIntervalo((prev) => ({
        ...prev,
        [cat.id]: `Digite números entre 1 e ${cat.totalPaginas} (ex: 1, 3, 5-${Math.min(8, cat.totalPaginas)}).`,
      }));
      return;
    }
    const numeros = interpretarIntervaloPaginas(bruto, cat.totalPaginas);
    if (numeros.length === 0) {
      setAvisoIntervalo((prev) => ({
        ...prev,
        [cat.id]: `Nenhuma página válida encontrada. Este catálogo vai de 1 até ${cat.totalPaginas}.`,
      }));
      return;
    }
    const ids = numeros
      .map((n) => cat.paginas.find((p) => p.numeroPagina === n)?.id)
      .filter((id): id is string => Boolean(id));
    onMarcarPaginas(ids);
    setIntervaloPorCatalogo((prev) => ({ ...prev, [cat.id]: '' }));
    setAvisoIntervalo((prev) => ({
      ...prev,
      [cat.id]: `${ids.length} ${ids.length === 1 ? 'página marcada' : 'páginas marcadas'}.`,
    }));
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onAdicionarArquivos(Array.from(fileList));
  };

  const todasCatalogoMarcadas =
    totalDisponiveis > 0 && qtdCatalogoSelecionadas >= totalDisponiveis;

  return (
    <section className="space-y-6">
      {/* Input SEM atributo accept para todos os arquivos da pasta aparecerem sempre */}
      <input
        id="input-catalogos-step3"
        type="file"
        multiple
        disabled={carregandoCatalogos}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Passo 3 de 5 · Independente
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Selecionar e ordenar páginas
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Clique em qualquer página abaixo para marcar (clique de novo para desmarcar). Depois, arraste ou use as setas na faixa superior para mudar a ordem.
          </p>
        </div>

        <button
          type="button"
          onClick={onVoltar}
          className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>

      {erroCatalogos && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-[15px] text-red-800"
        >
          {erroCatalogos}
        </div>
      )}

      {carregandoCatalogos && (
        <div className="bg-white border border-blue-200 rounded-xl px-5 py-4 flex items-center gap-3 text-[15.5px] font-semibold text-slate-900">
          <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
          <span>{progressoImportacao || 'Carregando páginas do catálogo...'}</span>
        </div>
      )}

      {/* Barra de controle sticky (respeita altura do topo em desktop e telas menores) */}
      <div className="sticky top-[108px] lg:top-[64px] z-20 bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[22px] font-bold text-[#1D4ED8] tabular-nums">
            {idsValidosSelecionados.length}
          </span>
          <span className="text-[15.5px] font-semibold text-slate-900">
            {idsValidosSelecionados.length === 1
              ? 'página selecionada'
              : 'páginas selecionadas'}
          </span>
          <span className="text-[13.5px] text-slate-500 tabular-nums">
            de {totalDisponiveis}
            {qtdReservadasSelecionadas > 0
              ? ` · ${qtdReservadasSelecionadas} ${qtdReservadasSelecionadas === 1 ? 'reservada' : 'reservadas'}`
              : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="input-catalogos-step3"
            className={[
              'min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer select-none',
              carregandoCatalogos ? 'opacity-50 pointer-events-none' : '',
            ].join(' ')}
          >
            <FilePlus2 className="w-4 h-4 text-[#1D4ED8]" />
            <span>Adicionar arquivo</span>
          </label>

          {onAbrirPrint && (
            <button
              type="button"
              disabled={carregandoCatalogos}
              onClick={() => onAbrirPrint()}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4 text-[#0F2544]" />
              <span>Colar Print</span>
            </button>
          )}

          {onAbrirPreview && idsValidosSelecionados.length > 0 && (
            <button
              type="button"
              onClick={() => onAbrirPreview()}
              className="min-h-[40px] px-3.5 rounded-lg border border-[#15803D] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#15803D] text-[14px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>Visualizar catálogo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMostrandoFormReservada((v) => !v)}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4 text-[#1D4ED8]" />
            <span>Reservar página futura</span>
          </button>

          <button
            type="button"
            onClick={onSelecionarTodas}
            disabled={totalDisponiveis === 0 || todasCatalogoMarcadas}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-800 text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <CheckSquare className="w-4 h-4 text-[#1D4ED8]" />
            <span>Selecionar todas</span>
          </button>

          <button
            type="button"
            onClick={onLimparSelecao}
            disabled={idsValidosSelecionados.length === 0}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Square className="w-4 h-4 text-slate-400" />
            <span>Limpar seleção</span>
          </button>
        </div>
      </div>

      {/* Formulário rápido para reservar página futura */}
      {mostrandoFormReservada && (
        <form
          onSubmit={salvarNovaReservada}
          className="bg-white border border-blue-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold text-slate-900">
                Reservar página futura
              </h2>
              <p className="text-[13.5px] text-slate-600">
                Deixa uma página em espera já numerada no sumário e com o cabeçalho do modelo. Ela continua salva mesmo quando você atualizar o modelo depois.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMostrandoFormReservada(false)}
              aria-label="Fechar"
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="titulo-pag-reservada"
                className="block text-[13px] font-semibold text-slate-700"
              >
                Nome do perfil ou seção futura
              </label>
              <input
                id="titulo-pag-reservada"
                type="text"
                value={tituloReservada}
                onChange={(e) => setTituloReservada(e.target.value)}
                placeholder="Ex: AL-500 — Novo Perfil de Fachada"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-[14.5px] text-slate-900"
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="obs-pag-reservada"
                className="block text-[13px] font-semibold text-slate-700"
              >
                Observação (opcional)
              </label>
              <input
                id="obs-pag-reservada"
                type="text"
                value={obsReservada}
                onChange={(e) => setObsReservada(e.target.value)}
                placeholder="Ex: Previsão de lançamento próximo trimestre"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-[14.5px] text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrandoFormReservada(false)}
              className="min-h-[40px] px-4 rounded-lg border border-slate-200 text-slate-600 text-[14px] font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold"
            >
              Incluir página reservada
            </button>
          </div>
        </form>
      )}

      {/* Faixa / grade de reordenação (arrastar universal + posição exata + setinhas) */}
      {idsValidosSelecionados.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-bold text-slate-900">
                Ordem escolhida — arraste qualquer página para mudar a posição
              </h2>
              <p className="text-[12.5px] text-slate-500">
                Clique e arraste, use as setas ◀ ▶ ou escolha o número da posição. O catálogo sai exatamente nesta ordem.
              </p>
            </div>

            {idsValidosSelecionados.length > 4 && (
              <button
                type="button"
                onClick={() => setModoGradeOrdem((v) => !v)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {modoGradeOrdem ? (
                  <>
                    <Columns3 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Ver em faixa</span>
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Ver todas em grade ({idsValidosSelecionados.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div
            ref={faixaOrdemRef}
            className={
              modoGradeOrdem
                ? 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-3'
                : 'flex gap-3 overflow-x-auto pb-2 clean-scroll'
            }
          >
            {idsValidosSelecionados.map((id, idx) => {
              const info = mapaPaginas.get(id);
              const res = mapaReservadas.get(id);
              if (!info && !res) return null;
              const isDragging = dragAtivo?.origem === 'faixa' && dragAtivo.deIdx === idx;
              const isOver =
                dragAtivo?.origem === 'faixa' &&
                dragAtivo.paraIdx === idx &&
                dragAtivo.deIdx !== idx;
              const rotulo = res ? res.titulo : `Pág. ${info!.pagina.numeroPagina}`;
              const subtitulo = res ? 'Reservada' : info!.catalogoNome;

              return (
                <div
                  key={id}
                  data-sort-idx={idx}
                  onPointerDown={(e) =>
                    iniciarDrag(e, {
                      origem: 'faixa',
                      deIdx: idx,
                      pageId: id,
                      rotulo,
                      subtitulo,
                      miniaturaUrl: info?.pagina.miniaturaUrl,
                      somenteAlcaNoToque: !modoGradeOrdem,
                    })
                  }
                  className={[
                    modoGradeOrdem ? 'w-full' : 'shrink-0 w-32',
                    'relative rounded-lg border-2 p-2 cursor-grab active:cursor-grabbing transition-all select-none',
                    res ? 'bg-slate-50 border-dashed border-slate-300' : 'bg-slate-50 border-slate-200 hover:border-[#1D4ED8]/50',
                    isDragging ? 'opacity-35 scale-[0.97] border-dashed border-[#1D4ED8]' : '',
                    isOver ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30 bg-[#EFF6FF] scale-[1.03]' : '',
                  ].join(' ')}
                >
                  {isOver && (
                    <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 px-2 py-0.5 rounded bg-[#1D4ED8] text-white text-[10px] font-bold whitespace-nowrap shadow-xs">
                      Soltar em {idx + 1}º
                    </div>
                  )}

                  <div
                    data-drag-handle
                    className="flex items-center justify-between mb-1.5 touch-none"
                    title="Segure e arraste para reordenar"
                  >
                    <span className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[#1D4ED8] font-mono tabular-nums">
                      <GripVertical className="w-4 h-4 text-slate-400" />
                      {idx + 1}º
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (res) {
                          onRemoverPaginaReservada(id);
                        } else {
                          onAlternarPagina(id);
                        }
                      }}
                      title="Remover esta página"
                      aria-label="Remover esta página"
                      className="w-6 h-6 rounded hover:bg-red-100 text-slate-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {res ? (
                    <div className="aspect-[1/1.38] rounded border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-2 text-center mb-1.5 pointer-events-none">
                      <CalendarClock className="w-5 h-5 text-slate-400 mb-1" />
                      <span className="text-[10px] font-semibold text-slate-600 line-clamp-3 leading-tight">
                        {res.titulo}
                      </span>
                    </div>
                  ) : (
                    <div className="aspect-[1/1.38] rounded border border-slate-200 bg-white overflow-hidden mb-1.5 pointer-events-none">
                      <img
                        src={info!.pagina.miniaturaUrl}
                        alt={`${info!.catalogoNome} página ${info!.pagina.numeroPagina}`}
                        className="w-full h-full object-cover pointer-events-none select-none"
                        draggable={false}
                      />
                    </div>
                  )}

                  <p className="text-[11px] font-semibold text-slate-800 truncate">
                    {res ? 'Reservada' : info!.catalogoNome}
                  </p>
                  <p className="text-[10.5px] text-slate-500 tabular-nums mb-1.5">
                    {res ? 'Futura' : `Pág. orig. ${info!.pagina.numeroPagina}`}
                  </p>

                  {idsValidosSelecionados.length > 1 && (
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/80">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moverItem(idx, idx - 1);
                        }}
                        title="Mover uma posição para trás"
                        aria-label="Mover para esquerda"
                        className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      <select
                        value={idx}
                        aria-label={`Posição da página ${rotulo}`}
                        onChange={(e) => {
                          e.stopPropagation();
                          moverItem(idx, Number(e.target.value));
                        }}
                        className="flex-1 min-w-0 h-6 px-1 rounded border border-slate-200 bg-white text-[11px] font-bold text-slate-800 text-center tabular-nums cursor-pointer"
                      >
                        {idsValidosSelecionados.map((_, pos) => (
                          <option key={pos} value={pos}>
                            {pos + 1}º
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={idx === idsValidosSelecionados.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moverItem(idx, idx + 1);
                        }}
                        title="Mover uma posição para frente"
                        aria-label="Mover para direita"
                        className="w-6 h-6 rounded border border-slate-200 bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-30 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filtro rápido por catálogo (quando houver mais de 1) */}
      {catalogos.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltroCatalogo('todos')}
            className={[
              'px-3.5 py-2 rounded-lg text-[14px] font-medium border transition-colors',
              filtroEfetivo === 'todos'
                ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50',
            ].join(' ')}
          >
            Todos os catálogos ({totalDisponiveis})
          </button>
          {catalogos.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFiltroCatalogo(cat.id)}
              className={[
                'px-3.5 py-2 rounded-lg text-[14px] font-medium border transition-colors',
                filtroEfetivo === cat.id
                  ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50',
              ].join(' ')}
            >
              {cat.nomeExibicao} ({cat.paginas.length})
            </button>
          ))}
        </div>
      )}

      {/* Estado vazio com envio DIRETO sem precisar sair do Passo 3 */}
      {catalogos.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <FilePlus2 className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-[20px] font-bold text-slate-900">
              Envie um catálogo para ver e selecionar as páginas
            </h2>
            <p className="text-[14.5px] text-slate-600">
              Você pode adicionar seus arquivos (PDF, JPG ou PNG) direto por aqui ou carregar os exemplos para testar a seleção agora.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <label
              htmlFor="input-catalogos-step3"
              className={[
                'w-full sm:w-auto min-h-[52px] px-7 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
                carregandoCatalogos ? 'opacity-60 pointer-events-none' : '',
              ].join(' ')}
            >
              <FilePlus2 className="w-5 h-5" />
              <span>Adicionar catálogo agora</span>
            </label>

            <button
              type="button"
              disabled={carregandoCatalogos}
              onClick={onAdicionarExemplos}
              className="w-full sm:w-auto min-h-[52px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
              <span>Testar com exemplos</span>
            </button>

            <button
              type="button"
              onClick={onIrParaCatalogos}
              className="text-[14px] font-medium text-[#1D4ED8] hover:underline px-3 py-2"
            >
              Abrir Passo 2
            </button>
          </div>
        </div>
      ) : (
        /* Grade de miniaturas por catálogo */
        <div className="space-y-6">
          {catalogosVisiveis.map((cat) => {
            const selecionadasNeste = cat.paginas.filter((p) => ordemPorId.has(p.id)).length;
            const todasNeste =
              cat.paginas.length > 0 && selecionadasNeste === cat.paginas.length;

            return (
              <div
                key={cat.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-[17px] font-bold text-slate-900">
                      {cat.nomeExibicao}
                    </h3>
                    <p className="text-[13.5px] text-slate-500 tabular-nums">
                      {selecionadasNeste} de {cat.paginas.length}{' '}
                      {cat.paginas.length === 1 ? 'página selecionada' : 'páginas selecionadas'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {cat.totalPaginas > 1 && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          aplicarIntervaloCatalogo(cat);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={intervaloPorCatalogo[cat.id] ?? ''}
                          onChange={(e) => {
                            setIntervaloPorCatalogo((prev) => ({
                              ...prev,
                              [cat.id]: e.target.value,
                            }));
                            if (avisoIntervalo[cat.id]) {
                              setAvisoIntervalo((prev) => ({ ...prev, [cat.id]: '' }));
                            }
                          }}
                          placeholder={`Ex: 1, 3-${Math.min(5, cat.totalPaginas)}`}
                          aria-label={`Digitar números de páginas de ${cat.nomeExibicao}`}
                          className="w-36 min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-[13px] text-slate-900 placeholder:text-slate-400"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[13px] font-semibold whitespace-nowrap transition-colors"
                        >
                          Marcar nºs
                        </button>
                      </form>
                    )}

                    {onAdicionarArquivosAoCatalogo && (
                      <>
                        <input
                          id={`add-cat-step3-${cat.id}`}
                          type="file"
                          multiple
                          disabled={carregandoCatalogos}
                          className="sr-only"
                          onChange={(e) => {
                            const fl = e.target.files;
                            if (fl && fl.length > 0) {
                              onAdicionarArquivosAoCatalogo(cat.id, Array.from(fl));
                            }
                            e.target.value = '';
                          }}
                        />
                        <label
                          htmlFor={`add-cat-step3-${cat.id}`}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer select-none"
                        >
                          <ImagePlus className="w-4 h-4 text-[#1D4ED8]" />
                          <span>+ Imagem / PDF</span>
                        </label>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelecionarCatalogo(cat.id)}
                      className="min-h-[38px] px-3.5 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {todasNeste
                        ? 'Desmarcar este catálogo'
                        : 'Marcar todas deste catálogo'}
                    </button>

                    {onRemoverCatalogo &&
                      (confirmandoExcluirCatId === cat.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmandoExcluirCatId(null);
                              onRemoverCatalogo(cat.id);
                            }}
                            className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold whitespace-nowrap transition-colors"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmandoExcluirCatId(null)}
                            className="min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium whitespace-nowrap transition-colors"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmandoExcluirCatId(cat.id)}
                          className="min-h-[38px] px-3.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Excluir catálogo</span>
                        </button>
                      ))}
                  </div>
                </div>

                {avisoIntervalo[cat.id] && (
                  <p className="text-[13px] font-medium text-[#1D4ED8]">
                    {avisoIntervalo[cat.id]}
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {cat.paginas.map((pag) => {
                    const numeroOrdem = ordemPorId.get(pag.id);
                    const marcada = numeroOrdem !== undefined;

                    const idxOrdem = numeroOrdem !== undefined ? numeroOrdem - 1 : -1;
                    const gridDragging =
                      marcada && dragAtivo?.origem === 'grade' && dragAtivo.deIdx === idxOrdem;
                    const gridOver =
                      marcada &&
                      dragAtivo?.origem === 'grade' &&
                      dragAtivo.paraIdx === idxOrdem &&
                      dragAtivo.deIdx !== idxOrdem;

                    return (
                      <div
                        key={pag.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={marcada}
                        data-grid-selected-idx={marcada ? idxOrdem : undefined}
                        onPointerDown={(e) => {
                          if (!marcada || idsValidosSelecionados.length < 2) return;
                          iniciarDrag(e, {
                            origem: 'grade',
                            deIdx: idxOrdem,
                            pageId: pag.id,
                            rotulo: `Pág. ${pag.numeroPagina}`,
                            subtitulo: cat.nomeExibicao,
                            miniaturaUrl: pag.miniaturaUrl,
                            somenteAlcaNoToque: true,
                          });
                        }}
                        onClick={() => {
                          if (suprimirCliqueGridRef.current) return;
                          onAlternarPagina(pag.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onAlternarPagina(pag.id);
                          }
                        }}
                        className={[
                          'group relative text-left rounded-xl border-2 p-2 transition-all select-none flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-[#1D4ED8]',
                          marcada && idsValidosSelecionados.length > 1
                            ? 'cursor-grab active:cursor-grabbing'
                            : 'cursor-pointer',
                          marcada
                            ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                            : 'border-slate-200 bg-white hover:border-[#1D4ED8]/60',
                          gridDragging ? 'opacity-40 border-dashed scale-[0.97]' : '',
                          gridOver ? 'ring-2 ring-[#1D4ED8]/40 scale-[1.03]' : '',
                        ].join(' ')}
                      >
                        {gridOver && (
                          <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 px-2 py-0.5 rounded bg-[#1D4ED8] text-white text-[10.5px] font-bold whitespace-nowrap shadow-xs">
                            Soltar em {numeroOrdem}º
                          </div>
                        )}
                        <div className="relative aspect-[1/1.41] rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                          <img
                            src={pag.miniaturaUrl}
                            alt={`${cat.nomeExibicao} - página ${pag.numeroPagina}`}
                            className="w-full h-full object-cover pointer-events-none select-none"
                            draggable={false}
                            loading="lazy"
                          />

                          {/* Botões separados: ampliar e excluir página do catálogo */}
                          <div className="absolute top-2 left-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPaginaAmpliada({
                                  pageId: pag.id,
                                  catalogoNome: cat.nomeExibicao,
                                  numeroPagina: pag.numeroPagina,
                                  imagemUrl: pag.miniaturaUrl,
                                });
                              }}
                              title="Ver página maior"
                              aria-label={`Ampliar página ${pag.numeroPagina}`}
                              className="w-7 h-7 rounded-md bg-white/95 hover:bg-white border border-slate-300 text-slate-700 hover:text-[#1D4ED8] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            {onExcluirPaginaCatalogo && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmandoExcluirPagId(pag.id);
                                }}
                                title="Excluir esta página do catálogo"
                                aria-label={`Excluir página ${pag.numeroPagina} do catálogo`}
                                className="w-7 h-7 rounded-md bg-white/95 hover:bg-red-600 border border-red-200 text-red-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {confirmandoExcluirPagId === pag.id && onExcluirPaginaCatalogo && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute inset-0 z-10 bg-white/95 flex flex-col items-center justify-center p-2 text-center gap-2"
                            >
                              <p className="text-[11.5px] font-bold text-red-800">
                                Excluir pág. {pag.numeroPagina} do catálogo?
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmandoExcluirPagId(null);
                                    onExcluirPaginaCatalogo(cat.id, pag.id);
                                  }}
                                  className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Sim, excluir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmandoExcluirPagId(null)}
                                  className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[11px] font-medium cursor-pointer"
                                >
                                  Não
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Indicador de ordem / caixa de seleção */}
                          <div
                            className={[
                              'absolute top-2 right-2 h-7 min-w-7 px-1.5 rounded-md flex items-center justify-center text-[12px] font-bold tabular-nums transition-colors pointer-events-none',
                              marcada
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-white/95 border-2 border-slate-400 text-transparent group-hover:border-[#1D4ED8]',
                            ].join(' ')}
                          >
                            {marcada ? (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="w-3.5 h-3.5" strokeWidth={3} />
                                {numeroOrdem}º
                              </span>
                            ) : (
                              '·'
                            )}
                          </div>
                        </div>

                        <div className="pt-2 space-y-1.5">
                          <p
                            className={[
                              'text-[13px] font-semibold tabular-nums text-center',
                              marcada ? 'text-[#1D4ED8]' : 'text-slate-800',
                            ].join(' ')}
                          >
                            Página {pag.numeroPagina}
                          </p>
                          {marcada && idsValidosSelecionados.length > 1 ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idxOrdem <= 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moverItem(idxOrdem, idxOrdem - 1);
                                }}
                                title="Mover para posição anterior"
                                aria-label="Mover para posição anterior"
                                className="w-8 min-h-[34px] rounded-lg border border-[#1D4ED8]/40 bg-white hover:bg-blue-100 disabled:opacity-35 text-[#1D4ED8] flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                              <div
                                data-drag-handle
                                className="flex-1 min-w-0 min-h-[34px] px-1 rounded-lg bg-[#1D4ED8] text-white text-[12px] font-semibold flex items-center justify-center gap-1 touch-none"
                                title="Clique para desmarcar ou arraste para reordenar"
                              >
                                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
                                <span className="truncate">{numeroOrdem}º</span>
                              </div>
                              <button
                                type="button"
                                disabled={idxOrdem >= idsValidosSelecionados.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moverItem(idxOrdem, idxOrdem + 1);
                                }}
                                title="Mover para próxima posição"
                                aria-label="Mover para próxima posição"
                                className="w-8 min-h-[34px] rounded-lg border border-[#1D4ED8]/40 bg-white hover:bg-blue-100 disabled:opacity-35 text-[#1D4ED8] flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div
                              className={[
                                'w-full min-h-[34px] rounded-lg text-[12.5px] font-semibold flex items-center justify-center gap-1 transition-colors',
                                marcada
                                  ? 'bg-[#1D4ED8] text-white'
                                  : 'bg-slate-100 text-slate-700 group-hover:bg-[#EFF6FF] group-hover:text-[#1D4ED8]',
                              ].join(' ')}
                            >
                              {marcada ? (
                                <>
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                                  <span>Selecionada</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Selecionar</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rodapé de navegação */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onVoltar}
          className="min-h-[52px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{catalogos.length > 0 ? 'Voltar aos catálogos' : 'Voltar aos 5 passos'}</span>
        </button>

        <button
          type="button"
          disabled={idsValidosSelecionados.length === 0}
          onClick={onAvancar}
          className="min-h-[54px] px-8 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>Identificar perfis automaticamente</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      {/* Cartão flutuante acompanhando o cursor durante o arraste */}
      {dragAtivo && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 w-32 rounded-xl border-2 border-[#1D4ED8] bg-white p-2 shadow-xl"
          style={{ left: dragAtivo.x, top: dragAtivo.y }}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[#1D4ED8] mb-1 tabular-nums">
            <span>{dragAtivo.deIdx + 1}º → {dragAtivo.paraIdx + 1}º</span>
            <GripVertical className="w-3.5 h-3.5" />
          </div>
          {dragAtivo.miniaturaUrl ? (
            <div className="aspect-[1/1.35] rounded border border-slate-200 overflow-hidden bg-slate-50 mb-1">
              <img
                src={dragAtivo.miniaturaUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="aspect-[1/1.35] rounded border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center mb-1">
              <CalendarClock className="w-5 h-5 text-slate-400" />
            </div>
          )}
          <p className="text-[11px] font-bold text-slate-900 truncate">{dragAtivo.rotulo}</p>
          <p className="text-[10px] text-slate-500 truncate">{dragAtivo.subtitulo}</p>
        </div>
      )}

      {/* Modal para ampliar e marcar/desmarcar a página */}
      {paginaAmpliada && (() => {
        const marcada = ordemPorId.has(paginaAmpliada.pageId);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
            onClick={() => setPaginaAmpliada(null)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <p className="text-[15px] font-semibold text-slate-900 truncate tabular-nums">
                  {paginaAmpliada.catalogoNome} — Página {paginaAmpliada.numeroPagina}
                </p>
                <button
                  type="button"
                  onClick={() => setPaginaAmpliada(null)}
                  aria-label="Fechar visualização"
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 bg-slate-100 overflow-auto flex justify-center flex-1">
                <img
                  src={paginaAmpliada.imagemUrl}
                  alt={`${paginaAmpliada.catalogoNome} página ${paginaAmpliada.numeroPagina}`}
                  className="max-h-[68vh] w-auto object-contain rounded border border-slate-200 bg-white"
                />
              </div>
              <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPaginaAmpliada(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAlternarPagina(paginaAmpliada.pageId);
                  }}
                  className={[
                    'min-h-[44px] px-6 rounded-xl text-[14.5px] font-semibold inline-flex items-center gap-2 transition-colors',
                    marcada
                      ? 'border border-red-200 bg-red-50 hover:bg-red-100 text-red-700'
                      : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
                  ].join(' ')}
                >
                  {marcada ? (
                    <>
                      <X className="w-4 h-4" />
                      <span>Desmarcar esta página</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Selecionar esta página</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
