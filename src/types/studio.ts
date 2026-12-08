export type ElementType = 'text' | 'shape' | 'line' | 'image';

export type ShapeKind = 'rect' | 'rounded' | 'circle' | 'triangle' | 'star' | 'arrow';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type FontWeight = '400' | '500' | '600' | '700' | '800';

export interface CanvasElement {
  id: string;
  type: ElementType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
  visible?: boolean;

  // Text & edited native PDF text properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: FontWeight;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: TextAlign;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
  textPadding?: number;
  textBackground?: string; // Transparent or highlight
  isNativePdfEdit?: boolean;
  originalPdfBlockId?: string;
  maskRect?: { x: number; y: number; width: number; height: number; color: string };

  // Shape & line properties
  shapeKind?: ShapeKind;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  borderRadius?: number;
  lineStyle?: LineStyle;
  shadow?: boolean;

  // Image & Logo properties
  src?: string;
  isLogo?: boolean;
  objectFit?: 'cover' | 'contain';
  brightness?: number; // 100 default
  contrast?: number; // 100 default
  grayscale?: number; // 0 default
}

export interface NativePdfTextBlock {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  fontWeight: FontWeight;
  color: string;
  bgColor: string;
  edited?: boolean;
}

export interface StudioPage {
  id: string;
  name: string;
  width: number; // PDF points (72 pt = 1 inch). A4 = 595 x 842
  height: number;
  rotation: 0 | 90 | 180 | 270;
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImage?: string;
  backgroundOpacity?: number;
  // When imported from a real PDF document:
  pdfSourceId?: string;
  pdfPageIndex?: number; // 0-based index in pdfSource bytes
  pdfRasterUrl?: string; // High-DPI data URL rendered via pdf.js
  nativeTextBlocks?: NativePdfTextBlock[];
  elements: CanvasElement[];
}

export interface StudioProject {
  id: string;
  name: string;
  updatedAt: number;
  createdAt: number;
  pages: StudioPage[];
  pdfSourceIds: string[];
}

export interface SavedProjectMeta {
  id: string;
  name: string;
  pageCount: number;
  updatedAt: number;
  thumbnail?: string;
  dimensionsLabel: string;
}

export interface PagePreset {
  id: string;
  label: string;
  dimensionsText: string;
  width: number;
  height: number;
  category: 'documento' | 'marketing' | 'cartao' | 'digital';
}

export type ToolPanelId =
  | 'select'
  | 'hand'
  | 'zoom'
  | 'text'
  | 'shapes'
  | 'line'
  | 'image'
  | 'logo'
  | 'background'
  | 'templates'
  | 'ai'
  | 'layers'
  | 'projects';

export type TemplateCategory =
  | 'todos'
  | 'proposta'
  | 'cartaz'
  | 'panfleto'
  | 'catalogo'
  | 'cartao';

export interface DesignTemplate {
  id: string;
  name: string;
  category: Exclude<TemplateCategory, 'todos'>;
  categoryLabel: string;
  dimensionsLabel: string;
  pageCount: number;
  previewImage?: string;
  accentColor: string;
  buildPages: () => StudioPage[];
}

export interface AiPaletteSuggestion {
  name: string;
  rationale: string;
  background: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  mutedText: string;
}

export interface OcrBlock {
  text: string;
  x: number; // normalized 0..1000
  y: number;
  w: number;
  h: number;
  fontSize?: number;
  fontWeight?: string;
  color?: string;
  backgroundColor?: string;
  textAlign?: string;
}

export interface ExportOptions {
  format: 'pdf-vector' | 'pdf-print' | 'png' | 'jpg';
  scope: 'all' | 'current' | 'range' | 'selected';
  rangeText: string;
  selectedPageIds: string[];
  separateFiles: boolean;
  dpi: 150 | 200 | 300;
  jpgQuality: number;
  includeBleedMarks: boolean;
  filename: string;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'info' | 'error';
  text: string;
}
