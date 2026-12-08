import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Lightbulb,
  Loader2,
  NotebookPen,
  Printer,
  RotateCcw,
  Save,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  MANUAL_PADRAO,
  SECOES_MANUAL_USO,
  baixarManualPdf,
  carregarManualAtual,
  excluirManualSalvoLocal,
  exportarManualHtml,
  exportarManualTexto,
  exportarManualWord,
  gerarManualUsoPdfBytes,
  imprimirManualSemPopup,
  listarManuaisSalvos,
  montarManualTexto,
  salvarManualLocal,
  type ConfigManualPersonalizado,
  type ManualSalvoLocal,
} from '../services/manualUsoService';
import { renderizarPaginaEmCanvas } from '../services/catalogoPdfService';

interface ManualUsoModalProps {
  aberto: boolean;
  contatoPadrao?: string;
  onFechar: () => void;
  onNotificar?: (mensagem: string) => void;
  onSalvarNosCatalogos?: (
    bytes: Uint8Array,
    nome: string,
    totalPaginas: number,
  ) => Promise<void>;
}

type ModoVisualizacao = 'leitura' | 'pdf' | 'personalizar';

function formatarDataHora(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ManualUsoModal({
  aberto,
  contatoPadrao = '',
  onFechar,
  onNotificar,
  onSalvarNosCatalogos,
}: ManualUsoModalProps) {
  const [modo, setModo] = useState<ModoVisualizacao>('leitura');
  const [busca, setBusca] = useState('');
  const [secaoAtiva, setSecaoAtiva] = useState<string>(SECOES_MANUAL_USO[0].id);
  const [config, setConfig] = useState<ConfigManualPersonalizado>(() => carregarManualAtual());
  const [idAtualSalvo, setIdAtualSalvo] = useState<string | undefined>(undefined);
  const [manuaisSalvos, setManuaisSalvos] = useState<ManualSalvoLocal[]>(() =>
    listarManuaisSalvos(),
  );
  const [menuExportarAberto, setMenuExportarAberto] = useState(false);
  const [confirmandoExcluirId, setConfirmandoExcluirId] = useState<string | null>(null);
  const [baixandoPdf, setBaixandoPdf] = useState(false);
  const [salvandoNosCatalogos, setSalvandoNosCatalogos] = useState(false);
  const [avisoLocal, setAvisoLocal] = useState<string | null>(null);

  // Pré-visualização real das páginas do PDF do manual
  const [paginasPdfUrl, setPaginasPdfUrl] = useState<string[]>([]);
  const [carregandoPdfPreview, setCarregandoPdfPreview] = useState(false);
  const [erroPdfPreview, setErroPdfPreview] = useState<string | null>(null);

  const menuExportarRef = useRef<HTMLDivElement | null>(null);
  const conteudoRef = useRef<HTMLElement | null>(null);

  const mostrarFeedback = (msg: string) => {
    setAvisoLocal(msg);
    onNotificar?.(msg);
  };

  useEffect(() => {
    if (!avisoLocal) return;
    const t = setTimeout(() => setAvisoLocal(null), 3200);
    return () => clearTimeout(t);
  }, [avisoLocal]);

  useEffect(() => {
    if (!aberto) return;
    const atual = carregarManualAtual();
    if (!atual.contato && contatoPadrao.trim()) {
      atual.contato = contatoPadrao.trim();
    }
    setConfig(atual);
    setManuaisSalvos(listarManuaisSalvos());
    setMenuExportarAberto(false);
    setConfirmandoExcluirId(null);
  }, [aberto, contatoPadrao]);

  useEffect(() => {
    if (!aberto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuExportarAberto) {
          setMenuExportarAberto(false);
        } else {
          onFechar();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aberto, menuExportarAberto, onFechar]);

  useEffect(() => {
    if (!menuExportarAberto) return;
    const onClickFora = (e: MouseEvent) => {
      if (menuExportarRef.current && !menuExportarRef.current.contains(e.target as Node)) {
        setMenuExportarAberto(false);
      }
    };
    document.addEventListener('mousedown', onClickFora);
    return () => document.removeEventListener('mousedown', onClickFora);
  }, [menuExportarAberto]);

  // Renderiza as páginas reais do PDF quando o usuário abre a aba "Visualizar PDF"
  useEffect(() => {
    if (!aberto || modo !== 'pdf') return;
    let cancelado = false;
    setCarregandoPdfPreview(true);
    setErroPdfPreview(null);

    const gerarPreview = async () => {
      try {
        const { bytes, totalPaginas } = await gerarManualUsoPdfBytes(config);
        const urls: string[] = [];
        for (let p = 1; p <= totalPaginas; p++) {
          if (cancelado) return;
          const canvas = await renderizarPaginaEmCanvas(bytes, p, 920);
          urls.push(canvas.toDataURL('image/png'));
        }
        if (!cancelado) {
          setPaginasPdfUrl(urls);
        }
      } catch (err) {
        if (!cancelado) {
          setErroPdfPreview(
            err instanceof Error
              ? err.message
              : 'Não foi possível montar a pré-visualização do PDF agora.',
          );
        }
      } finally {
        if (!cancelado) setCarregandoPdfPreview(false);
      }
    };

    void gerarPreview();
    return () => {
      cancelado = true;
    };
  }, [aberto, modo, config]);

  const secoesFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return SECOES_MANUAL_USO;
    return SECOES_MANUAL_USO.filter((s) => {
      const alvo = [s.numero, s.titulo, s.resumo, s.dica ?? '', ...s.passos]
        .join(' ')
        .toLowerCase();
      return alvo.includes(q);
    });
  }, [busca]);

  if (!aberto) return null;

  const irParaSecao = (id: string) => {
    setModo('leitura');
    setSecaoAtiva(id);
    setTimeout(() => {
      const el = document.getElementById(`manual-sec-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleSalvarManual = () => {
    const salvo = salvarManualLocal(config, idAtualSalvo);
    setIdAtualSalvo(salvo.id);
    setManuaisSalvos(listarManuaisSalvos());
    mostrarFeedback('Manual salvo neste computador.');
  };

  const handleSalvarNovaCopia = () => {
    const salvo = salvarManualLocal(config);
    setIdAtualSalvo(salvo.id);
    setManuaisSalvos(listarManuaisSalvos());
    mostrarFeedback('Nova cópia do manual salva.');
  };

  const handleBaixarPdf = async (cfg: ConfigManualPersonalizado = config) => {
    if (baixandoPdf) return;
    setBaixandoPdf(true);
    setMenuExportarAberto(false);
    try {
      const total = await baixarManualPdf(cfg);
      mostrarFeedback(`Manual em PDF baixado (${total} ${total === 1 ? 'página' : 'páginas'}).`);
    } catch {
      mostrarFeedback('Não foi possível baixar o PDF do manual agora.');
    } finally {
      setBaixandoPdf(false);
    }
  };

  const handleSalvarNosCatalogos = async () => {
    if (!onSalvarNosCatalogos || salvandoNosCatalogos) return;
    setSalvandoNosCatalogos(true);
    setMenuExportarAberto(false);
    try {
      const { bytes, totalPaginas } = await gerarManualUsoPdfBytes(config);
      await onSalvarNosCatalogos(
        bytes,
        config.titulo.trim() || MANUAL_PADRAO.titulo,
        totalPaginas,
      );
      mostrarFeedback('Manual salvo também em "Meus catálogos".');
    } catch {
      mostrarFeedback('Não foi possível salvar em "Meus catálogos" agora.');
    } finally {
      setSalvandoNosCatalogos(false);
    }
  };

  const handleCopiarTexto = async () => {
    setMenuExportarAberto(false);
    const txt = montarManualTexto(config);
    try {
      await navigator.clipboard.writeText(txt);
      mostrarFeedback('Texto completo do manual copiado.');
    } catch {
      mostrarFeedback('Não foi possível copiar automaticamente. Use Exportar Texto (.txt).');
    }
  };

  const handleAbrirSalvo = (item: ManualSalvoLocal) => {
    setConfig({
      titulo: item.titulo,
      empresa: item.empresa,
      contato: item.contato,
      anotacoes: item.anotacoes,
    });
    setIdAtualSalvo(item.id);
    mostrarFeedback(`Manual "${item.titulo}" aberto.`);
  };

  const handleExcluirSalvo = (id: string) => {
    const restantes = excluirManualSalvoLocal(id);
    setManuaisSalvos(restantes);
    if (idAtualSalvo === id) setIdAtualSalvo(undefined);
    setConfirmandoExcluirId(null);
    mostrarFeedback('Cópia salva excluída.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F6F7F9] flex flex-col">
      {/* Barra superior com Visualizar, Salvar, Baixar e Exportar */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onFechar}
            className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-[16px] font-bold text-slate-900 truncate flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span className="truncate">Manual de uso</span>
            </h2>
            <p className="text-[11.5px] text-slate-500 truncate hidden sm:block">
              Visualize, salve, baixe em PDF ou exporte para enviar à equipe
            </p>
          </div>
        </div>

        {/* Seletor de visualização */}
        <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={() => setModo('leitura')}
            className={`px-2.5 sm:px-3 py-1.5 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              modo === 'leitura'
                ? 'bg-[#0F2544] text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Ler</span>
          </button>
          <button
            type="button"
            onClick={() => setModo('pdf')}
            className={`px-2.5 sm:px-3 py-1.5 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              modo === 'pdf'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Visualizar PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setModo('personalizar')}
            className={`px-2.5 sm:px-3 py-1.5 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              modo === 'personalizar'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>
              Salvos{manuaisSalvos.length > 0 ? ` (${manuaisSalvos.length})` : ''}
            </span>
          </button>
        </div>

        {/* Ações principais: Salvar, Baixar PDF, Exportar */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSalvarManual}
            className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4 text-[#1D4ED8]" />
            <span>Salvar</span>
          </button>

          <button
            type="button"
            disabled={baixandoPdf}
            onClick={() => void handleBaixarPdf()}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {baixandoPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Baixar PDF</span>
          </button>

          <div ref={menuExportarRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuExportarAberto((v) => !v)}
              className="min-h-[38px] px-3 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>Exportar</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {menuExportarAberto && (
              <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white shadow-xl py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => void handleBaixarPdf()}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    <strong className="block font-semibold">PDF (.pdf)</strong>
                    <span className="text-[11px] text-slate-500">Pronto para imprimir ou enviar</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuExportarAberto(false);
                    exportarManualWord(config);
                    mostrarFeedback('Manual exportado para Word (.doc).');
                  }}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>
                    <strong className="block font-semibold">Word (.doc)</strong>
                    <span className="text-[11px] text-slate-500">Editável no Word ou LibreOffice</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuExportarAberto(false);
                    exportarManualHtml(config);
                    mostrarFeedback('Manual exportado como página (.html).');
                  }}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    <strong className="block font-semibold">Página offline (.html)</strong>
                    <span className="text-[11px] text-slate-500">Abre em qualquer navegador</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuExportarAberto(false);
                    exportarManualTexto(config);
                    mostrarFeedback('Manual exportado em texto (.txt).');
                  }}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    <strong className="block font-semibold">Texto simples (.txt)</strong>
                    <span className="text-[11px] text-slate-500">Leve para mensagens</span>
                  </span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                {onSalvarNosCatalogos && (
                  <button
                    type="button"
                    disabled={salvandoNosCatalogos}
                    onClick={() => void handleSalvarNosCatalogos()}
                    className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:opacity-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    {salvandoNosCatalogos ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8] shrink-0" />
                    ) : (
                      <FolderPlus className="w-4 h-4 text-[#15803D] shrink-0" />
                    )}
                    <span className="font-medium">Guardar em Meus catálogos</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuExportarAberto(false);
                    imprimirManualSemPopup(config);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-slate-600 shrink-0" />
                  <span className="font-medium">Imprimir manual</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopiarTexto()}
                  className="w-full px-3.5 py-2 text-left text-[13px] text-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] flex items-center gap-2.5 cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-slate-600 shrink-0" />
                  <span className="font-medium">Copiar texto</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar manual"
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer hidden sm:inline-flex"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {avisoLocal && (
        <div className="bg-[#F0FDF4] border-b border-green-200 px-4 py-2 text-[13px] font-semibold text-[#15803D] flex items-center justify-center gap-2 shrink-0">
          <Check className="w-4 h-4 shrink-0" />
          <span>{avisoLocal}</span>
        </div>
      )}

      {/* Corpo: índice lateral + conteúdo */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Índice lateral (desktop) */}
        <aside className="w-64 bg-white border-r border-slate-200 overflow-y-auto p-3.5 space-y-3 shrink-0 hidden md:flex flex-col clean-scroll">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                if (modo !== 'leitura') setModo('leitura');
              }}
              placeholder="Buscar no manual..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <nav aria-label="Capítulos do manual" className="space-y-1 flex-1">
            {SECOES_MANUAL_USO.map((sec) => {
              const ativa = modo === 'leitura' && secaoAtiva === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => irParaSecao(sec.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-[12.5px] flex items-start gap-2 transition-colors cursor-pointer ${
                    ativa
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-mono text-[11px] font-bold text-[#1D4ED8] mt-0.5 shrink-0 tabular-nums">
                    {sec.numero}
                  </span>
                  <span className="leading-snug">{sec.titulo}</span>
                </button>
              );
            })}

            <div className="pt-2 mt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModo('personalizar')}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-[12.5px] flex items-center gap-2 transition-colors cursor-pointer ${
                  modo === 'personalizar'
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                <span>Anotações e salvos ({manuaisSalvos.length})</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* Área principal */}
        <main
          ref={conteudoRef}
          className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 pb-28 clean-scroll"
        >
          {/* MODO 1: LEITURA INTERATIVA */}
          {modo === 'leitura' && (
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Busca em telas pequenas */}
              <div className="md:hidden relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar no manual..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-[14px] text-slate-900"
                />
              </div>

              {/* Capa/cabeçalho do manual */}
              <div className="rounded-2xl bg-[#0F2544] text-white p-6 sm:p-7 border-b-4 border-[#1D4ED8] space-y-2">
                <p className="text-[11.5px] font-bold uppercase tracking-wider text-blue-200">
                  Guia prático passo a passo
                </p>
                <h1 className="text-2xl sm:text-[26px] font-bold leading-tight">
                  {config.titulo.trim() || MANUAL_PADRAO.titulo}
                </h1>
                <p className="text-[14px] text-slate-200 leading-relaxed">
                  {config.empresa.trim()
                    ? `${config.empresa.trim()} · `
                    : ''}
                  Tudo o que você precisa para montar, organizar, editar, visualizar, baixar e unificar seus catálogos em PDF.
                </p>
                {config.contato.trim() && (
                  <p className="text-[12.5px] text-blue-100 pt-1">
                    Contato: {config.contato.trim()}
                  </p>
                )}
              </div>

              {/* Lista de seções */}
              {secoesFiltradas.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                  <p className="text-[15.5px] font-semibold text-slate-900">
                    Nenhum trecho encontrado para &ldquo;{busca}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setBusca('')}
                    className="text-[13.5px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                  >
                    Limpar busca
                  </button>
                </div>
              ) : (
                secoesFiltradas.map((sec) => (
                  <article
                    key={sec.id}
                    id={`manual-sec-${sec.id}`}
                    className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3.5 scroll-mt-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="px-2.5 py-1 rounded-md bg-[#1D4ED8] text-white text-[12px] font-bold font-mono tabular-nums shrink-0 mt-0.5">
                        {sec.numero}
                      </span>
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-[18px] font-bold text-slate-900 leading-snug">
                          {sec.titulo}
                        </h3>
                        <p className="text-[14px] text-slate-600 leading-relaxed">
                          {sec.resumo}
                        </p>
                      </div>
                    </div>

                    <ul className="space-y-2 pt-2 border-t border-slate-100">
                      {sec.passos.map((passo, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 text-[14.5px] text-slate-800 leading-relaxed"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] shrink-0 mt-2.5" />
                          <span>{passo}</span>
                        </li>
                      ))}
                    </ul>

                    {sec.dica && (
                      <div className="rounded-xl border border-green-200 bg-[#F0FDF4] px-4 py-3 flex items-start gap-2.5 text-[13.5px] text-[#15803D]">
                        <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                        <p>
                          <strong>Dica:</strong> {sec.dica}
                        </p>
                      </div>
                    )}
                  </article>
                ))
              )}

              {config.anotacoes.trim() && (
                <article className="bg-white border border-green-200 rounded-2xl p-5 sm:p-6 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[17px] font-bold text-slate-900 flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#15803D] text-white text-[12px] font-bold font-mono">
                        {String(SECOES_MANUAL_USO.length + 1).padStart(2, '0')}
                      </span>
                      <span>Anotações salvas</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setModo('personalizar')}
                      className="text-[12.5px] font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Editar
                    </button>
                  </div>
                  <p className="text-[14.5px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {config.anotacoes}
                  </p>
                </article>
              )}
            </div>
          )}

          {/* MODO 2: PRÉ-VISUALIZAÇÃO REAL DO PDF */}
          {modo === 'pdf' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold text-slate-800 tabular-nums">
                  {carregandoPdfPreview
                    ? 'Montando visualização do PDF...'
                    : `Pré-visualização exata do PDF (${paginasPdfUrl.length} ${paginasPdfUrl.length === 1 ? 'página' : 'páginas'})`}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => imprimirManualSemPopup(config)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Imprimir</span>
                  </button>
                  <button
                    type="button"
                    disabled={baixandoPdf}
                    onClick={() => void handleBaixarPdf()}
                    className="px-3 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar este PDF</span>
                  </button>
                </div>
              </div>

              {carregandoPdfPreview && (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-600">
                  <Loader2 className="w-7 h-7 animate-spin text-[#1D4ED8]" />
                  <span className="text-[14px] font-medium">
                    Preparando páginas do manual em PDF...
                  </span>
                </div>
              )}

              {erroPdfPreview && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-[14px] text-red-800">
                  {erroPdfPreview}
                </div>
              )}

              {!carregandoPdfPreview &&
                paginasPdfUrl.map((url, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <p className="text-[12px] font-semibold text-slate-500 text-center tabular-nums">
                      Página {idx + 1} de {paginasPdfUrl.length}
                    </p>
                    <div className="bg-white border border-slate-300 shadow-sm rounded-lg overflow-hidden">
                      <img
                        src={url}
                        alt={`Página ${idx + 1} do manual em PDF`}
                        className="w-full h-auto block"
                      />
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* MODO 3: PERSONALIZAR, ANOTAÇÕES E CÓPIAS SALVAS */}
          {modo === 'personalizar' && (
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[18px] font-bold text-slate-900">
                      Personalizar e salvar manual
                    </h2>
                    <p className="text-[13.5px] text-slate-600">
                      Inclua o nome da sua empresa, contato ou lembretes internos. Tudo entra automaticamente ao salvar, baixar em PDF ou exportar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setConfig({ ...MANUAL_PADRAO });
                      setIdAtualSalvo(undefined);
                      mostrarFeedback('Texto restaurado para o padrão.');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Padrão</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="manual-titulo"
                      className="block text-[13px] font-semibold text-slate-800"
                    >
                      Título do manual
                    </label>
                    <input
                      id="manual-titulo"
                      type="text"
                      value={config.titulo}
                      onChange={(e) => setConfig((p) => ({ ...p, titulo: e.target.value }))}
                      placeholder={MANUAL_PADRAO.titulo}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="manual-empresa"
                      className="block text-[13px] font-semibold text-slate-800"
                    >
                      Nome da empresa (opcional)
                    </label>
                    <input
                      id="manual-empresa"
                      type="text"
                      value={config.empresa}
                      onChange={(e) => setConfig((p) => ({ ...p, empresa: e.target.value }))}
                      placeholder="Ex.: Esquadrias & Alumínios Ltda"
                      className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="manual-contato"
                    className="block text-[13px] font-semibold text-slate-800"
                  >
                    Linha de contato no rodapé (opcional)
                  </label>
                  <input
                    id="manual-contato"
                    type="text"
                    value={config.contato}
                    onChange={(e) => setConfig((p) => ({ ...p, contato: e.target.value }))}
                    placeholder="Ex.: (11) 99999-0000 · contato@empresa.com.br"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="manual-anotacoes"
                    className="block text-[13px] font-semibold text-slate-800"
                  >
                    Anotações e regras da sua equipe (opcional)
                  </label>
                  <textarea
                    id="manual-anotacoes"
                    rows={4}
                    value={config.anotacoes}
                    onChange={(e) => setConfig((p) => ({ ...p, anotacoes: e.target.value }))}
                    placeholder="Ex.: Usar sempre selo azul #1D4ED8, conferir rodapé antes de enviar para a gráfica..."
                    className="w-full p-3 rounded-lg border border-slate-300 text-[14px] text-slate-900 resize-y"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSalvarManual}
                    className="min-h-[42px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{idAtualSalvo ? 'Atualizar manual salvo' : 'Salvar manual'}</span>
                  </button>

                  {idAtualSalvo && (
                    <button
                      type="button"
                      onClick={handleSalvarNovaCopia}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold cursor-pointer"
                    >
                      Salvar como nova cópia
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setModo('pdf')}
                    className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Visualizar PDF</span>
                  </button>
                </div>
              </div>

              {/* Lista de manuais salvos neste computador */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
                <h3 className="text-[16px] font-bold text-slate-900">
                  Manuais salvos neste computador ({manuaisSalvos.length})
                </h3>

                {manuaisSalvos.length === 0 ? (
                  <p className="text-[13.5px] text-slate-500">
                    Nenhum manual salvo ainda. Clique em <strong>Salvar manual</strong> acima para guardar uma cópia aqui.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {manuaisSalvos.map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-semibold text-slate-900 truncate">
                            {item.titulo}
                          </p>
                          <p className="text-[12px] text-slate-500 truncate tabular-nums">
                            {item.empresa ? `${item.empresa} · ` : ''}
                            Salvo em {formatarDataHora(item.salvoEm)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              handleAbrirSalvo(item);
                              setModo('leitura');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[12px] font-semibold text-slate-800 cursor-pointer"
                          >
                            Visualizar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleBaixarPdf(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          {confirmandoExcluirId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleExcluirSalvo(item.id)}
                                className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11.5px] font-bold cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmandoExcluirId(null)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-[11.5px] text-slate-700 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmandoExcluirId(item.id)}
                              aria-label={`Excluir ${item.titulo}`}
                              className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
