import { ArrowLeft, BookOpen, BookText, Bot, Check, FolderClock } from 'lucide-react';
import type { EtapaAssistente } from '../types/catalogo';

interface TopWizardBarProps {
  etapaAtual: EtapaAssistente;
  etapasLiberadas: Record<EtapaAssistente, boolean>;
  etapasConcluidas: Record<EtapaAssistente, boolean>;
  totalSalvos: number;
  podeVoltar: boolean;
  onVoltar: () => void;
  onIrParaEtapa: (etapa: EtapaAssistente) => void;
  onAbrirHistorico: () => void;
  onAbrirManual?: () => void;
  onAbrirAssistente: () => void;
}

const ETAPAS: Array<{ id: EtapaAssistente; numero: string; titulo: string }> = [
  { id: 'inicio', numero: '', titulo: 'Início' },
  { id: 'modelo', numero: '1', titulo: 'Modelo' },
  { id: 'formato', numero: '1.5', titulo: 'Formato' },
  { id: 'catalogos', numero: '2', titulo: 'Catálogos' },
  { id: 'selecionar', numero: '3', titulo: 'Páginas' },
  { id: 'gerar', numero: '4', titulo: 'Gerar' },
  { id: 'baixar', numero: '5', titulo: 'Baixar' },
];

export function TopWizardBar({
  etapaAtual,
  etapasConcluidas,
  totalSalvos,
  podeVoltar,
  onVoltar,
  onIrParaEtapa,
  onAbrirHistorico,
  onAbrirManual,
  onAbrirAssistente,
}: TopWizardBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Esquerda: Botão Voltar (quando disponível) + Marca */}
        <div className="flex items-center gap-2.5 shrink-0">
          {podeVoltar && (
            <button
              type="button"
              onClick={onVoltar}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Voltar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onIrParaEtapa('inicio')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group"
            title="Voltar para a tela dos 5 passos"
          >
            <span className="w-9 h-9 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </span>
            <span className="hidden sm:inline text-[17px] font-bold tracking-tight text-slate-900 font-display">
              Catálogo Unificado
            </span>
          </button>
        </div>

        {/* Centro: Todos os passos separados e sempre liberados */}
        <nav
          aria-label="Etapas do assistente"
          className="hidden lg:flex items-center gap-0.5"
        >
          {ETAPAS.map((etapa, idx) => {
            const ativa = etapaAtual === etapa.id;
            const concluida = etapa.id !== 'inicio' && etapasConcluidas[etapa.id] && !ativa;

            return (
              <div key={etapa.id} className="flex items-center">
                <button
                  type="button"
                  onClick={() => onIrParaEtapa(etapa.id)}
                  className={[
                    'px-2.5 py-1.5 rounded-lg text-[13.5px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors',
                    ativa
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : concluida
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-600 hover:bg-slate-100',
                  ].join(' ')}
                >
                  {concluida ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" strokeWidth={2.75} />
                  ) : etapa.numero ? (
                    <span
                      className={[
                        'text-[12px] tabular-nums font-mono',
                        ativa ? 'text-[#1D4ED8] font-semibold' : 'text-slate-400',
                      ].join(' ')}
                    >
                      {etapa.numero}
                    </span>
                  ) : null}
                  <span>{etapa.titulo}</span>
                </button>
                {idx < ETAPAS.length - 1 && (
                  <span className="text-slate-300 mx-0.5 select-none" aria-hidden="true">
                    /
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        {/* Direita: Manual + Meus catálogos + botão circular compacto do Assistente Virtual */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onAbrirManual && (
            <button
              type="button"
              onClick={onAbrirManual}
              title="Manual de uso (visualizar, salvar, baixar e exportar)"
              aria-label="Abrir Manual de uso"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <BookText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span className="hidden md:inline">Manual</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAbrirHistorico}
            className="inline-flex items-center gap-2 px-2.5 sm:px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] sm:text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <FolderClock className="w-4 h-4 text-slate-600 shrink-0" />
            <span className="hidden sm:inline">Meus catálogos</span>
            {totalSalvos > 0 && (
              <span className="text-slate-500 font-mono text-[12.5px] tabular-nums">
                ({totalSalvos})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onAbrirAssistente}
            title="Assistente Virtual (ajuda e correções)"
            aria-label="Abrir Assistente Virtual"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Bot className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Barra de passos compacta para telas menores */}
      <nav
        aria-label="Etapas do assistente"
        className="lg:hidden border-t border-slate-100 bg-slate-50/80 overflow-x-auto clean-scroll"
      >
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center gap-1 min-w-max">
          {ETAPAS.map((etapa, idx) => {
            const ativa = etapaAtual === etapa.id;
            const concluida = etapa.id !== 'inicio' && etapasConcluidas[etapa.id] && !ativa;
            return (
              <div key={etapa.id} className="flex items-center">
                <button
                  type="button"
                  onClick={() => onIrParaEtapa(etapa.id)}
                  className={[
                    'px-2.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5',
                    ativa
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                      : concluida
                        ? 'text-slate-700'
                        : 'text-slate-600',
                  ].join(' ')}
                >
                  {concluida ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" strokeWidth={2.75} />
                  ) : etapa.numero ? (
                    <span className="text-[12px] font-mono tabular-nums">{etapa.numero}</span>
                  ) : null}
                  <span>{etapa.titulo}</span>
                </button>
                {idx < ETAPAS.length - 1 && (
                  <span className="text-slate-300 mx-0.5 select-none">/</span>
                )}
              </div>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
