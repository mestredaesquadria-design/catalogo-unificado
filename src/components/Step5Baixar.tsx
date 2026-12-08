import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus,
  FilePlus2,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { formatarDataHoraPt } from '../services/catalogoStorageService';
import type { CatalogoSalvoResumo, ResultadoGeracao } from '../types/catalogo';

interface Step5BaixarProps {
  resultado: ResultadoGeracao | null;
  salvos: CatalogoSalvoResumo[];
  processandoProjetoId: string | null;
  onBaixarAtual: (nomeArquivo: string) => void;
  onRenomearAtual: (novoNome: string) => void;
  onAbrirProjeto: (id: string) => void;
  onAdicionarPaginasProjeto?: (id: string) => void;
  onAbrirUnificar?: () => void;
  onBaixarSalvo: (id: string) => void;
  onExcluirSalvo: (id: string) => void;
  onVoltarModeloAnteriorProjeto: (id: string) => void;
  onAbrirAtualizarModelo: () => void;
  onIrParaGerar: () => void;
  onVoltarParaAjustar: () => void;
  onNovoCatalogo: () => void;
}

export function Step5Baixar({
  resultado,
  salvos,
  processandoProjetoId,
  onBaixarAtual,
  onRenomearAtual,
  onAbrirProjeto,
  onAdicionarPaginasProjeto,
  onAbrirUnificar,
  onBaixarSalvo,
  onExcluirSalvo,
  onVoltarModeloAnteriorProjeto,
  onAbrirAtualizarModelo,
  onIrParaGerar,
  onVoltarParaAjustar,
  onNovoCatalogo,
}: Step5BaixarProps) {
  const [nomeEditado, setNomeEditado] = useState(resultado?.nome ?? '');
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<string | null>(null);
  const [confirmandoAtual, setConfirmandoAtual] = useState(false);

  useEffect(() => {
    setNomeEditado(resultado?.nome ?? '');
    setConfirmandoAtual(false);
  }, [resultado?.idSalvo, resultado?.nome]);

  const salvarNomeSeAlterado = () => {
    if (!resultado) return;
    const limpo = nomeEditado.trim();
    if (limpo && limpo !== resultado.nome) {
      onRenomearAtual(limpo);
    }
  };

  const resumoAtualSalvo = resultado
    ? salvos.find((s) => s.id === resultado.idSalvo)
    : undefined;

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p
            className={[
              'text-[13px] font-semibold uppercase tracking-wide',
              resultado ? 'text-[#15803D]' : 'text-[#1D4ED8]',
            ].join(' ')}
          >
            {resultado ? 'Passo 5 de 5 · Concluído' : 'Passo 5 de 5'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            {resultado
              ? 'Seu catálogo geral está pronto'
              : 'Baixar e projetos salvos'}
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            {resultado
              ? 'Confira as primeiras páginas abaixo e clique no botão verde para baixar o arquivo PDF completo.'
              : 'Aqui ficam todos os catálogos salvos neste computador para baixar novamente, reabrir ou voltar ao modelo anterior.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onVoltarParaAjustar}
          className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>

      {/* Cartão principal de download OU estado vazio amigável */}
      {resultado ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-green-50 text-[#15803D] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  PDF montado e salvo com sucesso
                </h2>
                <p className="text-[14.5px] text-slate-600 tabular-nums">
                  {resultado.totalPaginas}{' '}
                  {resultado.totalPaginas === 1 ? 'página' : 'páginas'} (1 capa ·{' '}
                  {resultado.paginasSumario}{' '}
                  {resultado.paginasSumario === 1 ? 'sumário' : 'págs. de sumário'} ·{' '}
                  {resultado.paginasPerfis}{' '}
                  {resultado.paginasPerfis === 1 ? 'perfil' : 'perfis'}
                  {resultado.paginasReservadasCount > 0
                    ? ` · ${resultado.paginasReservadasCount} ${resultado.paginasReservadasCount === 1 ? 'reservada' : 'reservadas'}`
                    : ''}
                  ) · {resultado.tamanhoLegivel}
                </p>
                {resultado.modeloNome && (
                  <p className="text-[13.5px] text-slate-500 tabular-nums">
                    Modelo aplicado: <strong className="text-slate-700">{resultado.modeloNome}</strong>
                    {resultado.modeloVersao ? ` (versão ${resultado.modeloVersao})` : ''}
                    {resultado.recalculouConteudo
                      ? ' · Área de conteúdo ajustada automaticamente'
                      : ''}
                  </p>
                )}
                <p className="text-[13.5px] text-slate-500">
                  Uma cópia com nome e data foi salva automaticamente neste navegador para você baixar novamente quando precisar.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
              {onAdicionarPaginasProjeto && (
                <button
                  type="button"
                  disabled={processandoProjetoId === resultado.idSalvo}
                  onClick={() => onAdicionarPaginasProjeto(resultado.idSalvo)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 text-[#1D4ED8] text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>+ Adicionar páginas / nova linha</span>
                </button>
              )}

              {resumoAtualSalvo?.modeloAnteriorDisponivel && (
                <button
                  type="button"
                  disabled={processandoProjetoId === resultado.idSalvo}
                  onClick={() => onVoltarModeloAnteriorProjeto(resultado.idSalvo)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  {processandoProjetoId === resultado.idSalvo ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4 text-slate-600" />
                  )}
                  <span>Voltar para modelo anterior</span>
                </button>
              )}

              {confirmandoAtual ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={processandoProjetoId === resultado.idSalvo}
                    onClick={() => {
                      setConfirmandoAtual(false);
                      onExcluirSalvo(resultado.idSalvo);
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[13.5px] font-semibold whitespace-nowrap transition-colors"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmandoAtual(false)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium whitespace-nowrap transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={processandoProjetoId === resultado.idSalvo}
                  onClick={() => setConfirmandoAtual(true)}
                  className="min-h-[42px] px-4 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 text-red-700 text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Excluir este catálogo</span>
                </button>
              )}
            </div>
          </div>

          {/* Nome do arquivo + botão grande de baixar */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end pt-2 border-t border-slate-100">
            <div className="md:col-span-6 space-y-1.5">
              <label
                htmlFor="nome-arquivo-baixar"
                className="block text-[13.5px] font-semibold text-slate-700"
              >
                Nome do arquivo PDF
              </label>
              <input
                id="nome-arquivo-baixar"
                type="text"
                value={nomeEditado}
                onChange={(e) => setNomeEditado(e.target.value)}
                onBlur={salvarNomeSeAlterado}
                className="w-full min-h-[54px] px-4 rounded-xl border border-slate-300 text-[15.5px] font-medium text-slate-900"
              />
            </div>

            <div className="md:col-span-6">
              <button
                type="button"
                onClick={() => {
                  salvarNomeSeAlterado();
                  onBaixarAtual(nomeEditado.trim() || resultado.nome);
                }}
                className="w-full min-h-[58px] px-7 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[16.5px] font-bold tracking-wide inline-flex items-center justify-center gap-2.5 transition-colors"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>BAIXAR CATÁLOGO GERAL (PDF)</span>
              </button>
            </div>
          </div>

          {/* Prévia das primeiras páginas geradas */}
          {resultado.previewsIniciais.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <h3 className="text-[14.5px] font-semibold text-slate-800">
                Prévia das primeiras páginas do arquivo final
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {resultado.previewsIniciais.map((prev, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="aspect-[1/1.41] rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                      <img
                        src={prev.imagemUrl}
                        alt={prev.titulo}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="text-[12.5px] font-medium text-slate-600 text-center tabular-nums">
                      {prev.titulo}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-[19px] font-bold text-slate-900">
              Nenhum catálogo gerado nesta sessão
            </h2>
            <p className="text-[14.5px] text-slate-600">
              {salvos.length > 0
                ? 'Você pode baixar ou abrir qualquer projeto salvo na lista abaixo, ou ir para o Passo 4 gerar um novo PDF.'
                : 'Quando você gerar seu catálogo no Passo 4, o botão de download e a prévia vão aparecer aqui.'}
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={onIrParaGerar}
              className="min-h-[50px] px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[15px] font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <FileCheck2 className="w-5 h-5" />
              <span>Ir para Passo 4 — Gerar catálogo</span>
            </button>
          </div>
        </div>
      )}

      {/* Histórico de catálogos salvos (sempre acessível!) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[17px] font-bold text-slate-900">
              Projetos salvos neste computador
            </h2>
            <p className="text-[13.5px] text-slate-500">
              Reabra, baixe novamente ou volte ao modelo anterior em qualquer projeto.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {onAbrirUnificar && (
              <button
                type="button"
                disabled={salvos.length < 2}
                onClick={onAbrirUnificar}
                title={
                  salvos.length < 2
                    ? 'Salve pelo menos 2 catálogos para unificar em um só PDF'
                    : 'Juntar os catálogos salvos em um único arquivo PDF'
                }
                className="min-h-[42px] px-4 rounded-xl border border-[#15803D] bg-green-50 hover:bg-green-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed text-[#15803D] text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Unificar catálogos salvos</span>
              </button>
            )}
            <button
              type="button"
              onClick={onAbrirAtualizarModelo}
              className="min-h-[42px] px-4 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Atualizar modelo (capa e cabeçalho)</span>
            </button>
          </div>
        </div>

        {salvos.length === 0 ? (
          <p className="text-[14.5px] text-slate-500 py-4">
            Nenhum catálogo salvo ainda.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {salvos.map((item) => {
              const ehAtual = Boolean(resultado && item.id === resultado.idSalvo);
              const confirmando = confirmandoExclusaoId === item.id;
              const processando = processandoProjetoId === item.id;
              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[15px] font-semibold text-slate-900 truncate">
                      {item.nome}
                      {ehAtual && (
                        <span className="ml-2 text-[12.5px] font-medium text-[#15803D]">
                          · Aberto agora
                        </span>
                      )}
                    </p>
                    <p className="text-[13px] text-slate-500 tabular-nums">
                      {item.atualizadoEm
                        ? `Atualizado em ${formatarDataHoraPt(item.atualizadoEm)}`
                        : `Salvo em ${formatarDataHoraPt(item.criadoEm)}`}{' '}
                      · {item.totalPaginas}{' '}
                      {item.totalPaginas === 1 ? 'página' : 'páginas'} ·{' '}
                      {item.tamanhoLegivel}
                    </p>
                    {item.modeloAtualNome && (
                      <p className="text-[12.5px] text-slate-500 truncate tabular-nums">
                        Modelo: {item.modeloAtualNome}
                        {item.modeloAtualVersao ? ` (v${item.modeloAtualVersao})` : ''}
                        {item.modeloAnteriorDisponivel
                          ? ` · Anterior salvo: ${item.modeloAnteriorDisponivel.nomeArquivo} (v${item.modeloAnteriorDisponivel.versao})`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => onAbrirProjeto(item.id)}
                      className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {processando ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderOpen className="w-4 h-4 text-slate-600" />
                      )}
                      <span>Abrir para editar</span>
                    </button>

                    {onAdicionarPaginasProjeto && (
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() => onAdicionarPaginasProjeto(item.id)}
                        className="min-h-[40px] px-3.5 rounded-lg border border-blue-200 bg-[#EFF6FF] hover:bg-blue-100 disabled:opacity-50 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>+ Páginas</span>
                      </button>
                    )}

                    {item.modeloAnteriorDisponivel && (
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() => onVoltarModeloAnteriorProjeto(item.id)}
                        className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {processando ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                        )}
                        <span>Voltar para modelo anterior</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={processando}
                      onClick={() => onBaixarSalvo(item.id)}
                      className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Baixar PDF</span>
                    </button>

                    {confirmando ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmandoExclusaoId(null);
                            onExcluirSalvo(item.id);
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmandoExclusaoId(null)}
                          className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 text-slate-600 text-[13px]"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={processando}
                        onClick={() => setConfirmandoExclusaoId(item.id)}
                        aria-label={`Excluir ${item.nome}`}
                        className="min-h-[40px] px-3.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 text-red-700 text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Excluir catálogo</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ações secundárias */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onVoltarParaAjustar}
          className="min-h-[50px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{resultado ? 'Voltar e ajustar algum perfil' : 'Voltar aos 5 passos'}</span>
        </button>

        <button
          type="button"
          onClick={onNovoCatalogo}
          className="min-h-[50px] px-6 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <FilePlus className="w-4 h-4" />
          <span>Montar um novo catálogo</span>
        </button>
      </div>
    </section>
  );
}
