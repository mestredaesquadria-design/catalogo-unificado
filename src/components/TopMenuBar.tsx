import { useEffect, useRef, useState } from 'react';
import {
  FilePlus2,
  FolderOpen,
  Globe,
  Save,
  FileDown,
  FileUp,
  Undo2,
  Redo2,
  Copy,
  Trash2,
  Type,
  Square,
  Circle,
  Minus,
  ImagePlus,
  RotateCw,
  Files,
  LayoutGrid,
  Palette,
  Sparkles,
  ScanText,
  Download,
  Printer,
  FileImage,
  Moon,
  Sun,
  Keyboard,
  Grid3x3,
  Layers,
  Check,
  AlignCenterHorizontal,
  Scissors,
  FileStack,
} from 'lucide-react';
import type { ShapeKind } from '../types/studio';

interface MenuItem {
  id: string;
  label: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
  checked?: boolean;
}

export interface TopMenuBarProps {
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  hasMultiplePages: boolean;
  showGrid: boolean;
  showMargins: boolean;
  showBleed: boolean;
  darkMode: boolean;
  onNewBlank: () => void;
  onOpenPdfComputer: () => void;
  onOpenPdfUrl: () => void;
  onMergePdf: () => void;
  onSaveProjectLocal: () => void;
  onExportProjectFile: () => void;
  onImportProjectFile: () => void;
  onOpenProjectsPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onSelectAll: () => void;
  onInsertText: (preset: 'heading' | 'subtitle' | 'body') => void;
  onInsertShape: (kind: ShapeKind) => void;
  onInsertLine: () => void;
  onInsertImage: () => void;
  onAddBlankPage: () => void;
  onDuplicatePage: () => void;
  onRotatePage: () => void;
  onDeletePage: () => void;
  onOpenOrganizer: () => void;
  onOpenTemplates: () => void;
  onOpenBackground: () => void;
  onOpenLayers: () => void;
  onOpenAi: (tab?: 'generate' | 'improve' | 'palettes' | 'ocr') => void;
  onToggleGrid: () => void;
  onToggleMargins: () => void;
  onToggleBleed: () => void;
  onToggleDarkMode: () => void;
  onOpenExport: (presetFormat?: 'pdf-vector' | 'pdf-print' | 'png' | 'jpg') => void;
  onOpenShortcuts: () => void;
  onQuickPrint: () => void;
}

type MenuKey = 'arquivo' | 'editar' | 'inserir' | 'pagina' | 'design' | 'exportar';

export function TopMenuBar(props: TopMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const menus: Array<{ key: MenuKey; label: string; items: MenuItem[] }> = [
    {
      key: 'arquivo',
      label: 'Arquivo',
      items: [
        { id: 'new', label: 'Novo documento em branco', shortcut: 'Ctrl+N', icon: FilePlus2, onClick: props.onNewBlank },
        { id: 'open-pdf', label: 'Abrir PDF do computador', shortcut: 'Ctrl+O', icon: FolderOpen, onClick: props.onOpenPdfComputer },
        { id: 'open-url', label: 'Baixar PDF da internet (URL)', icon: Globe, onClick: props.onOpenPdfUrl },
        { id: 'merge-pdf', label: 'Juntar / importar páginas de PDF', icon: FileStack, onClick: props.onMergePdf },
        { id: 'save', label: 'Salvar projeto no navegador', shortcut: 'Ctrl+S', icon: Save, onClick: props.onSaveProjectLocal, dividerBefore: true },
        { id: 'projects', label: 'Meus projetos salvos', icon: Files, onClick: props.onOpenProjectsPanel },
        { id: 'save-file', label: 'Baixar arquivo editável (.pdfpro.json)', icon: FileDown, onClick: props.onExportProjectFile, dividerBefore: true },
        { id: 'load-file', label: 'Importar arquivo editável (.pdfpro.json)', icon: FileUp, onClick: props.onImportProjectFile },
      ],
    },
    {
      key: 'editar',
      label: 'Editar',
      items: [
        { id: 'undo', label: 'Desfazer', shortcut: 'Ctrl+Z', icon: Undo2, onClick: props.onUndo, disabled: !props.canUndo },
        { id: 'redo', label: 'Refazer', shortcut: 'Ctrl+Y', icon: Redo2, onClick: props.onRedo, disabled: !props.canRedo },
        { id: 'dup', label: 'Duplicar selecionado', shortcut: 'Ctrl+D', icon: Copy, onClick: props.onDuplicateSelected, disabled: !props.hasSelection, dividerBefore: true },
        { id: 'sel-all', label: 'Selecionar tudo na página', shortcut: 'Ctrl+A', icon: LayoutGrid, onClick: props.onSelectAll },
        { id: 'del', label: 'Excluir selecionado', shortcut: 'Del', icon: Trash2, onClick: props.onDeleteSelected, disabled: !props.hasSelection, danger: true, dividerBefore: true },
        { id: 'keys', label: 'Atalhos de teclado', icon: Keyboard, onClick: props.onOpenShortcuts, dividerBefore: true },
      ],
    },
    {
      key: 'inserir',
      label: 'Inserir',
      items: [
        { id: 'h1', label: 'Título principal', icon: Type, onClick: () => props.onInsertText('heading') },
        { id: 'h2', label: 'Subtítulo', icon: Type, onClick: () => props.onInsertText('subtitle') },
        { id: 'body', label: 'Bloco de texto / parágrafo', icon: Type, onClick: () => props.onInsertText('body') },
        { id: 'img', label: 'Imagem ou logotipo', icon: ImagePlus, onClick: props.onInsertImage, dividerBefore: true },
        { id: 'rect', label: 'Retângulo', icon: Square, onClick: () => props.onInsertShape('rect'), dividerBefore: true },
        { id: 'rounded', label: 'Caixa arredondada', icon: Square, onClick: () => props.onInsertShape('rounded') },
        { id: 'circle', label: 'Círculo / elipse', icon: Circle, onClick: () => props.onInsertShape('circle') },
        { id: 'line', label: 'Linha divisória', icon: Minus, onClick: props.onInsertLine },
      ],
    },
    {
      key: 'pagina',
      label: 'Página',
      items: [
        { id: 'add-pg', label: 'Nova página em branco', icon: FilePlus2, onClick: props.onAddBlankPage },
        { id: 'dup-pg', label: 'Duplicar página atual', icon: Copy, onClick: props.onDuplicatePage },
        { id: 'rot-pg', label: 'Girar página 90°', icon: RotateCw, onClick: props.onRotatePage },
        { id: 'merge-pg', label: 'Inserir páginas de outro PDF', icon: FileStack, onClick: props.onMergePdf, dividerBefore: true },
        { id: 'org-pg', label: 'Organizar / separar páginas', icon: Scissors, onClick: props.onOpenOrganizer },
        { id: 'del-pg', label: 'Excluir página atual', icon: Trash2, onClick: props.onDeletePage, disabled: !props.hasMultiplePages, danger: true, dividerBefore: true },
      ],
    },
    {
      key: 'design',
      label: 'Design',
      items: [
        { id: 'tpl', label: 'Modelos profissionais prontos', icon: LayoutGrid, onClick: props.onOpenTemplates },
        { id: 'bg', label: 'Cor e fundo da página', icon: Palette, onClick: props.onOpenBackground },
        { id: 'layers', label: 'Painel de camadas', icon: Layers, onClick: props.onOpenLayers },
        { id: 'ai-gen', label: 'IA: Criar layout por descrição', icon: Sparkles, onClick: () => props.onOpenAi('generate'), dividerBefore: true },
        { id: 'ai-imp', label: 'IA: Melhorar aparência e alinhamento', icon: AlignCenterHorizontal, onClick: () => props.onOpenAi('improve') },
        { id: 'ai-pal', label: 'IA: Sugerir combinações de cores', icon: Palette, onClick: () => props.onOpenAi('palettes') },
        { id: 'ai-ocr', label: 'IA: Reconhecer texto (OCR)', icon: ScanText, onClick: () => props.onOpenAi('ocr') },
        { id: 'grid', label: 'Exibir grade de precisão', icon: Grid3x3, onClick: props.onToggleGrid, checked: props.showGrid, dividerBefore: true },
        { id: 'margins', label: 'Exibir margens seguras', icon: Square, onClick: props.onToggleMargins, checked: props.showMargins },
        { id: 'bleed', label: 'Exibir sangria de impressão (3 mm)', icon: Scissors, onClick: props.onToggleBleed, checked: props.showBleed },
        { id: 'theme', label: props.darkMode ? 'Mudar para tema claro' : 'Mudar para tema escuro', icon: props.darkMode ? Sun : Moon, onClick: props.onToggleDarkMode, dividerBefore: true },
      ],
    },
    {
      key: 'exportar',
      label: 'Exportar',
      items: [
        { id: 'exp-pdf', label: 'Salvar como PDF editável', icon: Download, onClick: () => props.onOpenExport('pdf-vector') },
        { id: 'exp-print', label: 'PDF para impressão (300 DPI + corte)', icon: Printer, onClick: () => props.onOpenExport('pdf-print') },
        { id: 'exp-png', label: 'Exportar páginas em PNG', icon: FileImage, onClick: () => props.onOpenExport('png'), dividerBefore: true },
        { id: 'exp-jpg', label: 'Exportar páginas em JPG', icon: FileImage, onClick: () => props.onOpenExport('jpg') },
        { id: 'exp-split', label: 'Separar e baixar páginas avulsas', icon: Scissors, onClick: props.onOpenOrganizer, dividerBefore: true },
        { id: 'quick-print', label: 'Imprimir página atual', shortcut: 'Ctrl+P', icon: Printer, onClick: props.onQuickPrint, dividerBefore: true },
      ],
    },
  ];

  return (
    <header className="h-12 shrink-0 bg-white dark:bg-[#11151C] border-b border-[#E2E5EB] dark:border-[#242B36] px-4 lg:px-5 flex items-center justify-between gap-8 z-40 select-none">
      {/* Zone 1: Clean single-line brand wordmark */}
      <a
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          setOpenMenu(null);
        }}
        className="font-[var(--font-display)] text-[15px] font-bold tracking-[-0.02em] text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
      >
        PDF Design Pro
      </a>

      {/* Zone 2: Clean single-line top menu links */}
      <nav
        ref={navRef}
        aria-label="Menu principal"
        className="flex items-center gap-0.5 sm:gap-1.5"
      >
        {menus.map((menu) => {
          const isOpen = openMenu === menu.key;
          const alignRight = menu.key === 'exportar' || menu.key === 'design';
          return (
            <div key={menu.key} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="menu"
                onClick={() => setOpenMenu(isOpen ? null : menu.key)}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== menu.key) setOpenMenu(menu.key);
                }}
                className={`px-2.5 sm:px-3 py-1.5 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isOpen
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                    : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]'
                }`}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div
                  role="menu"
                  className={`absolute top-full mt-1.5 w-72 bg-white dark:bg-[#161B24] border border-[#E2E5EB] dark:border-[#2A3240] rounded-lg shadow-xl py-1.5 z-50 ${
                    alignRight ? 'right-0' : 'left-0'
                  }`}
                >
                  {menu.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.id}>
                        {item.dividerBefore && (
                          <div className="my-1 border-t border-[#ECEEF2] dark:border-[#242B36]" />
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          disabled={item.disabled}
                          onClick={() => {
                            setOpenMenu(null);
                            item.onClick();
                          }}
                          className={`w-full px-3 py-2 text-left text-[13px] flex items-center justify-between gap-3 transition-colors ${
                            item.disabled
                              ? 'opacity-40 cursor-not-allowed text-[#64748B]'
                              : item.danger
                                ? 'text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25'
                                : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#222938]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0 opacity-75" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {item.checked && <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />}
                            {item.shortcut && (
                              <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                                {item.shortcut}
                              </span>
                            )}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Zone 3: Single high-intent primary CTA */}
      <button
        type="button"
        onClick={() => props.onOpenExport('pdf-print')}
        className="px-4 py-1.5 text-[13px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] rounded-md transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        Exportar
      </button>
    </header>
  );
}
