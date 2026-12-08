import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Layers, Loader2, X } from 'lucide-react';
import type { CatalogoSalvoResumo } from '../types/catalogo';
import { formatarDataHoraPt } from '../services/catalogoStorageService';

interface UnificarCatalogosModalProps {
  aberto: boolean;
  salvos: CatalogoSalvoResumo[];
  temModeloAtual: boolean;
  ocupado?: boolean;
  progressoTexto?: string;
  onFechar: () => void;
  onConfirmar: (params: {
    idsOrdenados: string[];
    titulo: string;
    removerCapasRepetidas: boolean;
    usarCapaModeloAtual: boolean;
  }) => Promise<void>;
}

export const UnificarCatalogosModal: React.FC<UnificarCatalogosModalProps> = ({
  aberto,
  salvos,
  temModeloAtual,
  ocupado = false,
  progressoTexto = '',
  onFechar,
  onConfirmar,
}) => {
  const [ordemIds, setOrdemIds] = useState<string[]>([]);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [titulo, setTitulo] = useState('Catálogo Geral Unificado');
  const [removerCapasRepetidas, setRemoverCapasRepetidas] = useState(true);
  const [usarCapaModeloAtual, setUsarCapaModeloAtual] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const ids = salvos.map((s) => s.id);
    setOrdemIds(ids);
    setMarcados(new Set(ids));
    setTitulo('Catálogo Geral Unificado');
    setRemoverCapasRepetidas(true);
    setUsarCapaModeloAtual(false);
  }, [aberto, salvos]);

  if (!aberto) return null;

  const mapa = new Map(salvos.map((s) => [s.id, s]));
  const listaOrdenada = ordemIds
    .map((id) => mapa.get(id))
    .filter((s): s is CatalogoSalvoResumo => Boolean(s));

  const selecionadosOrdenados = ordemIds.filter((id) => marcados.has(id) && mapa.has(id));
  const totalPaginasEstimado = selecionadosOrdenados.reduce((acc, id, idx) => {
    const s = mapa.get(id);
    if (!s) return acc;
    const descontaCapa =
      removerCapasRepetidas && (usarCapaModeloAtual || idx > 0) && s.totalPaginas > 1 ? 1 : 0;
    return acc + (s.totalPaginas - descontaCapa);
  }, usarCapaModeloAtual ? 1 : 0);

  const toggleItem = (id: string) => {
    setMarcados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const mover = (idx: number, delta: -1 | 1) => {
    const dest = idx + delta;
    if (dest < 0 || dest >= ordemIds.length) return;
    const copia = [...ordemIds];
    const [item] = copia.splice(idx, 1);
    copia.splice(dest, 0, item);
    setOrdemIds(copia);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-[#E2E6EC] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">Unificar catálogos gerados</h3>
              <p className="text-xs text-[#64748B]">
                Junte vários catálogos salvos em um único arquivo PDF na ordem que desejar.
              </p>
            </div>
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

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="space-y-1">
            <label className="text-xs font-bold text-[#0F172A]">Nome do catálogo unificado</label>
            <input
              type="text"
              value={titulo}
              disabled={ocupado}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Catálogo Geral Completo"
              className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#0F172A]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A]">
                Escolha e ordene os catálogos ({selecionadosOrdenados.length} de {listaOrdenada.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => setMarcados(new Set(ordemIds))}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Selecionar todos
                </button>
                <span className="text-[#CBD5E1]">•</span>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => setMarcados(new Set())}
                  className="text-xs font-medium text-[#64748B] hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
              {listaOrdenada.map((item, idx) => {
                const marcado = marcados.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 flex items-center gap-3 transition-colors ${
                      marcado
                        ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
                        : 'border-[#E2E6EC] bg-white opacity-70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={marcado}
                      disabled={ocupado}
                      onChange={() => toggleItem(item.id)}
                      className="w-4 h-4 rounded border-[#CBD5E1] cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#0F172A] truncate">{item.nome}</p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        {item.totalPaginas} páginas • {item.tamanhoLegivel} •{' '}
                        {formatarDataHoraPt(item.atualizadoEm ?? item.criadoEm)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={ocupado || idx === 0}
                        onClick={() => mover(idx, -1)}
                        className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-35 cursor-pointer"
                        title="Subir"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={ocupado || idx === listaOrdenada.length - 1}
                        onClick={() => mover(idx, 1)}
                        className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-35 cursor-pointer"
                        title="Descer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E6EC] p-3.5 space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={removerCapasRepetidas}
                disabled={ocupado}
                onChange={(e) => setRemoverCapasRepetidas(e.target.checked)}
              />
              Remover capas repetidas do meio (recomendado)
            </label>

            {temModeloAtual && (
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#334155]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="capaUnificar"
                    checked={!usarCapaModeloAtual}
                    disabled={ocupado}
                    onChange={() => setUsarCapaModeloAtual(false)}
                  />
                  Manter capa do 1º catálogo
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="capaUnificar"
                    checked={usarCapaModeloAtual}
                    disabled={ocupado}
                    onChange={() => setUsarCapaModeloAtual(true)}
                  />
                  Usar capa do modelo atual
                </label>
              </div>
            )}

            <p className="text-xs text-[#475569] tabular-nums pt-0.5">
              Resultado estimado: <strong>{totalPaginasEstimado} páginas</strong> em um único PDF.
            </p>
          </div>

          {ocupado && progressoTexto && (
            <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-3.5 py-2.5 text-xs font-semibold text-[#1E3A8A] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressoTexto}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E6EC] bg-[#F8FAFC] flex items-center justify-end gap-2 shrink-0">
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
            disabled={ocupado || selecionadosOrdenados.length < 2}
            onClick={() =>
              void onConfirmar({
                idsOrdenados: selecionadosOrdenados,
                titulo: titulo.trim() || 'Catálogo Geral Unificado',
                removerCapasRepetidas,
                usarCapaModeloAtual,
              })
            }
            className="px-5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {ocupado ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Layers className="w-4 h-4" />
            )}
            UNIFICAR CATÁLOGOS (PDF)
          </button>
        </div>
      </div>
    </div>
  );
};
