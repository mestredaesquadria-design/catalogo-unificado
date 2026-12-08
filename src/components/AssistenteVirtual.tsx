import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Loader2,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { MensagemAssistente } from '../types/catalogo';

interface AssistenteVirtualProps {
  aberto: boolean;
  mensagens: MensagemAssistente[];
  enviando: boolean;
  temModelo: boolean;
  temCatalogos: boolean;
  totalSelecionadas: number;
  temDuplicados: boolean;
  temPendentes: boolean;
  temResultado: boolean;
  temLinhaNoFormato?: boolean;
  temImagemBorrada?: boolean;
  temMarcaDagua?: boolean;
  onAbrir: () => void;
  onFechar: () => void;
  onEnviarMensagem: (texto: string) => void;
  onLimparConversa: () => void;
}

export function AssistenteVirtual({
  aberto,
  mensagens,
  enviando,
  temModelo,
  temCatalogos,
  totalSelecionadas,
  temDuplicados,
  temPendentes,
  temResultado,
  temLinhaNoFormato = true,
  temImagemBorrada = false,
  temMarcaDagua = false,
  onAbrir,
  onFechar,
  onEnviarMensagem,
  onLimparConversa,
}: AssistenteVirtualProps) {
  const [texto, setTexto] = useState('');
  const fimRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!aberto) return;
    fimRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aberto, mensagens, enviando]);

  useEffect(() => {
    if (!aberto) return;
    const t = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFechar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [aberto, onFechar]);

  // Sugestões rápidas adaptadas ao momento do usuário (máximo 4 para manter limpo)
  const sugestoes = useMemo(() => {
    const lista: string[] = ['O que falta fazer?'];

    if (!temModelo && !temCatalogos) {
      lista.push('Carregar exemplos para testar');
      lista.push('Ir para Passo 2 (catálogos)');
      lista.push('Como separo capa e cabeçalho?');
      return lista;
    }

    if (temMarcaDagua) {
      lista.push("Remover marcas d'água");
    }

    if (temImagemBorrada) {
      lista.push('Corrigir letras e imagens borradas');
    }

    if (temCatalogos && totalSelecionadas === 0) {
      lista.push('Selecionar todas as páginas');
    }

    if (totalSelecionadas > 0 && temPendentes) {
      lista.push('Identificar perfis agora');
    }

    if (temDuplicados) {
      lista.push('Remover perfis repetidos');
    }

    if (!temLinhaNoFormato) {
      lista.push('Colocar nome da linha no cabeçalho');
    }

    if (!temMarcaDagua && temCatalogos) {
      lista.push("Remover marcas d'água");
    }

    if (!temImagemBorrada && (temModelo || temCatalogos)) {
      lista.push('Corrigir letras e imagens borradas');
    }

    if (totalSelecionadas > 1) {
      lista.push('Organizar em ordem alfabética');
    }

    if (totalSelecionadas > 0) {
      lista.push('Visualizar catálogo antes de gerar');
      lista.push('Colorir códigos e pesos');
      lista.push('Remover numeração antiga do rodapé');
    }

    if (temModelo && totalSelecionadas > 0 && !temResultado) {
      lista.push('Gerar catálogo geral');
    }

    if (temResultado) {
      lista.push('Baixar catálogo atual');
    }

    return lista.slice(0, 4);
  }, [
    temModelo,
    temCatalogos,
    totalSelecionadas,
    temDuplicados,
    temPendentes,
    temResultado,
    temLinhaNoFormato,
    temImagemBorrada,
    temMarcaDagua,
  ]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setTexto('');
    onEnviarMensagem(limpo);
  };

  // Botão do assistente agora fica como pequeno círculo na barra superior
  if (!aberto) {
    void onAbrir;
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      onClick={onFechar}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Assistente Virtual"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white border-l border-slate-200 flex flex-col shadow-xl"
      >
        {/* Topo do painel com botão Voltar claro */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onFechar}
              className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="min-w-0 pl-1">
              <h2 className="text-[15.5px] font-bold text-slate-900 truncate flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span>Assistente Virtual</span>
              </h2>
              <p className="text-[12px] text-slate-500 truncate">
                Ajuda e executa correções para você
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {mensagens.length > 1 && (
              <button
                type="button"
                disabled={enviando}
                onClick={onLimparConversa}
                title="Limpar conversa"
                aria-label="Limpar conversa"
                className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-500 hover:text-slate-800 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar assistente"
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Lista de mensagens */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#F6F7F9] clean-scroll">
          {mensagens.map((msg) => {
            const ehUsuario = msg.autor === 'usuario';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${ehUsuario ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={[
                    'max-w-[90%] rounded-xl px-4 py-3 text-[14.5px] leading-relaxed whitespace-pre-wrap',
                    ehUsuario
                      ? 'bg-[#1D4ED8] text-white'
                      : msg.erro
                        ? 'bg-red-50 border border-red-200 text-red-900'
                        : 'bg-white border border-slate-200 text-slate-800',
                  ].join(' ')}
                >
                  <p>{msg.texto}</p>

                  {msg.acoesExecutadas && msg.acoesExecutadas.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
                      <p className="text-[12px] font-semibold uppercase tracking-wide text-[#15803D]">
                        Ajustes feitos automaticamente
                      </p>
                      <ul className="space-y-1">
                        {msg.acoesExecutadas.map((item, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-1.5 text-[13px] text-slate-700 bg-green-50/80 border border-green-200 rounded-lg px-2.5 py-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {enviando && (
            <div className="flex items-start">
              <div className="bg-white border border-blue-200 rounded-xl px-4 py-3 text-[14px] text-slate-700 inline-flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8] shrink-0" />
                <span>Assistente analisando e aplicando...</span>
              </div>
            </div>
          )}

          <div ref={fimRef} />
        </div>

        {/* Sugestões rápidas de 1 clique */}
        <div className="px-4 pt-3 pb-2 border-t border-slate-200 bg-white space-y-2 shrink-0">
          <p className="text-[12px] font-medium text-slate-500">
            Pedidos rápidos:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sugestoes.map((sug) => (
              <button
                key={sug}
                type="button"
                disabled={enviando}
                onClick={() => onEnviarMensagem(sug)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-50 text-slate-700 text-[12.5px] font-medium text-left transition-colors"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        {/* Campo de digitação */}
        <form
          onSubmit={handleSubmit}
          className="px-4 pb-4 pt-2 bg-white flex items-end gap-2 shrink-0"
        >
          <textarea
            ref={inputRef}
            rows={2}
            value={texto}
            disabled={enviando}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Peça uma correção... (Ex.: remova as marcas d'água, corrija letras borradas ou exclua um catálogo)"
            className="flex-1 resize-none px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-[14.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={!texto.trim() || enviando}
            aria-label="Enviar mensagem"
            className="min-h-[48px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </aside>
    </div>
  );
}
