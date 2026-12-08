import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Maximize2,
  Minimize2,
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
  const [expandido, setExpandido] = useState(false);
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

    return lista.slice(0, 3);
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
      className="fixed inset-0 z-50 flex items-start justify-end pt-[68px] sm:pt-[72px] px-3 sm:px-5 pb-28 sm:pb-32 bg-slate-900/20"
      onClick={onFechar}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Assistente Virtual"
        onClick={(e) => e.stopPropagation()}
        className={[
          'w-full bg-white border border-slate-200 rounded-2xl flex flex-col shadow-2xl overflow-hidden transition-all',
          expandido
            ? 'max-w-[430px] max-h-[min(560px,calc(100vh-188px))]'
            : 'max-w-[348px] max-h-[min(430px,calc(100vh-204px))]',
        ].join(' ')}
      >
        {/* Topo compacto */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[14px] font-bold text-slate-900 truncate leading-tight">
                Assistente Virtual
              </h2>
              <p className="text-[11px] text-slate-500 truncate leading-tight">
                Ajuda e executa correções
              </p>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setExpandido((v) => !v)}
              title={expandido ? 'Reduzir janela' : 'Ampliar um pouco'}
              aria-label={expandido ? 'Reduzir janela' : 'Ampliar janela'}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              {expandido ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            {mensagens.length > 1 && (
              <button
                type="button"
                disabled={enviando}
                onClick={onLimparConversa}
                title="Limpar conversa"
                aria-label="Limpar conversa"
                className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar assistente"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Lista de mensagens */}
        <div className="flex-1 min-h-[150px] overflow-y-auto px-3 py-3 space-y-2.5 bg-[#F6F7F9] clean-scroll">
          {mensagens.map((msg) => {
            const ehUsuario = msg.autor === 'usuario';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${ehUsuario ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={[
                    'max-w-[92%] rounded-xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap',
                    ehUsuario
                      ? 'bg-[#1D4ED8] text-white'
                      : msg.erro
                        ? 'bg-red-50 border border-red-200 text-red-900'
                        : 'bg-white border border-slate-200 text-slate-800',
                  ].join(' ')}
                >
                  <p>{msg.texto}</p>

                  {msg.acoesExecutadas && msg.acoesExecutadas.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#15803D]">
                        Ajustes feitos
                      </p>
                      <ul className="space-y-1">
                        {msg.acoesExecutadas.map((item, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-1.5 text-[12px] text-slate-700 bg-green-50/80 border border-green-200 rounded-md px-2 py-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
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
              <div className="bg-white border border-blue-200 rounded-xl px-3 py-2 text-[12.5px] text-slate-700 inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] shrink-0" />
                <span>Aplicando...</span>
              </div>
            </div>
          )}

          <div ref={fimRef} />
        </div>

        {/* Sugestões rápidas compactas */}
        <div className="px-3 pt-2 pb-1.5 border-t border-slate-200 bg-white shrink-0">
          <div className="flex flex-wrap gap-1">
            {sugestoes.map((sug) => (
              <button
                key={sug}
                type="button"
                disabled={enviando}
                onClick={() => onEnviarMensagem(sug)}
                className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] disabled:opacity-50 text-slate-700 text-[11px] font-medium text-left transition-colors cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        {/* Campo de digitação compacto (sempre bem acima do rodapé da tela) */}
        <form
          onSubmit={handleSubmit}
          className="px-3 pb-3 pt-1.5 bg-white flex items-center gap-1.5 shrink-0"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={texto}
            disabled={enviando}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Peça uma correção..."
            className="flex-1 min-h-[38px] max-h-[76px] resize-none px-3 py-2 rounded-lg border border-slate-300 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={!texto.trim() || enviando}
            aria-label="Enviar mensagem"
            className="h-[38px] px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar</span>
          </button>
        </form>
      </aside>
    </div>
  );
}
