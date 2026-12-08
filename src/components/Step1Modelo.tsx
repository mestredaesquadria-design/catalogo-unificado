import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookImage,
  CheckCircle2,
  Eraser,
  Eye,
  FileUp,
  History,
  LayoutTemplate,
  Loader2,
  Lock,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  AreaCabecalho,
  BlocoTextoCabecalhoCorrigido,
  EntradaHistoricoModelo,
  ModeloPdf,
} from '../types/catalogo';

interface Step1ModeloProps {
  modelo: ModeloPdf | null;
  modeloAnteriorAtual: EntradaHistoricoModelo | null;
  totalModelosSalvos: number;
  voltandoModelo: boolean;
  carregando: boolean;
  carregandoTexto: string;
  atualizandoArea: boolean;
  corrigindoNitidez: boolean;
  erro: string | null;
  erroNitidez?: string | null;
  onEnviarModeloCompleto: (arquivo: File) => void;
  onEnviarSoCapa: (arquivo: File) => void;
  onEnviarSoCabecalho: (arquivo: File) => void;
  onUsarExemplo: () => void;
  onVoltarInicio: () => void;
  onVoltarTelaInicial: () => void;
  onAbrirAtualizarModelo: () => void;
  onVoltarModeloAnteriorAtual: () => void;
  onAtualizarAreaCabecalho: (novaArea: AreaCabecalho) => void;
  onTrocarPaginaCabecalho: (numeroPagina: number) => void;
  onRestaurarAreaAutomatica: () => void;
  onMelhorarCabecalho: (modo: 'automatico' | 'forte' | 'desfazer') => void;
  onRefazerLetrasCabecalhoIa: (apenasVermelho: boolean) => void;
  onAtualizarBlocoTextoCabecalho: (
    blocoId: string,
    patch: Partial<BlocoTextoCabecalhoCorrigido>,
  ) => void;
  onMelhorarCapa: (acao: 'automatico' | 'forte' | 'desfazer') => void;
  onRemoverMarcaDaguaModelo?: (
    alvo: 'cabecalho' | 'capa',
    intensidade: 'automatico' | 'forte',
  ) => void;
  onAvancar: () => void;
}

export function Step1Modelo({
  modelo,
  modeloAnteriorAtual,
  totalModelosSalvos,
  voltandoModelo,
  carregando,
  carregandoTexto,
  atualizandoArea,
  corrigindoNitidez,
  erro,
  erroNitidez,
  onEnviarModeloCompleto,
  onEnviarSoCapa,
  onEnviarSoCabecalho,
  onUsarExemplo,
  onVoltarInicio,
  onVoltarTelaInicial,
  onAbrirAtualizarModelo,
  onVoltarModeloAnteriorAtual,
  onAtualizarAreaCabecalho,
  onTrocarPaginaCabecalho,
  onRestaurarAreaAutomatica,
  onMelhorarCabecalho,
  onRefazerLetrasCabecalhoIa,
  onAtualizarBlocoTextoCabecalho,
  onMelhorarCapa,
  onRemoverMarcaDaguaModelo,
  onAvancar,
}: Step1ModeloProps) {
  const previewRef = useRef<HTMLDivElement | null>(null);

  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);
  const [desenhando, setDesenhando] = useState(false);
  const [pontoInicio, setPontoInicio] = useState<{ x: number; y: number } | null>(null);
  const [areaRascunho, setAreaRascunho] = useState<AreaCabecalho | null>(null);
  const [mostrarOriginalCab, setMostrarOriginalCab] = useState(false);
  const [mostrarOriginalCapa, setMostrarOriginalCapa] = useState(false);

  const obterCoordRelativa = (clientX: number, clientY: number) => {
    const el = previewRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const iniciarDesenho = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!modelo || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = obterCoordRelativa(e.clientX, e.clientY);
    setDesenhando(true);
    setPontoInicio(pt);
    setAreaRascunho({ x: pt.x, y: pt.y, largura: 0.01, altura: 0.01 });
  };

  const moverDesenho = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desenhando || !pontoInicio) return;
    const atual = obterCoordRelativa(e.clientX, e.clientY);
    const x = Math.min(pontoInicio.x, atual.x);
    const y = Math.min(pontoInicio.y, atual.y);
    const largura = Math.abs(atual.x - pontoInicio.x);
    const altura = Math.abs(atual.y - pontoInicio.y);
    setAreaRascunho({ x, y, largura, altura });
  };

  const finalizarDesenho = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desenhando || !areaRascunho) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDesenhando(false);
    setPontoInicio(null);

    if (areaRascunho.largura < 0.08 || areaRascunho.altura < 0.025) {
      setAreaRascunho(null);
      return;
    }

    const areaLimpa: AreaCabecalho = {
      x: Number(areaRascunho.x.toFixed(4)),
      y: Number(areaRascunho.y.toFixed(4)),
      largura: Number(Math.min(1 - areaRascunho.x, areaRascunho.largura).toFixed(4)),
      altura: Number(Math.min(0.45, Math.min(1 - areaRascunho.y, areaRascunho.altura)).toFixed(4)),
    };
    setAreaRascunho(null);
    onAtualizarAreaCabecalho(areaLimpa);
  };

  const areaVisivel = areaRascunho ?? modelo?.areaCabecalho ?? null;

  const usarFaixaLarguraTotal = () => {
    if (!modelo) return;
    onAtualizarAreaCabecalho({
      x: 0,
      y: 0,
      largura: 1,
      altura: modelo.areaCabecalho.altura,
    });
  };

  return (
    <section className="space-y-6">
      {/* Inputs de arquivo SEPARADOS e SEM filtro restritivo (para nunca ocultar arquivos na pasta!) */}
      <input
        id="input-modelo-completo-step1"
        type="file"
        disabled={carregando}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onEnviarModeloCompleto(f);
        }}
      />
      <input
        id="input-so-capa-step1"
        type="file"
        disabled={carregando}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onEnviarSoCapa(f);
        }}
      />
      <input
        id="input-so-cabecalho-step1"
        type="file"
        disabled={carregando}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onEnviarSoCabecalho(f);
        }}
      />

      {/* Cabeçalho do passo */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Passo 1 de 5
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Capa e cabeçalho do seu modelo
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Envie a <strong>capa</strong> e o <strong>cabeçalho</strong> separados ou em um único PDF. Os dois ficam protegidos em todas as páginas do catálogo.
          </p>
        </div>

        {modelo ? (
          <button
            type="button"
            disabled={carregando}
            onClick={onVoltarTelaInicial}
            className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar às opções de envio</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={carregando}
            onClick={onVoltarInicio}
            className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar aos 5 passos</span>
          </button>
        )}
      </div>

      {erro && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-[15px] text-red-800"
        >
          {erro}
        </div>
      )}

      {carregando && (
        <div className="bg-white border border-blue-200 rounded-xl px-5 py-4 flex items-center gap-3 text-[15.5px] font-semibold text-slate-900">
          <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
          <span>{carregandoTexto || 'Lendo o arquivo escolhido...'}</span>
        </div>
      )}

      {/* Estado inicial: botões SEPARADOS e claros */}
      {!modelo ? (
        <div className="space-y-5">
          {/* Opção 1: Enviar CAPA e CABEÇALHO separados */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                  <BookImage className="w-6 h-6" />
                </div>
                <h2 className="text-[18px] font-bold text-slate-900">
                  1. Enviar só a CAPA
                </h2>
                <p className="text-[14.5px] text-slate-600">
                  Escolha o arquivo da primeira página (PDF, JPG ou PNG).
                </p>
              </div>
              <label
                htmlFor="input-so-capa-step1"
                className={[
                  'w-full min-h-[54px] px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15.5px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer select-none',
                  carregando ? 'opacity-60 pointer-events-none' : '',
                ].join(' ')}
              >
                <FileUp className="w-5 h-5 shrink-0" />
                <span>Enviar CAPA</span>
              </label>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
                  <LayoutTemplate className="w-6 h-6" />
                </div>
                <h2 className="text-[18px] font-bold text-slate-900">
                  2. Enviar só o CABEÇALHO
                </h2>
                <p className="text-[14.5px] text-slate-600">
                  Escolha a faixa do topo ou página interna (PDF, JPG ou PNG).
                </p>
              </div>
              <label
                htmlFor="input-so-cabecalho-step1"
                className={[
                  'w-full min-h-[54px] px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15.5px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer select-none',
                  carregando ? 'opacity-60 pointer-events-none' : '',
                ].join(' ')}
              >
                <FileUp className="w-5 h-5 shrink-0" />
                <span>Enviar CABEÇALHO</span>
              </label>
            </div>
          </div>

          {/* Opção 2: Enviar 1 PDF completo (com capa + cabeçalho juntos) ou arrastar */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setArrastandoArquivo(true);
            }}
            onDragLeave={() => setArrastandoArquivo(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastandoArquivo(false);
              const f = e.dataTransfer.files?.[0];
              if (f) onEnviarModeloCompleto(f);
            }}
            className={[
              'bg-white rounded-2xl border-2 border-dashed p-7 sm:p-9 text-center transition-colors space-y-5',
              arrastandoArquivo
                ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                : 'border-slate-300 hover:border-slate-400',
            ].join(' ')}
          >
            <div className="space-y-1.5">
              <h2 className="text-[18px] font-bold text-slate-900">
                Ou envie um PDF completo com capa e cabeçalho juntos
              </h2>
              <p className="text-[14.5px] text-slate-600 max-w-xl mx-auto">
                Aceita <strong>PDF, JPG e PNG</strong>. Na janela do seu computador todos os arquivos da pasta vão aparecer — você também pode arrastar o arquivo direto para cá.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
              <label
                htmlFor="input-modelo-completo-step1"
                className={[
                  'w-full sm:w-auto min-h-[54px] px-6 rounded-xl border-2 border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[15.5px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer select-none',
                  carregando ? 'opacity-60 pointer-events-none' : '',
                ].join(' ')}
              >
                <FileUp className="w-5 h-5 shrink-0" />
                <span>Enviar modelo completo (capa e cabeçalho)</span>
              </label>

              <button
                type="button"
                disabled={carregando}
                onClick={onUsarExemplo}
                className="w-full sm:w-auto min-h-[54px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
                <span>Usar modelo de exemplo</span>
              </button>

              {totalModelosSalvos > 0 && (
                <button
                  type="button"
                  disabled={carregando}
                  onClick={onAbrirAtualizarModelo}
                  className="w-full sm:w-auto min-h-[54px] px-5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <History className="w-4 h-4 text-slate-600" />
                  <span>Usar modelo salvo ({totalModelosSalvos})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Estado preenchido: conferência da capa + ajuste do cabeçalho com botões SEPARADOS */
        <div className="space-y-6">
          {/* Barra superior do modelo carregado */}
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="text-[15.5px] font-semibold text-slate-900">
                  {modelo.nomeArquivo}
                  {modelo.versao ? (
                    <span className="ml-2 text-[13px] font-normal text-slate-500 tabular-nums">
                      · versão {modelo.versao}
                    </span>
                  ) : null}
                </p>
                <p className="text-[13.5px] text-slate-600 tabular-nums">
                  {modelo.totalPaginas}{' '}
                  {modelo.totalPaginas === 1 ? 'página' : 'páginas'} · Capa e cabeçalho protegidos
                  {modelo.ehExemplo ? ' · Modelo de exemplo' : ''}
                  {totalModelosSalvos > 1
                    ? ` · ${totalModelosSalvos} versões salvas`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {modeloAnteriorAtual && (
                <button
                  type="button"
                  disabled={carregando || voltandoModelo}
                  onClick={onVoltarModeloAnteriorAtual}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  {voltandoModelo ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4 text-slate-600" />
                  )}
                  <span>Voltar para modelo anterior</span>
                </button>
              )}

              <button
                type="button"
                disabled={carregando || voltandoModelo}
                onClick={onAbrirAtualizarModelo}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl border-2 border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-60 text-[#1D4ED8] text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Atualizar modelo (capa e cabeçalho)</span>
              </button>
            </div>
          </div>

          {/* Grade com Capa (esquerda) e Cabeçalho (direita) — cada um com seu botão independente! */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* CAPA */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-bold text-slate-900">Capa detectada</h2>
                  <p className="text-[13.5px] text-slate-600">Página 1 · Fixa e protegida</p>
                </div>
                <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-label="Protegida" />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-100 p-3 flex justify-center">
                <img
                  src={
                    mostrarOriginalCapa && modelo.capaOriginalImagemUrl
                      ? modelo.capaOriginalImagemUrl
                      : modelo.capaImagemUrl
                  }
                  alt="Prévia da capa do modelo"
                  className="max-h-[410px] w-auto object-contain rounded border border-slate-200 bg-white select-none"
                  draggable={false}
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="input-so-capa-step1"
                  className={[
                    'w-full min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
                    carregando || corrigindoNitidez ? 'opacity-60 pointer-events-none' : '',
                  ].join(' ')}
                >
                  <BookImage className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Trocar só a CAPA</span>
                </label>

                {modelo.capaNitidezAtiva || modelo.capaMarcaDaguaRemovida ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50/70 px-3 py-2 text-[12.5px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#15803D]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {modelo.capaMarcaDaguaRemovida && modelo.capaNitidezAtiva
                          ? "Marca d'água removida e nitidez melhorada"
                          : modelo.capaMarcaDaguaRemovida
                            ? "Marca d'água removida da capa"
                            : 'Capa com nitidez melhorada'}
                      </span>
                    </span>
                    <div className="flex items-center gap-2.5">
                      {modelo.capaOriginalImagemUrl && (
                        <button
                          type="button"
                          onClick={() => setMostrarOriginalCapa((v) => !v)}
                          className="text-slate-700 hover:text-slate-900 font-medium underline-offset-2 hover:underline"
                        >
                          {mostrarOriginalCapa ? 'Ver corrigida' : 'Ver original'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={corrigindoNitidez}
                        onClick={() => {
                          setMostrarOriginalCapa(false);
                          onMelhorarCapa('desfazer');
                        }}
                        className="text-slate-600 hover:text-slate-900 font-medium underline-offset-2 hover:underline disabled:opacity-50"
                      >
                        Desfazer
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={carregando || corrigindoNitidez}
                    onClick={() => {
                      setMostrarOriginalCapa(false);
                      onMelhorarCapa('automatico');
                    }}
                    className="w-full min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#EFF6FF] hover:border-blue-200 hover:text-[#1D4ED8] disabled:opacity-50 text-slate-700 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {corrigindoNitidez ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>Melhorar nitidez da capa</span>
                  </button>
                )}

                {onRemoverMarcaDaguaModelo && (
                  <button
                    type="button"
                    disabled={carregando || corrigindoNitidez}
                    onClick={() => {
                      setMostrarOriginalCapa(false);
                      onRemoverMarcaDaguaModelo('capa', 'forte');
                    }}
                    className="w-full min-h-[38px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-green-50 hover:border-green-300 hover:text-[#15803D] disabled:opacity-50 text-slate-700 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>
                      {modelo.capaMarcaDaguaRemovida
                        ? "Reforçar remoção de marca d'água"
                        : "Remover marca d'água da capa"}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* CABEÇALHO */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold text-slate-900">
                    Cabeçalho das páginas internas
                  </h2>
                  <p className="text-[13.5px] text-slate-600 tabular-nums">
                    Retirado da página {modelo.paginaCabecalho} · Fixo e protegido
                  </p>
                </div>

                {modelo.totalPaginas > 1 && (
                  <label className="flex items-center gap-2 text-[13.5px] text-slate-700">
                    <span>Usar página:</span>
                    <select
                      value={modelo.paginaCabecalho}
                      onChange={(e) => onTrocarPaginaCabecalho(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[13.5px] font-medium text-slate-900"
                    >
                      {Array.from({ length: modelo.totalPaginas }, (_, i) => i + 1).map((num) => (
                        <option key={num} value={num}>
                          Página {num} {num === 1 ? '(capa)' : '(interna)'}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {/* Instrução simples */}
              <div className="rounded-lg bg-[#EFF6FF] border border-blue-200 px-4 py-3 flex items-start gap-2.5 text-[14px] text-slate-800">
                <MousePointerClick className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                <span>
                  A caixa azul marca o cabeçalho que será colocado em todas as páginas.{' '}
                  <strong>Se estiver fora do lugar, clique e arraste com o mouse</strong> sobre a imagem abaixo para marcar a faixa certa.
                </span>
              </div>

              {/* Área interativa de desenho */}
              <div className="rounded-lg border border-slate-200 bg-slate-100 p-3 flex justify-center">
                <div
                  ref={previewRef}
                  onPointerDown={iniciarDesenho}
                  onPointerMove={moverDesenho}
                  onPointerUp={finalizarDesenho}
                  className="relative inline-block cursor-crosshair select-none touch-none border border-slate-300 bg-white rounded overflow-hidden"
                >
                  <img
                    src={modelo.paginaCabecalhoImagemUrl}
                    alt="Página de referência para o cabeçalho"
                    className="max-h-[410px] w-auto block pointer-events-none select-none"
                    draggable={false}
                  />

                  {areaVisivel && (
                    <div
                      className="absolute border-2 border-[#1D4ED8] bg-[#1D4ED8]/18 pointer-events-none"
                      style={{
                        left: `${areaVisivel.x * 100}%`,
                        top: `${areaVisivel.y * 100}%`,
                        width: `${areaVisivel.largura * 100}%`,
                        height: `${areaVisivel.altura * 100}%`,
                      }}
                    >
                      <span className="inline-block bg-[#1D4ED8] text-white text-[11px] font-semibold px-2 py-0.5 leading-tight">
                        Cabeçalho
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Recorte final + ações de ajuste */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-slate-800">
                    Como o cabeçalho ficou recortado:
                    {atualizandoArea && (
                      <span className="ml-2 font-normal text-slate-500">Atualizando...</span>
                    )}
                  </span>
                  <div className="flex items-center gap-3 text-[13.5px]">
                    <button
                      type="button"
                      onClick={usarFaixaLarguraTotal}
                      className="text-[#1D4ED8] hover:underline font-medium"
                    >
                      Estender de ponta a ponta
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={onRestaurarAreaAutomatica}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Voltar ao automático</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 overflow-hidden bg-white relative">
                  {mostrarOriginalCab && modelo.cabecalhoOriginalRecorteUrl && (
                    <span className="absolute top-1.5 right-1.5 z-10 bg-slate-900/80 text-white text-[11px] font-semibold px-2 py-0.5 rounded">
                      Original (antes da correção)
                    </span>
                  )}
                  <img
                    src={
                      mostrarOriginalCab && modelo.cabecalhoOriginalRecorteUrl
                        ? modelo.cabecalhoOriginalRecorteUrl
                        : modelo.cabecalhoRecorteUrl
                    }
                    alt="Recorte do cabeçalho selecionado"
                    className="w-full max-h-36 object-contain object-center block bg-white"
                  />
                </div>

                {/* Painel simples de correção automática de imagem e letras vermelhas borradas */}
                {(() => {
                  const blocos = modelo.cabecalhoTextosCorrigidos ?? [];
                  const blocosAtivos = blocos.filter((b) => b.ativo && b.texto.trim()).length;
                  const temCorrecao =
                    Boolean(modelo.cabecalhoNitidezAtiva) ||
                    Boolean(modelo.cabecalhoMarcaDaguaRemovida) ||
                    blocosAtivos > 0;
                  const modoForte = modelo.cabecalhoModoCorrecao === 'forte';
                  const temVermelho =
                    Boolean(modelo.cabecalhoTemVermelhoBorrado) ||
                    blocos.some((b) => b.ehVermelho);

                  return (
                    <div
                      className={[
                        'rounded-xl border p-4 space-y-3',
                        temCorrecao
                          ? 'border-blue-200 bg-[#F8FAFF]'
                          : 'border-slate-200 bg-slate-50/70',
                      ].join(' ')}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="text-[14px] font-bold text-slate-900 flex items-center gap-1.5">
                            <Wand2 className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                            <span>Correção de imagem, letras borradas e marca d&apos;água</span>
                          </p>
                          <p className="text-[13px] text-slate-600">
                            {blocosAtivos > 0
                              ? `${blocosAtivos} ${blocosAtivos === 1 ? 'texto refeito' : 'textos refeitos'} com letra bem nítida no cabeçalho.`
                              : modelo.cabecalhoNitidezAtiva
                                ? temVermelho
                                  ? 'Nitidez melhorada automaticamente (letras em vermelho tratadas).'
                                  : 'Nitidez do cabeçalho melhorada automaticamente.'
                                : temVermelho
                                  ? 'Detectamos letras em vermelho que podem ficar mais nítidas. Clique abaixo para refazer.'
                                  : 'Se alguma letra (principalmente em vermelho) estiver borrada, clique abaixo para deixar nítida.'}
                            {modelo.cabecalhoMarcaDaguaRemovida && (
                              <span className="text-[#15803D] font-medium">
                                {' '}· Marca d&apos;água removida.
                              </span>
                            )}
                          </p>
                        </div>

                        {temCorrecao && modelo.cabecalhoOriginalRecorteUrl && (
                          <button
                            type="button"
                            onClick={() => setMostrarOriginalCab((v) => !v)}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-600" />
                            <span>{mostrarOriginalCab ? 'Ver corrigido' : 'Ver original'}</span>
                          </button>
                        )}
                      </div>

                      {erroNitidez && (
                        <div
                          role="alert"
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-950"
                        >
                          {erroNitidez}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={carregando || corrigindoNitidez || atualizandoArea}
                          onClick={() => {
                            setMostrarOriginalCab(false);
                            onRefazerLetrasCabecalhoIa(true);
                          }}
                          className="min-h-[42px] px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          {corrigindoNitidez ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                          <span>Refazer letras vermelhas borradas (IA)</span>
                        </button>

                        <button
                          type="button"
                          disabled={carregando || corrigindoNitidez || atualizandoArea}
                          onClick={() => {
                            setMostrarOriginalCab(false);
                            onRefazerLetrasCabecalhoIa(false);
                          }}
                          className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <span>Refazer todas as letras (IA)</span>
                        </button>

                        <button
                          type="button"
                          disabled={carregando || corrigindoNitidez || atualizandoArea}
                          onClick={() => {
                            setMostrarOriginalCab(false);
                            onMelhorarCabecalho(modoForte ? 'automatico' : 'forte');
                          }}
                          className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <span>{modoForte ? 'Nitidez padrão' : 'Reforçar nitidez'}</span>
                        </button>

                        {onRemoverMarcaDaguaModelo && (
                          <button
                            type="button"
                            disabled={carregando || corrigindoNitidez || atualizandoArea}
                            onClick={() => {
                              setMostrarOriginalCab(false);
                              onRemoverMarcaDaguaModelo('cabecalho', 'forte');
                            }}
                            className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-green-50 hover:border-green-300 hover:text-[#15803D] disabled:opacity-50 text-slate-800 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Eraser className="w-3.5 h-3.5" />
                            <span>Remover marca d&apos;água</span>
                          </button>
                        )}

                        {temCorrecao && (
                          <button
                            type="button"
                            disabled={carregando || corrigindoNitidez || atualizandoArea}
                            onClick={() => {
                              setMostrarOriginalCab(false);
                              onMelhorarCabecalho('desfazer');
                            }}
                            className="min-h-[42px] px-3 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-50 text-[13px] font-medium inline-flex items-center gap-1 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Voltar ao original</span>
                          </button>
                        )}
                      </div>

                      {blocos.length > 0 && (
                        <div className="pt-2.5 border-t border-blue-200/70 space-y-2">
                          <p className="text-[12.5px] font-semibold text-slate-700">
                            Textos refeitos no cabeçalho (se alguma letra veio errada, corrija abaixo):
                          </p>
                          <div className="space-y-1.5">
                            {blocos.map((bloco) => (
                              <div
                                key={bloco.id}
                                className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                              >
                                <input
                                  type="checkbox"
                                  checked={bloco.ativo}
                                  onChange={(e) =>
                                    onAtualizarBlocoTextoCabecalho(bloco.id, {
                                      ativo: e.target.checked,
                                    })
                                  }
                                  aria-label={`Ativar texto ${bloco.texto}`}
                                  className="w-4 h-4 accent-[#1D4ED8] shrink-0"
                                />
                                <input
                                  type="text"
                                  value={bloco.texto}
                                  onChange={(e) =>
                                    onAtualizarBlocoTextoCabecalho(bloco.id, {
                                      texto: e.target.value,
                                    })
                                  }
                                  className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-200 text-[13.5px] font-medium text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                                />
                                {bloco.ehVermelho && (
                                  <span className="hidden sm:inline-block text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded shrink-0">
                                    Vermelho
                                  </span>
                                )}
                                <label
                                  className="inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                  title="Cor da letra"
                                >
                                  <input
                                    type="color"
                                    value={
                                      /^#[0-9a-f]{6}$/i.test(bloco.corTexto)
                                        ? bloco.corTexto
                                        : '#DC2626'
                                    }
                                    onChange={(e) =>
                                      onAtualizarBlocoTextoCabecalho(bloco.id, {
                                        corTexto: e.target.value.toUpperCase(),
                                      })
                                    }
                                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0 bg-white"
                                  />
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <label
                  htmlFor="input-so-cabecalho-step1"
                  className={[
                    'w-full min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
                    carregando || corrigindoNitidez ? 'opacity-60 pointer-events-none' : '',
                  ].join(' ')}
                >
                  <LayoutTemplate className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Trocar só o CABEÇALHO</span>
                </label>
              </div>
            </div>
          </div>

          {/* Rodapé de navegação */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={carregando}
              onClick={onVoltarTelaInicial}
              className="min-h-[52px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>

            <button
              type="button"
              onClick={onAvancar}
              className="min-h-[54px] px-8 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Está certo, definir linha do cabeçalho</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
