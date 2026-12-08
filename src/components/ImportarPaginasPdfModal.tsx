import React, { useMemo, useState } from 'react';
import { FileText, Loader2, X } from 'lucide-react';
import { interpretarIntervaloPaginasPdf } from '../services/catalogoPdfService';

interface ImportarPaginasPdfModalProps {
  aberto: boolean;
  nomeArquivo: string;
  totalPaginas: number;
  ocupado?: boolean;
  onCancelar: () => void;
  onConfirmar: (numerosPaginas: number[] | 'todas') => void;
}

export const ImportarPaginasPdfModal: React.FC<ImportarPaginasPdfModalProps> = ({
  aberto,
  nomeArquivo,
  totalPaginas,
  ocupado = false,
  onCancelar,
  onConfirmar,
}) => {
  const [texto, setTexto] = useState(() => `1-${Math.min(15, Math.max(1, totalPaginas))}`);

  const paginasValidas = useMemo(
    () => interpretarIntervaloPaginasPdf(texto, totalPaginas),
    [texto, totalPaginas],
  );

  if (!aberto) return null;

  const aplicarAtalho = (valor: string) => setTexto(valor);

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E6EC] rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">Catálogo grande detectado</h3>
              <p className="text-xs text-[#475569] mt-0.5 break-all">
                <strong>{nomeArquivo}</strong> tem{' '}
                <strong className="tabular-nums">{totalPaginas} páginas</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={ocupado}
            onClick={onCancelar}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#334155] leading-relaxed">
          Para abrir rapidinho sem travar, escolha só as páginas que você precisa agora (você pode
          importar outras depois ou usar a opção <strong>Colar Print</strong>).
        </p>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#0F172A] block">
            Quais páginas deseja trazer?
          </label>
          <input
            type="text"
            value={texto}
            disabled={ocupado}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ex: 12, 15, 20-35, 108"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
          />
          <p className="text-xs text-[#64748B]">
            Separe páginas com vírgula e use traço para sequências. Exemplo:{' '}
            <strong>5, 12, 20-32</strong>.
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => aplicarAtalho(`1-${Math.min(10, totalPaginas)}`)}
              className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#1E293B] cursor-pointer"
            >
              1 a {Math.min(10, totalPaginas)}
            </button>
            {totalPaginas > 10 && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => aplicarAtalho(`1-${Math.min(25, totalPaginas)}`)}
                className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#1E293B] cursor-pointer"
              >
                1 a {Math.min(25, totalPaginas)}
              </button>
            )}
            {totalPaginas > 25 && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => aplicarAtalho(`1-${Math.min(50, totalPaginas)}`)}
                className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#1E293B] cursor-pointer"
              >
                1 a {Math.min(50, totalPaginas)}
              </button>
            )}
            <button
              type="button"
              disabled={ocupado}
              onClick={() => aplicarAtalho('')}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-xs font-medium text-[#475569] cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E6EC] px-3.5 py-2.5 text-xs font-semibold text-[#1E293B] tabular-nums">
          {paginasValidas.length > 0 ? (
            <span>
              <strong className="text-[#1D4ED8]">{paginasValidas.length}</strong>{' '}
              {paginasValidas.length === 1
                ? 'página será importada'
                : 'páginas serão importadas'}
              .
            </span>
          ) : (
            <span className="text-[#B91C1C]">
              Digite pelo menos um número entre 1 e {totalPaginas}.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onConfirmar('todas')}
            className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] underline cursor-pointer disabled:opacity-40"
          >
            Importar todas as {totalPaginas} (pode demorar)
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ocupado}
              onClick={onCancelar}
              className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#334155] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={ocupado || paginasValidas.length === 0}
              onClick={() => onConfirmar(paginasValidas)}
              className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {ocupado && <Loader2 className="w-4 h-4 animate-spin" />}
              Importar selecionadas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
