import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActiveSelection,
  Canvas as FabricCanvas,
  Ellipse,
  FabricImage,
  FabricObject,
  Line,
  Polygon,
  Rect,
  Shadow,
  Textbox,
  Triangle,
  util as fabricUtil,
} from 'fabric';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid3x3,
  FilePenLine,
  Save,
  Copy,
  Trash2,
  Lock,
  Unlock,
  ArrowUpToLine,
  ArrowDownToLine,
  Upload,
  Hand,
  ChevronLeft,
  ChevronRight,
  Magnet,
} from 'lucide-react';
import type { CanvasElement, NativePdfTextBlock, StudioPage, ToolPanelId } from '../types/studio';
import type { PosicaoPan } from '../types/types';
import { getEffectivePageSize, ptToMm } from '../lib/layoutUtils';
import {
  calcularGuiasSnap,
  desenharGuiasNoCanvas,
  obterMargensPagina,
  SNAP_TOLERANCE_DEFAULT,
  type GuiaSnap,
} from '../lib/snapGuides';
import { calcularZoomAjuste, limitarZoom } from '../services/pdfService';

type TaggedFabricObject = FabricObject & {
  elementId?: string;
  isCompanion?: boolean;
};

const imageElementCache = new Map<string, HTMLImageElement>();

function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageElementCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      imageElementCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Falha ao carregar imagem: ${src}`));
    img.src = src;
  });
}

function buildFilteredImageSource(
  img: HTMLImageElement,
  brightness: number,
  contrast: number,
  grayscale: number,
): HTMLImageElement | HTMLCanvasElement {
  if (brightness === 100 && contrast === 100 && grayscale === 0) {
    return img;
  }
  const off = document.createElement('canvas');
  off.width = Math.max(1, img.naturalWidth || img.width);
  off.height = Math.max(1, img.naturalHeight || img.height);
  const ctx = off.getContext('2d');
  if (!ctx) return img;
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) grayscale(${grayscale}%)`;
  ctx.drawImage(img, 0, 0, off.width, off.height);
  return off;
}

function buildStarPoints(w: number, h: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2;
  const ry = h / 2;
  for (let i = 0; i < 10; i++) {
    const ratio = i % 2 === 0 ? 1 : 0.42;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    pts.push({
      x: cx + Math.cos(angle) * rx * ratio,
      y: cy + Math.sin(angle) * ry * ratio,
    });
  }
  return pts;
}

function buildArrowPoints(w: number, h: number): Array<{ x: number; y: number }> {
  return [
    { x: 0, y: h * 0.28 },
    { x: w * 0.62, y: h * 0.28 },
    { x: w * 0.62, y: 0 },
    { x: w, y: h * 0.5 },
    { x: w * 0.62, y: h },
    { x: w * 0.62, y: h * 0.72 },
    { x: 0, y: h * 0.72 },
  ];
}

function applySelectionStyle(obj: TaggedFabricObject, locked: boolean): void {
  obj.set({
    originX: 'left',
    originY: 'top',
    borderColor: locked ? '#D97706' : '#1D4ED8',
    borderDashArray: locked ? [4, 3] : undefined,
    borderScaleFactor: 1.5,
    cornerColor: '#FFFFFF',
    cornerStrokeColor: '#1D4ED8',
    cornerStyle: 'rect',
    cornerSize: 8,
    touchCornerSize: 16,
    transparentCorners: false,
    padding: 1,
    selectable: true,
    evented: true,
    lockMovementX: locked,
    lockMovementY: locked,
    lockScalingX: locked,
    lockScalingY: locked,
    lockRotation: locked,
    hasControls: !locked,
  });
}

function makeDropShadow(enabled?: boolean): Shadow | null {
  if (!enabled) return null;
  return new Shadow({
    color: 'rgba(15, 23, 42, 0.22)',
    blur: 14,
    offsetX: 0,
    offsetY: 5,
  });
}

export interface EditorCanvasProps {
  projectName: string;
  onRenameProject: (name: string) => void;
  page: StudioPage;
  pageIndex: number;
  totalPages: number;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, commit?: boolean) => void;
  onUpdateMultipleElements: (
    patches: Array<{ id: string; patch: Partial<CanvasElement> }>,
    commit?: boolean,
  ) => void;
  onActivateNativePdfBlock: (block: NativePdfTextBlock) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onReorderLayer: (id: string, dir: 'front' | 'back' | 'up' | 'down') => void;
  onToggleLock: (id: string) => void;
  activeTool: ToolPanelId;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  snapMarginPt: number;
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

export function EditorCanvas(props: EditorCanvasProps) {
  const {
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
    activeTool,
    snapEnabled,
    onToggleSnap,
    snapMarginPt,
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
  } = props;

  const viewportRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const fabricElRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<FabricCanvas | null>(null);

  const syncingFromStoreRef = useRef(false);
  const isInteractingRef = useRef(false);
  const isEditingTextRef = useRef(false);
  const syncVersionRef = useRef(0);
  const activeGuidesRef = useRef<GuiaSnap[]>([]);

  const pageRef = useRef(page);
  pageRef.current = page;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const snapEnabledRef = useRef(snapEnabled);
  snapEnabledRef.current = snapEnabled;
  const snapMarginRef = useRef(snapMarginPt);
  snapMarginRef.current = snapMarginPt;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;

  const callbacksRef = useRef({
    onSelectIds,
    onUpdateElement,
    onUpdateMultipleElements,
  });
  callbacksRef.current = {
    onSelectIds,
    onUpdateElement,
    onUpdateMultipleElements,
  };

  const [pdfCanvasReady, setPdfCanvasReady] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(projectName);
  const [localDraggingFile, setLocalDraggingFile] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    elementId: string;
  } | null>(null);

  useEffect(() => {
    setNameDraft(projectName);
  }, [projectName]);

  const isHandActive = panMode || spacePressed || activeTool === 'hand';
  const isZoomToolActive = activeTool === 'zoom' && !isHandActive;
  const isDraggingFile = Boolean(externalDraggingFile || localDraggingFile);

  const effSize = getEffectivePageSize(page);
  const pagePxW = Math.max(1, Math.round(page.width * zoom));
  const pagePxH = Math.max(1, Math.round(page.height * zoom));
  const effPxW = Math.max(1, Math.round(effSize.width * zoom));
  const effPxH = Math.max(1, Math.round(effSize.height * zoom));
  const margens = obterMargensPagina(page.width, page.height, snapMarginPt);

  // Atalho tecla Espaço para ativar pan temporário (fora de campos de texto e edição Fabric)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isEditingTextRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSpacePressed(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setIsPanning(false);
        panDragRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Fecha menu de contexto ao clicar fora
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [contextMenu]);

  // Zoom para caber na área visível
  const handleFitZoom = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fit = calcularZoomAjuste(pageRef.current, vp.clientWidth, vp.clientHeight);
    onZoomChange(fit);
    onPanChange({ x: 0, y: 0 });
  }, [onPanChange, onZoomChange]);

  // Ctrl + Scroll para Zoom suave
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        onZoomChange(limitarZoom(zoomRef.current + delta));
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [onZoomChange]);

  // Renderização PDF.js em alta resolução no <canvas> de fundo (sem re-renderizar durante arraste)
  useEffect(() => {
    const canvas = pdfCanvasRef.current;
    if (!canvas || !renderPdfPage || !page.pdfSourceId || typeof page.pdfPageIndex !== 'number') {
      setPdfCanvasReady(false);
      return;
    }
    let cancelled = false;
    renderPdfPage(canvas, pageRef.current, zoom)
      .then((ok) => {
        if (!cancelled) setPdfCanvasReady(ok);
      })
      .catch(() => {
        if (!cancelled) setPdfCanvasReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [renderPdfPage, page.id, page.pdfSourceId, page.pdfPageIndex, zoom]);

  // Inicialização da instância única do Fabric.js Canvas
  useEffect(() => {
    const el = fabricElRef.current;
    if (!el) return;

    const fc = new FabricCanvas(el, {
      width: Math.max(1, Math.round(pageRef.current.width * zoomRef.current)),
      height: Math.max(1, Math.round(pageRef.current.height * zoomRef.current)),
      preserveObjectStacking: true,
      selection: true,
      selectionColor: 'rgba(29, 78, 216, 0.08)',
      selectionBorderColor: '#1D4ED8',
      selectionLineWidth: 1,
      backgroundColor: 'transparent',
      enableRetinaScaling: true,
      stopContextMenu: true,
      fireRightClick: true,
    });
    fc.setZoom(zoomRef.current);
    fabricRef.current = fc;

    const syncSelectionToStore = () => {
      if (syncingFromStoreRef.current) return;
      const active = fc.getActiveObjects() as TaggedFabricObject[];
      const ids = active
        .map((o) => o.elementId)
        .filter((id): id is string => Boolean(id));
      callbacksRef.current.onSelectIds(ids);
    };

    fc.on('selection:created', syncSelectionToStore);
    fc.on('selection:updated', syncSelectionToStore);
    fc.on('selection:cleared', () => {
      activeGuidesRef.current = [];
      syncSelectionToStore();
    });

    fc.on('text:editing:entered', () => {
      isEditingTextRef.current = true;
    });

    fc.on('text:editing:exited', (opt) => {
      isEditingTextRef.current = false;
      const target = opt.target as (Textbox & TaggedFabricObject) | undefined;
      if (!target?.elementId) return;
      const currentEl = pageRef.current.elements.find((item) => item.id === target.elementId);
      const nextText = target.text ?? '';
      const nextHeight = Math.max(
        currentEl?.height ?? 20,
        Math.ceil((target.height ?? 20) + (currentEl?.textPadding ?? 0) * 2),
      );
      callbacksRef.current.onUpdateElement(
        target.elementId,
        { text: nextText, height: nextHeight },
        true,
      );
    });

    // Snap magnético + guias de alinhamento em tempo real durante o arraste
    fc.on('object:moving', (opt) => {
      isInteractingRef.current = true;
      const target = opt.target as TaggedFabricObject | undefined;
      if (!target) return;

      const bypassSnap = Boolean((opt.e as MouseEvent | undefined)?.altKey);
      const activeObjs = fc.getActiveObjects() as TaggedFabricObject[];
      const ignorarIds = new Set(
        activeObjs
          .map((o) => o.elementId)
          .filter((id): id is string => Boolean(id)),
      );
      if (target.elementId) ignorarIds.add(target.elementId);

      const width = target.getScaledWidth();
      const height = target.getScaledHeight();
      const left = target.left ?? 0;
      const top = target.top ?? 0;

      const snap = calcularGuiasSnap({
        alvo: { left, top, width, height },
        elementos: pageRef.current.elements,
        ignorarIds,
        pageWidth: pageRef.current.width,
        pageHeight: pageRef.current.height,
        tolerancia: SNAP_TOLERANCE_DEFAULT / Math.max(0.4, zoomRef.current),
        margemPt: snapMarginRef.current,
        ativo: snapEnabledRef.current && !bypassSnap,
      });

      target.set({ left: snap.left, top: snap.top });
      activeGuidesRef.current = snap.guias;

      // Move fundo de destaque (badge) acompanhando o Textbox em tempo real
      if (target.elementId) {
        const companion = (fc.getObjects() as TaggedFabricObject[]).find(
          (o) => o.isCompanion && o.elementId === `bg:${target.elementId}`,
        );
        if (companion) {
          const elMeta = pageRef.current.elements.find((item) => item.id === target.elementId);
          const pad = elMeta?.textPadding ?? 0;
          companion.set({ left: snap.left - pad, top: snap.top - pad });
        }
      }
    });

    fc.on('object:scaling', () => {
      isInteractingRef.current = true;
    });

    fc.on('object:rotating', () => {
      isInteractingRef.current = true;
    });

    fc.on('mouse:up', () => {
      if (activeGuidesRef.current.length > 0) {
        activeGuidesRef.current = [];
        fc.requestRenderAll();
      }
      isInteractingRef.current = false;
    });

    // Sincronização de transformação (mover, redimensionar, rotacionar) -> Zustand
    fc.on('object:modified', (opt) => {
      activeGuidesRef.current = [];
      isInteractingRef.current = false;
      const target = opt.target as TaggedFabricObject | undefined;
      if (!target) return;

      if (target instanceof ActiveSelection) {
        const patches: Array<{ id: string; patch: Partial<CanvasElement> }> = [];
        const children = target.getObjects() as TaggedFabricObject[];
        for (const child of children) {
          if (!child.elementId) continue;
          const orig = pageRef.current.elements.find((item) => item.id === child.elementId);
          if (!orig || orig.locked) continue;
          const mat = child.calcTransformMatrix();
          const dec = fabricUtil.qrDecompose(mat);
          const pad = orig.type === 'text' ? orig.textPadding ?? 0 : 0;
          const newW = Math.max(
            10,
            Math.round((child.width ?? orig.width) * Math.abs(dec.scaleX) + pad * 2),
          );
          const newH = Math.max(
            orig.type === 'line' ? 6 : 8,
            Math.round((child.height ?? orig.height) * Math.abs(dec.scaleY) + pad * 2),
          );
          const tl = fabricUtil.transformPoint(
            { x: -(child.width ?? 0) / 2, y: -(child.height ?? 0) / 2 },
            mat,
          );
          patches.push({
            id: child.elementId,
            patch: {
              x: Math.round((tl.x - pad) * 10) / 10,
              y: Math.round((tl.y - pad) * 10) / 10,
              width: newW,
              height: newH,
              rotation: ((Math.round(dec.angle) % 360) + 360) % 360,
            },
          });
        }
        if (patches.length) {
          callbacksRef.current.onUpdateMultipleElements(patches, true);
        }
        return;
      }

      if (!target.elementId) return;
      const orig = pageRef.current.elements.find((item) => item.id === target.elementId);
      if (!orig || orig.locked) return;

      const angle = ((Math.round(target.angle ?? 0) % 360) + 360) % 360;

      if (orig.type === 'text') {
        const tb = target as Textbox;
        const pad = orig.textPadding ?? 0;
        const scaledW = Math.max(24, Math.round(tb.getScaledWidth() + pad * 2));
        const scaleY = tb.scaleY ?? 1;
        const nextFontSize =
          Math.abs(scaleY - 1) > 0.02
            ? Math.max(6, Math.min(180, Math.round((orig.fontSize ?? 14) * scaleY)))
            : orig.fontSize ?? 14;
        const scaledH = Math.max(
          16,
          Math.round((tb.height ?? orig.height) * scaleY + pad * 2),
        );
        tb.set({ scaleX: 1, scaleY: 1, width: Math.max(16, scaledW - pad * 2) });
        callbacksRef.current.onUpdateElement(
          orig.id,
          {
            x: Math.round(((tb.left ?? orig.x) - pad) * 10) / 10,
            y: Math.round(((tb.top ?? orig.y) - pad) * 10) / 10,
            width: scaledW,
            height: scaledH,
            fontSize: nextFontSize,
            rotation: angle,
            text: tb.text ?? orig.text,
          },
          true,
        );
        return;
      }

      if (orig.type === 'line') {
        const newW = Math.max(12, Math.round(target.getScaledWidth()));
        const sw = orig.strokeWidth ?? 2;
        const lineOffsetY = Math.max(0, (orig.height - sw) / 2);
        callbacksRef.current.onUpdateElement(
          orig.id,
          {
            x: Math.round((target.left ?? orig.x) * 10) / 10,
            y: Math.round(((target.top ?? orig.y) - lineOffsetY) * 10) / 10,
            width: newW,
            rotation: angle,
          },
          true,
        );
        return;
      }

      const newW = Math.max(10, Math.round(target.getScaledWidth()));
      const newH = Math.max(10, Math.round(target.getScaledHeight()));
      callbacksRef.current.onUpdateElement(
        orig.id,
        {
          x: Math.round((target.left ?? orig.x) * 10) / 10,
          y: Math.round((target.top ?? orig.y) * 10) / 10,
          width: newW,
          height: newH,
          rotation: angle,
        },
        true,
      );
    });

    // Menu de contexto com botão direito
    fc.on('mouse:down', (opt) => {
      const mouseEvent = opt.e as MouseEvent;
      if (mouseEvent.button !== 2) return;
      const target = opt.target as TaggedFabricObject | undefined;
      if (!target?.elementId) return;
      mouseEvent.preventDefault();
      fc.setActiveObject(target);
      fc.requestRenderAll();
      callbacksRef.current.onSelectIds([target.elementId]);
      setContextMenu({
        x: mouseEvent.clientX,
        y: mouseEvent.clientY,
        elementId: target.elementId,
      });
    });

    // Desenho das guias de snap sobre o canvas após cada frame
    fc.on('after:render', () => {
      if (!activeGuidesRef.current.length) return;
      const ctx = fc.getContext();
      desenharGuiasNoCanvas(ctx, activeGuidesRef.current, zoomRef.current);
    });

    return () => {
      fabricRef.current = null;
      void fc.dispose();
    };
  }, []);

  // Sincroniza dimensões e zoom do Fabric Canvas
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    fc.setDimensions({ width: pagePxW, height: pagePxH });
    fc.setZoom(zoom);
    fc.requestRenderAll();
  }, [pagePxW, pagePxH, zoom]);

  // Sincroniza modo interativo (Seleção vs Mão/Pan vs Zoom vs Edição direta PDF)
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc) return;
    const interactive = !isHandActive && !isZoomToolActive;
    fc.selection = interactive;
    fc.defaultCursor = isHandActive
      ? isPanning
        ? 'grabbing'
        : 'grab'
      : isZoomToolActive
        ? 'zoom-in'
        : 'default';
    fc.forEachObject((obj) => {
      const tagged = obj as TaggedFabricObject;
      if (tagged.isCompanion) {
        tagged.selectable = false;
        tagged.evented = false;
        return;
      }
      tagged.selectable = interactive;
      tagged.evented = interactive;
    });
    fc.requestRenderAll();
  }, [isHandActive, isPanning, isZoomToolActive]);

  // Sincroniza elementos da página (Zustand -> Fabric.js) mantendo ordem z-index exata
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc || isEditingTextRef.current) return;

    const myVersion = ++syncVersionRef.current;

    const rebuild = async () => {
      const built: TaggedFabricObject[] = [];

      for (const el of page.elements) {
        if (el.visible === false) continue;

        // Máscara de fundo para textos nativos editados do PDF
        if (el.maskRect) {
          const mask = new Rect({
            originX: 'left',
            originY: 'top',
            left: el.maskRect.x - 1,
            top: el.maskRect.y - 1,
            width: el.maskRect.width + 2,
            height: el.maskRect.height + 2,
            fill: el.maskRect.color || '#FFFFFF',
            strokeWidth: 0,
            selectable: false,
            evented: false,
          }) as TaggedFabricObject;
          mask.isCompanion = true;
          mask.elementId = `mask:${el.id}`;
          built.push(mask);
        }

        if (el.type === 'text') {
          const pad = el.textPadding ?? 0;
          if (el.textBackground && el.textBackground !== 'transparent') {
            const bgRect = new Rect({
              originX: 'left',
              originY: 'top',
              left: el.x,
              top: el.y,
              width: el.width,
              height: el.height,
              rx: el.borderRadius ?? 0,
              ry: el.borderRadius ?? 0,
              fill: el.textBackground,
              opacity: el.opacity ?? 1,
              angle: el.rotation ?? 0,
              selectable: false,
              evented: false,
              shadow: makeDropShadow(el.shadow),
            }) as TaggedFabricObject;
            bgRect.isCompanion = true;
            bgRect.elementId = `bg:${el.id}`;
            built.push(bgRect);
          }

          const fs = el.fontSize ?? 14;
          const tb = new Textbox(el.text ?? '', {
            originX: 'left',
            originY: 'top',
            left: el.x + pad,
            top: el.y + pad,
            width: Math.max(16, el.width - pad * 2),
            fontFamily: el.fontFamily || 'DM Sans',
            fontSize: fs,
            fontWeight: el.fontWeight || '400',
            fontStyle: el.fontStyle || 'normal',
            underline: el.textDecoration === 'underline',
            textAlign: el.textAlign || 'left',
            lineHeight: el.lineHeight ?? 1.28,
            charSpacing: Math.round(((el.letterSpacing ?? 0) * 1000) / Math.max(1, fs)),
            fill: el.color || '#0F172A',
            opacity: el.opacity ?? 1,
            angle: el.rotation ?? 0,
            editable: !el.locked,
            splitByGrapheme: false,
            shadow: !el.textBackground ? makeDropShadow(el.shadow) : null,
          }) as Textbox & TaggedFabricObject;
          tb.elementId = el.id;
          applySelectionStyle(tb, Boolean(el.locked));
          built.push(tb);
          continue;
        }

        if (el.type === 'shape') {
          const strokeColor = el.stroke && el.stroke !== 'transparent' ? el.stroke : undefined;
          const sw = strokeColor ? el.strokeWidth ?? 0 : 0;
          const common = {
            originX: 'left' as const,
            originY: 'top' as const,
            left: el.x,
            top: el.y,
            fill: el.fill === 'transparent' ? 'rgba(0,0,0,0)' : el.fill || '#1D4ED8',
            stroke: strokeColor,
            strokeWidth: sw,
            strokeUniform: true,
            opacity: el.opacity ?? 1,
            angle: el.rotation ?? 0,
            shadow: makeDropShadow(el.shadow),
          };

          let shapeObj: TaggedFabricObject;
          if (el.shapeKind === 'circle') {
            shapeObj = new Ellipse({
              ...common,
              rx: Math.max(4, el.width / 2),
              ry: Math.max(4, el.height / 2),
            }) as TaggedFabricObject;
          } else if (el.shapeKind === 'triangle') {
            shapeObj = new Triangle({
              ...common,
              width: el.width,
              height: el.height,
            }) as TaggedFabricObject;
          } else if (el.shapeKind === 'star') {
            shapeObj = new Polygon(buildStarPoints(el.width, el.height), {
              ...common,
            }) as TaggedFabricObject;
          } else if (el.shapeKind === 'arrow') {
            shapeObj = new Polygon(buildArrowPoints(el.width, el.height), {
              ...common,
            }) as TaggedFabricObject;
          } else {
            const radius = el.borderRadius ?? (el.shapeKind === 'rounded' ? 10 : 0);
            shapeObj = new Rect({
              ...common,
              width: el.width,
              height: el.height,
              rx: radius,
              ry: radius,
            }) as TaggedFabricObject;
          }
          shapeObj.elementId = el.id;
          applySelectionStyle(shapeObj, Boolean(el.locked));
          built.push(shapeObj);
          continue;
        }

        if (el.type === 'line') {
          const sw = Math.max(1, el.strokeWidth ?? 2);
          const dashArray =
            el.lineStyle === 'dashed'
              ? [sw * 4, sw * 2.5]
              : el.lineStyle === 'dotted'
                ? [sw, sw * 2]
                : undefined;
          const offsetY = Math.max(0, (el.height - sw) / 2);
          const lineObj = new Line([0, 0, Math.max(10, el.width), 0], {
            originX: 'left',
            originY: 'top',
            left: el.x,
            top: el.y + offsetY,
            stroke: el.stroke || '#334155',
            strokeWidth: sw,
            strokeDashArray: dashArray,
            strokeLineCap: el.lineStyle === 'dotted' ? 'round' : 'butt',
            strokeUniform: true,
            opacity: el.opacity ?? 1,
            angle: el.rotation ?? 0,
            padding: 6,
          }) as TaggedFabricObject;
          lineObj.elementId = el.id;
          applySelectionStyle(lineObj, Boolean(el.locked));
          built.push(lineObj);
          continue;
        }

        if (el.type === 'image' && el.src) {
          try {
            const rawImg = await loadCachedImage(el.src);
            if (myVersion !== syncVersionRef.current) return;

            const filteredSrc = buildFilteredImageSource(
              rawImg,
              el.brightness ?? 100,
              el.contrast ?? 100,
              el.grayscale ?? 0,
            );
            const natW = Math.max(1, rawImg.naturalWidth || el.width);
            const natH = Math.max(1, rawImg.naturalHeight || el.height);

            const isContain = el.objectFit === 'contain' || el.isLogo;
            const scaleX = isContain
              ? Math.min(el.width / natW, el.height / natH)
              : Math.max(el.width / natW, el.height / natH);
            const scaleY = scaleX;

            const fabricImg = new FabricImage(filteredSrc, {
              originX: 'left',
              originY: 'top',
              left: el.x,
              top: el.y,
              scaleX: isContain ? el.width / natW : scaleX,
              scaleY: isContain ? el.height / natH : scaleY,
              opacity: el.opacity ?? 1,
              angle: el.rotation ?? 0,
              shadow: makeDropShadow(el.shadow),
            }) as TaggedFabricObject;

            if (!isContain) {
              const cropW = Math.min(natW, el.width / scaleX);
              const cropH = Math.min(natH, el.height / scaleY);
              fabricImg.set({
                cropX: Math.max(0, (natW - cropW) / 2),
                cropY: Math.max(0, (natH - cropH) / 2),
                width: cropW,
                height: cropH,
              });
            }

            if ((el.borderRadius ?? 0) > 0) {
              const r = el.borderRadius!;
              const cw = fabricImg.width ?? natW;
              const ch = fabricImg.height ?? natH;
              fabricImg.clipPath = new Rect({
                originX: 'center',
                originY: 'center',
                width: cw,
                height: ch,
                rx: r / Math.max(0.05, fabricImg.scaleX ?? 1),
                ry: r / Math.max(0.05, fabricImg.scaleY ?? 1),
              });
            }

            fabricImg.elementId = el.id;
            applySelectionStyle(fabricImg, Boolean(el.locked));
            built.push(fabricImg);
          } catch {
            // Fallback visual caso a imagem não possa ser carregada
            const placeholder = new Rect({
              originX: 'left',
              originY: 'top',
              left: el.x,
              top: el.y,
              width: el.width,
              height: el.height,
              fill: '#E2E8F0',
              stroke: '#94A3B8',
              strokeDashArray: [4, 4],
              strokeWidth: 1,
            }) as TaggedFabricObject;
            placeholder.elementId = el.id;
            applySelectionStyle(placeholder, Boolean(el.locked));
            built.push(placeholder);
          }
        }
      }

      if (myVersion !== syncVersionRef.current) return;

      syncingFromStoreRef.current = true;
      try {
        fc.clear();
        fc.backgroundColor = 'transparent';
        for (const obj of built) {
          fc.add(obj);
        }

        // Reaplica seleção atual
        const selIds = selectedIdsRef.current;
        if (selIds.length > 0 && !isHandActive && !isZoomToolActive) {
          const matched = built.filter(
            (o) => !o.isCompanion && o.elementId && selIds.includes(o.elementId),
          );
          if (matched.length === 1) {
            fc.setActiveObject(matched[0]);
          } else if (matched.length > 1) {
            const group = new ActiveSelection(matched, { canvas: fc });
            fc.setActiveObject(group);
          }
        }
        fc.requestRenderAll();
      } finally {
        syncingFromStoreRef.current = false;
      }
    };

    void rebuild();
  }, [page.id, page.elements, isHandActive, isZoomToolActive]);

  // Sincroniza seleção externa (ex.: clique no painel de Camadas ou Ctrl+A) -> Fabric.js
  useEffect(() => {
    const fc = fabricRef.current;
    if (!fc || isInteractingRef.current || isEditingTextRef.current) return;

    const currentActive = (fc.getActiveObjects() as TaggedFabricObject[])
      .map((o) => o.elementId)
      .filter((id): id is string => Boolean(id));

    const same =
      currentActive.length === selectedIds.length &&
      selectedIds.every((id) => currentActive.includes(id));
    if (same) return;

    syncingFromStoreRef.current = true;
    try {
      fc.discardActiveObject();
      if (selectedIds.length > 0) {
        const objs = (fc.getObjects() as TaggedFabricObject[]).filter(
          (o) => !o.isCompanion && o.elementId && selectedIds.includes(o.elementId),
        );
        if (objs.length === 1) {
          fc.setActiveObject(objs[0]);
        } else if (objs.length > 1) {
          const group = new ActiveSelection(objs, { canvas: fc });
          fc.setActiveObject(group);
        }
      }
      fc.requestRenderAll();
    } finally {
      syncingFromStoreRef.current = false;
    }
  }, [selectedIds]);

  // Pan com mouse (botão do meio, ferramenta Mão ou Espaço+arraste) e clique da ferramenta Zoom
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isHandActive || e.button === 1) {
      e.preventDefault();
      setIsPanning(true);
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }
    if (isZoomToolActive && e.button === 0) {
      e.preventDefault();
      const delta = e.altKey ? -0.2 : 0.2;
      onZoomChange(limitarZoom(zoom + delta));
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current) return;
    const dx = e.clientX - panDragRef.current.startX;
    const dy = e.clientY - panDragRef.current.startY;
    onPanChange({
      x: Math.round(panDragRef.current.origPanX + dx),
      y: Math.round(panDragRef.current.origPanY + dy),
    });
  };

  const handleViewportPointerUp = () => {
    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
    }
  };

  const uneditedNativeBlocks = page.nativeTextBlocks?.filter((b) => !b.edited) ?? [];
  const hasNativePdf = Boolean(page.pdfSourceId || page.pdfRasterUrl);
  const contextElement = contextMenu
    ? page.elements.find((e) => e.id === contextMenu.elementId) ?? null
    : null;

  const isRotated = page.rotation === 90 || page.rotation === 270;
  const pageTransform =
    page.rotation === 0
      ? undefined
      : `translate(-50%, -50%) rotate(${page.rotation}deg)`;

  return (
    <main
      className="flex-1 flex flex-col min-w-0 min-h-0 relative select-none"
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
          if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Barra utilitária do estúdio */}
      <div className="h-10 bg-white dark:bg-[#11151C] border-b border-[#E2E5EB] dark:border-[#242B36] px-3 flex items-center justify-between gap-2 shrink-0 overflow-x-auto studio-scroll">
        {/* Nome do projeto + Desfazer/Refazer + Salvar */}
        <div className="flex items-center gap-1.5 min-w-0">
          {renaming ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                onRenameProject(nameDraft);
                setRenaming(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onRenameProject(nameDraft);
                  setRenaming(false);
                } else if (e.key === 'Escape') {
                  setNameDraft(projectName);
                  setRenaming(false);
                }
              }}
              className="text-[12.5px] font-medium px-2 py-0.5 rounded border border-[#1D4ED8] bg-white dark:bg-[#1A202B] text-[#0F172A] dark:text-white outline-none max-w-[180px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => setRenaming(true)}
              title="Clique para renomear o documento"
              className="text-[12.5px] font-medium text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] truncate max-w-[175px] px-1.5 py-0.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1C222D]"
            >
              {projectName}
            </button>
          )}

          <span className="text-[#CBD5E1] dark:text-[#334155]">|</span>

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Desfazer (Ctrl+Z)"
            className="p-1.5 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] disabled:opacity-35 disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Refazer (Ctrl+Y)"
            className="p-1.5 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] disabled:opacity-35 disabled:pointer-events-none"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            title="Salvar projeto no navegador (Ctrl+S)"
            className={`px-2 py-1 rounded text-[11.5px] font-medium flex items-center gap-1 transition-colors ${
              isDirty
                ? 'text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1D4ED8]/20 hover:bg-[#DBEAFE]'
                : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isDirty ? 'Salvar*' : 'Salvo'}</span>
          </button>
        </div>

        {/* Centro: Navegação entre páginas e botão edição direta de texto do PDF */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-0.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8] tabular-nums">
            <button
              type="button"
              disabled={pageIndex <= 0}
              onClick={onPrevPage}
              title="Página anterior (PageUp)"
              className="p-1 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-1 font-medium text-[#0F172A] dark:text-[#F1F5F9]">
              {pageIndex + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={pageIndex >= totalPages - 1}
              onClick={onNextPage}
              title="Próxima página (PageDown)"
              className="p-1 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="hidden md:inline text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
            {ptToMm(effSize.width)}×{ptToMm(effSize.height)} mm
          </span>

          {hasNativePdf && uneditedNativeBlocks.length > 0 && (
            <button
              type="button"
              onClick={onToggleEditPdfTextMode}
              className={`px-2 py-1 rounded text-[11.5px] font-medium flex items-center gap-1 border transition-colors ${
                editPdfTextMode
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white dark:bg-[#161B24] text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#1E3A8A] hover:bg-[#EFF6FF]'
              }`}
            >
              <FilePenLine className="w-3.5 h-3.5" />
              <span>Editar texto PDF ({uneditedNativeBlocks.length})</span>
            </button>
          )}
        </div>

        {/* Direita: Snap, Grade, Mão (Pan) e Controles de Zoom */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSnap}
            title={snapEnabled ? 'Encaixe magnético ativo (segure Alt para ignorar)' : 'Ativar encaixe magnético (snap)'}
            className={`p-1.5 rounded transition-colors ${
              snapEnabled
                ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            title="Alternar grade"
            className={`p-1.5 rounded transition-colors ${
              showGrid
                ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePanMode}
            title="Ferramenta Mão / Pan (ou segure Espaço)"
            className={`p-1.5 rounded transition-colors ${
              isHandActive
                ? 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                : 'text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>

          <span className="text-[#CBD5E1] dark:text-[#334155] mx-0.5">|</span>

          <button
            type="button"
            onClick={() => onZoomChange(limitarZoom(zoom - 0.1))}
            title="Diminuir zoom"
            className="p-1 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11.5px] font-medium tabular-nums text-[#0F172A] dark:text-[#F1F5F9] w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(limitarZoom(zoom + 0.1))}
            title="Aumentar zoom"
            className="p-1 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitZoom}
            title="Ajustar página à tela"
            className="p-1 rounded text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Área de prancheta (pasteboard) */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        className={`flex-1 overflow-auto studio-pasteboard studio-scroll flex items-center justify-center p-8 relative ${
          isHandActive
            ? isPanning
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : isZoomToolActive
              ? 'cursor-zoom-in'
              : 'cursor-default'
        }`}
      >
        <div
          className="relative shrink-0 transition-transform duration-75"
          style={{
            width: effPxW,
            height: effPxH,
            transform: pan.x !== 0 || pan.y !== 0 ? `translate(${pan.x}px, ${pan.y}px)` : undefined,
          }}
        >
          {/* Folha de trabalho com sombra editorial */}
          <div
            className={`shadow-[0_14px_40px_rgba(15,23,42,0.16)] ring-1 ring-[#CBD5E1] dark:ring-[#334155] overflow-hidden ${
              page.rotation !== 0 ? 'absolute left-1/2 top-1/2' : 'relative'
            }`}
            style={{
              width: pagePxW,
              height: pagePxH,
              transform: pageTransform,
              backgroundColor: page.backgroundColor || '#FFFFFF',
              backgroundImage: page.backgroundGradient || undefined,
              opacity: isRotated ? 1 : undefined,
            }}
          >
            {/* 1. Imagem de fundo opcional */}
            {page.backgroundImage && (
              <img
                src={page.backgroundImage}
                alt="Fundo da página"
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{ opacity: page.backgroundOpacity ?? 1 }}
              />
            )}

            {/* 2. Camada raster PDF fallback (exibição imediata antes do PDF.js finalizar) */}
            {page.pdfRasterUrl && (
              <img
                src={page.pdfRasterUrl}
                alt={`Página ${pageIndex + 1} do PDF`}
                draggable={false}
                className={`absolute inset-0 w-full h-full object-fill pointer-events-none transition-opacity duration-150 ${
                  pdfCanvasReady ? 'opacity-0' : 'opacity-100'
                }`}
              />
            )}

            {/* 3. Canvas PDF.js renderizado ao vivo em alta resolução */}
            {page.pdfSourceId && typeof page.pdfPageIndex === 'number' && (
              <canvas
                ref={pdfCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />
            )}

            {/* 4. Canvas Fabric.js sincronizado sobre a página do PDF */}
            <div
              className={`absolute inset-0 ${
                isHandActive || isZoomToolActive ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <canvas ref={fabricElRef} />
            </div>

            {/* 5. Sobreposição interativa de textos nativos do PDF (edição direta) */}
            {editPdfTextMode && uneditedNativeBlocks.length > 0 && !isHandActive && (
              <div className="absolute inset-0 z-10 pointer-events-none">
                {uneditedNativeBlocks.map((block) => (
                  <button
                    key={block.id}
                    type="button"
                    title="Clique para editar este texto original do PDF"
                    onClick={(e) => {
                      e.stopPropagation();
                      onActivateNativePdfBlock(block);
                    }}
                    className="pointer-events-auto absolute border border-dashed border-[#1D4ED8]/70 bg-[#1D4ED8]/8 hover:bg-[#1D4ED8]/18 hover:border-[#1D4ED8] transition-colors rounded-[2px] cursor-text"
                    style={{
                      left: block.x * zoom,
                      top: block.y * zoom,
                      width: Math.max(12, block.width * zoom),
                      height: Math.max(10, block.height * zoom),
                    }}
                  />
                ))}
              </div>
            )}

            {/* 6. Grade visual opcional */}
            {showGrid && (
              <div
                className="absolute inset-0 pointer-events-none z-20 page-grid-overlay"
                style={{
                  backgroundSize: `${Math.max(8, 24 * zoom)}px ${Math.max(8, 24 * zoom)}px`,
                }}
              />
            )}

            {/* 7. Guias de margem segura */}
            {showMargins && (
              <div
                className="absolute pointer-events-none z-20 border border-dashed border-[#0284C7]/70"
                style={{
                  left: margens.left * zoom,
                  top: margens.top * zoom,
                  right: (page.width - margens.right) * zoom,
                  bottom: (page.height - margens.bottom) * zoom,
                }}
              />
            )}

            {/* 8. Guia de sangria de impressão (3 mm ≈ 8.5 pt) */}
            {showBleed && (
              <div
                className="absolute pointer-events-none z-20 border border-dashed border-[#DC2626]/75"
                style={{
                  inset: `${8.5 * zoom}px`,
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Menu de contexto (botão direito sobre elemento no Fabric.js) */}
      {contextMenu && contextElement && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-48 rounded-lg bg-white dark:bg-[#161B24] border border-[#E2E5EB] dark:border-[#2A3240] shadow-xl py-1 text-[12.5px] text-[#1E293B] dark:text-[#E2E8F0]"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 208),
            top: Math.min(contextMenu.y, window.innerHeight - 210),
          }}
        >
          <button
            type="button"
            onClick={() => {
              onDuplicateSelected();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5 text-[#64748B]" /> Duplicar
          </button>
          <button
            type="button"
            onClick={() => {
              onReorderLayer(contextElement.id, 'front');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] flex items-center gap-2"
          >
            <ArrowUpToLine className="w-3.5 h-3.5 text-[#64748B]" /> Trazer para frente
          </button>
          <button
            type="button"
            onClick={() => {
              onReorderLayer(contextElement.id, 'back');
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] flex items-center gap-2"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 text-[#64748B]" /> Enviar para trás
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleLock(contextElement.id);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530] flex items-center gap-2"
          >
            {contextElement.locked ? (
              <>
                <Unlock className="w-3.5 h-3.5 text-[#1D4ED8]" /> Desbloquear
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-[#64748B]" /> Bloquear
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
            className="w-full px-3 py-1.5 text-left text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25 flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" /> Excluir
          </button>
        </div>
      )}

      {/* Sobreposição de arrastar-e-soltar arquivos */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-40 bg-[#1D4ED8]/10 backdrop-blur-[1px] border-2 border-dashed border-[#1D4ED8] flex items-center justify-center pointer-events-none">
          <div className="bg-white dark:bg-[#141922] border border-[#BFDBFE] dark:border-[#1E3A8A] rounded-xl px-6 py-4 shadow-xl flex items-center gap-3">
            <Upload className="w-5 h-5 text-[#1D4ED8]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[#0F172A] dark:text-white">
                Solte para importar no estúdio
              </p>
              <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8]">
                PDFs, imagens, logotipos ou projetos .pdfpro.json
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
