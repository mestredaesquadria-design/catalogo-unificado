import { useState } from 'react';
import {
  ArrowLeft,
  Download,
  FilePlus2,
  FolderClock,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { formatarDataHoraPt } from '../services/catalogoStorageService';
import type { CatalogoSalvoResumo } from '../types/catalogo';

interface HistoricoModalProps {
  aberto: boolean;
  salvos: CatalogoSalvoResumo[];
  processandoProjetoId: string | null;
  onFechar: () => void;
  onAbrirAtualizarModelo: () => void;
  onAbrirProjeto: (id: string) => void;
  onAdicionarPaginasProjeto?: (id: string) => void;
  onAbrirUnificar?: () => void;
  onVoltarModeloAnterior: (id: string) => void;
  onBaixar: (id: string) => void;
  onExcluir: (id: string) => void;
}

export function HistoricoModal({
  aberto,
  salvos,
  processandoProjetoId,
  onFechar,
  onAbrirAtualizarModelo,
  onAbrirProjeto,
  onAdicionarPaginasProjeto,
  onAbrirUnificar,
  onVoltarModeloAnterior,
  onBaixar,
  onExcluir,
}: HistoricoModalProps) {
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);

  if (!aberto) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onFechar}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-meus-catalogos"
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onFechar}
              className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="flex items-center gap-2">
              <FolderClock className="w-5 h-5 text-[#1D4ED8] hidden sm:block" />
              <h2
                id="titulo-meus-catalogos"
                className="text-[18px] font-bold text-slate-900"
              >
                Meus catálogos salvos
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto clean-scroll space-y-4">
          {salvos.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-[13.5px] text-slate-600">
                Troque a capa e o cabeçalho de uma vez ou junte vários catálogos gerados em um único arquivo.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onAbrirUnificar && salvos.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      onFechar();
                      onAbrirUnificar();
                    }}
                    className="min-h-[42px] px-4 rounded-xl border border-[#15803D] bg-green-50 hover:bg-green-100 text-[#15803D] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Unificar catálogos</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onFechar();
                    onAbrirAtualizarModelo();
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Atualizar modelo</span>
                </button>
              </div>
            </div>
          )}

          {salvos.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-[16px] font-semibold text-slate-800">
                Você ainda não gerou nenhum catálogo
              </p>
              <p className="text-[14.5px] text-slate-500 max-w-md mx-auto">
                Sempre que você gerar um catálogo geral no Passo 4, uma cópia com nome e data fica guardada aqui neste navegador para baixar de novo ou atualizar o modelo depois.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
              {salvos.map((item) => {
                const confirmando = confirmandoId === item.id;
                const processando = processandoProjetoId === item.id;
                return (
                  <div key={item.id} className="py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[15.5px] font-semibold text-slate-900 truncate">
                          {item.nome}
                        </p>
                        <p className="text-[13px] text-slate-500 tabular-nums">
                          {item.atualizadoEm
                            ? `Atualizado em ${formatarDataHoraPt(item.atualizadoEm)}`
                            : formatarDataHoraPt(item.criadoEm)}{' '}
                          · {item.totalPaginas}{' '}
                          {item.totalPaginas === 1 ? 'página' : 'páginas'}
                          {item.paginasReservadasCount > 0
                            ? ` (${item.paginasReservadasCount} ${item.paginasReservadasCount === 1 ? 'reservada' : 'reservadas'})`
                            : ''}{' '}
                          · {item.tamanhoLegivel}
                        </p>
                        {item.modeloAtualNome && (
                          <p className="text-[12.5px] text-slate-600 truncate tabular-nums">
                            Modelo atual: <strong>{item.modeloAtualNome}</strong>
                            {item.modeloAtualVersao ? ` (v${item.modeloAtualVersao})` : ''}
                          </p>
                        )}
                        {item.perfisResumo.length > 0 && (
                          <p className="text-[12.5px] text-slate-400 truncate">
                            Perfis: {item.perfisResumo.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => onAbrirProjeto(item.id)}
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {processando ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FolderOpen className="w-3.5 h-3.5" />
                          )}
                          <span>Abrir</span>
                        </button>

                        {onAdicionarPaginasProjeto && (
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() => onAdicionarPaginasProjeto(item.id)}
                            className="min-h-[38px] px-3 rounded-lg border border-blue-200 bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                            <span>+ Páginas</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => onBaixar(item.id)}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar PDF</span>
                        </button>

                        {confirmando ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmandoId(null);
                                onExcluir(item.id);
                              }}
                              className="min-h-[38px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmandoId(null)}
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 text-slate-600 text-[13px]"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={processando}
                            onClick={() => setConfirmandoId(item.id)}
                            aria-label={`Excluir ${item.nome}`}
                            className="min-h-[38px] px-3 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 text-red-700 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Excluir catálogo</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {item.modeloAnteriorDisponivel && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[12.5px] text-slate-500 tabular-nums">
                          Modelo anterior guardado: {item.modeloAnteriorDisponivel.nomeArquivo} (v
                          {item.modeloAnteriorDisponivel.versao})
                        </span>
                        <button
                          type="button"
                          disabled={processando}
                          onClick={() => onVoltarModeloAnterior(item.id)}
                          className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          {processando ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                          )}
                          <span>Voltar para modelo anterior</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
