import { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Save,
  Grid3x3,
  FilePenLine,
  Upload,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
  RotateCw,
  Hand,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { CanvasElement, NativePdfTextBlock, StudioPage } from '../types/studio';
import type { PosicaoPan } from '../types/types';
import { clamp, ptToMm } from '../lib/layoutUtils';
import { calcularLimitesPan, calcularZoomAjuste } from '../services/pdfService';

interface DocumentStageProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  page: StudioPage;
  pageIndex: number;
  totalPages: number;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, commitHistory?: boolean) => void;
  onUpdateMultipleElements: (
    patches: Array<{ id: string; patch: Partial<CanvasElement> }>,
    commitHistory?: boolean,
  ) => void;
  onActivateNativePdfBlock: (block: NativePdfTextBlock) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onReorderLayer: (id: string, direction: 'front' | 'back' | 'up' | 'down') => void;
  onToggleLock: (id: string) => void;
  editPdfTextMode: boolean;
  onToggleEditPdfTextMode: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showMargins: boolean;
  showBleed: boolean;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  pan: PosicaoPan;
  onPanChange: (pan: PosicaoPan) => void;
  panMode: boolean;
  onTogglePanMode: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  renderPdfPage?: (canvas: HTMLCanvasElement, page: StudioPage, zoom: number) => Promise<boolean>;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  isDirty: boolean;
  isDraggingFile?: boolean;
  dragHandlers?: {
    onDragEnter: (e: React.DragEvent) => void;
    onDragOver: (e: React.DragEvent) => void;
    onDragLeave: (e: React.DragEvent) => void;
    onDrop: (e: React.DragEvent) => void;
  };
  onDropFiles: (files: FileList) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  kind: 'move' | 'resize' | 'rotate';
  startClientX: number;
  startClientY: number;
  handle?: ResizeHandle;
  primaryId: string;
  origins: Map<string, { x: number; y: number; width: number; height: number; rotation: number }>;
  centerX?: number;
  centerY?: number;
  moved: boolean;
}

interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
}

const SNAP_THRESHOLD = 5;

export function DocumentStage({
  projectName,
  onRenameProject,
  page,
  pageIndex,
  totalPages,
  selectedIds,
  onSelectIds,
  onUpdateElement,
  onUpdateMultipleElements,
  onActivateNativePdfBlock,
  onDeleteSelected,
  onDuplicateSelected,
  onReorderLayer,
  onToggleLock,
  editPdfTextMode,
  onToggleEditPdfTextMode,
  showGrid,
  onToggleGrid,
  showMargins,
  showBleed,
  zoom,
  onZoomChange,
  pan,
  onPanChange,
  panMode,
  onTogglePanMode,
  onPrevPage,
  onNextPage,
  renderPdfPage,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSaveProject,
  isDirty,
  isDraggingFile: externalDraggingFile,
  dragHandlers,
  onDropFiles,
}: DocumentStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectName);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [localDraggingFile, setLocalDraggingFile] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [pdfCanvasReady, setPdfCanvasReady] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; elementId: string } | null>(null);

  const isDraggingFile = externalDraggingFile ?? localDraggingFile;
  const effectivePanMode = panMode || spacePressed;

  useEffect(() => {
    setTitleDraft(projectName);
  }, [projectName]);

  // Clear inline text edit when page changes or element deselected
  useEffect(() => {
    if (editingTextId && !selectedIds.includes(editingTextId)) {
      setEditingTextId(null);
    }
  }, [selectedIds, editingTextId]);

  useEffect(() => {
    setEditingTextId(null);
    setContextMenu(null);
  }, [page.id]);

  // Fit page nicely on first load or when triggered
  const fitToViewport = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    const nextZoom = calcularZoomAjuste(page, vp.clientWidth, vp.clientHeight, 84, 64);
    onZoomChange(nextZoom);
    onPanChange({ x: 0, y: 0 });
  };

  // Hold Space bar to pan smoothly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;
      e.preventDefault();
      setSpacePressed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    const onBlur = () => setSpacePressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const pageObjRef = useRef(page);
  pageObjRef.current = page;

  // Re-render imported PDF page via PDF.js at sharp HiDPI scale when zoom or page changes
  useEffect(() => {
    if (!renderPdfPage || !page.pdfSourceId || typeof page.pdfPageIndex !== 'number') {
      setPdfCanvasReady(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const canvas = pdfCanvasRef.current;
      if (!canvas || cancelled) return;
      renderPdfPage(canvas, pageObjRef.current, zoom)
        .then((ok) => {
          if (!cancelled) setPdfCanvasReady(ok);
        })
        .catch(() => {
          if (!cancelled) setPdfCanvasReady(false);
        });
    }, 90);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [renderPdfPage, page.id, page.pdfSourceId, page.pdfPageIndex, zoom]);

  // Pan pointer move / up listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = panDragRef.current;
      if (!p) return;
      const vp = viewportRef.current;
      const raw = {
        x: p.origX + (e.clientX - p.startX),
        y: p.origY + (e.clientY - p.startY),
      };
      if (vp) {
        onPanChange(calcularLimitesPan(raw, page, zoom, vp.clientWidth, vp.clientHeight));
      } else {
        onPanChange(raw);
      }
    };
    const onUp = () => {
      if (!panDragRef.current) return;
      panDragRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [onPanChange, page, zoom]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fitToViewport();
    }, 40);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.width, page.height, page.rotation]);

  // Pointer move / up listeners for drag, resize, rotate
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const state = dragRef.current;
      if (!state) return;

      const dx = (e.clientX - state.startClientX) / zoom;
      const dy = (e.clientY - state.startClientY) / zoom;
      if (!state.moved && Math.hypot(dx, dy) > 1.5) {
        state.moved = true;
      }

      if (state.kind === 'move') {
        const primaryOrigin = state.origins.get(state.primaryId);
        if (!primaryOrigin) return;

        let snapDx = dx;
        let snapDy = dy;
        const nextGuides: SnapGuide[] = [];

        if (!e.altKey) {
          const targetX = primaryOrigin.x + dx;
          const targetY = primaryOrigin.y + dy;
          const targetCx = targetX + primaryOrigin.width / 2;
          const targetCy = targetY + primaryOrigin.height / 2;
          const targetR = targetX + primaryOrigin.width;
          const targetB = targetY + primaryOrigin.height;

          const margin = 48;
          const refXs = [0, margin, page.width / 2, page.width - margin, page.width];
          const refYs = [0, margin, page.height / 2, page.height - margin, page.height];

          for (const other of page.elements) {
            if (state.origins.has(other.id) || other.visible === false) continue;
            refXs.push(other.x, other.x + other.width / 2, other.x + other.width);
            refYs.push(other.y, other.y + other.height / 2, other.y + other.height);
          }

          let bestXDist = SNAP_THRESHOLD;
          for (const rx of refXs) {
            for (const candidate of [targetX, targetCx, targetR]) {
              const dist = Math.abs(candidate - rx);
              if (dist < bestXDist) {
                bestXDist = dist;
                snapDx = dx + (rx - candidate);
                nextGuides.push({ axis: 'x', pos: rx });
              }
            }
          }

          let bestYDist = SNAP_THRESHOLD;
          for (const ry of refYs) {
            for (const candidate of [targetY, targetCy, targetB]) {
              const dist = Math.abs(candidate - ry);
              if (dist < bestYDist) {
                bestYDist = dist;
                snapDy = dy + (ry - candidate);
                nextGuides.push({ axis: 'y', pos: ry });
              }
            }
          }
        }

        setGuides(nextGuides.slice(-2));
        const patches: Array<{ id: string; patch: Partial<CanvasElement> }> = [];
        state.origins.forEach((orig, id) => {
          patches.push({
            id,
            patch: {
              x: Math.round((orig.x + snapDx) * 10) / 10,
              y: Math.round((orig.y + snapDy) * 10) / 10,
            },
          });
        });
        onUpdateMultipleElements(patches, false);
      } else if (state.kind === 'resize' && state.handle) {
        const orig = state.origins.get(state.primaryId);
        if (!orig) return;

        let { x, y, width, height } = orig;
        const minSize = 12;
        const h = state.handle;

        if (h.includes('e')) {
          width = Math.max(minSize, orig.width + dx);
        }
        if (h.includes('s')) {
          height = Math.max(minSize, orig.height + dy);
        }
        if (h.includes('w')) {
          const nw = Math.max(minSize, orig.width - dx);
          x = orig.x + (orig.width - nw);
          width = nw;
        }
        if (h.includes('n')) {
          const nh = Math.max(minSize, orig.height - dy);
          y = orig.y + (orig.height - nh);
          height = nh;
        }

        if (e.shiftKey && h.length === 2) {
          const aspect = orig.width / Math.max(1, orig.height);
          height = Math.max(minSize, width / aspect);
        }

        onUpdateElement(
          state.primaryId,
          {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
          },
          false,
        );
      } else if (state.kind === 'rotate' && state.centerX !== undefined && state.centerY !== undefined) {
        const angleRad = Math.atan2(e.clientY - state.centerY, e.clientX - state.centerX);
        let deg = Math.round((angleRad * 180) / Math.PI + 90);
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        onUpdateElement(state.primaryId, { rotation: ((deg % 360) + 360) % 360 }, false);
      }
    };

    const onPointerUp = () => {
      const state = dragRef.current;
      if (!state) return;
      dragRef.current = null;
      setGuides([]);
      if (state.moved) {
        // Commit history snapshot cleanly
        const primary = page.elements.find((el) => el.id === state.primaryId);
        if (primary) {
          onUpdateElement(state.primaryId, { x: primary.x }, true);
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [zoom, page.width, page.height, page.elements, onUpdateElement, onUpdateMultipleElements]);

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [contextMenu]);

  const startMove = (e: React.PointerEvent, el: CanvasElement) => {
    if (effectivePanMode || e.button === 1) return;
    if (e.button !== 0 || editingTextId === el.id) return;
    e.stopPropagation();
    setContextMenu(null);

    let nextSelected = selectedIds;
    if (e.shiftKey) {
      nextSelected = selectedIds.includes(el.id)
        ? selectedIds.filter((id) => id !== el.id)
        : [...selectedIds, el.id];
      onSelectIds(nextSelected);
    } else if (!selectedIds.includes(el.id)) {
      nextSelected = [el.id];
      onSelectIds(nextSelected);
    }

    if (el.locked) return;

    const origins = new Map<string, { x: number; y: number; width: number; height: number; rotation: number }>();
    for (const item of page.elements) {
      if (nextSelected.includes(item.id) && !item.locked) {
        origins.set(item.id, {
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
          rotation: item.rotation ?? 0,
        });
      }
    }

    dragRef.current = {
      kind: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      primaryId: el.id,
      origins,
      moved: false,
    };
  };

  const startResize = (e: React.PointerEvent, el: CanvasElement, handle: ResizeHandle) => {
    e.stopPropagation();
    if (el.locked) return;
    const origins = new Map([[el.id, { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation ?? 0 }]]);
    dragRef.current = {
      kind: 'resize',
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      primaryId: el.id,
      origins,
      moved: false,
    };
  };

  const startRotate = (e: React.PointerEvent, el: CanvasElement) => {
    e.stopPropagation();
    if (el.locked || !pageRef.current) return;
    const rect = pageRef.current.getBoundingClientRect();
    const centerX = rect.left + (el.x + el.width / 2) * zoom;
    const centerY = rect.top + (el.y + el.height / 2) * zoom;
    const origins = new Map([[el.id, { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation ?? 0 }]]);
    dragRef.current = {
      kind: 'rotate',
      startClientX: e.clientX,
      startClientY: e.clientY,
      primaryId: el.id,
      origins,
      centerX,
      centerY,
      moved: false,
    };
  };

  const nativeBlocksCount = page.nativeTextBlocks?.filter((b) => !b.edited).length ?? 0;
  const hasNativePdf = Boolean(page.pdfRasterUrl);
  const rotated = page.rotation === 90 || page.rotation === 270;
  const effW = rotated ? page.height : page.width;
  const effH = rotated ? page.width : page.height;

  const handles: Array<{ id: ResizeHandle; style: React.CSSProperties; cursor: string }> = [
    { id: 'nw', style: { top: -5, left: -5 }, cursor: 'nwse-resize' },
    { id: 'n', style: { top: -5, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
    { id: 'ne', style: { top: -5, right: -5 }, cursor: 'nesw-resize' },
    { id: 'e', style: { top: '50%', right: -5, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
    { id: 'se', style: { bottom: -5, right: -5 }, cursor: 'nwse-resize' },
    { id: 's', style: { bottom: -5, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
    { id: 'sw', style: { bottom: -5, left: -5 }, cursor: 'nesw-resize' },
    { id: 'w', style: { top: '50%', left: -5, transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
      {/* Compact Workspace Sub-bar (Document name, Undo/Redo, Save, Native PDF Text Toggle, Zoom) */}
      <div className="h-10 shrink-0 bg-[#F8F9FB] dark:bg-[#141922] border-b border-[#E2E5EB] dark:border-[#242B36] px-3 flex items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-2 min-w-0">
          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                setEditingTitle(false);
                if (titleDraft.trim()) onRenameProject(titleDraft.trim());
                else setTitleDraft(projectName);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setEditingTitle(false);
                  if (titleDraft.trim()) onRenameProject(titleDraft.trim());
                } else if (e.key === 'Escape') {
                  setEditingTitle(false);
                  setTitleDraft(projectName);
                }
              }}
              className="text-[12px] font-medium px-2 py-0.5 rounded border border-[#1D4ED8] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white w-48"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              title="Clique para renomear o projeto"
              className="text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] truncate max-w-[200px] px-1.5 py-0.5 rounded hover:bg-[#ECEEF2] dark:hover:bg-[#1F2733] transition-colors"
            >
              {projectName}
            </button>
          )}

          <div className="hidden md:flex items-center gap-0.5 pl-1 border-l border-[#CBD5E1] dark:border-[#2C3545]">
            <button
              type="button"
              onClick={onPrevPage}
              disabled={pageIndex <= 0}
              title="Página anterior (PageUp)"
              className="p-1 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A] disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] px-1 whitespace-nowrap">
              {pageIndex + 1}/{totalPages}
            </span>
            <button
              type="button"
              onClick={onNextPage}
              disabled={pageIndex >= totalPages - 1}
              title="Próxima página (PageDown)"
              className="p-1 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A] disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] hidden xl:inline font-mono tabular-nums whitespace-nowrap">
            · {ptToMm(effW)}×{ptToMm(effH)} mm
          </span>
        </div>

        {/* Center Undo/Redo + Save + Edit PDF Text */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Y)"
            className="p-1.5 rounded text-[#334155] dark:text-[#CBD5E1] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#CBD5E1] dark:bg-[#2C3545] mx-1" />

          <button
            type="button"
            onClick={onSaveProject}
            title="Salvar projeto (Ctrl+S)"
            className={`px-2.5 py-1 text-[12px] font-medium rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isDirty
                ? 'text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1D4ED8]/15 hover:bg-[#DBEAFE]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isDirty ? 'Salvar' : 'Salvo'}</span>
          </button>

          {hasNativePdf && (
            <>
              <div className="w-px h-4 bg-[#CBD5E1] dark:bg-[#2C3545] mx-1" />
              <button
                type="button"
                onClick={onToggleEditPdfTextMode}
                title="Clique nos textos originais do PDF para editar diretamente"
                className={`px-2.5 py-1 text-[12px] font-medium rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  editPdfTextMode
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#1E293B] dark:text-[#E2E8F0] bg-white dark:bg-[#1D2430] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#1D4ED8]'
                }`}
              >
                <FilePenLine className="w-3.5 h-3.5" />
                <span>Editar texto PDF</span>
                {nativeBlocksCount > 0 && (
                  <span className="font-mono tabular-nums text-[11px] opacity-80">
                    ({nativeBlocksCount})
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        {/* Right Pan + Grid + Zoom */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePanMode}
            title="Ferramenta Mão / Pan (ou segure Espaço e arraste)"
            aria-pressed={effectivePanMode}
            className={`p-1.5 rounded transition-colors ${
              effectivePanMode
                ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleGrid}
            title="Mostrar/ocultar grade"
            className={`p-1.5 rounded transition-colors ${
              showGrid
                ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(clamp(Math.round((zoom - 0.1) * 100) / 100, 0.25, 3))}
            title="Diminuir zoom"
            className="p-1.5 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(clamp(Math.round((zoom + 0.1) * 100) / 100, 0.25, 3))}
            title="Aumentar zoom"
            className="p-1.5 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToViewport}
            title="Ajustar página à tela"
            className="p-1.5 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242C3A]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Pasteboard */}
      <div
        ref={viewportRef}
        onPointerDown={(e) => {
          if (effectivePanMode || e.button === 1) {
            e.preventDefault();
            panDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: pan.x,
              origY: pan.y,
            };
            setIsPanning(true);
            setContextMenu(null);
            return;
          }
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.pasteboard === 'true') {
            onSelectIds([]);
            setEditingTextId(null);
            setContextMenu(null);
          }
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.08 : -0.08;
            onZoomChange(clamp(Math.round((zoom + delta) * 100) / 100, 0.25, 3));
          }
        }}
        onDragEnter={(e) => {
          if (dragHandlers) {
            dragHandlers.onDragEnter(e);
          } else if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setLocalDraggingFile(true);
          }
        }}
        onDragOver={(e) => {
          if (dragHandlers) {
            dragHandlers.onDragOver(e);
          } else if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setLocalDraggingFile(true);
          }
        }}
        onDragLeave={(e) => {
          if (dragHandlers) {
            dragHandlers.onDragLeave(e);
          } else if (e.currentTarget === e.target) {
            setLocalDraggingFile(false);
          }
        }}
        onDrop={(e) => {
          if (dragHandlers) {
            dragHandlers.onDrop(e);
          } else {
            e.preventDefault();
            setLocalDraggingFile(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              onDropFiles(e.dataTransfer.files);
            }
          }
        }}
        className={`flex-1 overflow-auto studio-pasteboard studio-scroll flex items-center justify-center p-10 relative ${
          isPanning ? 'cursor-grabbing' : effectivePanMode ? 'cursor-grab' : ''
        }`}
      >
        {/* Outer visual wrapper accounting for zoom, pan & rotation */}
        <div
          data-pasteboard="true"
          className="relative flex items-center justify-center shrink-0"
          style={{
            width: Math.round(effW * zoom),
            height: Math.round(effH * zoom),
            transform: pan.x !== 0 || pan.y !== 0 ? `translate3d(${pan.x}px, ${pan.y}px, 0)` : undefined,
          }}
        >
          {/* Optional Print Bleed Outer Outline */}
          {showBleed && (
            <div
              className="pointer-events-none absolute border border-dashed border-[#DC2626]/70"
              style={{
                inset: -Math.round(8.5 * zoom),
              }}
            />
          )}

          {/* Crisp Document Paper */}
          <div
            ref={pageRef}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                onSelectIds([]);
                setEditingTextId(null);
              }
            }}
            className="relative shadow-[0_14px_40px_rgba(15,23,42,0.14)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)] overflow-hidden"
            style={{
              width: page.width,
              height: page.height,
              backgroundColor: page.backgroundColor || '#FFFFFF',
              backgroundImage: page.backgroundGradient || undefined,
              transform: `scale(${zoom}) rotate(${page.rotation}deg)`,
              transformOrigin: 'center center',
            }}
          >
            {/* Background Image */}
            {page.backgroundImage && (
              <img
                src={page.backgroundImage}
                alt="Fundo da página"
                referrerPolicy="no-referrer"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover"
                style={{ opacity: page.backgroundOpacity ?? 1 }}
              />
            )}

            {/* Imported PDF Real Raster Base + Live High-DPI PDF.js Canvas */}
            {page.pdfRasterUrl && (
              <img
                src={page.pdfRasterUrl}
                alt={`Conteúdo PDF — ${page.name}`}
                referrerPolicy="no-referrer"
                className="pointer-events-none select-none absolute inset-0 w-full h-full"
                style={{ objectFit: 'fill' }}
              />
            )}
            {page.pdfSourceId && typeof page.pdfPageIndex === 'number' && (
              <canvas
                ref={pdfCanvasRef}
                aria-hidden="true"
                className={`pointer-events-none select-none absolute inset-0 w-full h-full transition-opacity duration-150 ${
                  pdfCanvasReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}

            {/* Optional Precision Grid Overlay */}
            {showGrid && (
              <div className="pointer-events-none absolute inset-0 studio-page-grid z-[1]" />
            )}

            {/* Optional Safe Margin Guides */}
            {showMargins && (
              <div
                className="pointer-events-none absolute border border-dashed border-[#1D4ED8]/35 z-[2]"
                style={{
                  inset: Math.round(Math.min(page.width, page.height) * 0.06),
                }}
              />
            )}

            {/* Mask original PDF text rectangles for edited native blocks */}
            {page.elements.map((el) => {
              if (el.visible === false || !el.isNativePdfEdit || !el.maskRect) return null;
              return (
                <div
                  key={`mask_${el.id}`}
                  className="pointer-events-none absolute z-[3]"
                  style={{
                    left: el.maskRect.x - 1.5,
                    top: el.maskRect.y - 1.5,
                    width: el.maskRect.width + 3,
                    height: el.maskRect.height + 3,
                    backgroundColor: el.maskRect.color || '#FFFFFF',
                  }}
                />
              );
            })}

            {/* Interactive Native PDF Text Boxes (click any existing PDF text to edit in place!) */}
            {editPdfTextMode &&
              page.nativeTextBlocks?.map((block) => {
                if (block.edited) return null;
                return (
                  <button
                    key={block.id}
                    type="button"
                    title={`Clique para editar: "${block.text}"`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onActivateNativePdfBlock(block);
                    }}
                    className="absolute z-[15] border border-[#1D4ED8]/55 bg-[#1D4ED8]/[0.06] hover:bg-[#1D4ED8]/[0.16] hover:border-[#1D4ED8] rounded-[2px] transition-colors cursor-text"
                    style={{
                      left: block.x - 2,
                      top: block.y - 1,
                      width: block.width + 4,
                      height: block.height + 2,
                    }}
                  />
                );
              })}

            {/* Canvas Design Elements */}
            {page.elements.map((el) => {
              if (el.visible === false) return null;
              const isSelected = selectedIds.includes(el.id);
              const isSingleSelected = isSelected && selectedIds.length === 1;
              const isEditing = editingTextId === el.id;

              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => startMove(e, el)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (el.type === 'text' && !el.locked) {
                      setEditingTextId(el.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!selectedIds.includes(el.id)) onSelectIds([el.id]);
                    setContextMenu({ x: e.clientX, y: e.clientY, elementId: el.id });
                  }}
                  className={`absolute group ${
                    el.locked ? 'cursor-default' : isEditing ? 'cursor-text' : 'cursor-move'
                  }`}
                  style={{
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                    opacity: el.opacity ?? 1,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                    zIndex: isSelected ? 20 : 10,
                    boxShadow:
                      el.shadow && el.type !== 'line' && el.shapeKind !== 'triangle' && el.shapeKind !== 'star' && el.shapeKind !== 'arrow'
                        ? '0 8px 24px rgba(15, 23, 42, 0.18)'
                        : undefined,
                    borderRadius: el.type === 'image' || el.shapeKind === 'rounded' || el.shapeKind === 'rect' ? el.borderRadius ?? 0 : undefined,
                  }}
                >
                  {/* SHAPE */}
                  {el.type === 'shape' && renderShapeSvgOrBox(el)}

                  {/* LINE */}
                  {el.type === 'line' && (
                    <div className="w-full h-full flex items-center">
                      <div
                        className="w-full"
                        style={{
                          borderTop: `${el.strokeWidth ?? 2}px ${el.lineStyle ?? 'solid'} ${el.stroke || '#0F172A'}`,
                        }}
                      />
                    </div>
                  )}

                  {/* IMAGE */}
                  {el.type === 'image' && el.src && (
                    <div
                      className="w-full h-full overflow-hidden bg-[#E2E8F0]"
                      style={{
                        borderRadius: el.borderRadius ?? 0,
                        border:
                          el.stroke && el.stroke !== 'transparent' && (el.strokeWidth ?? 0) > 0
                            ? `${el.strokeWidth}px solid ${el.stroke}`
                            : undefined,
                      }}
                    >
                      <img
                        src={el.src}
                        alt={el.name}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full h-full select-none pointer-events-none"
                        style={{
                          objectFit: el.objectFit || 'cover',
                          filter: `brightness(${el.brightness ?? 100}%) contrast(${el.contrast ?? 100}%) grayscale(${el.grayscale ?? 0}%)`,
                        }}
                      />
                    </div>
                  )}

                  {/* TEXT */}
                  {el.type === 'text' &&
                    (isEditing ? (
                      <textarea
                        autoFocus
                        value={el.text ?? ''}
                        onChange={(e) => onUpdateElement(el.id, { text: e.target.value }, false)}
                        onBlur={() => {
                          setEditingTextId(null);
                          onUpdateElement(el.id, { text: el.text ?? '' }, true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingTextId(null);
                            onUpdateElement(el.id, { text: el.text ?? '' }, true);
                          }
                          e.stopPropagation();
                        }}
                        className="w-full h-full resize-none border-none outline-none bg-transparent overflow-hidden"
                        style={{
                          fontFamily: `"${el.fontFamily || 'DM Sans'}", sans-serif`,
                          fontSize: el.fontSize ?? 14,
                          fontWeight: el.fontWeight ?? '400',
                          fontStyle: el.fontStyle ?? 'normal',
                          textDecoration: el.textDecoration ?? 'none',
                          textAlign: el.textAlign ?? 'left',
                          lineHeight: el.lineHeight ?? 1.35,
                          letterSpacing: el.letterSpacing ?? 0,
                          color: el.color || '#111827',
                          backgroundColor: el.textBackground || 'transparent',
                          padding: el.textPadding ?? 0,
                          borderRadius: el.borderRadius ?? 0,
                        }}
                      />
                    ) : (
                      <div
                        className="w-full h-full select-none whitespace-pre-wrap break-words overflow-hidden"
                        style={{
                          fontFamily: `"${el.fontFamily || 'DM Sans'}", sans-serif`,
                          fontSize: el.fontSize ?? 14,
                          fontWeight: el.fontWeight ?? '400',
                          fontStyle: el.fontStyle ?? 'normal',
                          textDecoration: el.textDecoration ?? 'none',
                          textAlign: el.textAlign ?? 'left',
                          lineHeight: el.lineHeight ?? 1.35,
                          letterSpacing: el.letterSpacing ?? 0,
                          color: el.color || '#111827',
                          backgroundColor: el.textBackground || 'transparent',
                          padding: el.textPadding ?? 0,
                          borderRadius: el.borderRadius ?? 0,
                        }}
                      >
                        {el.text || 'Clique duas vezes para editar'}
                      </div>
                    ))}

                  {/* Hover subtle outline */}
                  {!isSelected && (
                    <div className="pointer-events-none absolute inset-0 border border-transparent group-hover:border-[#1D4ED8]/45 transition-colors" />
                  )}

                  {/* Active Selection Box & Handles */}
                  {isSelected && (
                    <div
                      className={`pointer-events-none absolute -inset-px border-[1.5px] ${
                        el.locked ? 'border-[#64748B] border-dashed' : 'border-[#1D4ED8]'
                      }`}
                    />
                  )}

                  {isSingleSelected && !el.locked && !isEditing && (
                    <>
                      {handles.map((h) => (
                        <div
                          key={h.id}
                          onPointerDown={(e) => startResize(e, el, h.id)}
                          className="absolute w-2.5 h-2.5 bg-white border-[1.5px] border-[#1D4ED8] rounded-[2px] shadow-xs z-30"
                          style={{
                            ...h.style,
                            cursor: h.cursor,
                            transform: `${h.style.transform || ''} scale(${1 / Math.max(0.55, Math.min(1.4, zoom))})`,
                          }}
                        />
                      ))}

                      {/* Rotate handle */}
                      <div
                        onPointerDown={(e) => startRotate(e, el)}
                        title="Arraste para girar (Shift = 15°)"
                        className="absolute -bottom-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white border border-[#1D4ED8] text-[#1D4ED8] shadow-sm flex items-center justify-center cursor-grab active:cursor-grabbing z-30"
                      >
                        <RotateCw className="w-2.5 h-2.5" />
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Smart Magnetic Alignment Guides */}
            {guides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${idx}`}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#1D4ED8] z-40"
                  style={{ left: g.pos }}
                />
              ) : (
                <div
                  key={`gy_${idx}`}
                  className="pointer-events-none absolute left-0 right-0 h-px bg-[#1D4ED8] z-40"
                  style={{ top: g.pos }}
                />
              ),
            )}
          </div>
        </div>

        {/* Drag-and-drop PDF / Image Overlay */}
        {isDraggingFile && (
          <div className="absolute inset-4 bg-[#1D4ED8]/10 backdrop-blur-[2px] border-2 border-dashed border-[#1D4ED8] rounded-xl flex flex-col items-center justify-center gap-2 z-50 pointer-events-none">
            <div className="w-12 h-12 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shadow-lg">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-[15px] font-semibold text-[#0F172A] dark:text-white">
              Solte aqui seu PDF ou imagem
            </p>
            <p className="text-[12px] text-[#475569] dark:text-[#CBD5E1]">
              Suporta arquivos PDF, PNG, JPG, WEBP e SVG
            </p>
          </div>
        )}
      </div>

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed w-52 bg-white dark:bg-[#161B24] border border-[#E2E5EB] dark:border-[#2A3240] rounded-lg shadow-xl py-1 z-50 text-[12.5px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button
            type="button"
            onClick={() => {
              onDuplicateSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#222938]"
          >
            <Copy className="w-3.5 h-3.5 opacity-70" /> Duplicar
          </button>
          <button
            type="button"
            onClick={() => {
              onReorderLayer(contextMenu.elementId, 'front');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#222938]"
          >
            <ArrowUp className="w-3.5 h-3.5 opacity-70" /> Trazer para frente
          </button>
          <button
            type="button"
            onClick={() => {
              onReorderLayer(contextMenu.elementId, 'back');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#222938]"
          >
            <ArrowDown className="w-3.5 h-3.5 opacity-70" /> Enviar para trás
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleLock(contextMenu.elementId);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#222938]"
          >
            {page.elements.find((e) => e.id === contextMenu.elementId)?.locked ? (
              <>
                <Unlock className="w-3.5 h-3.5 opacity-70" /> Desbloquear
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 opacity-70" /> Bloquear
              </>
            )}
          </button>
          <div className="my-1 border-t border-[#ECEEF2] dark:border-[#242B36]" />
          <button
            type="button"
            onClick={() => {
              onDeleteSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25"
          >
            <Trash2 className="w-3.5 h-3.5" /> Excluir
          </button>
        </div>
      )}
    </div>
  );
}

function renderShapeSvgOrBox(el: CanvasElement) {
  const kind = el.shapeKind || 'rect';
  const fill = el.fill || 'transparent';
  const stroke = el.stroke || 'transparent';
  const strokeWidth = el.strokeWidth ?? 0;

  if (kind === 'circle') {
    return (
      <div
        className="w-full h-full rounded-full"
        style={{
          backgroundColor: fill,
          border: stroke !== 'transparent' && strokeWidth > 0 ? `${strokeWidth}px solid ${stroke}` : undefined,
        }}
      />
    );
  }
  if (kind === 'triangle') {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
        <polygon
          points="50,2 98,98 2,98"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === 'star') {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
        <polygon
          points="50,4 63,36 98,38 71,60 79,95 50,76 21,95 29,60 2,38 37,36"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (kind === 'arrow') {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
        <polygon
          points="0,31 65,31 65,4 100,50 65,96 65,69 0,69"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  return (
    <div
      className="w-full h-full"
      style={{
        backgroundColor: fill,
        borderRadius: el.borderRadius ?? (kind === 'rounded' ? 8 : 0),
        border: stroke !== 'transparent' && strokeWidth > 0 ? `${strokeWidth}px solid ${stroke}` : undefined,
      }}
    />
  );
}
