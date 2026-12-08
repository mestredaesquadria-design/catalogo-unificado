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
  Copy,
  Trash2,
  Lock,
  Unlock,
  ArrowUpToLine,
  ArrowDownToLine,
  RotateCw,
  FilePenLine,
  RefreshCw,
} from 'lucide-react';
import type { CanvasElement, FontWeight, LineStyle, StudioPage } from '../types/studio';
import { PAGE_PRESETS, QUICK_COLORS, STUDIO_FONTS } from '../data/presets';
import type { AlignMode } from '../lib/layoutUtils';
import { ptToMm } from '../lib/layoutUtils';

interface RightInspectorProps {
  page: StudioPage;
  selectedElements: CanvasElement[];
  onUpdateElement: (id: string, patch: Partial<CanvasElement>, commit?: boolean) => void;
  onAlign: (mode: AlignMode) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onReorderLayer: (id: string, dir: 'front' | 'back' | 'up' | 'down') => void;
  onToggleLock: (id: string) => void;
  onReplaceImage: (id: string) => void;
  onUpdatePage: (patch: Partial<StudioPage>, commit?: boolean) => void;
  onRotatePage: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  showBleed: boolean;
  onToggleBleed: () => void;
  editPdfTextMode: boolean;
  onToggleEditPdfTextMode: () => void;
}

export function RightInspector({
  page,
  selectedElements,
  onUpdateElement,
  onAlign,
  onDuplicateSelected,
  onDeleteSelected,
  onReorderLayer,
  onToggleLock,
  onReplaceImage,
  onUpdatePage,
  onRotatePage,
  showGrid,
  onToggleGrid,
  showMargins,
  onToggleMargins,
  showBleed,
  onToggleBleed,
  editPdfTextMode,
  onToggleEditPdfTextMode,
}: RightInspectorProps) {
  const single = selectedElements.length === 1 ? selectedElements[0] : null;
  const multiCount = selectedElements.length;

  return (
    <aside className="w-[272px] shrink-0 bg-white dark:bg-[#11151C] border-l border-[#E2E5EB] dark:border-[#242B36] flex flex-col min-h-0 select-none z-20 hidden lg:flex">
      <div className="h-11 px-4 border-b border-[#ECEEF2] dark:border-[#242B36] flex items-center justify-between shrink-0">
        <h2 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-[#F8FAFC] font-[var(--font-display)] truncate">
          {single
            ? single.isNativePdfEdit
              ? 'Texto do PDF'
              : single.type === 'text'
                ? 'Propriedades do Texto'
                : single.type === 'image'
                  ? 'Propriedades da Imagem'
                  : single.type === 'line'
                    ? 'Propriedades da Linha'
                    : 'Propriedades da Forma'
            : multiCount > 1
              ? `${multiCount} selecionados`
              : 'Página Atual'}
        </h2>
        {single && (
          <button
            type="button"
            title={single.locked ? 'Desbloquear' : 'Bloquear'}
            onClick={() => onToggleLock(single.id)}
            className="p-1.5 rounded text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2530]"
          >
            {single.locked ? (
              <Lock className="w-3.5 h-3.5 text-[#1D4ED8]" />
            ) : (
              <Unlock className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {/* MULTI-SELECTION VIEW */}
        {multiCount > 1 && (
          <>
            <Section title="Alinhar seleção">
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

        {/* SINGLE ELEMENT VIEW */}
        {single && (
          <>
            <Section title="Alinhar na página">
              <AlignGrid onAlign={onAlign} showDistribute={false} />
            </Section>

            <Section title="Posição e tamanho (pt)">
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="X"
                  value={Math.round(single.x)}
                  onChange={(v) => onUpdateElement(single.id, { x: v }, true)}
                />
                <NumberField
                  label="Y"
                  value={Math.round(single.y)}
                  onChange={(v) => onUpdateElement(single.id, { y: v }, true)}
                />
                <NumberField
                  label="L"
                  value={Math.round(single.width)}
                  min={10}
                  onChange={(v) => onUpdateElement(single.id, { width: Math.max(10, v) }, true)}
                />
                <NumberField
                  label="A"
                  value={Math.round(single.height)}
                  min={2}
                  onChange={(v) => onUpdateElement(single.id, { height: Math.max(2, v) }, true)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <NumberField
                  label="Girar°"
                  value={Math.round(single.rotation ?? 0)}
                  onChange={(v) => onUpdateElement(single.id, { rotation: ((v % 360) + 360) % 360 }, true)}
                />
                <NumberField
                  label="Opac%"
                  value={Math.round((single.opacity ?? 1) * 100)}
                  min={5}
                  max={100}
                  onChange={(v) =>
                    onUpdateElement(single.id, { opacity: Math.max(0.05, Math.min(1, v / 100)) }, true)
                  }
                />
              </div>
            </Section>

            {/* TEXT PROPERTIES */}
            {single.type === 'text' && (
              <>
                <Section title="Tipografia">
                  <div className="space-y-2.5">
                    <select
                      aria-label="Família da fonte"
                      value={single.fontFamily || 'DM Sans'}
                      onChange={(e) => onUpdateElement(single.id, { fontFamily: e.target.value }, true)}
                      className="w-full h-9 px-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                      style={{ fontFamily: `"${single.fontFamily || 'DM Sans'}", sans-serif` }}
                    >
                      {STUDIO_FONTS.map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.label} ({f.style})
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Peso da fonte"
                        value={single.fontWeight || '400'}
                        onChange={(e) =>
                          onUpdateElement(single.id, { fontWeight: e.target.value as FontWeight }, true)
                        }
                        className="h-8 px-2 text-[12px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                      >
                        <option value="400">Regular</option>
                        <option value="500">Médio</option>
                        <option value="600">Seminegrito</option>
                        <option value="700">Negrito</option>
                        <option value="800">Extra negrito</option>
                      </select>

                      <NumberField
                        label="Tam"
                        value={Math.round(single.fontSize ?? 14)}
                        min={6}
                        max={160}
                        onChange={(v) =>
                          onUpdateElement(single.id, { fontSize: Math.max(6, Math.min(160, v)) }, true)
                        }
                      />
                    </div>

                    {/* Style + Align row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-md">
                        <IconToggle
                          active={Number(single.fontWeight || 400) >= 700}
                          title="Negrito"
                          onClick={() =>
                            onUpdateElement(
                              single.id,
                              { fontWeight: Number(single.fontWeight || 400) >= 700 ? '400' : '700' },
                              true,
                            )
                          }
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </IconToggle>
                        <IconToggle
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
                        </IconToggle>
                        <IconToggle
                          active={single.textDecoration === 'underline'}
                          title="Sublinhado"
                          onClick={() =>
                            onUpdateElement(
                              single.id,
                              { textDecoration: single.textDecoration === 'underline' ? 'none' : 'underline' },
                              true,
                            )
                          }
                        >
                          <Underline className="w-3.5 h-3.5" />
                        </IconToggle>
                      </div>

                      <div className="flex items-center p-0.5 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-md">
                        {(
                          [
                            { id: 'left', icon: AlignLeft, label: 'Esquerda' },
                            { id: 'center', icon: AlignCenter, label: 'Centralizar' },
                            { id: 'right', icon: AlignRight, label: 'Direita' },
                            { id: 'justify', icon: AlignJustify, label: 'Justificar' },
                          ] as const
                        ).map((a) => {
                          const Icon = a.icon;
                          return (
                            <IconToggle
                              key={a.id}
                              active={(single.textAlign || 'left') === a.id}
                              title={a.label}
                              onClick={() => onUpdateElement(single.id, { textAlign: a.id }, true)}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </IconToggle>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-[#64748B] flex justify-between">
                          <span>Entrelinha</span>
                          <span className="font-mono tabular-nums">{(single.lineHeight ?? 1.35).toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={0.9}
                          max={2.6}
                          step={0.05}
                          value={single.lineHeight ?? 1.35}
                          onChange={(e) =>
                            onUpdateElement(single.id, { lineHeight: Number(e.target.value) }, false)
                          }
                          onMouseUp={() =>
                            onUpdateElement(single.id, { lineHeight: single.lineHeight ?? 1.35 }, true)
                          }
                          className="w-full accent-[#1D4ED8]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-[#64748B] flex justify-between">
                          <span>Espaço</span>
                          <span className="font-mono tabular-nums">{single.letterSpacing ?? 0}</span>
                        </span>
                        <input
                          type="range"
                          min={-2}
                          max={10}
                          step={0.2}
                          value={single.letterSpacing ?? 0}
                          onChange={(e) =>
                            onUpdateElement(single.id, { letterSpacing: Number(e.target.value) }, false)
                          }
                          onMouseUp={() =>
                            onUpdateElement(single.id, { letterSpacing: single.letterSpacing ?? 0 }, true)
                          }
                          className="w-full accent-[#1D4ED8]"
                        />
                      </label>
                    </div>
                  </div>
                </Section>

                <Section title="Cores do texto">
                  <ColorRow
                    label="Cor do texto"
                    value={single.color || '#111827'}
                    onChange={(hex) => onUpdateElement(single.id, { color: hex }, true)}
                  />
                  <ColorRow
                    label="Fundo / realce"
                    value={single.textBackground || 'transparent'}
                    allowTransparent
                    onChange={(hex) => onUpdateElement(single.id, { textBackground: hex }, true)}
                  />
                  {single.isNativePdfEdit && single.maskRect && (
                    <ColorRow
                      label="Máscara PDF original"
                      value={single.maskRect.color || '#FFFFFF'}
                      onChange={(hex) =>
                        onUpdateElement(
                          single.id,
                          { maskRect: { ...single.maskRect!, color: hex } },
                          true,
                        )
                      }
                    />
                  )}
                </Section>
              </>
            )}

            {/* SHAPE PROPERTIES */}
            {single.type === 'shape' && (
              <Section title="Aparência da forma">
                <div className="space-y-2.5">
                  <ColorRow
                    label="Preenchimento"
                    value={single.fill || '#1D4ED8'}
                    allowTransparent
                    onChange={(hex) => onUpdateElement(single.id, { fill: hex }, true)}
                  />
                  <ColorRow
                    label="Borda"
                    value={single.stroke || 'transparent'}
                    allowTransparent
                    onChange={(hex) =>
                      onUpdateElement(
                        single.id,
                        { stroke: hex, strokeWidth: hex === 'transparent' ? 0 : Math.max(1, single.strokeWidth ?? 1) },
                        true,
                      )
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField
                      label="Borda"
                      value={single.strokeWidth ?? 0}
                      min={0}
                      max={20}
                      onChange={(v) => onUpdateElement(single.id, { strokeWidth: Math.max(0, v) }, true)}
                    />
                    {(single.shapeKind === 'rect' || single.shapeKind === 'rounded') && (
                      <NumberField
                        label="Raio"
                        value={single.borderRadius ?? 0}
                        min={0}
                        max={200}
                        onChange={(v) => onUpdateElement(single.id, { borderRadius: Math.max(0, v) }, true)}
                      />
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-[12px] text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(single.shadow)}
                      onChange={(e) => onUpdateElement(single.id, { shadow: e.target.checked }, true)}
                      className="rounded accent-[#1D4ED8]"
                    />
                    Aplicar sombra suave
                  </label>
                </div>
              </Section>
            )}

            {/* LINE PROPERTIES */}
            {single.type === 'line' && (
              <Section title="Estilo da linha">
                <div className="space-y-2.5">
                  <ColorRow
                    label="Cor"
                    value={single.stroke || '#0F172A'}
                    onChange={(hex) => onUpdateElement(single.id, { stroke: hex }, true)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <NumberField
                      label="Espess"
                      value={single.strokeWidth ?? 2}
                      min={1}
                      max={24}
                      onChange={(v) => onUpdateElement(single.id, { strokeWidth: Math.max(1, v) }, true)}
                    />
                    <select
                      value={single.lineStyle || 'solid'}
                      onChange={(e) =>
                        onUpdateElement(single.id, { lineStyle: e.target.value as LineStyle }, true)
                      }
                      className="h-8 px-2 text-[12px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                    >
                      <option value="solid">Contínua</option>
                      <option value="dashed">Tracejada</option>
                      <option value="dotted">Pontilhada</option>
                    </select>
                  </div>
                </div>
              </Section>
            )}

            {/* IMAGE PROPERTIES */}
            {single.type === 'image' && (
              <Section title="Ajustes de imagem">
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => onReplaceImage(single.id)}
                    className="w-full py-2 px-3 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[12px] font-medium text-[#1E293B] dark:text-[#E2E8F0] flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Substituir imagem
                  </button>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1B222D] rounded-md">
                    {(['cover', 'contain'] as const).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        onClick={() => onUpdateElement(single.id, { objectFit: fit }, true)}
                        className={`py-1 text-[11.5px] font-medium rounded ${
                          (single.objectFit || 'cover') === fit
                            ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {fit === 'cover' ? 'Preencher' : 'Conter'}
                      </button>
                    ))}
                  </div>
                  <NumberField
                    label="Raio"
                    value={single.borderRadius ?? 0}
                    min={0}
                    max={200}
                    onChange={(v) => onUpdateElement(single.id, { borderRadius: Math.max(0, v) }, true)}
                  />
                  <SliderRow
                    label="Brilho"
                    value={single.brightness ?? 100}
                    min={40}
                    max={160}
                    unit="%"
                    onChange={(v) => onUpdateElement(single.id, { brightness: v }, false)}
                    onCommit={(v) => onUpdateElement(single.id, { brightness: v }, true)}
                  />
                  <SliderRow
                    label="Contraste"
                    value={single.contrast ?? 100}
                    min={40}
                    max={160}
                    unit="%"
                    onChange={(v) => onUpdateElement(single.id, { contrast: v }, false)}
                    onCommit={(v) => onUpdateElement(single.id, { contrast: v }, true)}
                  />
                  <SliderRow
                    label="Preto e branco"
                    value={single.grayscale ?? 0}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateElement(single.id, { grayscale: v }, false)}
                    onCommit={(v) => onUpdateElement(single.id, { grayscale: v }, true)}
                  />
                  <label className="flex items-center gap-2 text-[12px] text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(single.shadow)}
                      onChange={(e) => onUpdateElement(single.id, { shadow: e.target.checked }, true)}
                      className="rounded accent-[#1D4ED8]"
                    />
                    Aplicar sombra suave
                  </label>
                </div>
              </Section>
            )}

            {/* ARRANGE & DELETE */}
            <Section title="Ordem e ações">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onReorderLayer(single.id, 'front')}
                  className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" /> Frente
                </button>
                <button
                  type="button"
                  onClick={() => onReorderLayer(single.id, 'back')}
                  className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> Trás
                </button>
                <button
                  type="button"
                  onClick={onDuplicateSelected}
                  className="py-1.5 px-2 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicar
                </button>
                <button
                  type="button"
                  onClick={onDeleteSelected}
                  className="py-1.5 px-2 rounded border border-[#FECACA] dark:border-[#991B1B] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25 text-[11.5px] font-medium text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Excluir
                </button>
              </div>
            </Section>
          </>
        )}

        {/* PAGE PROPERTIES WHEN NOTHING IS SELECTED */}
        {multiCount === 0 && (
          <>
            <Section title="Formato da página">
              <div className="space-y-2.5">
                <select
                  aria-label="Tamanho predefinido"
                  value={
                    PAGE_PRESETS.find((p) => p.width === page.width && p.height === page.height)
                      ?.id || 'custom'
                  }
                  onChange={(e) => {
                    const preset = PAGE_PRESETS.find((p) => p.id === e.target.value);
                    if (preset) {
                      onUpdatePage({ width: preset.width, height: preset.height }, true);
                    }
                  }}
                  className="w-full h-9 px-2.5 text-[12.5px] rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] text-[#0F172A] dark:text-white"
                >
                  {PAGE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.dimensionsText})
                    </option>
                  ))}
                  <option value="custom">Personalizado</option>
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="L (pt)"
                    value={page.width}
                    min={180}
                    max={2400}
                    onChange={(v) => onUpdatePage({ width: Math.max(180, Math.min(2400, v)) }, true)}
                  />
                  <NumberField
                    label="A (pt)"
                    value={page.height}
                    min={180}
                    max={2400}
                    onChange={(v) => onUpdatePage({ height: Math.max(180, Math.min(2400, v)) }, true)}
                  />
                </div>

                <div className="text-[11px] font-mono tabular-nums text-[#64748B] flex items-center justify-between">
                  <span>Equivalente em mm</span>
                  <span>
                    {ptToMm(page.width)} × {ptToMm(page.height)} mm
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePage({ width: page.height, height: page.width }, true)
                    }
                    className="flex-1 py-1.5 px-2.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    Inverter L/A
                  </button>
                  <button
                    type="button"
                    onClick={onRotatePage}
                    className="flex-1 py-1.5 px-2.5 rounded-md border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[11.5px] font-medium text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1"
                  >
                    <RotateCw className="w-3.5 h-3.5" /> Girar 90°
                  </button>
                </div>
              </div>
            </Section>

            <Section title="Fundo da página">
              <ColorRow
                label="Cor"
                value={page.backgroundColor || '#FFFFFF'}
                onChange={(hex) =>
                  onUpdatePage({ backgroundColor: hex, backgroundGradient: '' }, true)
                }
              />
            </Section>

            {page.pdfRasterUrl && (
              <Section title="Documento PDF importado">
                <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] mb-2 leading-relaxed">
                  Página vinculada ao PDF original. Textos nativos detectados:{' '}
                  <span className="font-mono tabular-nums font-semibold text-[#0F172A] dark:text-white">
                    {page.nativeTextBlocks?.length ?? 0}
                  </span>
                  .
                </p>
                <button
                  type="button"
                  onClick={onToggleEditPdfTextMode}
                  className={`w-full py-2 px-3 rounded-md text-[12px] font-medium flex items-center justify-center gap-1.5 ${
                    editPdfTextMode
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1D4ED8]/20 dark:text-[#93C5FD]'
                  }`}
                >
                  <FilePenLine className="w-3.5 h-3.5" />
                  {editPdfTextMode ? 'Desativar seleção de texto PDF' : 'Editar textos originais do PDF'}
                </button>
              </Section>
            )}

            <Section title="Guias e impressão">
              <div className="space-y-2 text-[12px] text-[#334155] dark:text-[#CBD5E1]">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Grade de alinhamento</span>
                  <input
                    type="checkbox"
                    checked={showGrid}
                    onChange={onToggleGrid}
                    className="rounded accent-[#1D4ED8]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Margens seguras</span>
                  <input
                    type="checkbox"
                    checked={showMargins}
                    onChange={onToggleMargins}
                    className="rounded accent-[#1D4ED8]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Sangria de impressão (3 mm)</span>
                  <input
                    type="checkbox"
                    checked={showBleed}
                    onChange={onToggleBleed}
                    className="rounded accent-[#1D4ED8]"
                  />
                </label>
              </div>
            </Section>

            <div className="pt-2 text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              Dica: clique em qualquer elemento da folha para editar cores, fontes e posição, ou dê duplo clique em um texto para digitar.
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5 pb-4 border-b border-[#ECEEF2] dark:border-[#242B36] last:border-b-0 last:pb-0">
      <h3 className="text-[12px] font-semibold text-[#334155] dark:text-[#CBD5E1]">{title}</h3>
      {children}
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="flex items-center h-8 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0E1117] px-2 gap-1.5">
      <span className="text-[10.5px] text-[#64748B] shrink-0">{label}</span>
      <input
        type="number"
        value={Number.isNaN(value) ? 0 : value}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="w-full min-w-0 text-right font-mono tabular-nums text-[12px] text-[#0F172A] dark:text-white bg-transparent outline-none"
      />
    </label>
  );
}

function ColorRow({
  label,
  value,
  allowTransparent,
  onChange,
}: {
  label: string;
  value: string;
  allowTransparent?: boolean;
  onChange: (hex: string) => void;
}) {
  const isTransparent = !value || value === 'transparent';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-[#475569] dark:text-[#94A3B8]">{label}</span>
        <div className="flex items-center gap-1.5">
          {allowTransparent && !isTransparent && (
            <button
              type="button"
              onClick={() => onChange('transparent')}
              className="text-[10.5px] text-[#64748B] hover:text-[#DC2626] px-1"
            >
              Limpar
            </button>
          )}
          <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
            {isTransparent ? 'Nenhum' : value.toUpperCase()}
          </span>
          <input
            type="color"
            aria-label={label}
            value={isTransparent ? '#FFFFFF' : value}
            onChange={(e) => onChange(e.target.value)}
            className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer bg-transparent"
          />
        </div>
      </div>
      <div className="flex gap-1 flex-wrap">
        {QUICK_COLORS.slice(0, 12).map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => onChange(hex)}
            className={`w-4 h-4 rounded-[3px] border ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                : 'border-black/15'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  unit,
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (val: number) => void;
  onCommit: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-[#64748B] flex justify-between">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onMouseUp={() => onCommit(value)}
        className="w-full accent-[#1D4ED8]"
      />
    </label>
  );
}

function IconToggle({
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
      aria-pressed={active}
      onClick={onClick}
      className={`p-1.5 rounded transition-colors ${
        active
          ? 'bg-white dark:bg-[#0F172A] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
          : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function AlignGrid({
  onAlign,
  showDistribute,
}: {
  onAlign: (mode: AlignMode) => void;
  showDistribute: boolean;
}) {
  const buttons: Array<{ mode: AlignMode; title: string; icon: React.ComponentType<{ className?: string }> }> = [
    { mode: 'left', title: 'Alinhar à esquerda', icon: AlignStartVertical },
    { mode: 'centerH', title: 'Centralizar horizontalmente', icon: AlignCenterVertical },
    { mode: 'right', title: 'Alinhar à direita', icon: AlignEndVertical },
    { mode: 'top', title: 'Alinhar ao topo', icon: AlignStartHorizontal },
    { mode: 'centerV', title: 'Centralizar verticalmente', icon: AlignCenterHorizontal },
    { mode: 'bottom', title: 'Alinhar à base', icon: AlignEndHorizontal },
  ];

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-6 gap-1">
        {buttons.map((b) => {
          const Icon = b.icon;
          return (
            <button
              key={b.mode}
              type="button"
              title={b.title}
              onClick={() => onAlign(b.mode)}
              className="h-8 rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] dark:hover:bg-[#1D4ED8]/15 text-[#475569] dark:text-[#CBD5E1] hover:text-[#1D4ED8] flex items-center justify-center transition-colors"
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>
      {showDistribute && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAlign('distH')}
            className="py-1 text-[11px] font-medium rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[#334155] dark:text-[#CBD5E1]"
          >
            Distribuir horiz.
          </button>
          <button
            type="button"
            onClick={() => onAlign('distV')}
            className="py-1 text-[11px] font-medium rounded border border-[#E2E5EB] dark:border-[#2A3240] hover:border-[#1D4ED8] text-[#334155] dark:text-[#CBD5E1]"
          >
            Distribuir vert.
          </button>
        </div>
      )}
    </div>
  );
}
