import { useState } from 'react';
import {
  MousePointer2,
  Type,
  Shapes,
  ImagePlus,
  Palette,
  LayoutTemplate,
  Sparkles,
  Layers,
  FolderOpen,
  Square,
  Circle,
  Triangle,
  Star,
  ArrowRight,
  Minus,
  Globe,
  FileStack,
  Upload,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ChevronUp,
  ChevronDown,
  ScanText,
  AlignCenterHorizontal,
  Presentation,
  Wand2,
  Copy,
  Check,
  Loader2,
  PanelLeftClose,
  FileDown,
  FileUp,
  Save,
  FilePenLine,
  Plus,
} from 'lucide-react';
import type {
  AiPaletteSuggestion,
  OcrBlock,
  SavedProjectMeta,
  ShapeKind,
  StudioPage,
  TemplateCategory,
  ToolPanelId,
} from '../types/studio';
import {
  BACKGROUND_GRADIENTS,
  CURATED_PALETTES,
  PAGE_PRESETS,
  QUICK_COLORS,
  STUDIO_GALLERY,
} from '../data/presets';
import { DESIGN_TEMPLATES } from '../data/templates';
import { formatRelativeDate } from '../lib/layoutUtils';

export type AiSubTab = 'generate' | 'improve' | 'palettes' | 'ocr';

interface LeftToolRailProps {
  activeTool: ToolPanelId;
  drawerOpen: boolean;
  onSelectTool: (tool: ToolPanelId) => void;
  onCloseDrawer: () => void;
  aiSubTab: AiSubTab;
  onAiSubTabChange: (tab: AiSubTab) => void;
  page: StudioPage;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  // Insert actions
  onInsertText: (preset: 'heading' | 'subtitle' | 'body' | 'badge') => void;
  onInsertShape: (kind: ShapeKind) => void;
  onInsertLine: (style?: 'solid' | 'dashed') => void;
  onUploadImageClick: () => void;
  onInsertImageUrl: (src: string, name: string) => void;
  // Background actions
  onUpdatePage: (patch: Partial<StudioPage>, commit?: boolean) => void;
  onUploadBgImageClick: () => void;
  onApplyPalette: (palette: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
    mutedText: string;
  }) => void;
  // Templates & Presets
  onLoadTemplate: (templateId: string, mode: 'replace' | 'append') => void;
  onCreateBlankPreset: (width: number, height: number, label: string) => void;
  // PDF Native text
  editPdfTextMode: boolean;
  onToggleEditPdfTextMode: () => void;
  onConvertAllNativeText: () => void;
  // Layers
  onReorderLayer: (id: string, dir: 'front' | 'back' | 'up' | 'down') => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteElement: (id: string) => void;
  // Projects
  savedProjects: SavedProjectMeta[];
  currentProjectId: string;
  onSaveProject: () => void;
  onLoadSavedProject: (id: string) => void;
  onDeleteSavedProject: (id: string) => void;
  onOpenPdfComputer: () => void;
  onOpenPdfUrl: () => void;
  onMergePdf: () => void;
  onExportProjectFile: () => void;
  onImportProjectFile: () => void;
  // AI handlers
  aiBusy: boolean;
  aiError: string | null;
  aiSummary: { summary: string; improvements: string[] } | null;
  aiPalettes: AiPaletteSuggestion[];
  ocrResult: { fullText: string; blocks: OcrBlock[] } | null;
  onAiGenerateLayout: (prompt: string, category: string, withPhoto: boolean) => Promise<void>;
  onAiImproveLayout: (mode: 'improve' | 'align' | 'presentation') => Promise<void>;
  onAiSuggestPalettes: (context: string) => Promise<void>;
  onAiRunOcr: () => Promise<void>;
  onApplyOcrToCanvas: (blocks: OcrBlock[]) => void;
}

const RAIL_ITEMS: Array<{
  id: ToolPanelId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Mover', icon: MousePointer2 },
  { id: 'templates', label: 'Modelos', icon: LayoutTemplate },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'shapes', label: 'Formas', icon: Shapes },
  { id: 'image', label: 'Imagem', icon: ImagePlus },
  { id: 'background', label: 'Fundo', icon: Palette },
  { id: 'ai', label: 'IA', icon: Sparkles },
  { id: 'layers', label: 'Camadas', icon: Layers },
  { id: 'projects', label: 'Arquivos', icon: FolderOpen },
];

export function LeftToolRail(props: LeftToolRailProps) {
  const [templateCat, setTemplateCat] = useState<TemplateCategory>('todos');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiCategory, setAiCategory] = useState('cartaz');
  const [aiWithPhoto, setAiWithPhoto] = useState(true);
  const [palettePrompt, setPalettePrompt] = useState('');
  const [copiedOcr, setCopiedOcr] = useState(false);

  const filteredTemplates =
    templateCat === 'todos'
      ? DESIGN_TEMPLATES
      : DESIGN_TEMPLATES.filter((t) => t.category === templateCat);

  const nativeUneditedCount = props.page.nativeTextBlocks?.filter((b) => !b.edited).length ?? 0;

  return (
    <aside className="flex shrink-0 h-full select-none z-20">
      {/* Primary Vertical Rail — Large, accessible touch targets */}
      <div className="w-[74px] bg-white dark:bg-[#11151C] border-r border-[#E2E5EB] dark:border-[#242B36] flex flex-col items-center py-2.5 gap-1 overflow-y-auto studio-scroll">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.id === 'select'
              ? props.activeTool === 'select' && !props.drawerOpen
              : props.activeTool === item.id && props.drawerOpen;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => props.onSelectTool(item.id)}
              aria-pressed={isActive}
              className={`w-[60px] min-h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1C222D] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" />
              <span className="text-[11px] font-medium leading-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Contextual Expandable Tool Drawer */}
      {props.drawerOpen && props.activeTool !== 'select' && (
        <div className="w-[276px] bg-white dark:bg-[#11151C] border-r border-[#E2E5EB] dark:border-[#242B36] flex flex-col min-h-0">
          <div className="h-11 px-4 border-b border-[#ECEEF2] dark:border-[#242B36] flex items-center justify-between shrink-0">
            <h2 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] font-[var(--font-display)]">
              {drawerTitle(props.activeTool)}
            </h2>
            <button
              type="button"
              onClick={props.onCloseDrawer}
              title="Recolher painel"
              className="p-1.5 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
            {/* TEXT PANEL */}
            {props.activeTool === 'text' && (
              <>
                <div className="space-y-2">
                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    Adicione blocos editáveis e dê duplo clique na folha para digitar.
                  </p>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('heading')}
                    className="w-full py-3 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[18px] font-bold text-[#0F172A] dark:text-white leading-tight font-[var(--font-display)]">
                      Adicionar título
                    </span>
                    <span className="text-[11px] text-[#64748B]">Plus Jakarta Sans · 32 pt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('subtitle')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[15px] font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-tight">
                      Adicionar subtítulo
                    </span>
                    <span className="text-[11px] text-[#64748B]">DM Sans · 18 pt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('body')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[13px] text-[#334155] dark:text-[#CBD5E1]">
                      Inserir parágrafo de texto
                    </span>
                    <span className="text-[11px] text-[#64748B]">DM Sans · 12 pt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('badge')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[13px] font-semibold text-[#1D4ED8] dark:text-[#93C5FD]">
                      Destaque / Preço / Chamada
                    </span>
                    <span className="text-[11px] text-[#64748B]">Bloco preenchido · 14 pt</span>
                  </button>
                </div>

                {/* Native PDF existing text editor */}
                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Textos existentes do PDF
                  </h3>
                  {props.page.pdfRasterUrl ? (
                    <>
                      <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                        {nativeUneditedCount > 0
                          ? `${nativeUneditedCount} bloco(s) de texto detectados nesta página. Ative o modo abaixo e clique sobre qualquer frase do PDF para alterar.`
                          : 'Nenhum texto nativo restante. Se for um PDF digitalizado (foto), use o OCR com IA.'}
                      </p>
                      {nativeUneditedCount > 0 && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={props.onToggleEditPdfTextMode}
                            className={`w-full py-2 px-3 rounded-md text-[12.5px] font-medium flex items-center justify-center gap-2 transition-colors ${
                              props.editPdfTextMode
                                ? 'bg-[#1D4ED8] text-white'
                                : 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                            }`}
                          >
                            <FilePenLine className="w-4 h-4" />
                            {props.editPdfTextMode ? 'Modo edição ativo' : 'Clicar em textos do PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={props.onConvertAllNativeText}
                            className="w-full py-2 px-3 rounded-md text-[12px] font-medium border border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F8FAFC] dark:hover:bg-[#1E2530]"
                          >
                            Liberar todos ({nativeUneditedCount}) de uma vez
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          props.onSelectTool('ai');
                          props.onAiSubTabChange('ocr');
                        }}
                        className="w-full py-2 px-3 rounded-md text-[12px] font-medium border border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1] hover:border-[#1D4ED8] hover:text-[#1D4ED8] flex items-center justify-center gap-2"
                      >
                        <ScanText className="w-3.5 h-3.5" />
                        PDF escaneado? Usar OCR
                      </button>
                    </>
                  ) : (
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      Ao abrir um PDF do computador ou da internet, o sistema extrai automaticamente os textos originais para edição direta.
                    </p>
                  )}
                </div>
              </>
            )}

            {/* SHAPES PANEL */}
            {props.activeTool === 'shapes' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { kind: 'rect' as ShapeKind, label: 'Retângulo', icon: Square },
                    { kind: 'rounded' as ShapeKind, label: 'Arredondado', icon: Square },
                    { kind: 'circle' as ShapeKind, label: 'Círculo', icon: Circle },
                    { kind: 'triangle' as ShapeKind, label: 'Triângulo', icon: Triangle },
                    { kind: 'star' as ShapeKind, label: 'Estrela', icon: Star },
                    { kind: 'arrow' as ShapeKind, label: 'Seta', icon: ArrowRight },
                  ].map((s) => {
                    const Icon = s.icon;
                    return (
                      <button
                        key={s.kind}
                        type="button"
                        onClick={() => props.onInsertShape(s.kind)}
                        className="h-20 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] flex flex-col items-center justify-center gap-1.5 text-[#334155] dark:text-[#CBD5E1] transition-colors"
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-[12px] font-medium">{s.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Linhas e divisórias
                  </h3>
                  <button
                    type="button"
                    onClick={() => props.onInsertLine('solid')}
                    className="w-full py-2.5 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-between text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    <span className="flex items-center gap-2">
                      <Minus className="w-4 h-4" /> Linha contínua
                    </span>
                    <span className="w-12 border-t-2 border-current opacity-60" />
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertLine('dashed')}
                    className="w-full py-2.5 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-between text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    <span className="flex items-center gap-2">
                      <Minus className="w-4 h-4" /> Linha tracejada
                    </span>
                    <span className="w-12 border-t-2 border-dashed border-current opacity-60" />
                  </button>
                </div>
              </>
            )}

            {/* IMAGE PANEL */}
            {props.activeTool === 'image' && (
              <>
                <button
                  type="button"
                  onClick={props.onUploadImageClick}
                  className="w-full py-3 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Enviar imagem ou logotipo
                </button>
                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  PNG (com fundo transparente), JPG, WEBP ou SVG. Você também pode arrastar arquivos direto para a folha.
                </p>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Banco editorial incluso
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {STUDIO_GALLERY.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => props.onInsertImageUrl(item.src, item.label)}
                        className="group text-left rounded-lg overflow-hidden border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] transition-colors bg-[#F1F5F9] dark:bg-[#1A202B]"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-[#CBD5E1]/40">
                          <img
                            src={item.src}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                        <div className="px-2 py-1.5">
                          <p className="text-[11px] font-medium text-[#1E293B] dark:text-[#E2E8F0] truncate">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-[#64748B]">{item.category}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* BACKGROUND PANEL */}
            {props.activeTool === 'background' && (
              <>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      Cor sólida da página
                    </h3>
                    <input
                      type="color"
                      aria-label="Escolher cor do fundo"
                      value={props.page.backgroundColor || '#FFFFFF'}
                      onChange={(e) =>
                        props.onUpdatePage({ backgroundColor: e.target.value, backgroundGradient: '' }, true)
                      }
                      className="w-7 h-7 rounded border border-[#CBD5E1] cursor-pointer bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {QUICK_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        title={hex}
                        onClick={() =>
                          props.onUpdatePage({ backgroundColor: hex, backgroundGradient: '' }, true)
                        }
                        className={`h-7 rounded border transition-transform hover:scale-105 ${
                          props.page.backgroundColor === hex && !props.page.backgroundGradient
                            ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30'
                            : 'border-[#CBD5E1] dark:border-[#334155]'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Gradientes editoriais
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {BACKGROUND_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          props.onUpdatePage(
                            { backgroundColor: g.fallback, backgroundGradient: g.css },
                            true,
                          )
                        }
                        className="h-12 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-end p-1.5 overflow-hidden relative"
                        style={{
                          backgroundColor: g.fallback,
                          backgroundImage: g.css || undefined,
                        }}
                      >
                        <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-white/85 text-[#0F172A] truncate">
                          {g.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Imagem de fundo
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={props.onUploadBgImageClick}
                      className="flex-1 py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#334155] dark:text-[#CBD5E1]"
                    >
                      Escolher imagem
                    </button>
                    {props.page.backgroundImage && (
                      <button
                        type="button"
                        onClick={() => props.onUpdatePage({ backgroundImage: undefined }, true)}
                        className="py-2 px-3 rounded-md border border-[#FECACA] text-[#B91C1C] text-[12px] font-medium hover:bg-[#FEF2F2]"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                  {props.page.backgroundImage && (
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B] flex justify-between">
                        <span>Opacidade do fundo</span>
                        <span className="font-mono tabular-nums">
                          {Math.round((props.page.backgroundOpacity ?? 1) * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={props.page.backgroundOpacity ?? 1}
                        onChange={(e) =>
                          props.onUpdatePage({ backgroundOpacity: Number(e.target.value) }, false)
                        }
                        onMouseUp={() =>
                          props.onUpdatePage({ backgroundOpacity: props.page.backgroundOpacity ?? 1 }, true)
                        }
                        className="w-full accent-[#1D4ED8]"
                      />
                    </label>
                  )}
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Paletas prontas (1 clique)
                  </h3>
                  <div className="space-y-2">
                    {CURATED_PALETTES.map((pal) => (
                      <button
                        key={pal.name}
                        type="button"
                        onClick={() => props.onApplyPalette(pal)}
                        className="w-full p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left transition-colors"
                      >
                        <div className="text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] mb-1.5">
                          {pal.name}
                        </div>
                        <div className="flex h-4 rounded overflow-hidden border border-black/10">
                          {[pal.background, pal.surface, pal.primary, pal.accent, pal.mutedText].map(
                            (hex, i) => (
                              <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
                            ),
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* TEMPLATES PANEL */}
            {props.activeTool === 'templates' && (
              <>
                <div className="flex flex-wrap gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-lg">
                  {[
                    { id: 'todos', label: 'Todos' },
                    { id: 'proposta', label: 'Proposta' },
                    { id: 'cartaz', label: 'Cartaz' },
                    { id: 'panfleto', label: 'Panfleto' },
                    { id: 'catalogo', label: 'Catálogo' },
                    { id: 'cartao', label: 'Cartão' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTemplateCat(tab.id as TemplateCategory)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                        templateCat === tab.id
                          ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] overflow-hidden bg-white dark:bg-[#161B24]"
                    >
                      {tpl.previewImage ? (
                        <div className="h-28 overflow-hidden relative bg-[#0F172A]">
                          <img
                            src={tpl.previewImage}
                            alt={tpl.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-2.5">
                            <span className="text-[12.5px] font-semibold text-white leading-snug">
                              {tpl.name}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div
                          className="h-24 p-3 flex flex-col justify-between text-white"
                          style={{ backgroundColor: '#0F172A' }}
                        >
                          <div className="w-8 h-1" style={{ backgroundColor: tpl.accentColor }} />
                          <div>
                            <div className="text-[12.5px] font-semibold leading-snug">{tpl.name}</div>
                            <div className="text-[10.5px] text-slate-300">Frente e verso prontos</div>
                          </div>
                        </div>
                      )}
                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {tpl.categoryLabel} · {tpl.dimensionsLabel}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => props.onLoadTemplate(tpl.id, 'append')}
                            title="Adicionar páginas ao documento atual"
                            className="px-2 py-1 text-[11px] font-medium rounded border border-[#E2E5EB] dark:border-[#2C3544] text-[#334155] dark:text-[#CBD5E1] hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                          >
                            + Inserir
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onLoadTemplate(tpl.id, 'replace')}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-white"
                          >
                            Usar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Começar do zero
                  </h3>
                  <div className="space-y-1.5">
                    {PAGE_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          props.onCreateBlankPreset(preset.width, preset.height, preset.label)
                        }
                        className="w-full px-3 py-2 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-between text-left text-[12px]"
                      >
                        <span className="font-medium text-[#1E293B] dark:text-[#E2E8F0]">
                          {preset.label}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                          {preset.dimensionsText}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* AI DESIGNER PANEL */}
            {props.activeTool === 'ai' && (
              <>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-lg">
                  {(
                    [
                      { id: 'generate', label: 'Criar' },
                      { id: 'improve', label: 'Melhorar' },
                      { id: 'palettes', label: 'Cores' },
                      { id: 'ocr', label: 'OCR' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => props.onAiSubTabChange(t.id)}
                      className={`py-1.5 text-[11.5px] font-medium rounded-md transition-colors ${
                        props.aiSubTab === t.id
                          ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                          : 'text-[#64748B] dark:text-[#94A3B8]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {props.aiError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#991B1B] text-[12px] text-[#991B1B] dark:text-[#FCA5A5] leading-relaxed"
                  >
                    {props.aiError}
                  </div>
                )}

                {props.aiSubTab === 'generate' && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      Descreva o documento que deseja criar. A IA monta a página inteira com tipografia, cores e blocos editáveis.
                    </p>
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                        Tipo de peça
                      </span>
                      <select
                        value={aiCategory}
                        onChange={(e) => setAiCategory(e.target.value)}
                        className="w-full h-9 px-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                      >
                        <option value="cartaz">Cartaz / Evento</option>
                        <option value="panfleto">Panfleto promocional</option>
                        <option value="proposta comercial">Proposta comercial</option>
                        <option value="catalogo">Catálogo / Revista</option>
                        <option value="cartao de visita">Cartão de visita</option>
                        <option value="apresentacao">Apresentação executiva</option>
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                        Descrição do layout
                      </span>
                      <textarea
                        rows={4}
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Ex: Panfleto elegante para clínica odontológica em Curitiba, foco em clareamento e lentes, tom azul marinho e branco, telefone (41) 3200-4410."
                        className="w-full p-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white resize-none leading-relaxed"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[12px] text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiWithPhoto}
                        onChange={(e) => setAiWithPhoto(e.target.checked)}
                        className="rounded accent-[#1D4ED8]"
                      />
                      Incluir fotografia editorial se combinar
                    </label>
                    <button
                      type="button"
                      disabled={props.aiBusy || !aiPrompt.trim()}
                      onClick={() => props.onAiGenerateLayout(aiPrompt, aiCategory, aiWithPhoto)}
                      className="w-full py-2.5 px-4 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      {props.aiBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4" />
                      )}
                      {props.aiBusy ? 'Criando layout...' : 'Gerar layout na página'}
                    </button>
                  </div>
                )}

                {props.aiSubTab === 'improve' && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      Deixe a IA reorganizar os elementos da página atual com equilíbrio visual. Você sempre pode desfazer com Ctrl+Z.
                    </p>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('improve')}
                      className="w-full p-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] text-left flex items-start gap-3 transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-white">
                          Melhorar aparência geral
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          Refina fontes, hierarquia, contraste e respiro.
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('align')}
                      className="w-full p-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] text-left flex items-start gap-3 transition-colors disabled:opacity-50"
                    >
                      <AlignCenterHorizontal className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-white">
                          Corrigir alinhamentos e espaços
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          Ajusta margens simétricas sem mudar suas cores.
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('presentation')}
                      className="w-full p-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] text-left flex items-start gap-3 transition-colors disabled:opacity-50"
                    >
                      <Presentation className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[12.5px] font-semibold text-[#0F172A] dark:text-white">
                          Transformar em apresentação
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          Estilo executivo de alto impacto e leitura rápida.
                        </div>
                      </div>
                    </button>

                    {props.aiBusy && (
                      <div className="flex items-center gap-2 text-[12px] text-[#1D4ED8] py-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analisando e refinando diagramação...
                      </div>
                    )}

                    {props.aiSummary && !props.aiBusy && (
                      <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#181E29] border border-[#E2E5EB] dark:border-[#2A3240] space-y-2">
                        <p className="text-[12px] font-semibold text-[#0F172A] dark:text-white">
                          {props.aiSummary.summary}
                        </p>
                        <ul className="space-y-1 text-[11.5px] text-[#475569] dark:text-[#CBD5E1] list-disc pl-4">
                          {props.aiSummary.improvements.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {props.aiSubTab === 'palettes' && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      Peça combinações de cores harmônicas e aplique em 1 clique na página atual.
                    </p>
                    <input
                      type="text"
                      value={palettePrompt}
                      onChange={(e) => setPalettePrompt(e.target.value)}
                      placeholder="Ex: Escritório de advocacia moderno..."
                      className="w-full h-9 px-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiSuggestPalettes(palettePrompt)}
                      className="w-full py-2.5 px-4 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Palette className="w-4 h-4" />
                      )}
                      {props.aiBusy ? 'Gerando paletas...' : 'Sugerir paletas com IA'}
                    </button>

                    {props.aiPalettes.length > 0 && (
                      <div className="space-y-2.5 pt-2">
                        {props.aiPalettes.map((pal, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => props.onApplyPalette(pal)}
                            className="w-full p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left space-y-1.5 transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-semibold text-[#0F172A] dark:text-white">
                                {pal.name}
                              </span>
                              <span className="text-[10.5px] text-[#1D4ED8] font-medium">
                                Aplicar
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-snug">
                              {pal.rationale}
                            </p>
                            <div className="flex h-5 rounded overflow-hidden border border-black/10">
                              {[
                                pal.background,
                                pal.surface,
                                pal.primary,
                                pal.accent,
                                pal.text,
                              ].map((hex, i) => (
                                <span
                                  key={i}
                                  title={hex}
                                  className="flex-1"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {props.aiSubTab === 'ocr' && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                      Reconhece textos em PDFs digitalizados, fotos de documentos e imagens importadas — e permite transformá-los em textos editáveis.
                    </p>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={props.onAiRunOcr}
                      className="w-full py-2.5 px-4 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ScanText className="w-4 h-4" />
                      )}
                      {props.aiBusy ? 'Reconhecendo textos...' : 'Ler página atual (OCR)'}
                    </button>

                    {props.ocrResult && (
                      <div className="space-y-2.5 pt-2">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {props.ocrResult.blocks.length} bloco(s) lido(s)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(props.ocrResult?.fullText || '');
                              setCopiedOcr(true);
                              setTimeout(() => setCopiedOcr(false), 1800);
                            }}
                            className="flex items-center gap-1 text-[#1D4ED8] hover:underline font-medium"
                          >
                            {copiedOcr ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedOcr ? 'Copiado' : 'Copiar texto'}
                          </button>
                        </div>
                        <textarea
                          readOnly
                          rows={6}
                          value={props.ocrResult.fullText}
                          className="w-full p-2.5 text-[11.5px] rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-[#F8FAFC] dark:bg-[#0E1117] text-[#1E293B] dark:text-[#E2E8F0] leading-relaxed"
                        />
                        {props.ocrResult.blocks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => props.onApplyOcrToCanvas(props.ocrResult!.blocks)}
                            className="w-full py-2 px-3 rounded-md border border-[#1D4ED8] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#1D4ED8]/15 text-[12px] font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Converter em textos editáveis
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* LAYERS PANEL */}
            {props.activeTool === 'layers' && (
              <div className="space-y-2">
                {props.page.elements.length === 0 ? (
                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8] py-6 text-center">
                    Nenhum elemento nesta página ainda. Adicione textos, formas ou imagens.
                  </p>
                ) : (
                  [...props.page.elements].reverse().map((el) => {
                    const isSelected = props.selectedIds.includes(el.id);
                    return (
                      <div
                        key={el.id}
                        onClick={() => props.onSelectIds([el.id])}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') props.onSelectIds([el.id]);
                        }}
                        className={`px-2.5 py-2 rounded-md border flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15'
                            : 'border-[#ECEEF2] dark:border-[#242B36] hover:bg-[#F8FAFC] dark:hover:bg-[#1A202B]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] truncate">
                            {el.type === 'text' && el.text
                              ? el.text.split('\n')[0].slice(0, 28)
                              : el.name}
                          </div>
                          <div className="text-[10.5px] text-[#64748B]">
                            {el.isNativePdfEdit
                              ? 'Texto PDF editado'
                              : el.type === 'text'
                                ? 'Texto'
                                : el.type === 'image'
                                  ? 'Imagem'
                                  : el.type === 'line'
                                    ? 'Linha'
                                    : 'Forma'}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            title="Subir camada"
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onReorderLayer(el.id, 'up');
                            }}
                            className="p-1 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Descer camada"
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onReorderLayer(el.id, 'down');
                            }}
                            className="p-1 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title={el.visible === false ? 'Mostrar' : 'Ocultar'}
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onToggleVisibility(el.id);
                            }}
                            className="p-1 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                          >
                            {el.visible === false ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            title={el.locked ? 'Desbloquear' : 'Bloquear'}
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onToggleLock(el.id);
                            }}
                            className="p-1 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                          >
                            {el.locked ? (
                              <Lock className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            title="Excluir"
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onDeleteElement(el.id);
                            }}
                            className="p-1 rounded text-[#64748B] hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* PROJECTS & IMPORT PANEL */}
            {props.activeTool === 'projects' && (
              <>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={props.onOpenPdfComputer}
                    className="w-full py-2.5 px-3 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Abrir PDF do computador
                  </button>
                  <button
                    type="button"
                    onClick={props.onOpenPdfUrl}
                    className="w-full py-2.5 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[#1E293B] dark:text-[#E2E8F0] text-[12.5px] font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <Globe className="w-4 h-4" />
                    Baixar PDF da internet (URL)
                  </button>
                  <button
                    type="button"
                    onClick={props.onMergePdf}
                    className="w-full py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[#334155] dark:text-[#CBD5E1] text-[12px] font-medium flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileStack className="w-4 h-4" />
                    Juntar outro PDF neste projeto
                  </button>
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                  <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Backup e portabilidade
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={props.onExportProjectFile}
                      className="py-2 px-2.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1.5"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Baixar .json
                    </button>
                    <button
                      type="button"
                      onClick={props.onImportProjectFile}
                      className="py-2 px-2.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1.5"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      Abrir .json
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      Salvos neste navegador
                    </h3>
                    <button
                      type="button"
                      onClick={props.onSaveProject}
                      className="text-[11.5px] font-medium text-[#1D4ED8] hover:underline flex items-center gap-1"
                    >
                      <Save className="w-3 h-3" /> Salvar atual
                    </button>
                  </div>

                  {props.savedProjects.length === 0 ? (
                    <p className="text-[12px] text-[#64748B] py-4 text-center">
                      Nenhum projeto salvo ainda. Clique em Salvar para guardar localmente.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {props.savedProjects.map((meta) => {
                        const isCurrent = meta.id === props.currentProjectId;
                        return (
                          <div
                            key={meta.id}
                            className={`p-2 rounded-lg border flex items-center gap-2.5 ${
                              isCurrent
                                ? 'border-[#1D4ED8] bg-[#EFF6FF]/60 dark:bg-[#1D4ED8]/15'
                                : 'border-[#E2E5EB] dark:border-[#2A3240] hover:bg-[#F8FAFC] dark:hover:bg-[#1A202B]'
                            }`}
                          >
                            <div className="w-10 h-12 rounded bg-[#E2E8F0] dark:bg-[#0E1117] overflow-hidden shrink-0 border border-black/10">
                              {meta.thumbnail && (
                                <img
                                  src={meta.thumbnail}
                                  alt={meta.name}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => props.onLoadSavedProject(meta.id)}
                              className="flex-1 min-w-0 text-left"
                            >
                              <div className="text-[12px] font-semibold text-[#0F172A] dark:text-white truncate">
                                {meta.name}
                              </div>
                              <div className="text-[10.5px] text-[#64748B] font-mono tabular-nums">
                                {meta.pageCount} pág. · {meta.dimensionsLabel}
                              </div>
                              <div className="text-[10px] text-[#64748B]">
                                {formatRelativeDate(meta.updatedAt)}
                              </div>
                            </button>
                            <button
                              type="button"
                              title="Remover projeto salvo"
                              onClick={() => props.onDeleteSavedProject(meta.id)}
                              className="p-1.5 rounded text-[#64748B] hover:text-[#DC2626] shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

function drawerTitle(tool: ToolPanelId): string {
  switch (tool) {
    case 'text':
      return 'Texto e Tipografia';
    case 'shapes':
      return 'Formas e Linhas';
    case 'image':
      return 'Imagens e Logotipos';
    case 'background':
      return 'Fundo e Cores';
    case 'templates':
      return 'Modelos Prontos';
    case 'ai':
      return 'IA Designer';
    case 'layers':
      return 'Camadas';
    case 'projects':
      return 'Arquivos e Projetos';
    default:
      return 'Ferramentas';
  }
}
