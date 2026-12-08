import type { PagePreset } from '../types/studio';

export const PAGE_PRESETS: PagePreset[] = [
  {
    id: 'a4-portrait',
    label: 'A4 Retrato',
    dimensionsText: '210 × 297 mm',
    width: 595,
    height: 842,
    category: 'documento',
  },
  {
    id: 'a4-landscape',
    label: 'A4 Paisagem',
    dimensionsText: '297 × 210 mm',
    width: 842,
    height: 595,
    category: 'documento',
  },
  {
    id: 'letter',
    label: 'Carta (US Letter)',
    dimensionsText: '216 × 279 mm',
    width: 612,
    height: 792,
    category: 'documento',
  },
  {
    id: 'a5-flyer',
    label: 'Panfleto A5',
    dimensionsText: '148 × 210 mm',
    width: 420,
    height: 595,
    category: 'marketing',
  },
  {
    id: 'a3-poster',
    label: 'Cartaz A3',
    dimensionsText: '297 × 420 mm',
    width: 842,
    height: 1191,
    category: 'marketing',
  },
  {
    id: 'business-card',
    label: 'Cartão de Visita',
    dimensionsText: '90 × 50 mm',
    width: 510,
    height: 284,
    category: 'cartao',
  },
  {
    id: 'slide-16-9',
    label: 'Apresentação 16:9',
    dimensionsText: '960 × 540 pt',
    width: 960,
    height: 540,
    category: 'digital',
  },
  {
    id: 'square-post',
    label: 'Quadrado Editorial',
    dimensionsText: '600 × 600 pt',
    width: 600,
    height: 600,
    category: 'digital',
  },
];

export const STUDIO_FONTS = [
  { name: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', style: 'Geométrica' },
  { name: 'DM Sans', label: 'DM Sans', style: 'Sans Moderna' },
  { name: 'Manrope', label: 'Manrope', style: 'Neo-Grotesca' },
  { name: 'Oswald', label: 'Oswald', style: 'Condensada' },
  { name: 'Playfair Display', label: 'Playfair Display', style: 'Serif Editorial' },
  { name: 'Fraunces', label: 'Fraunces', style: 'Serif Expressiva' },
  { name: 'Cormorant Garamond', label: 'Cormorant Garamond', style: 'Clássica Luxo' },
  { name: 'Lora', label: 'Lora', style: 'Serif Leitura' },
  { name: 'JetBrains Mono', label: 'JetBrains Mono', style: 'Monoespaçada' },
] as const;

export const QUICK_COLORS = [
  '#FFFFFF',
  '#F8FAFC',
  '#F1F5F9',
  '#E2E8F0',
  '#94A3B8',
  '#475569',
  '#1E293B',
  '#0F172A',
  '#000000',
  '#1D4ED8',
  '#0F4C81',
  '#0E7490',
  '#047857',
  '#15803D',
  '#B45309',
  '#C2410C',
  '#B91C1C',
  '#6D28D9',
  '#FEF3C7',
  '#DBEAFE',
  '#DCFCE7',
  '#F3E8FF',
  '#FEE2E2',
  '#F5F0E8',
];

export const BACKGROUND_GRADIENTS = [
  {
    id: 'none',
    label: 'Sólido',
    css: '',
    fallback: '#FFFFFF',
  },
  {
    id: 'alabaster',
    label: 'Papel Suave',
    css: 'linear-gradient(160deg, #FFFFFF 0%, #F1F5F9 100%)',
    fallback: '#F8FAFC',
  },
  {
    id: 'cobalt-night',
    label: 'Azul Executivo',
    css: 'linear-gradient(135deg, #0B192C 0%, #1E3A8A 100%)',
    fallback: '#0F172A',
  },
  {
    id: 'slate-depth',
    label: 'Grafite Estúdio',
    css: 'linear-gradient(145deg, #111827 0%, #273244 100%)',
    fallback: '#111827',
  },
  {
    id: 'warm-linen',
    label: 'Linho Editorial',
    css: 'linear-gradient(155deg, #FAF8F5 0%, #ECE6DC 100%)',
    fallback: '#F5F0E8',
  },
  {
    id: 'forest-ink',
    label: 'Verde Floresta',
    css: 'linear-gradient(145deg, #0A2520 0%, #164E3F 100%)',
    fallback: '#0A2520',
  },
  {
    id: 'mist-sky',
    label: 'Névoa Azul',
    css: 'linear-gradient(160deg, #F0F5FF 0%, #DCE7FE 100%)',
    fallback: '#E8F0FE',
  },
  {
    id: 'sand-gold',
    label: 'Areia & Ouro',
    css: 'linear-gradient(135deg, #241F1A 0%, #4A3D2F 100%)',
    fallback: '#2A241D',
  },
];

export const CURATED_PALETTES = [
  {
    name: 'Editorial Cobalto',
    background: '#FFFFFF',
    surface: '#F1F5F9',
    primary: '#0F172A',
    accent: '#1D4ED8',
    text: '#111827',
    mutedText: '#475569',
  },
  {
    name: 'Noite Arquitetônica',
    background: '#0F172A',
    surface: '#1E293B',
    primary: '#F8FAFC',
    accent: '#3B82F6',
    text: '#F1F5F9',
    mutedText: '#94A3B8',
  },
  {
    name: 'Café & Ardósia',
    background: '#F7F4EF',
    surface: '#EAE3D7',
    primary: '#1C1917',
    accent: '#92400E',
    text: '#292524',
    mutedText: '#57534E',
  },
  {
    name: 'Botânica Executiva',
    background: '#F8FAF9',
    surface: '#E6EFEA',
    primary: '#0D2B22',
    accent: '#047857',
    text: '#132A23',
    mutedText: '#4A635A',
  },
];

export const TEMPLATE_IMAGES = {
  architecture: '/src/assets/images/template_architecture_proposal_1796615003358.jpg',
  coffee: '/src/assets/images/template_artisan_coffee_1796615003437.jpg',
  watch: '/src/assets/images/template_luxury_watch_1796615004771.jpg',
  interior: '/src/assets/images/template_interior_studio_1796615005011.jpg',
} as const;

export const STUDIO_GALLERY = [
  {
    id: 'img-arch',
    label: 'Fachada Arquitetônica',
    category: 'Corporativo',
    src: TEMPLATE_IMAGES.architecture,
  },
  {
    id: 'img-coffee',
    label: 'Café Artesanal',
    category: 'Gastronomia',
    src: TEMPLATE_IMAGES.coffee,
  },
  {
    id: 'img-watch',
    label: 'Relógio Minimalista',
    category: 'Catálogo',
    src: TEMPLATE_IMAGES.watch,
  },
  {
    id: 'img-interior',
    label: 'Estúdio de Interiores',
    category: 'Design',
    src: TEMPLATE_IMAGES.interior,
  },
];
