import { useState } from 'react';
import {
  X,
  Globe,
  Loader2,
  Download,
  Printer,
  FileImage,
  FileText,
  RotateCw,
  Trash2,
  Copy,
  FileStack,
  Scissors,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { ExportOptions, StudioPage } from '../types/studio';
import { PageThumbnailPreview } from './PageThumbnailPreview';
import { ptToMm } from '../lib/layoutUtils';

/* ---------------- URL PDF FETCH MODAL ---------------- */
export function UrlImportModal({
  open,
  onClose,
  onImportUrl,
}: {
  open: boolean;
  onClose: () => void;
  onImportUrl: (url: string, mode: 'replace' | 'merge') => Promise<void>;
}) {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setError(null);
    setLoading(true);
    try {
      await onImportUrl(url.trim(), mode);
      setUrl('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao baixar o PDF.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Baixar PDF da internet" onClose={onClose} maxWidth="max-w-lg">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-[13px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
          Cole o endereço direto (link público <span className="font-mono text-[12px]">https://</span>) de um arquivo PDF para baixar, visualizar e editar com extração automática de textos.
        </p>

        <label className="block space-y-1.5">
          <span className="text-[12px] font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
            Endereço do arquivo PDF
          </span>
          <div className="relative">
            <Globe className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://exemplo.com.br/documento.pdf"
              className="w-full h-10 pl-9 pr-3 text-[13px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
            />
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('replace')}
            className={`p-2.5 rounded-md border text-left text-[12px] transition-colors ${
              mode === 'replace'
                ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 text-[#1D4ED8] dark:text-[#93C5FD]'
                : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            <div className="font-semibold">Abrir como novo projeto</div>
            <div className="text-[11px] opacity-80 mt-0.5">Substitui a área atual</div>
          </button>
          <button
            type="button"
            onClick={() => setMode('merge')}
            className={`p-2.5 rounded-md border text-left text-[12px] transition-colors ${
              mode === 'merge'
                ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 text-[#1D4ED8] dark:text-[#93C5FD]'
                : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1]'
            }`}
          >
            <div className="font-semibold">Juntar ao projeto atual</div>
            <div className="text-[11px] opacity-80 mt-0.5">Adiciona páginas ao final</div>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#991B1B] text-[12px] text-[#991B1B] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() =>
              setUrl('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf')
            }
            className="text-[11.5px] text-[#1D4ED8] hover:underline"
          >
            Testar com PDF de exemplo
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[12.5px] font-medium rounded-md text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E2530]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !url.trim()}
              className="px-4 py-2 text-[12.5px] font-semibold rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white disabled:opacity-50 flex items-center gap-2"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {loading ? 'Baixando...' : 'Baixar e abrir'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

/* ---------------- EXPORT & PRINT MODAL ---------------- */
export function ExportModal({
  open,
  initialFormat,
  projectName,
  pages,
  activePageId,
  onClose,
  onRunExport,
}: {
  open: boolean;
  initialFormat: ExportOptions['format'];
  projectName: string;
  pages: StudioPage[];
  activePageId: string;
  onClose: () => void;
  onRunExport: (opts: ExportOptions) => Promise<void>;
}) {
  const [format, setFormat] = useState<ExportOptions['format']>(initialFormat);
  const [scope, setScope] = useState<ExportOptions['scope']>('all');
  const [rangeText, setRangeText] = useState(`1-${pages.length}`);
  const [separateFiles, setSeparateFiles] = useState(false);
  const [dpi, setDpi] = useState<150 | 200 | 300>(300);
  const [jpgQuality, setJpgQuality] = useState(0.92);
  const [includeBleedMarks, setIncludeBleedMarks] = useState(false);
  const [filename, setFilename] = useState(projectName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const activePage = pages.find((p) => p.id === activePageId) || pages[0];
  const isPdf = format === 'pdf-vector' || format === 'pdf-print';

  const handleExport = async () => {
    setError(null);
    setBusy(true);
    try {
      await onRunExport({
        format,
        scope,
        rangeText,
        selectedPageIds: [activePageId],
        separateFiles,
        dpi,
        jpgQuality,
        includeBleedMarks: format === 'pdf-vector' ? false : includeBleedMarks,
        filename: filename.trim() || projectName,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar documento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Exportar documento" onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2.5">
          {[
            {
              id: 'pdf-print' as const,
              title: 'PDF Alta Qualidade',
              desc: 'Fidelidade exata de fontes, sombras e impressão gráfica',
              icon: Printer,
            },
            {
              id: 'pdf-vector' as const,
              title: 'PDF Vetorial Editável',
              desc: 'Preserva PDF original e mantém textos selecionáveis',
              icon: FileText,
            },
            {
              id: 'png' as const,
              title: 'Imagem PNG',
              desc: 'Sem perda de compressão, ideal para web e artes',
              icon: FileImage,
            },
            {
              id: 'jpg' as const,
              title: 'Imagem JPG',
              desc: 'Arquivo leve para envio rápido e redes sociais',
              icon: FileImage,
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = format === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15'
                    : 'border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#94A3B8]'
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A] dark:text-white">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#1D4ED8]' : 'text-[#64748B]'}`} />
                  {opt.title}
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
              Nome do arquivo
            </span>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="w-full h-9 px-3 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
              Páginas a exportar
            </span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as ExportOptions['scope'])}
              className="w-full h-9 px-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
            >
              <option value="all">Todas as páginas ({pages.length})</option>
              <option value="current">Apenas página atual</option>
              {pages.length > 1 && <option value="range">Intervalo personalizado</option>}
            </select>
          </label>
        </div>

        {scope === 'range' && (
          <label className="block space-y-1">
            <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
              Intervalo (ex: 1-2, 4)
            </span>
            <input
              type="text"
              value={rangeText}
              onChange={(e) => setRangeText(e.target.value)}
              className="w-full h-9 px-3 text-[12.5px] font-mono tabular-nums rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
            />
          </label>
        )}

        {format !== 'pdf-vector' && (
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                Resolução de saída
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-md">
                {([150, 200, 300] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDpi(val)}
                    className={`py-1 text-[11.5px] font-mono tabular-nums rounded font-medium ${
                      dpi === val
                        ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {val} DPI
                  </button>
                ))}
              </div>
            </div>

            {format === 'jpg' && (
              <label className="space-y-1">
                <span className="text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1] flex justify-between">
                  <span>Qualidade JPG</span>
                  <span className="font-mono tabular-nums">{Math.round(jpgQuality * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={1}
                  step={0.02}
                  value={jpgQuality}
                  onChange={(e) => setJpgQuality(Number(e.target.value))}
                  className="w-full accent-[#1D4ED8] mt-2"
                />
              </label>
            )}
          </div>
        )}

        <div className="space-y-2 text-[12.5px] text-[#334155] dark:text-[#CBD5E1]">
          {isPdf && pages.length > 1 && scope !== 'current' && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={separateFiles}
                onChange={(e) => setSeparateFiles(e.target.checked)}
                className="rounded accent-[#1D4ED8]"
              />
              Exportar cada página em um arquivo PDF separado
            </label>
          )}
          {format !== 'pdf-vector' && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBleedMarks}
                onChange={(e) => setIncludeBleedMarks(e.target.checked)}
                className="rounded accent-[#1D4ED8]"
              />
              Incluir marcas de corte e margem para gráfica (3 mm)
            </label>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[12px] text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-[#ECEEF2] dark:border-[#242B36]">
          <span className="text-[11.5px] font-mono tabular-nums text-[#64748B]">
            {activePage ? `${ptToMm(activePage.width)}×${ptToMm(activePage.height)} mm` : ''}
            {format !== 'pdf-vector' ? ` · ${dpi} DPI` : ' · Vetorial'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[12.5px] font-medium rounded-md text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E2530]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="px-5 py-2 text-[13px] font-semibold rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white disabled:opacity-50 flex items-center gap-2"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {busy ? 'Gerando arquivo...' : 'Baixar agora'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------- FULL PAGE ORGANIZER (MERGE / SPLIT / REORDER) ---------------- */
export function PageOrganizerModal({
  open,
  pages,
  activePageId,
  onClose,
  onSelectPage,
  onAddPage,
  onMergePdf,
  onReorderPages,
  onRotatePages,
  onDuplicatePage,
  onDeletePages,
  onExportSelectedPdf,
}: {
  open: boolean;
  pages: StudioPage[];
  activePageId: string;
  onClose: () => void;
  onSelectPage: (id: string) => void;
  onAddPage: () => void;
  onMergePdf: () => void;
  onReorderPages: (from: number, to: number) => void;
  onRotatePages: (ids: string[]) => void;
  onDuplicatePage: (id: string) => void;
  onDeletePages: (ids: string[]) => void;
  onExportSelectedPdf: (ids: string[], separate: boolean) => Promise<void>;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const togglePick = (id: string) => {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const validPicked = picked.filter((id) => pages.some((p) => p.id === id));

  return (
    <ModalShell
      title={`Organizador de páginas (${pages.length})`}
      onClose={onClose}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-4">
        {/* Batch toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEEF2] dark:border-[#242B36]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onAddPage}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center gap-1.5 text-[#1E293B] dark:text-[#E2E8F0]"
            >
              <Plus className="w-3.5 h-3.5" /> Nova página
            </button>
            <button
              type="button"
              onClick={onMergePdf}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center gap-1.5 text-[#1E293B] dark:text-[#E2E8F0]"
            >
              <FileStack className="w-3.5 h-3.5" /> Juntar outro PDF
            </button>
            <button
              type="button"
              onClick={() =>
                setPicked(validPicked.length === pages.length ? [] : pages.map((p) => p.id))
              }
              className="px-2.5 py-1.5 text-[12px] font-medium text-[#1D4ED8] hover:underline"
            >
              {validPicked.length === pages.length ? 'Limpar seleção' : 'Selecionar todas'}
            </button>
          </div>

          {validPicked.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11.5px] font-mono tabular-nums text-[#64748B] mr-1">
                {validPicked.length} sel.
              </span>
              <button
                type="button"
                onClick={() => onRotatePages(validPicked)}
                className="px-2.5 py-1.5 text-[12px] font-medium rounded-md bg-[#F1F5F9] dark:bg-[#1E2530] hover:bg-[#E2E8F0] text-[#1E293B] dark:text-white flex items-center gap-1"
              >
                <RotateCw className="w-3.5 h-3.5" /> Girar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onExportSelectedPdf(validPicked, false);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-2.5 py-1.5 text-[12px] font-semibold rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white flex items-center gap-1 disabled:opacity-50"
              >
                <Scissors className="w-3.5 h-3.5" /> Extrair em 1 PDF
              </button>
              {validPicked.length > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onExportSelectedPdf(validPicked, true);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2.5 py-1.5 text-[12px] font-medium rounded-md border border-[#1D4ED8] text-[#1D4ED8] hover:bg-[#EFF6FF] flex items-center gap-1 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" /> Separar PDFs
                </button>
              )}
              {validPicked.length < pages.length && (
                <button
                  type="button"
                  onClick={() => {
                    onDeletePages(validPicked);
                    setPicked([]);
                  }}
                  className="px-2.5 py-1.5 text-[12px] font-medium rounded-md text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Excluir
                </button>
              )}
            </div>
          )}
        </div>

        {/* Grid of pages */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 max-h-[60vh] overflow-y-auto studio-scroll py-1">
          {pages.map((page, idx) => {
            const isPicked = validPicked.includes(page.id);
            const isActive = page.id === activePageId;
            return (
              <div
                key={page.id}
                className={`rounded-lg border p-2.5 flex flex-col gap-2 transition-colors ${
                  isPicked
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15'
                    : isActive
                      ? 'border-[#94A3B8] bg-[#F8FAFC] dark:bg-[#1A202B]'
                      : 'border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#141922]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => togglePick(page.id)}
                    aria-label={`Selecionar página ${idx + 1}`}
                    className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                      isPicked
                        ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                        : 'border-[#CBD5E1] dark:border-[#475569] bg-white dark:bg-[#0E1117]'
                    }`}
                  >
                    {isPicked && <Check className="w-3 h-3" />}
                  </button>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                    Pág. {idx + 1}
                  </span>
                </div>

                <div
                  onClick={() => {
                    onSelectPage(page.id);
                    onClose();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onSelectPage(page.id);
                      onClose();
                    }
                  }}
                  title="Clique para abrir esta página no editor"
                  className="h-40 rounded bg-[#E5E8ED] dark:bg-[#0D1117] flex items-center justify-center overflow-hidden p-2 cursor-pointer"
                >
                  <PageThumbnailPreview page={page} maxWidth={128} maxHeight={144} />
                </div>

                <div className="text-[11px] font-medium text-[#1E293B] dark:text-[#E2E8F0] truncate">
                  {page.name}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#ECEEF2] dark:border-[#242B36]">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      title="Mover para trás"
                      onClick={() => onReorderPages(idx, idx - 1)}
                      className="p-1 rounded text-[#64748B] hover:text-[#0F172A] disabled:opacity-30"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      title="Mover para frente"
                      onClick={() => onReorderPages(idx, idx + 1)}
                      className="p-1 rounded text-[#64748B] hover:text-[#0F172A] disabled:opacity-30"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Girar 90°"
                      onClick={() => onRotatePages([page.id])}
                      className="p-1 rounded text-[#64748B] hover:text-[#0F172A]"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Duplicar"
                      onClick={() => onDuplicatePage(page.id)}
                      className="p-1 rounded text-[#64748B] hover:text-[#0F172A]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {pages.length > 1 && (
                      <button
                        type="button"
                        title="Excluir página"
                        onClick={() => onDeletePages([page.id])}
                        className="p-1 rounded text-[#64748B] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}

/* ---------------- SHORTCUTS MODAL ---------------- */
export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  const rows = [
    ['Ctrl + Z', 'Desfazer última alteração'],
    ['Ctrl + Y / Ctrl + Shift + Z', 'Refazer alteração'],
    ['Ctrl + S', 'Salvar projeto no navegador'],
    ['Ctrl + O', 'Abrir arquivo PDF do computador'],
    ['Ctrl + D', 'Duplicar elemento selecionado'],
    ['Ctrl + A', 'Selecionar todos os elementos da página'],
    ['Delete / Backspace', 'Excluir elemento selecionado'],
    ['Setas (↑ ↓ ← →)', 'Mover 1 pt (com Shift move 10 pt)'],
    ['Shift + Clique', 'Selecionar vários elementos'],
    ['Duplo clique no texto', 'Editar conteúdo diretamente na folha'],
    ['Alt + Arrastar', 'Desativar imã de alinhamento temporariamente'],
    ['Ctrl + Scroll', 'Aumentar ou diminuir zoom'],
  ];

  return (
    <ModalShell title="Atalhos de teclado" onClose={onClose} maxWidth="max-w-md">
      <div className="divide-y divide-[#ECEEF2] dark:divide-[#242B36]">
        {rows.map(([key, desc]) => (
          <div key={key} className="py-2 flex items-center justify-between gap-4 text-[12.5px]">
            <span className="text-[#334155] dark:text-[#CBD5E1]">{desc}</span>
            <span className="font-mono text-[11px] text-[#0F172A] dark:text-white bg-[#F1F5F9] dark:bg-[#1E2530] px-2 py-0.5 rounded whitespace-nowrap shrink-0">
              {key}
            </span>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

/* ---------------- MODAL SHELL ---------------- */
function ModalShell({
  title,
  onClose,
  maxWidth = 'max-w-lg',
  children,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4 z-50"
    >
      <div
        className={`w-full ${maxWidth} bg-white dark:bg-[#141922] border border-[#E2E5EB] dark:border-[#2A3240] rounded-xl shadow-2xl overflow-hidden`}
      >
        <div className="h-12 px-5 border-b border-[#ECEEF2] dark:border-[#242B36] flex items-center justify-between">
          <h2 className="text-[14.5px] font-semibold text-[#0F172A] dark:text-white font-[var(--font-display)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
