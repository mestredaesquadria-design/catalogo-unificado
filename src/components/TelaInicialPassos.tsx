import {
  ArrowRight,
  BookText,
  Bot,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FolderClock,
  LayoutGrid,
  LayoutTemplate,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CatalogoImportado,
  ConfigFormatoLinha,
  EtapaAssistente,
  ModeloPdf,
  ResultadoGeracao,
} from '../types/catalogo';

interface TelaInicialPassosProps {
  modelo: ModeloPdf | null;
  formato: ConfigFormatoLinha;
  catalogos: CatalogoImportado[];
  totalPaginasSelecionadas: number;
  totalPaginasReservadas: number;
  totalPerfisPendentes: number;
  resultado: ResultadoGeracao | null;
  totalSalvos: number;
  onIrParaEtapa: (etapa: EtapaAssistente) => void;
  onAbrirAtualizarModelo: () => void;
  onAbrirHistorico: () => void;
  onAbrirManual?: () => void;
  onAbrirAssistente: (perguntaInicial?: string) => void;
}

export function TelaInicialPassos({
  modelo,
  formato,
  catalogos,
  totalPaginasSelecionadas,
  totalPaginasReservadas,
  totalPerfisPendentes,
  resultado,
  totalSalvos,
  onIrParaEtapa,
  onAbrirAtualizarModelo,
  onAbrirHistorico,
  onAbrirManual,
  onAbrirAssistente,
}: TelaInicialPassosProps) {
  const totalPaginasImportadas = catalogos.reduce(
    (acc, c) => acc + c.totalPaginas,
    0,
  );

  const etapasProntas = [
    Boolean(modelo),
    catalogos.length > 0,
    totalPaginasSelecionadas > 0,
    Boolean(resultado),
    Boolean(resultado) || totalSalvos > 0,
  ].filter(Boolean).length;

  const cardsPassos: Array<{
    id: EtapaAssistente;
    numero: string;
    titulo: string;
    descricao: string;
    statusTexto: string;
    concluido: boolean;
    rotuloBotao: string;
    destaque?: 'azul' | 'verde';
    Icon: typeof LayoutTemplate;
    extraLink?: { label: string; onClick: () => void };
    thumbUrl?: string;
  }> = [
    {
      id: 'modelo',
      numero: 'Passo 1',
      titulo: 'Capa e cabeçalho',
      descricao:
        'Envie o modelo do seu catálogo (capa e cabeçalho juntos ou em arquivos separados).',
      statusTexto: modelo
        ? `${modelo.nomeArquivo}${modelo.versao ? ` · v${modelo.versao}` : ''}`
        : 'Ainda não enviado',
      concluido: Boolean(modelo),
      rotuloBotao: modelo ? 'Ver ou ajustar modelo' : 'Abrir Passo 1',
      destaque: !modelo ? 'azul' : undefined,
      Icon: LayoutTemplate,
      thumbUrl: modelo?.capaImagemUrl,
      extraLink: {
        label: 'Formato da linha (Passo 1.5)',
        onClick: () => onIrParaEtapa('formato'),
      },
    },
    {
      id: 'catalogos',
      numero: 'Passo 2',
      titulo: 'Adicionar catálogos',
      descricao:
        'Envie os PDFs ou fotos das páginas de perfis. Você pode começar direto por aqui.',
      statusTexto:
        catalogos.length > 0
          ? `${catalogos.length} ${catalogos.length === 1 ? 'catálogo' : 'catálogos'} · ${totalPaginasImportadas} ${totalPaginasImportadas === 1 ? 'página' : 'páginas'}`
          : 'Nenhum catálogo adicionado',
      concluido: catalogos.length > 0,
      rotuloBotao:
        catalogos.length > 0 ? 'Gerenciar ou excluir catálogos' : 'Abrir Passo 2',
      destaque: modelo && catalogos.length === 0 ? 'azul' : undefined,
      Icon: FilePlus2,
    },
    {
      id: 'selecionar',
      numero: 'Passo 3',
      titulo: 'Selecionar e ordenar páginas',
      descricao:
        'Clique nas páginas que deseja incluir, arraste para mudar a ordem ou reserve páginas futuras.',
      statusTexto:
        totalPaginasSelecionadas > 0
          ? `${totalPaginasSelecionadas} ${totalPaginasSelecionadas === 1 ? 'selecionada' : 'selecionadas'}${totalPaginasReservadas > 0 ? ` · ${totalPaginasReservadas} ${totalPaginasReservadas === 1 ? 'reservada' : 'reservadas'}` : ''}`
          : 'Nenhuma página escolhida',
      concluido: totalPaginasSelecionadas > 0,
      rotuloBotao:
        totalPaginasSelecionadas > 0 ? 'Alterar páginas' : 'Abrir Passo 3',
      destaque:
        catalogos.length > 0 && totalPaginasSelecionadas === 0 ? 'azul' : undefined,
      Icon: LayoutGrid,
    },
    {
      id: 'gerar',
      numero: 'Passo 4',
      titulo: 'Identificar perfis e gerar',
      descricao:
        'A IA lê o perfil de cada página, confere repetidos, monta o sumário e gera o PDF geral.',
      statusTexto: resultado
        ? `Gerado · ${resultado.totalPaginas} páginas`
        : totalPaginasSelecionadas > 0
          ? totalPerfisPendentes > 0
            ? `${totalPerfisPendentes} ${totalPerfisPendentes === 1 ? 'página aguardando leitura' : 'páginas aguardando leitura'}`
            : 'Pronto para gerar o PDF'
          : 'Escolha páginas no Passo 3',
      concluido: Boolean(resultado),
      rotuloBotao: resultado ? 'Revisar ou gerar de novo' : 'Abrir Passo 4',
      destaque:
        Boolean(modelo) && totalPaginasSelecionadas > 0 && !resultado
          ? 'verde'
          : undefined,
      Icon: FileCheck2,
    },
    {
      id: 'baixar',
      numero: 'Passo 5',
      titulo: 'Baixar e projetos salvos',
      descricao:
        'Baixe o catálogo geral em PDF, veja a prévia e acesse seus projetos salvos neste computador.',
      statusTexto: resultado
        ? `Pronto · ${resultado.tamanhoLegivel}`
        : totalSalvos > 0
          ? `${totalSalvos} ${totalSalvos === 1 ? 'projeto salvo' : 'projetos salvos'}`
          : 'Nenhum PDF gerado ainda',
      concluido: Boolean(resultado),
      rotuloBotao: resultado
        ? 'Baixar PDF agora'
        : totalSalvos > 0
          ? 'Ver projetos salvos'
          : 'Abrir Passo 5',
      destaque: resultado ? 'verde' : undefined,
      Icon: Download,
    },
  ];

  return (
    <section className="space-y-7">
      {/* Cabeçalho acolhedor e claro */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8] tabular-nums">
            Central dos 5 passos · {etapasProntas} de 5 com conteúdo
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            O que você deseja fazer agora?
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Todos os 5 passos funcionam separados e estão liberados. Clique em qualquer um para abrir na ordem que preferir — ou peça ajuda ao Assistente Virtual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-end shrink-0">
          {onAbrirManual && (
            <button
              type="button"
              onClick={onAbrirManual}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <BookText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span>Manual de uso</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onAbrirAssistente()}
            className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Bot className="w-4 h-4 shrink-0" />
            <span>Assistente IA</span>
          </button>
        </div>
      </div>

      {/* Grade dos 5 passos separados e independentes */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cardsPassos.map((card) => {
          const Icon = card.Icon;
          return (
            <div
              key={card.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={[
                        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                        card.concluido
                          ? 'bg-green-50 text-[#15803D]'
                          : 'bg-[#EFF6FF] text-[#1D4ED8]',
                      ].join(' ')}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-[12.5px] font-semibold uppercase tracking-wide text-slate-500">
                        {card.numero}
                      </p>
                      <p
                        className={[
                          'text-[12.5px] font-semibold inline-flex items-center gap-1',
                          card.concluido ? 'text-[#15803D]' : 'text-slate-400',
                        ].join(' ')}
                      >
                        {card.concluido && (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{card.concluido ? 'Pronto' : 'Liberado'}</span>
                      </p>
                    </div>
                  </div>

                  {card.thumbUrl && (
                    <img
                      src={card.thumbUrl}
                      alt="Capa do modelo atual"
                      className="w-10 h-14 object-cover rounded border border-slate-200 shrink-0"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-[18.5px] font-bold text-slate-900 leading-snug">
                    {card.titulo}
                  </h2>
                  <p className="text-[14.5px] text-slate-600 leading-relaxed">
                    {card.descricao}
                  </p>
                </div>

                <p className="text-[13px] text-slate-500 font-medium truncate tabular-nums pt-1 border-t border-slate-100">
                  {card.statusTexto}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => onIrParaEtapa(card.id)}
                  className={[
                    'w-full min-h-[48px] px-4 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors',
                    card.destaque === 'verde'
                      ? 'bg-[#15803D] hover:bg-[#166534] text-white'
                      : card.destaque === 'azul'
                        ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                        : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-900',
                  ].join(' ')}
                >
                  <span>{card.rotuloBotao}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {card.extraLink && (
                  <button
                    type="button"
                    onClick={card.extraLink.onClick}
                    className="w-full py-1.5 text-[13.5px] font-medium text-[#1D4ED8] hover:underline text-center"
                  >
                    {card.extraLink.label}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {/* 6º cartão: Assistente Virtual direto na grade para equilíbrio perfeito (3x2) */}
        <div className="bg-white border border-blue-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </span>
              <div>
                <p className="text-[12.5px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
                  Ajuda inteligente
                </p>
                <p className="text-[12.5px] font-semibold text-slate-500">
                  Sempre disponível
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-[18.5px] font-bold text-slate-900 leading-snug">
                Assistente Virtual
              </h2>
              <p className="text-[14.5px] text-slate-600 leading-relaxed">
                Peça com suas palavras e a IA tira dúvidas ou faz as correções para você na hora: ordenar, tirar repetidos, ajustar cabeçalho e gerar o PDF.
              </p>
            </div>

            <p className="text-[13px] text-slate-500 font-medium pt-1 border-t border-slate-100">
              Ex.: “Remova os perfis repetidos”
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onAbrirAssistente()}
              className="w-full min-h-[48px] px-4 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Conversar com a IA</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onAbrirAssistente('O que falta fazer no meu catálogo?')}
              className="w-full py-1.5 text-[13.5px] font-medium text-slate-600 hover:text-[#1D4ED8] hover:underline text-center"
            >
              Perguntar: “O que falta fazer?”
            </button>
          </div>
        </div>
      </div>

      {/* Atalhos rápidos em linha (Passo 1.5, Passo 1.1 e Histórico) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="text-[14px] text-slate-600 min-w-0">
          <span className="font-semibold text-slate-900">Atalhos úteis</span>
          <span className="text-slate-400 mx-2">·</span>
          <span className="truncate">
            Linha atual: <strong className="text-slate-800">{formato.padrao}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onIrParaEtapa('formato')}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-600" />
            <span>Formato da linha (1.5)</span>
          </button>

          <button
            type="button"
            onClick={onAbrirAtualizarModelo}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4 text-[#1D4ED8]" />
            <span>Atualizar modelo</span>
          </button>

          {onAbrirManual && (
            <button
              type="button"
              onClick={onAbrirManual}
              className="min-h-[42px] px-4 rounded-xl border border-[#1D4ED8]/30 bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <BookText className="w-4 h-4" />
              <span>Manual de uso</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAbrirHistorico}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors tabular-nums cursor-pointer"
          >
            <FolderClock className="w-4 h-4 text-slate-600" />
            <span>
              Meus catálogos{totalSalvos > 0 ? ` (${totalSalvos})` : ''}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
