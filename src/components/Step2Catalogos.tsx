import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Eraser,
  FilePlus2,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CatalogoImportado } from '../types/catalogo';

interface Step2CatalogosProps {
  catalogos: CatalogoImportado[];
  idsSelecionados: string[];
  carregando: boolean;
  progressoTexto: string;
  erro: string | null;
  onAdicionarArquivos: (arquivos: File[]) => void;
  onAdicionarArquivosAoCatalogo?: (catalogoId: string, arquivos: File[]) => void;
  onAbrirPrint?: (destinoCatId?: string) => void;
  onExcluirPaginaCatalogo?: (catalogoId: string, pageId: string) => void;
  onAdicionarExemplos: () => void;
  onRenomearCatalogo: (catalogoId: string, novoNome: string) => void;
  onRemoverCatalogo: (catalogoId: string) => void;
  onRemoverTodosCatalogos?: () => void;
  removerMarcaDaguaAutomatico?: boolean;
  onAlternarRemoverMarcaDagua?: (ativo: boolean) => void;
  onAlternarPagina: (pageId: string) => void;
  onSelecionarCatalogo: (catalogoId: string) => void;
  onVoltarInicio: () => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

export function Step2Catalogos({
  catalogos,
  idsSelecionados,
  carregando,
  progressoTexto,
  erro,
  onAdicionarArquivos,
  onAdicionarArquivosAoCatalogo,
  onAbrirPrint,
  onExcluirPaginaCatalogo,
  onAdicionarExemplos,
  onRenomearCatalogo,
  onRemoverCatalogo,
  onRemoverTodosCatalogos,
  removerMarcaDaguaAutomatico = true,
  onAlternarRemoverMarcaDagua,
  onAlternarPagina,
  onSelecionarCatalogo,
  onVoltarInicio,
  onVoltar,
  onAvancar,
}: Step2CatalogosProps) {
  const [arrastando, setArrastando] = useState(false);
  const [confirmandoCatId, setConfirmandoCatId] = useState<string | null>(null);
  const [confirmandoTodos, setConfirmandoTodos] = useState(false);
  const [confirmandoPagId, setConfirmandoPagId] = useState<string | null>(null);

  const totalPaginas = catalogos.reduce((acc, c) => acc + c.totalPaginas, 0);

  const ordemPorId = useMemo(() => {
    const m = new Map<string, number>();
    idsSelecionados.forEach((id, idx) => m.set(id, idx + 1));
    return m;
  }, [idsSelecionados]);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onAdicionarArquivos(Array.from(fileList));
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
            Passo 2 de 5 · Independente
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Adicionar catálogos de perfis
          </h1>
          <p className="text-[16px] text-slate-600 max-w-2xl">
            Envie seus catálogos em botões separados — você não precisa esperar o Passo 1 para começar. Você também já pode clicar nas miniaturas abaixo para selecionar páginas.
          </p>
        </div>

        <button
          type="button"
          onClick={onVoltarInicio}
          className="self-start sm:self-end min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[14px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar aos 5 passos</span>
        </button>
      </div>

      {/* Inputs separados e SEM filtro restritivo para todos os arquivos da pasta aparecerem sempre */}
      <input
        id="input-catalogos-pdf-step2"
        type="file"
        multiple
        disabled={carregando}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        id="input-catalogos-img-step2"
        type="file"
        multiple
        disabled={carregando}
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {erro && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-[15px] text-red-800"
        >
          {erro}
        </div>
      )}

      {carregando && (
        <div className="bg-white border border-blue-200 rounded-xl px-5 py-4 flex items-center gap-3 text-[15.5px] font-semibold text-slate-900">
          <Loader2 className="w-5 h-5 text-[#1D4ED8] animate-spin shrink-0" />
          <span>{progressoTexto || 'Preparando páginas do catálogo...'}</span>
        </div>
      )}

      {/* Botões SEPARADOS em cartões claros */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-bold text-slate-900">
              1. Catálogos em PDF
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Envie um ou vários PDFs. Em arquivos grandes (ex.: 400 páginas), você escolhe só as páginas que precisa.
            </p>
          </div>

          <label
            htmlFor="input-catalogos-pdf-step2"
            className={[
              'w-full min-h-[48px] px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
              carregando ? 'opacity-60 pointer-events-none' : '',
            ].join(' ')}
          >
            <FilePlus2 className="w-4 h-4 shrink-0" />
            <span>Adicionar PDFs</span>
          </label>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
              <ImagePlus className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-bold text-slate-900">
              2. Fotos ou imagens
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Envie páginas em JPG ou PNG. Ajustamos automaticamente para o tamanho do catálogo.
            </p>
          </div>

          <label
            htmlFor="input-catalogos-img-step2"
            className={[
              'w-full min-h-[48px] px-4 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer select-none',
              carregando ? 'opacity-60 pointer-events-none' : '',
            ].join(' ')}
          >
            <ImagePlus className="w-4 h-4 shrink-0" />
            <span>Adicionar imagens</span>
          </label>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] text-[#0F2544] flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-bold text-slate-900">
              3. Print da tela (Ctrl + V)
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Não conseguiu baixar um catálogo gigante? Tire print da página, cole aqui e recorte.
            </p>
          </div>

          <button
            type="button"
            disabled={carregando || !onAbrirPrint}
            onClick={() => onAbrirPrint?.()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#0F2544] hover:bg-[#1E3A5F] disabled:opacity-50 text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Colar / Capturar Print</span>
          </button>
        </div>
      </div>

      {/* Área de arrastar e soltar + botão separado de exemplos */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={[
          'bg-white rounded-2xl border-2 border-dashed p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors',
          arrastando
            ? 'border-[#1D4ED8] bg-[#EFF6FF]/60'
            : 'border-slate-300 hover:border-slate-400',
        ].join(' ')}
      >
        <div className="space-y-0.5 text-left">
          <p className="text-[15px] font-semibold text-slate-900">
            Ou arraste seus arquivos direto para esta área
          </p>
          <p className="text-[13.5px] text-slate-500">
            Todos os arquivos da sua pasta ficam visíveis ao clicar nos botões acima (aceita PDF, JPG e PNG).
          </p>
        </div>

        <button
          type="button"
          disabled={carregando}
          onClick={onAdicionarExemplos}
          className="self-start sm:self-center min-h-[46px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-[14px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Sparkles className="w-4 h-4 text-[#1D4ED8]" />
          <span>Testar com catálogos de exemplo</span>
        </button>
      </div>

      {/* Faixa compacta: remoção automática de marca d'água */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-[14px] text-slate-700">
          <Eraser className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong className="text-slate-900">Remoção automática de marca d&apos;água:</strong>{' '}
            <span className={removerMarcaDaguaAutomatico ? 'font-semibold text-[#15803D]' : 'font-semibold text-slate-500'}>
              {removerMarcaDaguaAutomatico ? 'Ativada' : 'Desativada'}
            </span>
            <span className="text-slate-500">
              {' '}· Limpa carimbos e fundos repetidos das páginas enviadas.
            </span>
          </span>
        </div>

        {onAlternarRemoverMarcaDagua && (
          <button
            type="button"
            disabled={carregando}
            onClick={() => onAlternarRemoverMarcaDagua(!removerMarcaDaguaAutomatico)}
            className={[
              'self-start sm:self-center min-h-[36px] px-3.5 rounded-lg border text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors',
              removerMarcaDaguaAutomatico
                ? 'border-green-300 bg-green-50 text-[#15803D] hover:bg-green-100'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
            ].join(' ')}
          >
            {removerMarcaDaguaAutomatico ? 'Ativada' : 'Desativada'}
          </button>
        )}
      </div>

      {/* Lista de catálogos importados (miniaturas já clicáveis para selecionar!) */}
      {catalogos.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-[17px] font-bold text-slate-900 tabular-nums">
                {catalogos.length}{' '}
                {catalogos.length === 1 ? 'catálogo adicionado' : 'catálogos adicionados'} ·{' '}
                {totalPaginas} {totalPaginas === 1 ? 'página no total' : 'páginas no total'}
                {idsSelecionados.length > 0
                  ? ` · ${idsSelecionados.length} ${idsSelecionados.length === 1 ? 'selecionada' : 'selecionadas'}`
                  : ''}
              </h2>
              <p className="text-[13px] text-slate-500">
                Clique em qualquer miniatura para marcar ou desmarcar
              </p>
            </div>

            {catalogos.length > 1 && onRemoverTodosCatalogos && (
              <div className="self-start sm:self-center shrink-0">
                {confirmandoTodos ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmandoTodos(false);
                        setConfirmandoCatId(null);
                        onRemoverTodosCatalogos();
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold transition-colors"
                    >
                      Sim, excluir todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoTodos(false)}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium transition-colors"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={carregando}
                    onClick={() => {
                      setConfirmandoCatId(null);
                      setConfirmandoTodos(true);
                    }}
                    className="min-h-[38px] px-3.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 text-red-700 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Excluir todos os catálogos</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {catalogos.map((cat) => {
              const marcadasNeste = cat.paginas.filter((p) => ordemPorId.has(p.id)).length;
              const temMarcaDaguaLimpa = cat.paginas.some(
                (p) => p.marcaDaguaRemovida || (p.temMarcaDagua && removerMarcaDaguaAutomatico),
              );
              const confirmando = confirmandoCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1 max-w-md space-y-1">
                      <label
                        htmlFor={`nome-cat-${cat.id}`}
                        className="block text-[12.5px] font-medium text-slate-500"
                      >
                        Nome que aparecerá no cabeçalho ({'{catalogo}'})
                      </label>
                      <input
                        id={`nome-cat-${cat.id}`}
                        type="text"
                        value={cat.nomeExibicao}
                        onChange={(e) => onRenomearCatalogo(cat.id, e.target.value)}
                        className="w-full min-h-[42px] px-3.5 rounded-lg border border-slate-300 text-[15.5px] font-semibold text-slate-900"
                      />
                      <p className="text-[13px] text-slate-500 tabular-nums">
                        Arquivo: {cat.nomeArquivo} · {marcadasNeste} de {cat.totalPaginas}{' '}
                        {cat.totalPaginas === 1 ? 'página selecionada' : 'páginas selecionadas'}
                        {temMarcaDaguaLimpa && (
                          <span className="text-[#15803D] font-medium">
                            {' '}· Marca d&apos;água limpa automaticamente
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                      {onAdicionarArquivosAoCatalogo && (
                        <>
                          <input
                            id={`add-cat-step2-${cat.id}`}
                            type="file"
                            multiple
                            disabled={carregando}
                            className="sr-only"
                            onChange={(e) => {
                              const fl = e.target.files;
                              if (fl && fl.length > 0) {
                                onAdicionarArquivosAoCatalogo(cat.id, Array.from(fl));
                              }
                              e.target.value = '';
                            }}
                          />
                          <label
                            htmlFor={`add-cat-step2-${cat.id}`}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer select-none"
                          >
                            <ImagePlus className="w-4 h-4 text-[#1D4ED8]" />
                            <span>+ Imagem / PDF</span>
                          </label>
                        </>
                      )}

                      {onAbrirPrint && (
                        <button
                          type="button"
                          disabled={carregando}
                          onClick={() => onAbrirPrint(cat.id)}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#0F2544]" />
                          <span>+ Print</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelecionarCatalogo(cat.id)}
                        className="min-h-[40px] px-3.5 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold transition-colors cursor-pointer"
                      >
                        {marcadasNeste === cat.paginas.length && cat.paginas.length > 0
                          ? 'Desmarcar todas'
                          : 'Selecionar todas'}
                      </button>

                      {confirmando ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmandoCatId(null);
                              onRemoverCatalogo(cat.id);
                            }}
                            className="min-h-[40px] px-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
                          >
                            Sim, excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmandoCatId(null)}
                            className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-medium transition-colors cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmandoTodos(false);
                            setConfirmandoCatId(cat.id);
                          }}
                          className="min-h-[40px] px-3.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-[13.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Excluir catálogo</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-3 overflow-x-auto pb-2 clean-scroll">
                    {cat.paginas.map((pag) => {
                      const ordem = ordemPorId.get(pag.id);
                      const marcada = ordem !== undefined;
                      const confPag = confirmandoPagId === pag.id;
                      return (
                        <div
                          key={pag.id}
                          className={[
                            'shrink-0 w-28 rounded-lg border-2 p-1.5 text-left transition-colors select-none flex flex-col',
                            marcada
                              ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                              : 'border-slate-200 bg-white hover:border-slate-400',
                          ].join(' ')}
                        >
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => onAlternarPagina(pag.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onAlternarPagina(pag.id);
                              }
                            }}
                            aria-pressed={marcada}
                            className="relative aspect-[1/1.41] rounded border border-slate-200 bg-slate-50 overflow-hidden cursor-pointer"
                          >
                            <img
                              src={pag.miniaturaUrl}
                              alt={`${cat.nomeExibicao} - página ${pag.numeroPagina}`}
                              className="w-full h-full object-cover pointer-events-none select-none"
                              draggable={false}
                              loading="lazy"
                            />
                            {onExcluirPaginaCatalogo && !confPag && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmandoPagId(pag.id);
                                }}
                                title="Excluir esta página do catálogo"
                                aria-label={`Excluir página ${pag.numeroPagina}`}
                                className="absolute top-1 left-1 w-6 h-6 rounded bg-white/95 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                            <span
                              className={[
                                'absolute top-1 right-1 h-6 min-w-6 px-1 rounded flex items-center justify-center text-[11px] font-bold tabular-nums pointer-events-none',
                                marcada
                                  ? 'bg-[#1D4ED8] text-white'
                                  : 'bg-white/95 border border-slate-300 text-slate-300',
                              ].join(' ')}
                            >
                              {marcada ? (
                                <span className="inline-flex items-center gap-0.5">
                                  <Check className="w-3 h-3" strokeWidth={3} />
                                  {ordem}
                                </span>
                              ) : (
                                ''
                              )}
                            </span>
                          </div>
                          {confPag && onExcluirPaginaCatalogo ? (
                            <div className="pt-1 flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmandoPagId(null);
                                  onExcluirPaginaCatalogo(cat.id, pag.id);
                                }}
                                className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Apagar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmandoPagId(null)}
                                className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[10px] cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <p
                              className={[
                                'text-[12px] text-center font-medium tabular-nums pt-1',
                                marcada ? 'text-[#1D4ED8] font-semibold' : 'text-slate-600',
                              ].join(' ')}
                            >
                              Pág. {pag.numeroPagina}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rodapé de navegação */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onVoltar}
          className="min-h-[52px] px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[15.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar aos 5 passos</span>
        </button>

        <button
          type="button"
          disabled={catalogos.length === 0 || carregando}
          onClick={onAvancar}
          className="min-h-[54px] px-8 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>Ir para Passo 3 — Escolher e ordenar páginas</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}
