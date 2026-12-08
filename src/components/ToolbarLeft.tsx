import { useState } from 'react';
import {
  MousePointer2,
  Hand,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Type,
  ImagePlus,
  Stamp,
  Shapes,
  Minus,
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
  LineStyle,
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

interface LogoPreset {
  id: string;
  label: string;
  style: 'monogram-square' | 'monogram-circle' | 'diamond-mark' | 'wordmark-bar';
  bg: string;
  fg: string;
}

const LOGO_PRESETS: LogoPreset[] = [
  { id: 'sq-cobalt', label: 'Selo Cobalto', style: 'monogram-square', bg: '#1D4ED8', fg: '#FFFFFF' },
  { id: 'cir-ink', label: 'Emblema Grafite', style: 'monogram-circle', bg: '#0F172A', fg: '#FFFFFF' },
  { id: 'dia-amber', label: 'Marca Editorial', style: 'diamond-mark', bg: '#92400E', fg: '#FFFBEB' },
  { id: 'bar-emerald', label: 'Barra Moderna', style: 'wordmark-bar', bg: '#047857', fg: '#FFFFFF' },
];

/**
 * Gera um logotipo nítido em PNG base64 (4× de resolução) para compatibilidade
 * segura com Fabric.js, miniaturas e exportação vetorial pdf-lib.
 */
function renderLogoPresetToPng(preset: LogoPreset, text: string): string {
  const clean = (text.trim() || 'PD').toUpperCase().slice(0, preset.style === 'wordmark-bar' ? 14 : 3);
  const canvas = document.createElement('canvas');
  const isWide = preset.style === 'wordmark-bar';
  canvas.width = isWide ? 640 : 320;
  canvas.height = isWide ? 180 : 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (preset.style === 'monogram-square') {
    const r = 44;
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.roundRect(16, 16, 288, 288, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(34, 34, 252, 252, r - 12);
    ctx.stroke();
    ctx.fillStyle = preset.fg;
    ctx.font = '800 124px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 160, 168);
  } else if (preset.style === 'monogram-circle') {
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.arc(160, 160, 142, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(160, 160, 124, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = preset.fg;
    ctx.font = '700 112px "Playfair Display", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 160, 166);
  } else if (preset.style === 'diamond-mark') {
    ctx.save();
    ctx.translate(160, 160);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.roundRect(-102, -102, 204, 204, 18);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = preset.fg;
    ctx.font = '700 88px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 160, 166);
  } else {
    ctx.fillStyle = preset.bg;
    ctx.beginPath();
    ctx.roundRect(12, 24, 616, 132, 20);
    ctx.fill();
    ctx.fillStyle = preset.fg;
    ctx.fillRect(42, 60, 12, 60);
    ctx.font = '700 54px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 78, 92);
  }

  return canvas.toDataURL('image/png');
}

export interface ToolbarLeftProps {
  activeTool: ToolPanelId;
  drawerOpen: boolean;
  onSelectTool: (tool: ToolPanelId) => void;
  onCloseDrawer: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onResetPan: () => void;
  panMode: boolean;
  aiSubTab: AiSubTab;
  onAiSubTabChange: (tab: AiSubTab) => void;
  page: StudioPage;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  // Inserção de elementos
  onInsertText: (preset: 'heading' | 'subtitle' | 'body' | 'badge') => void;
  onInsertShape: (kind: ShapeKind) => void;
  onInsertLine: (style?: LineStyle, thickness?: number) => void;
  onUploadImageClick: () => void;
  onInsertImageUrl: (src: string, name: string, isLogo?: boolean) => void;
  onUploadLogoClick: () => void;
  // Fundo e paletas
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
  // Modelos e novos documentos
  onLoadTemplate: (templateId: string, mode: 'replace' | 'append') => void;
  onCreateBlankPreset: (width: number, height: number, label: string) => void;
  // Texto nativo do PDF
  editPdfTextMode: boolean;
  onToggleEditPdfTextMode: () => void;
  onConvertAllNativeText: () => void;
  // Camadas
  onReorderLayer: (id: string, dir: 'front' | 'back' | 'up' | 'down') => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteElement: (id: string) => void;
  // Projetos salvos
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
  // IA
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

const PRIMARY_TOOLS: Array<{
  id: ToolPanelId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Selecionar', icon: MousePointer2 },
  { id: 'hand', label: 'Mão', icon: Hand },
  { id: 'zoom', label: 'Zoom', icon: ZoomIn },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'image', label: 'Imagem', icon: ImagePlus },
  { id: 'logo', label: 'Logotipo', icon: Stamp },
  { id: 'shapes', label: 'Forma', icon: Shapes },
  { id: 'line', label: 'Linha', icon: Minus },
  { id: 'background', label: 'Fundo', icon: Palette },
];

const STUDIO_PANELS: Array<{
  id: ToolPanelId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'templates', label: 'Modelos', icon: LayoutTemplate },
  { id: 'ai', label: 'IA', icon: Sparkles },
  { id: 'layers', label: 'Camadas', icon: Layers },
  { id: 'projects', label: 'Arquivos', icon: FolderOpen },
];

function drawerTitle(tool: ToolPanelId): string {
  switch (tool) {
    case 'zoom':
      return 'Controle de Zoom';
    case 'text':
      return 'Texto';
    case 'shapes':
      return 'Formas';
    case 'line':
      return 'Linhas e Divisórias';
    case 'image':
      return 'Imagens';
    case 'logo':
      return 'Logotipo e Selos';
    case 'background':
      return 'Fundo e Paletas';
    case 'templates':
      return 'Modelos Prontos';
    case 'ai':
      return 'Designer IA';
    case 'layers':
      return 'Camadas (z-index)';
    case 'projects':
      return 'Arquivos e Projetos';
    default:
      return '';
  }
}

export function ToolbarLeft(props: ToolbarLeftProps) {
  const [templateCat, setTemplateCat] = useState<TemplateCategory>('todos');
  const [logoInitials, setLogoInitials] = useState('PD');
  const [logoWordmark, setLogoWordmark] = useState('ESTÚDIO PRO');
  const [logoColor, setLogoColor] = useState('#1D4ED8');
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

  const isDrawerVisible =
    props.drawerOpen && props.activeTool !== 'select' && props.activeTool !== 'hand';

  const renderRailButton = (item: {
    id: ToolPanelId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const isActive =
      item.id === 'hand'
        ? props.panMode || props.activeTool === 'hand'
        : item.id === 'select'
          ? props.activeTool === 'select' && !props.panMode
          : props.activeTool === item.id && props.drawerOpen;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => props.onSelectTool(item.id)}
        aria-pressed={isActive}
        title={item.label}
        className={`w-[62px] min-h-[46px] rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 py-1 transition-colors shrink-0 ${
          isActive
            ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
            : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1C222D] hover:text-[#0F172A] dark:hover:text-white'
        }`}
      >
        <Icon className="w-[17px] h-[17px]" />
        <span className="text-[10px] font-medium leading-tight whitespace-nowrap">
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <aside className="flex shrink-0 h-full select-none z-20">
      {/* Barra vertical principal */}
      <div className="w-[74px] bg-white dark:bg-[#11151C] border-r border-[#E2E5EB] dark:border-[#242B36] flex flex-col items-center py-2 gap-0.5 overflow-y-auto studio-scroll">
        {PRIMARY_TOOLS.map(renderRailButton)}
        <div className="w-10 border-t border-[#E2E5EB] dark:border-[#242B36] my-1.5 shrink-0" />
        {STUDIO_PANELS.map(renderRailButton)}
      </div>

      {/* Gaveta contextual expansível */}
      {isDrawerVisible && (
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
            {/* ZOOM */}
            {props.activeTool === 'zoom' && (
              <div className="space-y-4">
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  Clique na folha para ampliar (+20%) ou segure <kbd className="font-mono">Alt</kbd> + clique para reduzir.
                </p>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => props.onZoomChange(props.zoom - 0.15)}
                    className="flex-1 py-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#0F172A] dark:text-white"
                  >
                    <ZoomOut className="w-4 h-4" /> Reduzir
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onZoomChange(props.zoom + 0.15)}
                    className="flex-1 py-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#0F172A] dark:text-white"
                  >
                    <ZoomIn className="w-4 h-4" /> Ampliar
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px] text-[#64748B]">
                    <span>Escala atual</span>
                    <span className="font-semibold tabular-nums text-[#0F172A] dark:text-white">
                      {Math.round(props.zoom * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={300}
                    step={5}
                    value={Math.round(props.zoom * 100)}
                    onChange={(e) => props.onZoomChange(Number(e.target.value) / 100)}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => props.onZoomChange(val)}
                      className={`py-1.5 rounded-md border text-[11.5px] font-medium tabular-nums ${
                        Math.abs(props.zoom - val) < 0.03
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                          : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1] hover:border-[#1D4ED8]'
                      }`}
                    >
                      {Math.round(val * 100)}%
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    props.onZoomChange(0.78);
                    props.onResetPan();
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-[#F1F5F9] dark:bg-[#1C222D] text-[12px] font-medium text-[#0F172A] dark:text-white hover:bg-[#E2E8F0] dark:hover:bg-[#27303F] flex items-center justify-center gap-1.5"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Centralizar página
                </button>
              </div>
            )}

            {/* TEXTO */}
            {props.activeTool === 'text' && (
              <>
                <div className="space-y-2">
                  <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                    Insira blocos editáveis no canvas e dê duplo clique para digitar.
                  </p>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('heading')}
                    className="w-full py-3 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[18px] font-bold text-[#0F172A] dark:text-white leading-tight font-[var(--font-display)]">
                      Adicionar título
                    </span>
                    <span className="text-[11px] text-[#64748B]">32 pt · Negrito</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('subtitle')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[15px] font-semibold text-[#1E293B] dark:text-[#E2E8F0] leading-tight">
                      Adicionar subtítulo
                    </span>
                    <span className="text-[11px] text-[#64748B]">18 pt · Seminegrito</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('body')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="block text-[12.5px] text-[#334155] dark:text-[#CBD5E1]">
                      Adicionar parágrafo de texto
                    </span>
                    <span className="text-[11px] text-[#64748B]">12 pt · Corpo editorial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onInsertText('badge')}
                    className="w-full py-2.5 px-3.5 text-left rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] transition-colors"
                  >
                    <span className="inline-block px-2.5 py-1 rounded bg-[#1D4ED8] text-white text-[11.5px] font-semibold">
                      Etiqueta / Preço
                    </span>
                  </button>
                </div>

                {nativeUneditedCount > 0 && (
                  <div className="pt-4 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Textos do PDF original
                    </h3>
                    <p className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                      {nativeUneditedCount} bloco(s) detectados nesta página.
                    </p>
                    <button
                      type="button"
                      onClick={props.onToggleEditPdfTextMode}
                      className={`w-full py-2 px-3 rounded-lg text-[12px] font-medium flex items-center justify-center gap-1.5 border ${
                        props.editPdfTextMode
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                          : 'border-[#BFDBFE] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#1D4ED8]/15'
                      }`}
                    >
                      <FilePenLine className="w-3.5 h-3.5" />
                      {props.editPdfTextMode ? 'Modo edição ativo' : 'Selecionar texto do PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={props.onConvertAllNativeText}
                      className="w-full py-2 px-3 rounded-lg text-[12px] font-medium border border-[#E2E5EB] dark:border-[#2A3240] text-[#1E293B] dark:text-[#E2E8F0] hover:border-[#1D4ED8]"
                    >
                      Converter todos para editáveis
                    </button>
                  </div>
                )}
              </>
            )}

            {/* IMAGEM */}
            {props.activeTool === 'image' && (
              <>
                <button
                  type="button"
                  onClick={props.onUploadImageClick}
                  className="w-full py-3 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4" /> Enviar imagem do computador
                </button>
                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  Aceita PNG, JPG e WebP. Você também pode arrastar arquivos direto sobre a folha.
                </p>
                <div className="space-y-2 pt-2 border-t border-[#ECEEF2] dark:border-[#242B36]">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Galeria do estúdio
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {STUDIO_GALLERY.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => props.onInsertImageUrl(item.src, item.label, false)}
                        className="group text-left rounded-lg overflow-hidden border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8]"
                      >
                        <div className="aspect-[4/3] overflow-hidden bg-[#F1F5F9]">
                          <img
                            src={item.src}
                            alt={item.label}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                        </div>
                        <p className="px-2 py-1.5 text-[11px] font-medium text-[#1E293B] dark:text-[#E2E8F0] truncate">
                          {item.label}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* LOGOTIPO */}
            {props.activeTool === 'logo' && (
              <>
                <button
                  type="button"
                  onClick={props.onUploadLogoClick}
                  className="w-full py-3 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Upload className="w-4 h-4" /> Enviar logotipo (PNG / SVG)
                </button>
                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                  Logotipos são inseridos com proporção preservada (<code className="font-mono">contain</code>).
                </p>

                <div className="pt-3 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Criar selo ou monograma
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Sigla (até 3)</span>
                      <input
                        value={logoInitials}
                        maxLength={3}
                        onChange={(e) => setLogoInitials(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12.5px] font-semibold uppercase text-[#0F172A] dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#64748B]">Cor base</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={logoColor}
                          onChange={(e) => setLogoColor(e.target.value)}
                          className="w-8 h-8 rounded border border-[#E2E5EB] cursor-pointer bg-transparent"
                        />
                        <span className="text-[11px] font-mono text-[#64748B]">{logoColor}</span>
                      </div>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#64748B]">Texto da barra</span>
                    <input
                      value={logoWordmark}
                      maxLength={14}
                      onChange={(e) => setLogoWordmark(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] uppercase text-[#0F172A] dark:text-white"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    {LOGO_PRESETS.map((preset) => {
                      const customPreset = { ...preset, bg: logoColor || preset.bg };
                      const labelText =
                        preset.style === 'wordmark-bar' ? logoWordmark : logoInitials;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const dataUrl = renderLogoPresetToPng(customPreset, labelText);
                            if (dataUrl) {
                              props.onInsertImageUrl(
                                dataUrl,
                                `Logo: ${preset.label}`,
                                true,
                              );
                            }
                          }}
                          className="p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex flex-col items-center gap-2 transition-colors"
                        >
                          <div
                            className={`w-12 h-12 flex items-center justify-center text-white font-bold text-[12px] ${
                              preset.style === 'monogram-circle'
                                ? 'rounded-full'
                                : preset.style === 'diamond-mark'
                                  ? 'rotate-45 scale-75 rounded-md'
                                  : preset.style === 'wordmark-bar'
                                    ? 'w-full h-8 rounded-md text-[10px]'
                                    : 'rounded-lg'
                            }`}
                            style={{ backgroundColor: customPreset.bg }}
                          >
                            <span className={preset.style === 'diamond-mark' ? '-rotate-45' : ''}>
                              {(labelText || 'PD').toUpperCase().slice(0, preset.style === 'wordmark-bar' ? 10 : 3)}
                            </span>
                          </div>
                          <span className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* FORMAS */}
            {props.activeTool === 'shapes' && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  Adicione formas vetoriais redimensionáveis com cor, borda e sombra.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { kind: 'rect', label: 'Retângulo', icon: Square },
                      { kind: 'rounded', label: 'Arredondado', icon: Square },
                      { kind: 'circle', label: 'Círculo', icon: Circle },
                      { kind: 'triangle', label: 'Triângulo', icon: Triangle },
                      { kind: 'star', label: 'Estrela', icon: Star },
                      { kind: 'arrow', label: 'Seta', icon: ArrowRight },
                    ] as Array<{
                      kind: ShapeKind;
                      label: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }>
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => props.onInsertShape(item.kind)}
                        className="py-3.5 px-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] flex flex-col items-center gap-1.5 text-[#1E293B] dark:text-[#E2E8F0] transition-colors"
                      >
                        <Icon
                          className={`w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA] ${
                            item.kind === 'rounded' ? 'rounded-md' : ''
                          }`}
                        />
                        <span className="text-[11.5px] font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LINHA */}
            {props.activeTool === 'line' && (
              <div className="space-y-2.5">
                <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                  Use linhas para estruturar seções, assinaturas e cabeçalhos.
                </p>
                {(
                  [
                    { label: 'Linha fina sólida (1 pt)', style: 'solid', width: 1 },
                    { label: 'Linha média sólida (2 pt)', style: 'solid', width: 2 },
                    { label: 'Divisória forte (4 pt)', style: 'solid', width: 4 },
                    { label: 'Linha tracejada', style: 'dashed', width: 2 },
                    { label: 'Linha pontilhada', style: 'dotted', width: 2 },
                  ] as Array<{ label: string; style: LineStyle; width: number }>
                ).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => props.onInsertLine(item.style, item.width)}
                    className="w-full p-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] text-left space-y-2 transition-colors"
                  >
                    <div
                      className="w-full"
                      style={{
                        borderTopWidth: `${item.width}px`,
                        borderTopStyle: item.style,
                        borderTopColor: '#1E293B',
                      }}
                    />
                    <span className="block text-[11.5px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* FUNDO */}
            {props.activeTool === 'background' && (
              <>
                <div className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Cor sólida da página
                  </h3>
                  <div className="grid grid-cols-6 gap-1.5">
                    {QUICK_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        title={hex}
                        onClick={() =>
                          props.onUpdatePage({ backgroundColor: hex, backgroundGradient: '' }, true)
                        }
                        className={`h-7 rounded border ${
                          props.page.backgroundColor === hex && !props.page.backgroundGradient
                            ? 'ring-2 ring-[#1D4ED8] border-white'
                            : 'border-[#CBD5E1] dark:border-[#334155]'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <label className="flex items-center justify-between pt-1 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                    <span>Cor personalizada</span>
                    <input
                      type="color"
                      value={props.page.backgroundColor || '#FFFFFF'}
                      onChange={(e) =>
                        props.onUpdatePage(
                          { backgroundColor: e.target.value, backgroundGradient: '' },
                          true,
                        )
                      }
                      className="w-8 h-7 rounded cursor-pointer border border-[#CBD5E1]"
                    />
                  </label>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#ECEEF2] dark:border-[#242B36]">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Degradês editoriais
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
                        className="rounded-lg overflow-hidden border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left"
                      >
                        <div
                          className="h-10 w-full"
                          style={{
                            backgroundColor: g.fallback,
                            backgroundImage: g.css || undefined,
                          }}
                        />
                        <span className="block px-2 py-1 text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] truncate">
                          {g.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#ECEEF2] dark:border-[#242B36]">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Imagem de fundo
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={props.onUploadBgImageClick}
                      className="flex-1 py-2 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" /> Enviar foto
                    </button>
                    {props.page.backgroundImage && (
                      <button
                        type="button"
                        onClick={() => props.onUpdatePage({ backgroundImage: undefined }, true)}
                        className="px-3 py-2 rounded-lg border border-[#FECACA] text-[#B91C1C] text-[12px] font-medium hover:bg-[#FEF2F2]"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#ECEEF2] dark:border-[#242B36]">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Paletas prontas
                  </h3>
                  <div className="space-y-2">
                    {CURATED_PALETTES.map((pal) => (
                      <button
                        key={pal.name}
                        type="button"
                        onClick={() => props.onApplyPalette(pal)}
                        className="w-full p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left space-y-1.5"
                      >
                        <div className="flex h-4 rounded overflow-hidden border border-black/10">
                          {[pal.background, pal.surface, pal.primary, pal.accent].map((c, i) => (
                            <span key={i} className="flex-1" style={{ backgroundColor: c }} />
                          ))}
                        </div>
                        <span className="block text-[11.5px] font-medium text-[#1E293B] dark:text-[#E2E8F0]">
                          {pal.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* MODELOS */}
            {props.activeTool === 'templates' && (
              <>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'todos', label: 'Todos' },
                      { id: 'proposta', label: 'Propostas' },
                      { id: 'cartaz', label: 'Cartazes' },
                      { id: 'catalogo', label: 'Catálogos' },
                      { id: 'panfleto', label: 'Panfletos' },
                      { id: 'cartao', label: 'Cartões' },
                    ] as Array<{ id: TemplateCategory; label: string }>
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setTemplateCat(cat.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                        templateCat === cat.id
                          ? 'bg-[#0F172A] text-white dark:bg-[#1D4ED8]'
                          : 'bg-[#F1F5F9] dark:bg-[#1C222D] text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] overflow-hidden"
                    >
                      {tpl.previewImage ? (
                        <div className="h-28 overflow-hidden bg-[#F1F5F9]">
                          <img
                            src={tpl.previewImage}
                            alt={tpl.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div
                          className="h-16 flex items-center justify-center text-white text-[12px] font-semibold"
                          style={{ backgroundColor: tpl.accentColor }}
                        >
                          {tpl.dimensionsLabel}
                        </div>
                      )}
                      <div className="p-2.5 space-y-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#0F172A] dark:text-white leading-tight">
                            {tpl.name}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {tpl.categoryLabel} · {tpl.pageCount} pág. · {tpl.dimensionsLabel}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => props.onLoadTemplate(tpl.id, 'replace')}
                            className="flex-1 py-1.5 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11.5px] font-medium"
                          >
                            Abrir modelo
                          </button>
                          <button
                            type="button"
                            title="Adicionar páginas ao documento atual"
                            onClick={() => props.onLoadTemplate(tpl.id, 'append')}
                            className="px-2.5 py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] text-[11.5px] text-[#334155] dark:text-[#CBD5E1] hover:border-[#1D4ED8]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Novo em branco
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PAGE_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          props.onCreateBlankPreset(preset.width, preset.height, preset.label)
                        }
                        className="p-2 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left"
                      >
                        <span className="block text-[11px] font-semibold text-[#0F172A] dark:text-white truncate">
                          {preset.label}
                        </span>
                        <span className="block text-[10px] text-[#64748B] tabular-nums">
                          {preset.dimensionsText}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* DESIGNER IA */}
            {props.activeTool === 'ai' && (
              <div className="space-y-4">
                <div className="grid grid-cols-4 gap-1 bg-[#F1F5F9] dark:bg-[#1A202B] p-1 rounded-lg">
                  {(
                    [
                      { id: 'generate', label: 'Criar' },
                      { id: 'improve', label: 'Melhorar' },
                      { id: 'palettes', label: 'Cores' },
                      { id: 'ocr', label: 'OCR' },
                    ] as Array<{ id: AiSubTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => props.onAiSubTabChange(t.id)}
                      className={`py-1.5 rounded text-[11px] font-medium transition-colors ${
                        props.aiSubTab === t.id
                          ? 'bg-white dark:bg-[#11151C] text-[#1D4ED8] shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {props.aiError && (
                  <p className="p-2.5 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] text-[11.5px] text-[#991B1B] dark:text-[#FCA5A5]">
                    {props.aiError}
                  </p>
                )}

                {props.aiSubTab === 'generate' && (
                  <div className="space-y-3">
                    <textarea
                      rows={4}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="Descreva o layout desejado (ex.: cartaz moderno para festival de café artesanal em outubro, com preço e endereço)."
                      className="w-full p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white resize-none"
                    />
                    <select
                      value={aiCategory}
                      onChange={(e) => setAiCategory(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                    >
                      <option value="cartaz">Cartaz / Pôster</option>
                      <option value="proposta">Proposta Comercial</option>
                      <option value="panfleto">Panfleto / Flyer</option>
                      <option value="catalogo">Catálogo / Revista</option>
                      <option value="cartao">Cartão de Visita</option>
                    </select>
                    <label className="flex items-center gap-2 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                      <input
                        type="checkbox"
                        checked={aiWithPhoto}
                        onChange={(e) => setAiWithPhoto(e.target.checked)}
                        className="accent-[#1D4ED8]"
                      />
                      Incluir fotografia editorial
                    </label>
                    <button
                      type="button"
                      disabled={props.aiBusy || !aiPrompt.trim()}
                      onClick={() => props.onAiGenerateLayout(aiPrompt, aiCategory, aiWithPhoto)}
                      className="w-full py-2.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4" />
                      )}
                      Gerar layout
                    </button>
                  </div>
                )}

                {props.aiSubTab === 'improve' && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('improve')}
                      className="w-full py-2.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      Melhorar aparência geral
                    </button>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('align')}
                      className="w-full py-2.5 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-2"
                    >
                      <AlignCenterHorizontal className="w-4 h-4 text-[#1D4ED8]" />
                      Corrigir alinhamentos e espaços
                    </button>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiImproveLayout('presentation')}
                      className="w-full py-2.5 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-2"
                    >
                      <Presentation className="w-4 h-4 text-[#1D4ED8]" />
                      Transformar em apresentação
                    </button>
                    {props.aiSummary && (
                      <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#1A202B] border border-[#E2E5EB] dark:border-[#2A3240] space-y-1.5 text-[11.5px]">
                        <p className="font-semibold text-[#0F172A] dark:text-white">
                          {props.aiSummary.summary}
                        </p>
                        {props.aiSummary.improvements.map((imp, idx) => (
                          <p key={idx} className="text-[#475569] dark:text-[#94A3B8]">
                            • {imp}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {props.aiSubTab === 'palettes' && (
                  <div className="space-y-3">
                    <input
                      value={palettePrompt}
                      onChange={(e) => setPalettePrompt(e.target.value)}
                      placeholder="Tema ou setor (opcional)"
                      className="w-full px-2.5 py-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={() => props.onAiSuggestPalettes(palettePrompt)}
                      className="w-full py-2.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Palette className="w-4 h-4" />}
                      Sugerir 3 paletas
                    </button>
                    {props.aiPalettes.map((pal) => (
                      <button
                        key={pal.name}
                        type="button"
                        onClick={() => props.onApplyPalette(pal)}
                        className="w-full p-2.5 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-left space-y-1.5"
                      >
                        <div className="flex h-4 rounded overflow-hidden border border-black/10">
                          {[pal.background, pal.surface, pal.primary, pal.accent].map((c, i) => (
                            <span key={i} className="flex-1" style={{ backgroundColor: c }} />
                          ))}
                        </div>
                        <p className="text-[12px] font-semibold text-[#0F172A] dark:text-white">
                          {pal.name}
                        </p>
                        <p className="text-[11px] text-[#64748B]">{pal.rationale}</p>
                      </button>
                    ))}
                  </div>
                )}

                {props.aiSubTab === 'ocr' && (
                  <div className="space-y-3">
                    <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
                      Reconhece textos em PDFs digitalizados ou imagens e converte em blocos editáveis.
                    </p>
                    <button
                      type="button"
                      disabled={props.aiBusy}
                      onClick={props.onAiRunOcr}
                      className="w-full py-2.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center justify-center gap-2"
                    >
                      {props.aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                      Reconhecer texto (OCR)
                    </button>
                    {props.ocrResult && (
                      <div className="space-y-2">
                        <textarea
                          readOnly
                          rows={6}
                          value={props.ocrResult.fullText}
                          className="w-full p-2 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] bg-[#F8FAFC] dark:bg-[#1A202B] text-[11.5px] text-[#0F172A] dark:text-white"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(props.ocrResult?.fullText || '');
                              setCopiedOcr(true);
                              setTimeout(() => setCopiedOcr(false), 1800);
                            }}
                            className="flex-1 py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] text-[11.5px] font-medium flex items-center justify-center gap-1"
                          >
                            {copiedOcr ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedOcr ? 'Copiado' : 'Copiar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onApplyOcrToCanvas(props.ocrResult!.blocks)}
                            className="flex-1 py-1.5 rounded bg-[#0F172A] dark:bg-[#1D4ED8] text-white text-[11.5px] font-medium"
                          >
                            Aplicar ({props.ocrResult.blocks.length})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* CAMADAS */}
            {props.activeTool === 'layers' && (
              <div className="space-y-2">
                {props.page.elements.length === 0 ? (
                  <p className="text-[12px] text-[#64748B]">Nenhum elemento nesta página.</p>
                ) : (
                  [...props.page.elements].reverse().map((el, revIdx) => {
                    const zIndex = props.page.elements.length - revIdx;
                    const selected = props.selectedIds.includes(el.id);
                    return (
                      <div
                        key={el.id}
                        onClick={() => props.onSelectIds([el.id])}
                        className={`px-2.5 py-2 rounded-lg border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          selected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1D4ED8]/20'
                            : 'border-[#E2E5EB] dark:border-[#2A3240] hover:bg-[#F8FAFC] dark:hover:bg-[#1A202B]'
                        }`}
                      >
                        <span className="text-[10px] font-mono tabular-nums text-[#94A3B8] w-4 shrink-0">
                          {zIndex}
                        </span>
                        <span className="flex-1 text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          {el.name}
                        </span>
                        <button
                          type="button"
                          title="Subir camada"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onReorderLayer(el.id, 'up');
                          }}
                          className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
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
                          className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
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
                          className="p-1 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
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
                          className={`p-1 ${
                            el.locked ? 'text-[#D97706]' : 'text-[#64748B] hover:text-[#0F172A]'
                          }`}
                        >
                          {el.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          title="Excluir"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onDeleteElement(el.id);
                          }}
                          className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* ARQUIVOS / PROJETOS */}
            {props.activeTool === 'projects' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={props.onOpenPdfComputer}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" /> Abrir PDF do computador
                  </button>
                  <button
                    type="button"
                    onClick={props.onOpenPdfUrl}
                    className="w-full py-2 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-2"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" /> Baixar PDF por URL
                  </button>
                  <button
                    type="button"
                    onClick={props.onMergePdf}
                    className="w-full py-2 px-3 rounded-lg border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-2"
                  >
                    <FileStack className="w-3.5 h-3.5 text-[#1D4ED8]" /> Juntar outro PDF
                  </button>
                </div>

                <div className="pt-3 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-1.5">
                  <button
                    type="button"
                    onClick={props.onSaveProject}
                    className="w-full py-2 px-3 rounded-lg bg-[#0F172A] dark:bg-[#1E293B] text-white text-[12px] font-medium flex items-center justify-center gap-2"
                  >
                    <Save className="w-3.5 h-3.5" /> Salvar projeto local
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={props.onExportProjectFile}
                      className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <FileDown className="w-3.5 h-3.5" /> Baixar .json
                    </button>
                    <button
                      type="button"
                      onClick={props.onImportProjectFile}
                      className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <FileUp className="w-3.5 h-3.5" /> Abrir .json
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#ECEEF2] dark:border-[#242B36] space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Salvos no navegador ({props.savedProjects.length})
                  </h3>
                  {props.savedProjects.length === 0 ? (
                    <p className="text-[11.5px] text-[#64748B]">Nenhum projeto salvo ainda.</p>
                  ) : (
                    props.savedProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className={`p-2 rounded-lg border flex items-center gap-2 ${
                          proj.id === props.currentProjectId
                            ? 'border-[#1D4ED8] bg-[#EFF6FF]/60 dark:bg-[#1D4ED8]/15'
                            : 'border-[#E2E5EB] dark:border-[#2A3240]'
                        }`}
                      >
                        {proj.thumbnail && (
                          <img
                            src={proj.thumbnail}
                            alt={proj.name}
                            className="w-9 h-12 object-cover rounded border border-black/10 shrink-0"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => props.onLoadSavedProject(proj.id)}
                          className="flex-1 text-left min-w-0"
                        >
                          <p className="text-[12px] font-semibold text-[#0F172A] dark:text-white truncate">
                            {proj.name}
                          </p>
                          <p className="text-[10.5px] text-[#64748B]">
                            {proj.pageCount} pág. · {formatRelativeDate(proj.updatedAt)}
                          </p>
                        </button>
                        <button
                          type="button"
                          title="Excluir"
                          onClick={() => props.onDeleteSavedProject(proj.id)}
                          className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
