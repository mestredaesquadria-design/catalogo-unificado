import { useRef, useState } from 'react';
import {
  ArrowLeft,
  BookImage,
  CheckCircle2,
  FileUp,
  FolderSync,
  History,
  Info,
  LayoutTemplate,
  Loader2,
  Lock,
  MousePointerClick,
  PlusCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  arquivoParaPdfBytes,
  carregarModeloPdf,
  combinarCapaECabecalhoPdf,
  criarCapaSimplesPdfBytes,
  extrairEstiloCabecalho,
  gerarModeloAlternativoExemploPdf,
  recortarCabecalhoDeImagemUrl,
} from '../services/catalogoPdfService';
import { calcularAlturaCabecalhoPct } from '../services/catalogoBuilderService';
import { formatarDataHoraPt } from '../services/catalogoStorageService';
import type {
  AreaCabecalho,
  ConfigFormatoLinha,
  ModeloPdf,
  ModeloSalvoResumo,
} from '../types/catalogo';

export type EscopoAtualizacaoModelo = 'somente-novos' | 'todos-existentes';

interface AtualizarModeloModalProps {
  aberto: boolean;
  modeloAtual: ModeloPdf | null;
  formatoAtual: ConfigFormatoLinha;
  modelosHistorico: ModeloSalvoResumo[];
  totalProjetosExistentes: number;
  temProjetoAberto: boolean;
  aplicando: boolean;
  progressoTexto: string;
  onFechar: () => void;
  onReutilizarModeloSalvo: (modeloId: string) => Promise<ModeloPdf | null>;
  onConfirmarTroca: (
    novoModelo: ModeloPdf,
    escopo: EscopoAtualizacaoModelo,
  ) => Promise<void>;
}

export function AtualizarModeloModal({
  aberto,
  modeloAtual,
  formatoAtual,
  modelosHistorico,
  totalProjetosExistentes,
  temProjetoAberto,
  aplicando,
  progressoTexto,
  onFechar,
  onReutilizarModeloSalvo,
  onConfirmarTroca,
}: AtualizarModeloModalProps) {
  const previewRef = useRef<HTMLDivElement | null>(null);

  const [candidato, setCandidato] = useState<ModeloPdf | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [atualizandoArea, setAtualizandoArea] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);

  const [desenhando, setDesenhando] = useState(false);
  const [pontoInicio, setPontoInicio] = useState<{ x: number; y: number } | null>(null);
  const [areaRascunho, setAreaRascunho] = useState<AreaCabecalho | null>(null);

  if (!aberto) return null;

  const fecharLimpo = () => {
    if (aplicando) return;
    setCandidato(null);
    setErro(null);
    setAreaRascunho(null);
    onFechar();
  };

  const carregarCompleto = async (file: File | undefined) => {
    if (!file) return;
    setErro(null);
    setCarregando(true);
    try {
      const { bytes, nomeArquivo } = await arquivoParaPdfBytes(file, 'pagina-a4');
      const lido = await carregarModeloPdf(bytes, nomeArquivo, false);
      setCandidato(lido);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir este arquivo. Envie um PDF, JPG ou PNG.',
      );
    } finally {
      setCarregando(false);
    }
  };

  const carregarSoNovaCapa = async (file: File | undefined) => {
    if (!file) return;
    setErro(null);
    setCarregando(true);
    try {
      const { bytes: capaBytes, nomeArquivo } = await arquivoParaPdfBytes(file, 'pagina-a4');
      const base = candidato ?? modeloAtual;
      if (base) {
        const combinado = await combinarCapaECabecalhoPdf(
          capaBytes,
          base.bytes,
          Math.max(0, base.paginaCabecalho - 1),
        );
        const lido = await carregarModeloPdf(
          combinado,
          `Capa ${nomeArquivo.replace(/\.[^.]+$/, '')} + Cabeçalho`,
          false,
          2,
        );
        // Preserva o recorte exato do cabeçalho anterior!
        const recorteUrl = await recortarCabecalhoDeImagemUrl(
          lido.paginaCabecalhoImagemUrl,
          base.areaCabecalho,
        );
        setCandidato({
          ...lido,
          areaCabecalho: { ...base.areaCabecalho },
          cabecalhoRecorteUrl: recorteUrl,
          estilo: { ...base.estilo },
        });
      } else {
        const lido = await carregarModeloPdf(capaBytes, nomeArquivo, false, 1);
        setCandidato(lido);
      }
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir o arquivo da capa.',
      );
    } finally {
      setCarregando(false);
    }
  };

  const carregarSoNovoCabecalho = async (file: File | undefined) => {
    if (!file) return;
    setErro(null);
    setCarregando(true);
    try {
      const { bytes: cabBytes, nomeArquivo } = await arquivoParaPdfBytes(
        file,
        'faixa-cabecalho',
      );
      const base = candidato ?? modeloAtual;
      const capaBytes = base ? base.bytes : await criarCapaSimplesPdfBytes();
      const combinado = await combinarCapaECabecalhoPdf(capaBytes, cabBytes, 0);
      const lido = await carregarModeloPdf(
        combinado,
        base
          ? `${base.nomeArquivo.replace(/\.pdf$/i, '')} + Novo Cabeçalho`
          : nomeArquivo,
        false,
        2,
      );
      setCandidato(lido);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir o arquivo do cabeçalho.',
      );
    } finally {
      setCarregando(false);
    }
  };

  const usarModeloAlternativo = async () => {
    setErro(null);
    setCarregando(true);
    try {
      const { bytes, nomeArquivo } = await gerarModeloAlternativoExemploPdf();
      const lido = await carregarModeloPdf(bytes, nomeArquivo, true);
      setCandidato(lido);
    } catch {
      setErro('Não foi possível criar o modelo alternativo agora.');
    } finally {
      setCarregando(false);
    }
  };

  const escolherDoHistorico = async (modeloId: string) => {
    setErro(null);
    setCarregando(true);
    try {
      const carregado = await onReutilizarModeloSalvo(modeloId);
      if (!carregado) {
        setErro('Não encontramos os dados desse modelo anterior.');
      } else {
        setCandidato(carregado);
      }
    } finally {
      setCarregando(false);
    }
  };

  const atualizarArea = async (novaArea: AreaCabecalho) => {
    if (!candidato) return;
    setAtualizandoArea(true);
    try {
      const [recorteUrl, novoEstilo] = await Promise.all([
        recortarCabecalhoDeImagemUrl(candidato.paginaCabecalhoImagemUrl, novaArea),
        extrairEstiloCabecalho(candidato.bytes, candidato.paginaCabecalho, novaArea),
      ]);
      setCandidato((prev) =>
        prev
          ? {
              ...prev,
              id: undefined,
              areaCabecalho: novaArea,
              cabecalhoRecorteUrl: recorteUrl,
              estilo: novoEstilo,
            }
          : prev,
      );
    } finally {
      setAtualizandoArea(false);
    }
  };

  const trocarPagina = async (numPag: number) => {
    if (!candidato) return;
    setAtualizandoArea(true);
    try {
      const atualizado = await carregarModeloPdf(
        candidato.bytes,
        candidato.nomeArquivo,
        candidato.ehExemplo,
        numPag,
      );
      setCandidato(atualizado);
    } finally {
      setAtualizandoArea(false);
    }
  };

  const obterCoordRelativa = (clientX: number, clientY: number) => {
    const el = previewRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const iniciarDesenho = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!candidato || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = obterCoordRelativa(e.clientX, e.clientY);
    setDesenhando(true);
    setPontoInicio(pt);
    setAreaRascunho({ x: pt.x, y: pt.y, largura: 0.01, altura: 0.01 });
  };

  const moverDesenho = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!desenhando || !pontoInicio) return;
    const atual = obterCoordRelativa(e.clientX, e.clientY);
    setAreaRascunho({
      x: Math.min(pontoInicio.x, atual.x),
      y: Math.min(pontoInicio.y, atual.y),
      largura: Math.abs(atual.x - pontoInicio.x),
      altura: Math.abs(atual.y - pontoInicio.y),
    });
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
    atualizarArea(areaLimpa);
  };

  const alturaAtualPct = modeloAtual
    ? calcularAlturaCabecalhoPct(modeloAtual, formatoAtual)
    : null;
  const alturaNovaPct = candidato
    ? calcularAlturaCabecalhoPct(candidato, formatoAtual)
    : null;
  const alturaMudou =
    alturaAtualPct !== null &&
    alturaNovaPct !== null &&
    Math.abs(alturaNovaPct - alturaAtualPct) >= 0.8;

  const areaVisivel = areaRascunho ?? candidato?.areaCabecalho ?? null;

  const handleConfirmar = async (escopo: EscopoAtualizacaoModelo) => {
    if (!candidato || aplicando) return;
    await onConfirmarTroca(candidato, escopo);
    setCandidato(null);
    setErro(null);
    setAreaRascunho(null);
  };

  const modelosAnteriores = modelosHistorico.filter((m) => m.id !== modeloAtual?.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
      onClick={fecharLimpo}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-atualizar-modelo"
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Inputs SEPARADOS e sem filtro restritivo */}
        <input
          id="input-modal-completo"
          type="file"
          disabled={carregando || aplicando}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            carregarCompleto(f);
          }}
        />
        <input
          id="input-modal-so-capa"
          type="file"
          disabled={carregando || aplicando}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            carregarSoNovaCapa(f);
          }}
        />
        <input
          id="input-modal-so-cabecalho"
          type="file"
          disabled={carregando || aplicando}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            carregarSoNovoCabecalho(f);
          }}
        />

        {/* Cabeçalho da janela com botão VOLTAR visível */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              disabled={aplicando}
              onClick={() => (candidato ? setCandidato(null) : fecharLimpo())}
              className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
                Passo 1.1 · Trocar visual
              </p>
              <h2
                id="titulo-atualizar-modelo"
                className="text-[17px] sm:text-[19px] font-bold text-slate-900 truncate"
              >
                Atualizar modelo (capa e cabeçalho)
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={aplicando}
            onClick={fecharLimpo}
            aria-label="Fechar janela"
            className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-500 hover:text-slate-900 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="p-5 sm:p-6 overflow-y-auto clean-scroll space-y-6">
          {erro && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14.5px] text-red-800"
            >
              {erro}
            </div>
          )}

          {carregando && (
            <div className="rounded-xl border border-blue-200 bg-[#EFF6FF] px-4 py-3.5 flex items-center gap-3 text-[15px] font-semibold text-slate-900">
              <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
              <span>Lendo o novo arquivo...</span>
            </div>
          )}

          {!candidato ? (
            /* ETAPA A: Botões SEPARADOS para Capa, Cabeçalho ou PDF completo + histórico */
            <div className="space-y-5">
              {modeloAtual && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 flex items-center gap-4">
                  <img
                    src={modeloAtual.capaImagemUrl}
                    alt="Capa do modelo atual"
                    className="w-11 h-16 object-cover rounded border border-slate-300 bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-slate-500 uppercase tracking-wide">
                      Modelo em uso agora
                    </p>
                    <p className="text-[15px] font-bold text-slate-900 truncate">
                      {modeloAtual.nomeArquivo}
                      {modeloAtual.versao ? ` · versão ${modeloAtual.versao}` : ''}
                    </p>
                    {alturaAtualPct !== null && (
                      <p className="text-[13px] text-slate-600 tabular-nums">
                        Altura do cabeçalho: {alturaAtualPct}% da página
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Dois botões separados: só CAPA ou só CABEÇALHO */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label
                  htmlFor="input-modal-so-capa"
                  className={[
                    'p-4 rounded-xl border-2 border-slate-200 hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 bg-white flex items-center gap-3.5 cursor-pointer select-none transition-colors',
                    carregando ? 'opacity-60 pointer-events-none' : '',
                  ].join(' ')}
                >
                  <span className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                    <BookImage className="w-5 h-5" />
                  </span>
                  <span>
                    <span className="block text-[15.5px] font-bold text-slate-900">
                      Trocar só a CAPA
                    </span>
                    <span className="block text-[13px] text-slate-600">
                      Mantém o cabeçalho atual (PDF, JPG ou PNG)
                    </span>
                  </span>
                </label>

                <label
                  htmlFor="input-modal-so-cabecalho"
                  className={[
                    'p-4 rounded-xl border-2 border-slate-200 hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 bg-white flex items-center gap-3.5 cursor-pointer select-none transition-colors',
                    carregando ? 'opacity-60 pointer-events-none' : '',
                  ].join(' ')}
                >
                  <span className="w-10 h-10 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                    <LayoutTemplate className="w-5 h-5" />
                  </span>
                  <span>
                    <span className="block text-[15.5px] font-bold text-slate-900">
                      Trocar só o CABEÇALHO
                    </span>
                    <span className="block text-[13px] text-slate-600">
                      Mantém a capa atual (PDF, JPG ou PNG)
                    </span>
                  </span>
                </label>
              </div>

              {/* Enviar modelo completo */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setArrastandoArquivo(true);
                }}
                onDragLeave={() => setArrastandoArquivo(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setArrastandoArquivo(false);
                  carregarCompleto(e.dataTransfer.files?.[0]);
                }}
                className={[
                  'rounded-2xl border-2 border-dashed p-7 text-center transition-colors space-y-4',
                  arrastandoArquivo
                    ? 'border-[#1D4ED8] bg-[#EFF6FF]/70'
                    : 'border-slate-300 hover:border-slate-400',
                ].join(' ')}
              >
                <div className="space-y-1">
                  <h3 className="text-[17px] font-bold text-slate-900">
                    Ou envie um novo modelo completo (capa + cabeçalho)
                  </h3>
                  <p className="text-[14px] text-slate-600 max-w-lg mx-auto">
                    Aceita PDF, JPG e PNG. Todos os arquivos da sua pasta vão aparecer na janela.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <label
                    htmlFor="input-modal-completo"
                    className={[
                      'w-full sm:w-auto min-h-[50px] px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
                      carregando ? 'opacity-60 pointer-events-none' : '',
                    ].join(' ')}
                  >
                    <FileUp className="w-5 h-5" />
                    <span>Escolher modelo completo</span>
                  </label>

                  <button
                    type="button"
                    disabled={carregando}
                    onClick={usarModeloAlternativo}
                    className="w-full sm:w-auto min-h-[50px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Testar modelo 2027 (cabeçalho maior)</span>
                  </button>
                </div>
              </div>

              {/* Histórico de modelos anteriores */}
              {modelosAnteriores.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-2 text-slate-900">
                    <History className="w-4 h-4 text-slate-500" />
                    <h3 className="text-[15.5px] font-bold">
                      Modelos anteriores salvos ({modelosAnteriores.length})
                    </h3>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {modelosAnteriores.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={item.capaImagemUrl}
                            alt={`Capa ${item.nomeArquivo}`}
                            className="w-10 h-14 object-cover rounded border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-[14.5px] font-semibold text-slate-900 truncate">
                              {item.nomeArquivo}{' '}
                              <span className="text-slate-500 font-normal">
                                · versão {item.versao}
                              </span>
                            </p>
                            <p className="text-[12.5px] text-slate-500 tabular-nums">
                              Salvo em {formatarDataHoraPt(item.criadoEm)}
                            </p>
                            <div className="mt-1.5 h-5 max-w-[200px] rounded-xs border border-slate-200 overflow-hidden">
                              <img
                                src={item.cabecalhoRecorteUrl}
                                alt="Faixa do cabeçalho"
                                className="w-full h-full object-cover object-left"
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={carregando}
                          onClick={() => escolherDoHistorico(item.id)}
                          className="self-start sm:self-center min-h-[40px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold whitespace-nowrap shrink-0"
                        >
                          Usar este modelo
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ETAPA B + C: Conferir capa/cabeçalho e escolher onde aplicar */
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                  <div>
                    <p className="text-[15.5px] font-bold text-slate-900">
                      Novo modelo: {candidato.nomeArquivo}
                    </p>
                    <p className="text-[13px] text-slate-500 tabular-nums">
                      {candidato.totalPaginas}{' '}
                      {candidato.totalPaginas === 1 ? 'página' : 'páginas'} · Altura do cabeçalho:{' '}
                      {alturaNovaPct}% da página
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={aplicando}
                  onClick={() => setCandidato(null)}
                  className="min-h-[38px] px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[13.5px] font-medium inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Escolher outro arquivo</span>
                </button>
              </div>

              {alturaMudou && alturaAtualPct !== null && alturaNovaPct !== null && (
                <div className="rounded-xl border border-blue-200 bg-[#EFF6FF] px-4 py-3.5 flex items-start gap-3 text-[14px] text-slate-800">
                  <Info className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <p className="tabular-nums">
                    <strong>Cabeçalho com altura diferente:</strong> mudou de{' '}
                    <strong>{alturaAtualPct}%</strong> para{' '}
                    <strong>{alturaNovaPct}%</strong> da página (
                    {alturaNovaPct > alturaAtualPct ? 'mais alto' : 'mais baixo'}). A área de conteúdo e o sumário de todas as páginas serão recalculados automaticamente para nada ficar cortado.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-4 rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[14.5px] font-bold text-slate-900">
                      Nova capa
                    </span>
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  <div className="rounded-lg bg-slate-100 border border-slate-200 p-2 flex justify-center">
                    <img
                      src={candidato.capaImagemUrl}
                      alt="Nova capa"
                      className="max-h-60 w-auto object-contain rounded border border-slate-200 bg-white"
                    />
                  </div>
                  <label
                    htmlFor="input-modal-so-capa"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none"
                  >
                    <BookImage className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Trocar só a capa</span>
                  </label>
                </div>

                <div className="md:col-span-8 rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[14.5px] font-bold text-slate-900">
                      Novo cabeçalho (arraste se quiser ajustar)
                    </span>
                    {candidato.totalPaginas > 1 && (
                      <select
                        value={candidato.paginaCabecalho}
                        onChange={(e) => trocarPagina(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[13px] text-slate-800"
                      >
                        {Array.from({ length: candidato.totalPaginas }, (_, i) => i + 1).map(
                          (num) => (
                            <option key={num} value={num}>
                              Página {num} {num === 1 ? '(capa)' : '(interna)'}
                            </option>
                          ),
                        )}
                      </select>
                    )}
                  </div>

                  <p className="text-[13px] text-slate-600 flex items-center gap-1.5">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                    <span>
                      Se a caixa azul não cobrir o cabeçalho certinho, clique e arraste com o mouse sobre a imagem.
                    </span>
                  </p>

                  <div className="rounded-lg bg-slate-100 border border-slate-200 p-2 flex justify-center">
                    <div
                      ref={previewRef}
                      onPointerDown={iniciarDesenho}
                      onPointerMove={moverDesenho}
                      onPointerUp={finalizarDesenho}
                      className="relative inline-block cursor-crosshair select-none touch-none border border-slate-300 bg-white rounded overflow-hidden"
                    >
                      <img
                        src={candidato.paginaCabecalhoImagemUrl}
                        alt="Página de referência do novo cabeçalho"
                        className="max-h-60 w-auto block pointer-events-none select-none"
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
                          <span className="inline-block bg-[#1D4ED8] text-white text-[10.5px] font-semibold px-1.5 py-0.5 leading-tight">
                            Novo cabeçalho
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-slate-600 font-medium">
                      Recorte:{' '}
                      {atualizandoArea && (
                        <span className="text-slate-400">atualizando...</span>
                      )}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          atualizarArea({
                            x: 0,
                            y: 0,
                            largura: 1,
                            altura: candidato.areaCabecalho.altura,
                          })
                        }
                        className="text-[#1D4ED8] hover:underline font-medium"
                      >
                        Estender de ponta a ponta
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => atualizarArea({ ...candidato.areaAutomatica })}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Automático</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded border border-slate-200 overflow-hidden bg-white">
                    <img
                      src={candidato.cabecalhoRecorteUrl}
                      alt="Recorte do novo cabeçalho"
                      className="w-full max-h-20 object-cover object-left-top block"
                    />
                  </div>

                  <label
                    htmlFor="input-modal-so-cabecalho"
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Trocar só o cabeçalho</span>
                  </label>
                </div>
              </div>

              {aplicando && (
                <div className="rounded-xl border border-blue-200 bg-[#EFF6FF] p-4 flex items-center gap-3 text-[15px] font-semibold text-slate-900">
                  <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
                  <span>{progressoTexto || 'Aplicando o novo modelo...'}</span>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div>
                  <h3 className="text-[17px] font-bold text-slate-900">
                    Onde você quer aplicar este novo modelo?
                  </h3>
                  <p className="text-[14px] text-slate-600">
                    Só a capa e o cabeçalho mudam. As linhas de identificação e as páginas reservadas (futuras) continuam intactas — e você pode voltar para o modelo anterior em qualquer projeto.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <button
                    type="button"
                    disabled={aplicando || atualizandoArea}
                    onClick={() => handleConfirmar('somente-novos')}
                    className="text-left p-5 rounded-xl border-2 border-slate-300 bg-white hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 disabled:opacity-50 transition-colors flex flex-col gap-2 min-h-[118px]"
                  >
                    <span className="inline-flex items-center gap-2 text-[16.5px] font-bold text-slate-900">
                      <PlusCircle className="w-5 h-5 text-[#1D4ED8] shrink-0" />
                      <span>Aplicar só em projetos novos</span>
                    </span>
                    <span className="text-[13.5px] text-slate-600 leading-relaxed">
                      Guarda este modelo como padrão daqui para frente. Os projetos já salvos continuam com o modelo antigo.
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={aplicando || atualizandoArea}
                    onClick={() => handleConfirmar('todos-existentes')}
                    className="text-left p-5 rounded-xl border-2 border-[#15803D] bg-[#15803D] hover:bg-[#166534] text-white disabled:opacity-50 transition-colors flex flex-col gap-2 min-h-[118px]"
                  >
                    <span className="inline-flex items-center gap-2 text-[16.5px] font-bold">
                      <FolderSync className="w-5 h-5 shrink-0" />
                      <span>Atualizar também os projetos existentes</span>
                    </span>
                    <span className="text-[13.5px] text-green-50 leading-relaxed tabular-nums">
                      Troca a capa e o cabeçalho{' '}
                      {temProjetoAberto && totalProjetosExistentes > 0
                        ? `no projeto aberto e em ${totalProjetosExistentes} ${totalProjetosExistentes === 1 ? 'projeto salvo' : 'projetos salvos'}`
                        : totalProjetosExistentes > 0
                          ? `em todos os ${totalProjetosExistentes} ${totalProjetosExistentes === 1 ? 'projeto salvo' : 'projetos salvos'}`
                          : 'no projeto aberto agora'}
                      , mantendo páginas e ordem.
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
