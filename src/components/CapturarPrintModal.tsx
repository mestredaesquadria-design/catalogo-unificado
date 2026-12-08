import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  Crop,
  ImagePlus,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import type { CatalogoImportado } from '../types/catalogo';

interface CapturarPrintModalProps {
  aberto: boolean;
  imagemInicialUrl?: string | null;
  catalogos: CatalogoImportado[];
  destinoInicialCatId?: string | null;
  ocupado?: boolean;
  onFechar: () => void;
  onSalvarPrint: (params: {
    dataUrl: string;
    destinoCatId: string | 'novo';
    tipologia: string;
    incluirNaSelecao: boolean;
  }) => Promise<void>;
}

interface RetanguloCrop {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export const CapturarPrintModal: React.FC<CapturarPrintModalProps> = ({
  aberto,
  imagemInicialUrl,
  catalogos,
  destinoInicialCatId,
  ocupado = false,
  onFechar,
  onSalvarPrint,
}) => {
  const [aba, setAba] = useState<'colar' | 'tela'>('colar');
  const [imagemUrl, setImagemUrl] = useState<string>('');
  const [crop, setCrop] = useState<RetanguloCrop | null>(null);
  const [destino, setDestino] = useState<string>('novo');
  const [tipologia, setTipologia] = useState('');
  const [incluirNaSelecao, setIncluirNaSelecao] = useState(true);
  const [erro, setErro] = useState('');
  const [capturando, setCapturando] = useState(false);

  const imgBoxRef = useRef<HTMLDivElement | null>(null);
  const dragInicioRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setErro('');
    setCrop(null);
    setTipologia('');
    setDestino(
      destinoInicialCatId && catalogos.some((c) => c.id === destinoInicialCatId)
        ? destinoInicialCatId
        : 'novo',
    );
    if (imagemInicialUrl) {
      setImagemUrl(imagemInicialUrl);
      setAba('colar');
    } else {
      setImagemUrl('');
    }
  }, [aberto, imagemInicialUrl, destinoInicialCatId, catalogos]);

  // Escuta Ctrl+V enquanto o modal estiver aberto
  useEffect(() => {
    if (!aberto) return;
    const onPaste = (ev: ClipboardEvent) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type.startsWith('image/')) {
          const blob = it.getAsFile();
          if (!blob) continue;
          ev.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            setImagemUrl(String(reader.result || ''));
            setCrop(null);
            setErro('');
          };
          reader.readAsDataURL(blob);
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [aberto]);

  if (!aberto) return null;

  const handleColarBotao = async () => {
    setErro('');
    try {
      if (!navigator.clipboard?.read) {
        setErro('Aperte Ctrl + V no teclado (ou Cmd + V no Mac) para colar o print copiado.');
        return;
      }
      const itens = await navigator.clipboard.read();
      for (const item of itens) {
        const tipoImg = item.types.find((t) => t.startsWith('image/'));
        if (tipoImg) {
          const blob = await item.getType(tipoImg);
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
            reader.readAsDataURL(blob);
          });
          setImagemUrl(dataUrl);
          setCrop(null);
          return;
        }
      }
      setErro(
        'Não há nenhuma imagem copiada ainda. Tire um print (Windows: Win + Shift + S · Mac: Cmd + Shift + 4) e clique aqui ou aperte Ctrl + V.',
      );
    } catch {
      setErro(
        'O navegador bloqueou o botão de colar. Basta apertar Ctrl + V no teclado (ou escolher a imagem pelo botão abaixo).',
      );
    }
  };

  const handleCapturarTela = async () => {
    setErro('');
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErro(
        'Este navegador não permite capturar a tela direto aqui. Tire um print (Win + Shift + S) e aperte Ctrl + V na aba "Colar print".',
      );
      return;
    }
    setCapturando(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      // Aguarda um instante para o quadro estabilizar
      await new Promise((r) => setTimeout(r, 220));
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Falha ao capturar imagem.');
      ctx.drawImage(video, 0, 0, w, h);
      setImagemUrl(canvas.toDataURL('image/png'));
      setCrop(null);
    } catch {
      setErro(
        'Não foi possível capturar a tela (ou foi cancelado). Dica rápida: tire um print com Win + Shift + S e aperte Ctrl + V aqui!',
      );
    } finally {
      if (stream) {
        for (const t of stream.getTracks()) t.stop();
      }
      setCapturando(false);
    }
  };

  const handleArquivoImagem = (file: File) => {
    setErro('');
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      if (!res.startsWith('data:image/')) {
        setErro('Escolha um arquivo de imagem (JPG ou PNG).');
        return;
      }
      setImagemUrl(res);
      setCrop(null);
    };
    reader.readAsDataURL(file);
  };

  const pontoCrop = (ev: React.PointerEvent<HTMLDivElement>) => {
    const el = imgBoxRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((ev.clientX - rect.left) / rect.width),
      y: clamp01((ev.clientY - rect.top) / rect.height),
    };
  };

  const handlePointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.button !== 0) return;
    const pt = pontoCrop(ev);
    if (!pt) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    dragInicioRef.current = pt;
    setCrop({ x: pt.x, y: pt.y, largura: 0.002, altura: 0.002 });
  };

  const handlePointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const ini = dragInicioRef.current;
    if (!ini) return;
    const pt = pontoCrop(ev);
    if (!pt) return;
    setCrop({
      x: Math.min(ini.x, pt.x),
      y: Math.min(ini.y, pt.y),
      largura: Math.abs(pt.x - ini.x),
      altura: Math.abs(pt.y - ini.y),
    });
  };

  const handlePointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!dragInicioRef.current) return;
    dragInicioRef.current = null;
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    } catch {
      // noop
    }
    setCrop((atual) => (atual && atual.largura >= 0.03 && atual.altura >= 0.03 ? atual : null));
  };

  const recortarSeNecessario = async (srcUrl: string): Promise<string> => {
    if (!crop) return srcUrl;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao recortar imagem.'));
      el.src = srcUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const sx = Math.round(crop.x * w);
    const sy = Math.round(crop.y * h);
    const sw = Math.max(12, Math.round(crop.largura * w));
    const sh = Math.max(12, Math.round(crop.altura * h));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return srcUrl;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas.toDataURL('image/png');
  };

  const handleConfirmar = async () => {
    if (!imagemUrl) return;
    setErro('');
    try {
      const finalUrl = await recortarSeNecessario(imagemUrl);
      await onSalvarPrint({
        dataUrl: finalUrl,
        destinoCatId: destino === 'novo' ? 'novo' : destino,
        tipologia: tipologia.trim(),
        incluirNaSelecao,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível adicionar este print.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-[#E2E6EC] rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-3.5 border-b border-[#E2E6EC] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">Adicionar página por Print</h3>
            <p className="text-xs text-[#64748B]">
              Perfeito para catálogos muito grandes (ex.: 400 páginas) que não precisam ser baixados inteiros.
            </p>
          </div>
          <button
            type="button"
            disabled={ocupado}
            onClick={onFechar}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {!imagemUrl ? (
            <>
              <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setAba('colar')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    aba === 'colar' ? 'bg-[#1D4ED8] text-white' : 'text-[#334155]'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Colar print (Ctrl + V)
                </button>
                <button
                  type="button"
                  onClick={() => setAba('tela')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    aba === 'tela' ? 'bg-[#1D4ED8] text-white' : 'text-[#334155]'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  Capturar tela agora
                </button>
              </div>

              {aba === 'colar' ? (
                <div className="border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] rounded-2xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
                    <ClipboardPaste className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    Tire um print da página e aperte Ctrl + V aqui
                  </p>
                  <p className="text-xs text-[#64748B]">
                    No Windows: <strong>Win + Shift + S</strong> · No Mac:{' '}
                    <strong>Cmd + Shift + 4</strong> · depois <strong>Ctrl + V</strong>
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleColarBotao()}
                      className="px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                      Colar print copiado
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#1E293B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Escolher print salvo
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleArquivoImagem(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] rounded-2xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    Escolha a janela ou aba onde o catálogo está aberto
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Depois de capturar, você pode recortar exatamente só a folha do perfil.
                  </p>
                  <button
                    type="button"
                    disabled={capturando}
                    onClick={() => void handleCapturarTela()}
                    className="px-5 py-2.5 rounded-xl bg-[#0F2544] hover:bg-[#1E3A5F] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {capturando ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    Capturar tela agora
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#334155] inline-flex items-center gap-1.5">
                  <Crop className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  {crop
                    ? 'Recorte marcado! Só a parte dentro da linha azul será adicionada.'
                    : 'Opcional: arraste o mouse sobre a imagem para recortar só a página.'}
                </p>
                <div className="flex items-center gap-2">
                  {crop && (
                    <button
                      type="button"
                      onClick={() => setCrop(null)}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Usar imagem inteira
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setImagemUrl('');
                      setCrop(null);
                    }}
                    className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Trocar print
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-[#F1F5F9] border border-[#E2E6EC] rounded-xl p-2 max-h-[380px] overflow-auto">
                <div
                  ref={imgBoxRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="relative inline-block cursor-crosshair select-none touch-none"
                >
                  <img
                    src={imagemUrl}
                    alt="Print capturado"
                    className="max-h-[350px] w-auto block pointer-events-none"
                  />
                  {crop && (
                    <div
                      style={{
                        left: `${crop.x * 100}%`,
                        top: `${crop.y * 100}%`,
                        width: `${crop.largura * 100}%`,
                        height: `${crop.altura * 100}%`,
                      }}
                      className="absolute border-2 border-[#1D4ED8] bg-[#1D4ED8]/10 pointer-events-none shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]"
                    />
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#0F172A]">Onde salvar esta página?</label>
                  <select
                    value={destino}
                    onChange={(e) => setDestino(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm font-medium text-[#0F172A]"
                  >
                    <option value="novo">Criar novo catálogo "Prints"</option>
                    {catalogos.map((c) => (
                      <option key={c.id} value={c.id}>
                        Adicionar em: {c.nomeExibicao} ({c.paginas.length} pág.)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#0F172A]">
                    Tipologia no cabeçalho (opcional)
                  </label>
                  <input
                    type="text"
                    value={tipologia}
                    onChange={(e) => setTipologia(e.target.value)}
                    placeholder="Ex: VENEZIANA, CORRER, MAXIM-AR..."
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm font-medium text-[#0F172A]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={incluirNaSelecao}
                  onChange={(e) => setIncluirNaSelecao(e.target.checked)}
                />
                Já deixar esta página marcada para entrar no catálogo final
              </label>
            </div>
          )}

          {erro && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
              {erro}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3 border-t border-[#E2E6EC] bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={ocupado}
            onClick={onFechar}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-sm font-semibold text-[#334155] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={ocupado || !imagemUrl}
            onClick={() => void handleConfirmar()}
            className="px-5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {ocupado ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            Adicionar página
          </button>
        </div>
      </div>
    </div>
  );
};
