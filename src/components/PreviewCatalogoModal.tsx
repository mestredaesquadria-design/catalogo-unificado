import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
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

  const paginasSumario = useMemo(() => {
    if (!modelo) return 1;
    return calcularQuantidadePaginasSumario(idsSelecionados.length, modelo, formato);
  }, [modelo, idsSelecionados.length, formato]);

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
        subtitulo: `${idsSelecionados.length} ${idsSelecionados.length === 1 ? 'item' : 'itens'}`,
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

    idsSelecionados.forEach((id, idx) => {
      const numeroFinal = (modelo ? 1 : 0) + paginasSumario + idx + 1;
      const res = resMap.get(id);
      if (res) {
        lista.push({
          chave: id,
          tipo: 'reservada',
          numeroFinal,
          titulo: res.titulo || 'Página reservada',
          subtitulo: 'Reservada (futura)',
          pageId: id,
          observacaoReservada: res.observacao,
        });
        return;
      }
      const found = pagMap.get(id);
      if (!found) return;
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
      });
    });

    return lista;
  }, [modelo, paginasSumario, idsSelecionados, paginasReservadas, catalogos, identificacoes]);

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
        {/* Lista lateral de miniaturas */}
        <aside className="w-44 sm:w-56 bg-white border-r border-[#E2E6EC] overflow-y-auto p-2.5 space-y-2 shrink-0 hidden md:block">
          {slides.map((s, idx) => {
            const ativo = idx === indiceAtual;
            const editada = s.pageId ? temEdicaoNaPagina(edicoesPorPagina[s.pageId]) : false;
            return (
              <div
                key={s.chave}
                className={`rounded-lg border p-1.5 transition-colors ${
                  ativo
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                    : 'border-[#E2E6EC] bg-white hover:border-[#CBD5E1]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIndiceAtual(idx)}
                  className="w-full text-left flex items-center gap-2 cursor-pointer"
                >
                  <div className="w-11 h-14 rounded border border-[#E2E6EC] bg-[#F8FAFC] overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-[#64748B]">
                    {s.miniaturaUrl ? (
                      <img
                        src={s.miniaturaUrl}
                        alt={s.titulo}
                        className="w-full h-full object-cover"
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
                  <div className="mt-1 flex justify-end">
                    {confirmandoExcluirId === s.pageId ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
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
                          onClick={() => setConfirmandoExcluirId(null)}
                          className="px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-[10px] text-[#334155] cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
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

      {/* Barra inferior do Assistente direto nesta página */}
      {slideAtual?.tipo === 'perfil' && slideAtual.pageId && (
        <div className="bg-white border-t border-[#E2E6EC] px-3 sm:px-5 py-2.5 shrink-0">
          <div className="max-w-5xl mx-auto space-y-1.5">
            {respostaIaRapida && (
              <div className="text-xs bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E3A8A] rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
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
              <div className="w-8 h-8 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={pedidoIa}
                onChange={(e) => setPedidoIa(e.target.value)}
                disabled={enviandoIa}
                placeholder={
                  areaSelecionada
                    ? 'Peça ao assistente para corrigir a ÁREA SELECIONADA (ex: mude para azul, apague, troque texto)...'
                    : 'Peça uma correção nesta página (ex: mude a cor do código e peso para azul, gere 3D, exclua esta página)...'
                }
                className="flex-1 px-3 py-2 rounded-lg border border-[#CBD5E1] text-xs sm:text-sm text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
              <button
                type="submit"
                disabled={enviandoIa || !pedidoIa.trim()}
                className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {enviandoIa ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Aplicar com IA
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
