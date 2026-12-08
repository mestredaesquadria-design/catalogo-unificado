import { useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  RODAPE_PADRAO,
  SELO_CODIGO_PADRAO,
  formatarLinhaCabecalho,
  formatarTextoRodape,
  resolverRodape,
  resolverSeloCodigo,
} from '../services/catalogoBuilderService';
import type {
  AlinhamentoLinha,
  ConfigFormatoLinha,
  ConfigRodape,
  EstiloSeloCodigo,
  ModeloPdf,
  PosicaoLinhaCabecalho,
  PosicaoSeloCodigo,
} from '../types/catalogo';

interface Step15FormatoProps {
  modelo: ModeloPdf | null;
  formato: ConfigFormatoLinha;
  onChangeFormato: (novo: ConfigFormatoLinha) => void;
  onIrParaModelo: () => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

const MODELOS_PRONTOS: Array<{ titulo: string; padrao: string }> = [
  {
    titulo: 'Somente tipologia (canto esquerdo)',
    padrao: '{perfil}',
  },
  {
    titulo: 'Linha e perfil',
    padrao: 'Linha {linha} — {perfil}',
  },
  {
    titulo: 'Perfil e página',
    padrao: 'Perfil {perfil} • Página {pagina}',
  },
  {
    titulo: 'Linha, perfil e página',
    padrao: 'Linha {linha} • Perfil {perfil} • Página {pagina}',
  },
  {
    titulo: 'Completo com linha',
    padrao: 'Linha {linha} • Perfil {perfil} • Catálogo {catalogo} • Página {pagina}',
  },
];

const CAMPOS_DISPONIVEIS: Array<{ codigo: string; rotulo: string; exemplo: string }> = [
  { codigo: '{linha}', rotulo: 'Linha', exemplo: 'Suprema' },
  { codigo: '{perfil}', rotulo: 'Perfil', exemplo: 'SU-039' },
  { codigo: '{catalogo}', rotulo: 'Catálogo', exemplo: 'Alumínio 2026' },
  { codigo: '{pagina}', rotulo: 'Página', exemplo: '4' },
];

const CORES_PRONTAS_SELO: Array<{
  nome: string;
  corFundo: string;
  corTexto: string;
}> = [
  { nome: 'Azul padrão', corFundo: '#1D4ED8', corTexto: '#FFFFFF' },
  { nome: 'Azul escuro', corFundo: '#0F2544', corTexto: '#FFFFFF' },
  { nome: 'Verde', corFundo: '#15803D', corTexto: '#FFFFFF' },
  { nome: 'Vermelho', corFundo: '#B91C1C', corTexto: '#FFFFFF' },
  { nome: 'Grafite', corFundo: '#1E293B', corTexto: '#FFFFFF' },
  { nome: 'Amarelo', corFundo: '#EAB308', corTexto: '#0F172A' },
];

const ESTILO_EXEMPLO = {
  familiaFonte: 'sans' as const,
  nomeFonteAmigavel: 'Padrão (sem modelo ainda)',
  negrito: true,
  tamanhoFonte: 10,
  corTexto: '#0F2544',
  corFundo: '#0F2544',
  corFundoFaixa: '#EFF6FF',
  corBordaFaixa: '#BFDBFE',
};

export function Step15Formato({
  modelo,
  formato,
  onChangeFormato,
  onIrParaModelo,
  onVoltar,
  onAvancar,
}: Step15FormatoProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const estilo = modelo?.estilo ?? ESTILO_EXEMPLO;
  const selo = resolverSeloCodigo(formato.seloCodigo);
  const rodape = resolverRodape(formato.rodape);

  const atualizarSelo = (patch: Partial<EstiloSeloCodigo>) => {
    onChangeFormato({
      ...formato,
      seloCodigo: {
        ...selo,
        ...patch,
      },
    });
  };

  const atualizarRodape = (patch: Partial<ConfigRodape>) => {
    onChangeFormato({
      ...formato,
      rodape: {
        ...rodape,
        ...patch,
      },
    });
  };

  const inserirTexto = (trecho: string) => {
    const input = inputRef.current;
    const atual = formato.padrao;
    if (!input) {
      const espaco = atual && !atual.endsWith(' ') ? ' ' : '';
      onChangeFormato({ ...formato, padrao: `${atual}${espaco}${trecho}` });
      return;
    }

    const start = input.selectionStart ?? atual.length;
    const end = input.selectionEnd ?? atual.length;
    const antes = atual.slice(0, start);
    const depois = atual.slice(end);
    const precisaEspacoAntes = antes.length > 0 && !antes.endsWith(' ');
    const precisaEspacoDepois = depois.length > 0 && !depois.startsWith(' ');
    const inserido = `${precisaEspacoAntes ? ' ' : ''}${trecho}${precisaEspacoDepois ? ' ' : ''}`;
    const novo = `${antes}${inserido}${depois}`;
    onChangeFormato({ ...formato, padrao: novo });

    requestAnimationFrame(() => {
      input.focus();
      const pos = antes.length + inserido.length;
      input.setSelectionRange(pos, pos);
    });
  };

  const ehSomenteTipologia = formato.padrao.trim().toLowerCase() === '{perfil}';
  const exemploCodigo = ehSomenteTipologia ? 'VENEZIANA' : 'SU-039';
  const exemploLinha = formatarLinhaCabecalho(formato.padrao, {
    linha: 'Suprema',
    perfil: ehSomenteTipologia ? 'VENEZIANA' : 'SU-039 — Travessa Intermediária',
    catalogo: 'Alumínio 2026',
    pagina: 4,
  });
  const exemploRodape = formatarTextoRodape(rodape);
  const corCodFundo = formato.corCodigoFundo || '#1D4ED8';
  const corCodTexto = formato.corCodigoTexto || '#FFFFFF';
  const corPesoFundo = formato.corPesoFundo || '#0F2544';
  const corPesoTexto = formato.corPesoTexto || '#FFFFFF';

  const cssFontFamily =
    estilo.familiaFonte === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : estilo.familiaFonte === 'mono'
        ? '"JetBrains Mono", "Courier New", monospace'
        : '"DM Sans", "Plus Jakarta Sans", Arial, sans-serif';

  const textAlignClass =
    formato.alinhamento === 'center'
      ? 'text-center'
      : formato.alinhamento === 'right'
        ? 'text-right'
        : 'text-left';

  const ehCorPadrao =
    selo.ativo &&
    selo.corFundo.toUpperCase() === SELO_CODIGO_PADRAO.corFundo &&
    selo.corTexto.toUpperCase() === SELO_CODIGO_PADRAO.corTexto &&
    selo.posicao === SELO_CODIGO_PADRAO.posicao;

  const ocultarTextoDuplicado =
    selo.ativo &&
    (ehSomenteTipologia ||
      exemploLinha.trim().toLowerCase() === exemploCodigo.trim().toLowerCase());

  const renderLinhaComSelo = (textoFallback: string) => (
    <div
      className={[
        'w-full flex items-center gap-3 min-w-0',
        selo.posicao === 'direita' ? 'flex-row-reverse' : 'flex-row',
      ].join(' ')}
    >
      {selo.ativo && (
        <span
          className="shrink-0 px-3 py-0.5 font-bold tracking-wide whitespace-nowrap rounded-xs"
          style={{
            backgroundColor: selo.corFundo,
            color: selo.corTexto,
            fontSize: `${Math.max(11, Math.round(estilo.tamanhoFonte * 1.22))}px`,
            lineHeight: 1.35,
          }}
        >
          {exemploCodigo}
        </span>
      )}
      {!ocultarTextoDuplicado && (
        <span className={`flex-1 min-w-0 truncate ${textAlignClass}`}>
          {exemploLinha || textoFallback}
        </span>
      )}
    </div>
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Passo 1.5 de 5
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Formato da linha do cabeçalho
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Defina o texto que aparece no topo de cada página — incluindo o nome da linha — e a cor do destaque do código do perfil.
          </p>
        </div>

        <button
          type="button"
          onClick={onVoltar}
          className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>
      </div>

      {!modelo && (
        <div className="bg-white border border-blue-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[14.5px] text-slate-700">
            Você já pode definir o texto padrão e a cor do código agora. Quando enviar o seu modelo no <strong>Passo 1</strong>, a letra e a cor da faixa serão ajustadas automaticamente.
          </p>
          <button
            type="button"
            onClick={onIrParaModelo}
            className="self-start sm:self-center min-h-[40px] px-4 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Enviar modelo no Passo 1
          </button>
        </div>
      )}

      {/* Prévia visual ao vivo */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold text-slate-900">
            Exemplo de como vai aparecer nas páginas
          </h2>
          <span className="text-[13.5px] text-slate-500">
            {modelo ? 'Estilo do modelo: ' : 'Prévia ilustrativa: '}
            {estilo.nomeFonteAmigavel} ·{' '}
            {estilo.negrito ? 'Negrito' : 'Normal'} · Cor{' '}
            <span
              className="inline-block w-3 h-3 rounded-xs border border-slate-300 align-middle mx-0.5"
              style={{ backgroundColor: estilo.corTexto }}
            />
          </span>
        </div>

        {/* Simulação fiel do topo da página */}
        <div className="rounded-lg border border-slate-300 overflow-hidden bg-white max-w-3xl mx-auto">
          <div className="relative">
            {modelo ? (
              <img
                src={modelo.cabecalhoRecorteUrl}
                alt="Cabeçalho do modelo"
                className="w-full block max-h-36 object-cover object-left-top"
              />
            ) : (
              <div className="w-full h-20 bg-[#0F2544] px-6 flex items-center justify-between text-white">
                <span className="text-[15px] font-bold tracking-wide">
                  SEU CABEÇALHO DO MODELO
                </span>
                <span className="text-[12px] text-blue-200">
                  Faixa ilustrativa
                </span>
              </div>
            )}

            {formato.posicao === 'centro-cabecalho' && (
              <div
                className="absolute inset-0 px-6 flex items-center"
                style={{
                  fontFamily: cssFontFamily,
                  fontWeight: estilo.negrito ? 700 : 500,
                  fontSize: `${Math.round(estilo.tamanhoFonte * 1.32)}px`,
                  color: modelo ? estilo.corTexto : '#FFFFFF',
                }}
              >
                {renderLinhaComSelo(' ')}
              </div>
            )}

            {formato.posicao === 'base-cabecalho' && (
              <div
                className="absolute inset-x-0 bottom-0 px-6 pb-2 flex items-end"
                style={{
                  fontFamily: cssFontFamily,
                  fontWeight: estilo.negrito ? 700 : 500,
                  fontSize: `${Math.round(estilo.tamanhoFonte * 1.28)}px`,
                  color: modelo ? estilo.corTexto : '#FFFFFF',
                }}
              >
                {renderLinhaComSelo(' ')}
              </div>
            )}
          </div>

          {formato.posicao === 'faixa-abaixo' && (
            <div
              className="px-6 py-2 flex items-center border-b"
              style={{
                backgroundColor: estilo.corFundoFaixa,
                borderColor: estilo.corBordaFaixa,
                fontFamily: cssFontFamily,
                fontWeight: estilo.negrito ? 700 : 500,
                fontSize: `${Math.round(estilo.tamanhoFonte * 1.28)}px`,
                color: estilo.corTexto,
              }}
            >
              {renderLinhaComSelo('Digite abaixo o texto desejado')}
            </div>
          )}

          {/* Corpo ilustrativo da página */}
          <div className="px-6 py-7 bg-slate-50/70 text-slate-400 text-[13.5px] text-center space-y-2">
            <p>Aqui entra o desenho técnico e as informações da página do catálogo</p>
            <div className="inline-flex items-center gap-2 text-[11.5px] font-bold">
              <span
                className="px-2 py-0.5 rounded-xs"
                style={{ backgroundColor: corCodFundo, color: corCodTexto }}
              >
                Código SU-039
              </span>
              <span
                className="px-2 py-0.5 rounded-xs"
                style={{ backgroundColor: corPesoFundo, color: corPesoTexto }}
              >
                0,685 kg/m
              </span>
            </div>
          </div>

          {/* Prévia ao vivo do rodapé */}
          {(rodape.cobrirRodapeAntigo || rodape.mostrarContato || rodape.mostrarNumeroPagina) && (
            <div
              className="px-5 py-1.5 flex items-center justify-between gap-3"
              style={{
                backgroundColor: rodape.corFundo || '#FFFFFF',
                color: rodape.corTexto || '#334155',
                borderTop: rodape.mostrarLinhaDivisoria ? '1px solid #CBD5E1' : 'none',
                fontSize: `${Math.max(9, Math.round(rodape.tamanhoFonte * 1.25))}px`,
              }}
            >
              <span className="truncate flex-1 text-center">
                {rodape.mostrarContato
                  ? exemploRodape || 'contato@suaempresa.com.br  •  (11) 99999-0000  •  Rua Exemplo, 123'
                  : 'Número antigo da página removido (rodapé limpo)'}
              </span>
              {rodape.mostrarNumeroPagina && (
                <span className="shrink-0 font-semibold tabular-nums">Pág. 4</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Destaque do código do perfil (padrão azul e branco) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] font-bold text-slate-900">
              Local do código do perfil
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Padrão com fundo azul e letra branca para achar cada perfil rapidamente. Você pode mudar as cores ou o lado se precisar.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => atualizarSelo({ ativo: !selo.ativo })}
              className={[
                'min-h-[40px] px-4 rounded-lg border text-[13.5px] font-semibold transition-colors',
                selo.ativo
                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50',
              ].join(' ')}
            >
              {selo.ativo ? 'Ativado' : 'Desativado'}
            </button>

            {!ehCorPadrao && (
              <button
                type="button"
                onClick={() => atualizarSelo({ ...SELO_CODIGO_PADRAO })}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Voltar ao azul padrão</span>
              </button>
            )}
          </div>
        </div>

        {selo.ativo && (
          <div className="pt-3 border-t border-slate-100 space-y-4">
            {/* Cores prontas */}
            <div className="space-y-2">
              <span className="block text-[13.5px] font-semibold text-slate-700">
                Cores prontas (clique para aplicar):
              </span>
              <div className="flex flex-wrap gap-2">
                {CORES_PRONTAS_SELO.map((preset) => {
                  const selecionado =
                    selo.corFundo.toUpperCase() === preset.corFundo &&
                    selo.corTexto.toUpperCase() === preset.corTexto;
                  return (
                    <button
                      key={preset.nome}
                      type="button"
                      onClick={() =>
                        atualizarSelo({
                          corFundo: preset.corFundo,
                          corTexto: preset.corTexto,
                        })
                      }
                      className={[
                        'min-h-[40px] px-3 rounded-lg border inline-flex items-center gap-2 text-[13.5px] font-medium transition-colors',
                        selecionado
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      <span
                        className="px-1.5 py-0.5 rounded-xs text-[11px] font-bold leading-none"
                        style={{
                          backgroundColor: preset.corFundo,
                          color: preset.corTexto,
                        }}
                      >
                        SU-039
                      </span>
                      <span>{preset.nome}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seletores livres de cor + posição */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                <div>
                  <span className="block text-[13px] font-semibold text-slate-800">
                    Cor do fundo
                  </span>
                  <span className="text-[12px] font-mono text-slate-500">
                    {selo.corFundo}
                  </span>
                </div>
                <input
                  type="color"
                  value={selo.corFundo}
                  onChange={(e) =>
                    atualizarSelo({ corFundo: e.target.value.toUpperCase() })
                  }
                  aria-label="Cor do fundo do código do perfil"
                  className="w-10 h-9 rounded border border-slate-300 bg-white cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                <div>
                  <span className="block text-[13px] font-semibold text-slate-800">
                    Cor da letra
                  </span>
                  <span className="text-[12px] font-mono text-slate-500">
                    {selo.corTexto}
                  </span>
                </div>
                <input
                  type="color"
                  value={selo.corTexto}
                  onChange={(e) =>
                    atualizarSelo({ corTexto: e.target.value.toUpperCase() })
                  }
                  aria-label="Cor da letra do código do perfil"
                  className="w-10 h-9 rounded border border-slate-300 bg-white cursor-pointer"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-[13px] font-semibold text-slate-700">
                  Lado do código
                </span>
                <div className="grid grid-cols-2 rounded-lg border border-slate-200 overflow-hidden bg-white">
                  {(
                    [
                      { id: 'esquerda', label: 'À esquerda' },
                      { id: 'direita', label: 'À direita' },
                    ] as Array<{ id: PosicaoSeloCodigo; label: string }>
                  ).map((lado) => (
                    <button
                      key={lado.id}
                      type="button"
                      onClick={() => atualizarSelo({ posicao: lado.id })}
                      className={[
                        'min-h-[42px] px-3 text-[13.5px] font-medium border-r last:border-r-0 border-slate-200 transition-colors',
                        selo.posicao === lado.id
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'text-slate-700 hover:bg-slate-50',
                      ].join(' ')}
                    >
                      {lado.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Editor simples do padrão */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="space-y-2">
          <label
            htmlFor="campo-padrao-linha"
            className="block text-[15.5px] font-semibold text-slate-900"
          >
            Texto padrão da linha
          </label>
          <input
            ref={inputRef}
            id="campo-padrao-linha"
            type="text"
            value={formato.padrao}
            onChange={(e) => onChangeFormato({ ...formato, padrao: e.target.value })}
            placeholder="Linha {linha} • Perfil {perfil} • Catálogo {catalogo} • Página {pagina}"
            className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 bg-white text-[16px] text-slate-900 placeholder:text-slate-400"
          />
          <p className="text-[13.5px] text-slate-600">
            O nome da <strong>Linha</strong> ({'{linha}'}) é preenchido sozinho pela IA em cada página, e no Passo 4 você também pode mudar página por página ou pedir ao Assistente Virtual.
          </p>
        </div>

        {/* Botões para inserir campos */}
        <div className="space-y-2">
          <span className="block text-[13.5px] font-semibold text-slate-700">
            Clique para adicionar um campo automático:
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {CAMPOS_DISPONIVEIS.map((campo) => (
              <button
                key={campo.codigo}
                type="button"
                onClick={() => inserirTexto(campo.codigo)}
                className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-[#EFF6FF] hover:border-[#1D4ED8] hover:text-[#1D4ED8] text-slate-800 text-[14.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{campo.rotulo}</span>
                <span className="text-[12.5px] text-slate-500 font-normal">
                  ({campo.codigo})
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => inserirTexto('•')}
              className="min-h-[42px] px-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[14.5px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Bolinha (•)</span>
            </button>
          </div>
        </div>

        {/* Modelos prontos */}
        <div className="pt-4 border-t border-slate-100 space-y-2">
          <span className="block text-[13.5px] font-semibold text-slate-700">
            Ou escolha uma opção pronta:
          </span>
          <div className="flex flex-wrap gap-2">
            {MODELOS_PRONTOS.map((item) => {
              const ativo = formato.padrao.trim() === item.padrao;
              return (
                <button
                  key={item.titulo}
                  type="button"
                  onClick={() => onChangeFormato({ ...formato, padrao: item.padrao })}
                  className={[
                    'px-3.5 py-2 rounded-lg text-[14px] font-medium border transition-colors',
                    ativo
                      ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  {item.titulo}
                </button>
              );
            })}
          </div>
        </div>

        {/* Posição e alinhamento */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <span className="block text-[13.5px] font-semibold text-slate-700">
              Onde colocar a linha
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'faixa-abaixo', label: 'Faixa logo abaixo (recomendado)' },
                  { id: 'base-cabecalho', label: 'Dentro, embaixo' },
                  { id: 'centro-cabecalho', label: 'Dentro, no meio' },
                ] as Array<{ id: PosicaoLinhaCabecalho; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeFormato({ ...formato, posicao: opt.id })}
                  className={[
                    'px-3.5 py-2 rounded-lg text-[13.5px] font-medium border transition-colors',
                    formato.posicao === opt.id
                      ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[13.5px] font-semibold text-slate-700">
              Alinhamento do texto
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white">
              {(
                [
                  { id: 'left', label: 'Esquerda', Icon: AlignLeft },
                  { id: 'center', label: 'Centro', Icon: AlignCenter },
                  { id: 'right', label: 'Direita', Icon: AlignRight },
                ] as Array<{ id: AlinhamentoLinha; label: string; Icon: typeof AlignLeft }>
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeFormato({ ...formato, alinhamento: id })}
                  className={[
                    'px-4 py-2 text-[13.5px] font-medium inline-flex items-center gap-1.5 border-r last:border-r-0 border-slate-200 transition-colors',
                    formato.alinhamento === id
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'text-slate-700 hover:bg-slate-50',
                  ].join(' ')}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Cores padrão de código e peso (dentro da página) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-[16px] font-bold text-slate-900">
            Cores padrão de código e peso (dentro da página)
          </h2>
          <p className="text-[13.5px] text-slate-600">
            Usadas quando você clicar para colorir códigos e pesos dentro das páginas ou pedir ao Assistente Virtual.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <div>
              <span className="block text-[12.5px] font-semibold text-slate-800">Fundo do código</span>
              <span className="text-[11.5px] font-mono text-slate-500">{corCodFundo}</span>
            </div>
            <input
              type="color"
              value={corCodFundo}
              onChange={(e) =>
                onChangeFormato({ ...formato, corCodigoFundo: e.target.value.toUpperCase() })
              }
              className="w-9 h-8 rounded border border-slate-300 bg-white cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <div>
              <span className="block text-[12.5px] font-semibold text-slate-800">Letra do código</span>
              <span className="text-[11.5px] font-mono text-slate-500">{corCodTexto}</span>
            </div>
            <input
              type="color"
              value={corCodTexto}
              onChange={(e) =>
                onChangeFormato({ ...formato, corCodigoTexto: e.target.value.toUpperCase() })
              }
              className="w-9 h-8 rounded border border-slate-300 bg-white cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <div>
              <span className="block text-[12.5px] font-semibold text-slate-800">Fundo do peso</span>
              <span className="text-[11.5px] font-mono text-slate-500">{corPesoFundo}</span>
            </div>
            <input
              type="color"
              value={corPesoFundo}
              onChange={(e) =>
                onChangeFormato({ ...formato, corPesoFundo: e.target.value.toUpperCase() })
              }
              className="w-9 h-8 rounded border border-slate-300 bg-white cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
            <div>
              <span className="block text-[12.5px] font-semibold text-slate-800">Letra do peso</span>
              <span className="text-[11.5px] font-mono text-slate-500">{corPesoTexto}</span>
            </div>
            <input
              type="color"
              value={corPesoTexto}
              onChange={(e) =>
                onChangeFormato({ ...formato, corPesoTexto: e.target.value.toUpperCase() })
              }
              className="w-9 h-8 rounded border border-slate-300 bg-white cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Rodapé das páginas */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] font-bold text-slate-900">
              Rodapé das páginas
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Elimine o número antigo que vem nos catálogos e, se quiser, coloque 1 linha limpa com seu contato.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangeFormato({ ...formato, rodape: { ...RODAPE_PADRAO } })}
            className="self-start sm:self-center min-h-[38px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
            <input
              type="checkbox"
              checked={rodape.cobrirRodapeAntigo}
              onChange={(e) => atualizarRodape({ cobrirRodapeAntigo: e.target.checked })}
              className="mt-1 w-4 h-4 accent-[#1D4ED8]"
            />
            <div className="text-[13.5px]">
              <span className="font-semibold text-slate-900 block">
                Apagar número antigo no rodapé
              </span>
              <span className="text-slate-600">
                Cobre a faixa inferior original para não misturar com a nova numeração.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
            <input
              type="checkbox"
              checked={rodape.mostrarContato}
              onChange={(e) => atualizarRodape({ mostrarContato: e.target.checked })}
              className="mt-1 w-4 h-4 accent-[#1D4ED8]"
            />
            <div className="text-[13.5px]">
              <span className="font-semibold text-slate-900 block">
                Mostrar 1 linha de contato do cliente
              </span>
              <span className="text-slate-600">
                Exibe e-mail, telefone e endereço bem discretos na base de cada página.
              </span>
            </div>
          </label>
        </div>

        {rodape.cobrirRodapeAntigo && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <label
              htmlFor="altura-cobertura-rodape"
              className="text-[13px] font-semibold text-slate-700 whitespace-nowrap"
            >
              Faixa apagada na base: <span className="text-[#1D4ED8] tabular-nums">{rodape.alturaCoberturaPct}%</span>
            </label>
            <input
              id="altura-cobertura-rodape"
              type="range"
              min={2}
              max={15}
              step={1}
              value={rodape.alturaCoberturaPct}
              onChange={(e) => atualizarRodape({ alturaCoberturaPct: Number(e.target.value) })}
              className="flex-1 accent-[#1D4ED8]"
            />
          </div>
        )}

        {rodape.mostrarContato && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[12.5px] font-semibold text-slate-700">E-mail</label>
                <input
                  type="text"
                  value={rodape.email}
                  onChange={(e) => atualizarRodape({ email: e.target.value })}
                  placeholder="contato@empresa.com.br"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[12.5px] font-semibold text-slate-700">Telefone / WhatsApp</label>
                <input
                  type="text"
                  value={rodape.telefone}
                  onChange={(e) => atualizarRodape({ telefone: e.target.value })}
                  placeholder="(11) 99999-0000"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[12.5px] font-semibold text-slate-700">Endereço</label>
                <input
                  type="text"
                  value={rodape.endereco}
                  onChange={(e) => atualizarRodape({ endereco: e.target.value })}
                  placeholder="Rua Exemplo, 123 - Centro"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-[14px] text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center gap-2">
                <label className="text-[12.5px] font-semibold text-slate-700">
                  Tamanho da letra: <span className="text-[#1D4ED8] tabular-nums">{rodape.tamanhoFonte}</span>
                </label>
                <input
                  type="range"
                  min={7}
                  max={13}
                  step={0.5}
                  value={rodape.tamanhoFonte}
                  onChange={(e) => atualizarRodape({ tamanhoFonte: Number(e.target.value) })}
                  className="w-28 accent-[#1D4ED8]"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-slate-700 cursor-pointer">
                <span>Cor da letra</span>
                <input
                  type="color"
                  value={rodape.corTexto}
                  onChange={(e) => atualizarRodape({ corTexto: e.target.value.toUpperCase() })}
                  className="w-8 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-slate-700 cursor-pointer">
                <span>Fundo</span>
                <input
                  type="color"
                  value={rodape.corFundo}
                  onChange={(e) => atualizarRodape({ corFundo: e.target.value.toUpperCase() })}
                  className="w-8 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rodape.mostrarLinhaDivisoria}
                  onChange={(e) => atualizarRodape({ mostrarLinhaDivisoria: e.target.checked })}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                <span>Linha fina acima</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(rodape.mostrarNumeroPagina)}
                  onChange={(e) => atualizarRodape({ mostrarNumeroPagina: e.target.checked })}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
                <span>Mostrar nova numeração</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Rodapé de navegação */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onVoltar}
          className="min-h-[52px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar ao modelo</span>
        </button>

        <button
          type="button"
          onClick={onAvancar}
          className="min-h-[54px] px-8 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>Salvar formato e importar catálogos</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}
