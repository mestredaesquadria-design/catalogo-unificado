import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  Copy,
  Trash2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronUp,
  ChevronDown,
  RotateCw,
  FilePenLine,
  RefreshCw,
} from 'lucide-react';
import type {
  CanvasElement,
  FontWeight,
  LineStyle,
  ShapeKind,
  StudioPage,
} from '../types/studio';
import { PAGE_PRESETS, QUICK_COLORS, STUDIO_FONTS } from '../data/presets';
import type { AlignMode } from '../lib/layoutUtils';
import { ptToMm } from '../lib/layoutUtils';

export interface PropertiesPanelProps {
  page: StudioPage;
  selectedElements: CanvasElement[];
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, commit?: boolean) => void;
  onAlign: (mode: AlignMode) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onReorderLayer: (id: string, dir: 'front' | 'back' | 'up' | 'down') => void;
  onMoveToIndex: (id: string, novoIndice: number) => void;
  onToggleLock: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onReplaceImage: (id: string) => void;
  onUpdatePage: (patch: Partial<StudioPage>, commit?: boolean) => void;
  onRotatePage: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  showBleed: boolean;
  onToggleBleed: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  snapMarginPt: number;
  onSnapMarginChange: (pt: number) => void;
  editPdfTextMode: boolean;
  onToggleEditPdfTextMode: () => void;
}

export function PropertiesPanel(props: PropertiesPanelProps) {
  const {
    page,
    selectedElements,
    onUpdateElement,
    onAlign,
    onDuplicateSelected,
    onDeleteSelected,
    onReorderLayer,
    onMoveToIndex,
    onToggleLock,
    onToggleVisibility,
    onReplaceImage,
    onUpdatePage,
    onRotatePage,
    showGrid,
    onToggleGrid,
    showMargins,
    onToggleMargins,
    showBleed,
    onToggleBleed,
    snapEnabled,
    onToggleSnap,
    snapMarginPt,
    onSnapMarginChange,
    editPdfTextMode,
    onToggleEditPdfTextMode,
  } = props;

  const single = selectedElements.length === 1 ? selectedElements[0] : null;
  const multiCount = selectedElements.length;
  const singleIndex = single ? page.elements.findIndex((e) => e.id === single.id) : -1;
  const totalLayers = page.elements.length;

  return (
    <aside className="w-[276px] shrink-0 bg-white dark:bg-[#11151C] border-l border-[#E2E5EB] dark:border-[#242B36] flex-col min-h-0 select-none z-20 hidden lg:flex">
      {/* Cabeçalho */}
      <div className="h-11 px-4 border-b border-[#ECEEF2] dark:border-[#242B36] flex items-center justify-between shrink-0">
        <h2 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] font-[var(--font-display)] truncate">
          {single
            ? single.isNativePdfEdit
              ? 'Texto do PDF'
              : single.type === 'text'
                ? 'Texto'
                : single.type === 'image'
                  ? single.isLogo
                    ? 'Logotipo'
                    : 'Imagem'
                  : single.type === 'line'
                    ? 'Linha'
                    : 'Forma'
            : multiCount > 1
              ? `${multiCount} selecionados`
              : 'Página Atual'}
        </h2>

        {single && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title={single.visible === false ? 'Mostrar elemento' : 'Ocultar elemento'}
              onClick={() => onToggleVisibility(single.id)}
              className="p-1.5 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
            >
              {single.visible === false ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              title={single.locked ? 'Desbloquear posição e edição' : 'Bloquear elemento'}
              onClick={() => onToggleLock(single.id)}
              className="p-1.5 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
            >
              {single.locked ? (
                <Lock className="w-3.5 h-3.5 text-[#D97706]" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {/* SELEÇÃO MÚLTIPLA */}
        {multiCount > 1 && (
          <>
            <Section title="Alinhar e distribuir">
              <AlignGrid onAlign={onAlign} showDistribute={multiCount >= 3} />
            </Section>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onDuplicateSelected}
                className="flex-1 py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] hover:border-[#1D4ED8] flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> Duplicar
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="flex-1 py-2 px-3 rounded-md border border-[#FECACA] dark:border-[#991B1B] text-[12px] font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir
              </button>
            </div>
          </>
        )}

        {/* ELEMENTO ÚNICO */}
        {single && (
          <>
            {single.locked && (
              <div className="px-3 py-2 rounded-lg bg-[#FFFBEB] dark:bg-[#78350F]/25 border border-[#FDE68A] dark:border-[#92400E] flex items-center justify-between gap-2 text-[11.5px] text-[#92400E] dark:text-[#FCD34D]">
                <span>Elemento bloqueado</span>
                <button
                  type="button"
                  onClick={() => onToggleLock(single.id)}
                  className="font-semibold underline"
                >
                  Desbloquear
                </button>
              </div>
            )}

            {/* Alinhamento na página */}
            <Section title="Alinhamento">
              <AlignGrid onAlign={onAlign} showDistribute={false} />
            </Section>

            {/* Posição, Tamanho e Rotação */}
            <Section title="Posição e tamanho (pt)">
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="X"
                  disabled={single.locked}
                  value={Math.round(single.x)}
                  onChange={(v) => onUpdateElement(single.id, { x: v }, true)}
                />
                <NumberField
                  label="Y"
                  disabled={single.locked}
                  value={Math.round(single.y)}
                  onChange={(v) => onUpdateElement(single.id, { y: v }, true)}
                />
                <NumberField
                  label="L"
                  disabled={single.locked}
                  value={Math.round(single.width)}
                  min={10}
                  onChange={(v) => onUpdateElement(single.id, { width: Math.max(10, v) }, true)}
                />
                <NumberField
                  label="A"
                  disabled={single.locked}
                  value={Math.round(single.height)}
                  min={2}
                  onChange={(v) => onUpdateElement(single.id, { height: Math.max(2, v) }, true)}
                />
              </div>
              <div className="mt-2">
                <NumberField
                  label="Rotação°"
                  disabled={single.locked}
                  value={Math.round(single.rotation ?? 0)}
                  onChange={(v) =>
                    onUpdateElement(single.id, { rotation: ((v % 360) + 360) % 360 }, true)
                  }
                />
              </div>
            </Section>

            {/* Opacidade */}
            <Section title="Opacidade">
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={1}
                  value={Math.round((single.opacity ?? 1) * 100)}
                  onChange={(e) =>
                    onUpdateElement(single.id, { opacity: Number(e.target.value) / 100 }, true)
                  }
                  className="flex-1 accent-[#1D4ED8]"
                />
                <span className="text-[11.5px] font-medium tabular-nums text-[#0F172A] dark:text-white w-9 text-right">
                  {Math.round((single.opacity ?? 1) * 100)}%
                </span>
              </div>
            </Section>

            {/* PROPRIEDADES DE TEXTO */}
            {single.type === 'text' && (
              <>
                <Section title="Conteúdo">
                  <textarea
                    rows={3}
                    disabled={single.locked}
                    value={single.text ?? ''}
                    onChange={(e) => onUpdateElement(single.id, { text: e.target.value }, true)}
                    className="w-full p-2 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white resize-y disabled:opacity-60"
                  />
                </Section>

                <Section title="Tipografia e fonte">
                  <select
                    disabled={single.locked}
                    value={single.fontFamily || 'DM Sans'}
                    onChange={(e) =>
                      onUpdateElement(single.id, { fontFamily: e.target.value }, true)
                    }
                    className="w-full px-2.5 py-2 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                  >
                    {STUDIO_FONTS.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.label} ({f.style})
                      </option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <NumberField
                      label="Tam"
                      disabled={single.locked}
                      value={Math.round(single.fontSize ?? 14)}
                      min={6}
                      max={180}
                      onChange={(v) =>
                        onUpdateElement(
                          single.id,
                          { fontSize: Math.max(6, Math.min(180, v)) },
                          true,
                        )
                      }
                    />
                    <select
                      disabled={single.locked}
                      value={single.fontWeight || '400'}
                      onChange={(e) =>
                        onUpdateElement(
                          single.id,
                          { fontWeight: e.target.value as FontWeight },
                          true,
                        )
                      }
                      className="px-2 py-1.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                    >
                      <option value="400">Regular</option>
                      <option value="500">Média</option>
                      <option value="600">Seminegrito</option>
                      <option value="700">Negrito</option>
                      <option value="800">Extra</option>
                    </select>
                  </div>

                  {/* Estilo + Alinhamento do texto */}
                  <div className="flex items-center gap-1 mt-2">
                    <ToggleBtn
                      active={Number(single.fontWeight || 400) >= 700}
                      title="Negrito"
                      onClick={() =>
                        onUpdateElement(
                          single.id,
                          {
                            fontWeight:
                              Number(single.fontWeight || 400) >= 700 ? '400' : '700',
                          },
                          true,
                        )
                      }
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </ToggleBtn>
                    <ToggleBtn
                      active={single.fontStyle === 'italic'}
                      title="Itálico"
                      onClick={() =>
                        onUpdateElement(
                          single.id,
                          { fontStyle: single.fontStyle === 'italic' ? 'normal' : 'italic' },
                          true,
                        )
                      }
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </ToggleBtn>
                    <ToggleBtn
                      active={single.textDecoration === 'underline'}
                      title="Sublinhado"
                      onClick={() =>
                        onUpdateElement(
                          single.id,
                          {
                            textDecoration:
                              single.textDecoration === 'underline' ? 'none' : 'underline',
                          },
                          true,
                        )
                      }
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </ToggleBtn>
                    <span className="mx-0.5 text-[#CBD5E1] dark:text-[#334155]">|</span>
                    {(
                      [
                        { v: 'left', icon: AlignLeft, t: 'Alinhar à esquerda' },
                        { v: 'center', icon: AlignCenter, t: 'Centralizar texto' },
                        { v: 'right', icon: AlignRight, t: 'Alinhar à direita' },
                        { v: 'justify', icon: AlignJustify, t: 'Justificar' },
                      ] as const
                    ).map(({ v, icon: Icon, t }) => (
                      <ToggleBtn
                        key={v}
                        active={(single.textAlign || 'left') === v}
                        title={t}
                        onClick={() => onUpdateElement(single.id, { textAlign: v }, true)}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </ToggleBtn>
                    ))}
                  </div>
                </Section>

                {/* Espaçamento */}
                <Section title="Espaçamento">
                  <div className="space-y-2.5">
                    <div>
                      <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                        <span>Entrelinha</span>
                        <span className="tabular-nums font-medium text-[#0F172A] dark:text-white">
                          {(single.lineHeight ?? 1.28).toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.85}
                        max={2.6}
                        step={0.05}
                        value={single.lineHeight ?? 1.28}
                        onChange={(e) =>
                          onUpdateElement(single.id, { lineHeight: Number(e.target.value) }, true)
                        }
                        className="w-full accent-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                        <span>Espaço entre letras</span>
                        <span className="tabular-nums font-medium text-[#0F172A] dark:text-white">
                          {(single.letterSpacing ?? 0).toFixed(1)} pt
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-2}
                        max={12}
                        step={0.5}
                        value={single.letterSpacing ?? 0}
                        onChange={(e) =>
                          onUpdateElement(
                            single.id,
                            { letterSpacing: Number(e.target.value) },
                            true,
                          )
                        }
                        className="w-full accent-[#1D4ED8]"
                      />
                    </div>
                    {single.textBackground && single.textBackground !== 'transparent' && (
                      <div className="grid grid-cols-2 gap-2">
                        <NumberField
                          label="Pad"
                          value={Math.round(single.textPadding ?? 0)}
                          min={0}
                          max={40}
                          onChange={(v) =>
                            onUpdateElement(single.id, { textPadding: Math.max(0, v) }, true)
                          }
                        />
                        <NumberField
                          label="Raio"
                          value={Math.round(single.borderRadius ?? 0)}
                          min={0}
                          max={40}
                          onChange={(v) =>
                            onUpdateElement(single.id, { borderRadius: Math.max(0, v) }, true)
                          }
                        />
                      </div>
                    )}
                  </div>
                </Section>

                {/* Cores do texto */}
                <Section title="Cor do texto">
                  <ColorPickerRow
                    value={single.color || '#0F172A'}
                    onChange={(hex) => onUpdateElement(single.id, { color: hex }, true)}
                  />
                </Section>

                <Section title="Fundo de destaque">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={
                        single.textBackground && single.textBackground !== 'transparent'
                          ? single.textBackground
                          : '#1D4ED8'
                      }
                      onChange={(e) =>
                        onUpdateElement(
                          single.id,
                          {
                            textBackground: e.target.value,
                            textPadding: single.textPadding ?? 8,
                          },
                          true,
                        )
                      }
                      className="w-8 h-7 rounded border border-[#CBD5E1] cursor-pointer"
                    />
                    <span className="flex-1 text-[11.5px] font-mono text-[#64748B]">
                      {single.textBackground || 'Transparente'}
                    </span>
                    {single.textBackground && single.textBackground !== 'transparent' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateElement(
                            single.id,
                            { textBackground: undefined, textPadding: 0 },
                            true,
                          )
                        }
                        className="text-[11px] text-[#B91C1C] hover:underline"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                </Section>

                {single.isNativePdfEdit && single.maskRect && (
                  <Section title="Cor da máscara do PDF">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={single.maskRect.color || '#FFFFFF'}
                        onChange={(e) =>
                          onUpdateElement(
                            single.id,
                            { maskRect: { ...single.maskRect!, color: e.target.value } },
                            true,
                          )
                        }
                        className="w-8 h-7 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                      <span className="text-[11.5px] text-[#64748B]">
                        Cobre o texto original do PDF
                      </span>
                    </div>
                  </Section>
                )}
              </>
            )}

            {/* PROPRIEDADES DE FORMA */}
            {single.type === 'shape' && (
              <>
                <Section title="Tipo de forma">
                  <select
                    value={single.shapeKind || 'rect'}
                    onChange={(e) =>
                      onUpdateElement(
                        single.id,
                        { shapeKind: e.target.value as ShapeKind },
                        true,
                      )
                    }
                    className="w-full px-2.5 py-1.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                  >
                    <option value="rect">Retângulo</option>
                    <option value="rounded">Arredondado</option>
                    <option value="circle">Círculo / Elipse</option>
                    <option value="triangle">Triângulo</option>
                    <option value="star">Estrela</option>
                    <option value="arrow">Seta</option>
                  </select>
                </Section>

                <Section title="Cor de preenchimento">
                  <ColorPickerRow
                    value={single.fill || '#1D4ED8'}
                    allowTransparent
                    onChange={(hex) => onUpdateElement(single.id, { fill: hex }, true)}
                  />
                </Section>

                <Section title="Contorno (borda)">
                  <div className="grid grid-cols-2 gap-2 items-center">
                    <input
                      type="color"
                      value={
                        single.stroke && single.stroke !== 'transparent'
                          ? single.stroke
                          : '#0F172A'
                      }
                      onChange={(e) =>
                        onUpdateElement(
                          single.id,
                          {
                            stroke: e.target.value,
                            strokeWidth: Math.max(1, single.strokeWidth ?? 1),
                          },
                          true,
                        )
                      }
                      className="w-full h-8 rounded border border-[#CBD5E1] cursor-pointer"
                    />
                    <NumberField
                      label="Esp"
                      value={Math.round(single.strokeWidth ?? 0)}
                      min={0}
                      max={24}
                      onChange={(v) =>
                        onUpdateElement(
                          single.id,
                          {
                            strokeWidth: Math.max(0, v),
                            stroke: v === 0 ? 'transparent' : single.stroke || '#0F172A',
                          },
                          true,
                        )
                      }
                    />
                  </div>
                </Section>

                {(single.shapeKind === 'rect' || single.shapeKind === 'rounded' || !single.shapeKind) && (
                  <Section title="Arredondamento">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={Math.round(single.borderRadius ?? 0)}
                        onChange={(e) =>
                          onUpdateElement(single.id, { borderRadius: Number(e.target.value) }, true)
                        }
                        className="flex-1 accent-[#1D4ED8]"
                      />
                      <span className="text-[11.5px] tabular-nums w-9 text-right">
                        {Math.round(single.borderRadius ?? 0)} pt
                      </span>
                    </div>
                  </Section>
                )}

                <label className="flex items-center justify-between text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                  <span>Sombra suave</span>
                  <input
                    type="checkbox"
                    checked={Boolean(single.shadow)}
                    onChange={(e) =>
                      onUpdateElement(single.id, { shadow: e.target.checked }, true)
                    }
                    className="accent-[#1D4ED8]"
                  />
                </label>
              </>
            )}

            {/* PROPRIEDADES DE LINHA */}
            {single.type === 'line' && (
              <>
                <Section title="Cor da linha">
                  <ColorPickerRow
                    value={single.stroke || '#334155'}
                    onChange={(hex) => onUpdateElement(single.id, { stroke: hex }, true)}
                  />
                </Section>
                <Section title="Espessura e estilo">
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField
                      label="pt"
                      value={single.strokeWidth ?? 2}
                      min={1}
                      max={20}
                      onChange={(v) =>
                        onUpdateElement(
                          single.id,
                          { strokeWidth: Math.max(1, v), height: Math.max(10, v + 8) },
                          true,
                        )
                      }
                    />
                    <select
                      value={single.lineStyle || 'solid'}
                      onChange={(e) =>
                        onUpdateElement(
                          single.id,
                          { lineStyle: e.target.value as LineStyle },
                          true,
                        )
                      }
                      className="px-2 py-1.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
                    >
                      <option value="solid">Sólida</option>
                      <option value="dashed">Tracejada</option>
                      <option value="dotted">Pontilhada</option>
                    </select>
                  </div>
                </Section>
              </>
            )}

            {/* PROPRIEDADES DE IMAGEM / LOGOTIPO */}
            {single.type === 'image' && (
              <>
                <button
                  type="button"
                  onClick={() => onReplaceImage(single.id)}
                  className="w-full py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#0F172A] dark:text-white flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {single.isLogo ? 'Substituir logotipo' : 'Substituir imagem'}
                </button>

                <Section title="Ajuste e bordas">
                  <div className="grid grid-cols-2 gap-1.5 mb-2.5">
                    {(
                      [
                        { v: 'cover', label: 'Preencher' },
                        { v: 'contain', label: 'Proporcional' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => onUpdateElement(single.id, { objectFit: opt.v }, true)}
                        className={`py-1.5 rounded border text-[11.5px] font-medium ${
                          (single.objectFit || (single.isLogo ? 'contain' : 'cover')) === opt.v
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                            : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#475569] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#64748B]">Raio</span>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      value={Math.round(single.borderRadius ?? 0)}
                      onChange={(e) =>
                        onUpdateElement(single.id, { borderRadius: Number(e.target.value) }, true)
                      }
                      className="flex-1 accent-[#1D4ED8]"
                    />
                    <span className="text-[11px] tabular-nums w-7 text-right">
                      {Math.round(single.borderRadius ?? 0)}
                    </span>
                  </div>
                </Section>

                <Section title="Filtros rápidos">
                  <div className="space-y-2 text-[11px] text-[#64748B]">
                    <div className="flex items-center gap-2">
                      <span className="w-16">Brilho</span>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={single.brightness ?? 100}
                        onChange={(e) =>
                          onUpdateElement(single.id, { brightness: Number(e.target.value) }, true)
                        }
                        className="flex-1 accent-[#1D4ED8]"
                      />
                      <span className="tabular-nums w-8 text-right">{single.brightness ?? 100}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-16">Contraste</span>
                      <input
                        type="range"
                        min={50}
                        max={150}
                        value={single.contrast ?? 100}
                        onChange={(e) =>
                          onUpdateElement(single.id, { contrast: Number(e.target.value) }, true)
                        }
                        className="flex-1 accent-[#1D4ED8]"
                      />
                      <span className="tabular-nums w-8 text-right">{single.contrast ?? 100}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-16">P&amp;B</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={single.grayscale ?? 0}
                        onChange={(e) =>
                          onUpdateElement(single.id, { grayscale: Number(e.target.value) }, true)
                        }
                        className="flex-1 accent-[#1D4ED8]"
                      />
                      <span className="tabular-nums w-8 text-right">{single.grayscale ?? 0}%</span>
                    </div>
                  </div>
                </Section>

                <label className="flex items-center justify-between text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                  <span>Sombra suave</span>
                  <input
                    type="checkbox"
                    checked={Boolean(single.shadow)}
                    onChange={(e) =>
                      onUpdateElement(single.id, { shadow: e.target.checked }, true)
                    }
                    className="accent-[#1D4ED8]"
                  />
                </label>
              </>
            )}

            {/* CAMADAS (Z-INDEX) & BLOQUEIO */}
            <Section title={`Camada (z-index: ${singleIndex + 1} / ${totalLayers})`}>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  title="Trazer para frente"
                  onClick={() => onReorderLayer(single.id, 'front')}
                  className="py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1]"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Avançar uma camada"
                  onClick={() => onReorderLayer(single.id, 'up')}
                  className="py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1]"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Recuar uma camada"
                  onClick={() => onReorderLayer(single.id, 'down')}
                  className="py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1]"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Enviar para trás"
                  onClick={() => onReorderLayer(single.id, 'back')}
                  className="py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1]"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </button>
              </div>
              {totalLayers > 1 && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10.5px] text-[#64748B]">Ordem</span>
                  <input
                    type="range"
                    min={0}
                    max={totalLayers - 1}
                    value={Math.max(0, singleIndex)}
                    onChange={(e) => onMoveToIndex(single.id, Number(e.target.value))}
                    className="flex-1 accent-[#1D4ED8]"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => onToggleLock(single.id)}
                className={`w-full mt-2 py-1.5 px-2.5 rounded-md border text-[11.5px] font-medium flex items-center justify-center gap-1.5 ${
                  single.locked
                    ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F]/25 dark:text-[#FCD34D]'
                    : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#334155] dark:text-[#CBD5E1] hover:border-[#1D4ED8]'
                }`}
              >
                {single.locked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" /> Desbloquear elemento
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" /> Bloquear elemento
                  </>
                )}
              </button>
            </Section>

            {/* AÇÕES RÁPIDAS */}
            <div className="flex gap-2 pt-2 border-t border-[#ECEEF2] dark:border-[#242B36]">
              <button
                type="button"
                onClick={onDuplicateSelected}
                className="flex-1 py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] hover:border-[#1D4ED8] flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" /> Duplicar
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="flex-1 py-2 px-3 rounded-md border border-[#FECACA] dark:border-[#991B1B] text-[12px] font-medium text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir
              </button>
            </div>
          </>
        )}

        {/* PROPRIEDADES DA PÁGINA (quando nada selecionado) */}
        {!single && multiCount === 0 && (
          <>
            <Section title="Formato da folha">
              <div className="flex items-center justify-between text-[12px] text-[#334155] dark:text-[#CBD5E1] mb-2 tabular-nums">
                <span>
                  {ptToMm(page.width)} × {ptToMm(page.height)} mm
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {page.width}×{page.height} pt
                </span>
              </div>
              <select
                value=""
                onChange={(e) => {
                  const found = PAGE_PRESETS.find((p) => p.id === e.target.value);
                  if (found) {
                    onUpdatePage({ width: found.width, height: found.height }, true);
                  }
                }}
                className="w-full px-2.5 py-2 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[12px] text-[#0F172A] dark:text-white"
              >
                <option value="">Alterar tamanho padrão...</option>
                {PAGE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.dimensionsText})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onRotatePage}
                className="w-full mt-2 py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] flex items-center justify-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" /> Girar página 90° ({page.rotation}°)
              </button>
            </Section>

            <Section title="Cor de fundo">
              <ColorPickerRow
                value={page.backgroundColor || '#FFFFFF'}
                onChange={(hex) =>
                  onUpdatePage({ backgroundColor: hex, backgroundGradient: '' }, true)
                }
              />
            </Section>

            <Section title="Guias e encaixe (snap)">
              <div className="space-y-2 text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Encaixe magnético (snap)</span>
                  <input
                    type="checkbox"
                    checked={snapEnabled}
                    onChange={onToggleSnap}
                    className="accent-[#1D4ED8]"
                  />
                </label>
                <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
                  <span className="shrink-0">Margem</span>
                  <input
                    type="range"
                    min={0}
                    max={96}
                    step={4}
                    value={snapMarginPt}
                    onChange={(e) => onSnapMarginChange(Number(e.target.value))}
                    className="flex-1 accent-[#1D4ED8]"
                  />
                  <span className="tabular-nums w-9 text-right">{snapMarginPt} pt</span>
                </div>
                <label className="flex items-center justify-between cursor-pointer pt-1">
                  <span>Mostrar grade</span>
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={onToggleGrid}
                    className="accent-[#1D4ED8]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Margens seguras</span>
                  <input
                    type="checkbox"
                    checked={showMargins}
                    onChange={onToggleMargins}
                    className="accent-[#1D4ED8]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Sangria de impressão (3 mm)</span>
                  <input
                    type="checkbox"
                    checked={showBleed}
                    onChange={onToggleBleed}
                    className="accent-[#1D4ED8]"
                  />
                </label>
              </div>
            </Section>

            {(page.nativeTextBlocks?.length ?? 0) > 0 && (
              <Section title="Texto nativo do PDF">
                <button
                  type="button"
                  onClick={onToggleEditPdfTextMode}
                  className={`w-full py-2 px-3 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 border ${
                    editPdfTextMode
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'border-[#BFDBFE] text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-[#EFF6FF]'
                  }`}
                >
                  <FilePenLine className="w-3.5 h-3.5" />
                  {editPdfTextMode ? 'Destaque de texto ativo' : 'Destacar textos do PDF'}
                </button>
              </Section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
        {title}
      </h3>
      {children}
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (val: number) => void;
}) {
  return (
    <label className="flex items-center rounded-md border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] px-2 py-1 focus-within:border-[#1D4ED8]">
      <span className="text-[10.5px] font-medium text-[#64748B] mr-1.5 shrink-0">{label}</span>
      <input
        type="number"
        disabled={disabled}
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className="w-full bg-transparent text-right text-[12px] tabular-nums text-[#0F172A] dark:text-white outline-none disabled:opacity-60"
      />
    </label>
  );
}

function ToggleBtn({
  active,
  title,
  onClick,
  children,
}: {
  active: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`p-1.5 rounded border transition-colors ${
        active
          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
          : 'border-[#E2E5EB] dark:border-[#2A3240] text-[#475569] dark:text-[#94A3B8] hover:border-[#1D4ED8]'
      }`}
    >
      {children}
    </button>
  );
}

function ColorPickerRow({
  value,
  allowTransparent,
  onChange,
}: {
  value: string;
  allowTransparent?: boolean;
  onChange: (hex: string) => void;
}) {
  const safeHex = /^#([0-9a-fA-F]{6})$/.test(value) ? value : '#1D4ED8';
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-7 rounded border border-[#CBD5E1] cursor-pointer shrink-0"
        />
        <input
          value={value}
          onChange={(e) => {
            const v = e.target.value.trim();
            if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) || v === 'transparent') {
              onChange(v);
            }
          }}
          className="flex-1 px-2 py-1 rounded border border-[#E2E5EB] dark:border-[#2A3240] bg-white dark:bg-[#1A202B] text-[11.5px] font-mono text-[#0F172A] dark:text-white"
        />
        {allowTransparent && (
          <button
            type="button"
            onClick={() => onChange('transparent')}
            className="text-[10.5px] text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
          >
            Vazio
          </button>
        )}
      </div>
      <div className="grid grid-cols-8 gap-1">
        {QUICK_COLORS.slice(0, 16).map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => onChange(hex)}
            className={`h-5 rounded-sm border ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'ring-2 ring-[#1D4ED8] border-white'
                : 'border-[#CBD5E1] dark:border-[#334155]'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
}

function AlignGrid({
  onAlign,
  showDistribute,
}: {
  onAlign: (mode: AlignMode) => void;
  showDistribute: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-6 gap-1">
        {(
          [
            { m: 'left', icon: AlignStartVertical, t: 'Alinhar à esquerda' },
            { m: 'centerH', icon: AlignCenterVertical, t: 'Centralizar horizontalmente' },
            { m: 'right', icon: AlignEndVertical, t: 'Alinhar à direita' },
            { m: 'top', icon: AlignStartHorizontal, t: 'Alinhar ao topo' },
            { m: 'centerV', icon: AlignCenterHorizontal, t: 'Centralizar verticalmente' },
            { m: 'bottom', icon: AlignEndHorizontal, t: 'Alinhar à base' },
          ] as const
        ).map(({ m, icon: Icon, t }) => (
          <button
            key={m}
            type="button"
            title={t}
            onClick={() => onAlign(m)}
            className="py-1.5 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#F8FAFF] dark:hover:bg-[#1A2333] flex items-center justify-center text-[#334155] dark:text-[#CBD5E1]"
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}
      </div>
      {showDistribute && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAlign('distH')}
            className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11px] font-medium flex items-center justify-center gap-1"
          >
            <AlignHorizontalSpaceAround className="w-3.5 h-3.5" /> Distribuir H
          </button>
          <button
            type="button"
            onClick={() => onAlign('distV')}
            className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11px] font-medium flex items-center justify-center gap-1"
          >
            <AlignVerticalSpaceAround className="w-3.5 h-3.5" /> Distribuir V
          </button>
        </div>
      )}
    </div>
  );
}
