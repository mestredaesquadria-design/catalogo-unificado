import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { TopWizardBar } from './components/TopWizardBar';
import { TelaInicialPassos } from './components/TelaInicialPassos';
import { Step1Modelo } from './components/Step1Modelo';
import { Step15Formato } from './components/Step15Formato';
import { Step2Catalogos } from './components/Step2Catalogos';
import { Step3Selecionar } from './components/Step3Selecionar';
import { Step4Gerar } from './components/Step4Gerar';
import { Step5Baixar } from './components/Step5Baixar';
import { HistoricoModal } from './components/HistoricoModal';
import { AssistenteVirtual } from './components/AssistenteVirtual';
import {
  AtualizarModeloModal,
  type EscopoAtualizacaoModelo,
} from './components/AtualizarModeloModal';
import { PreviewCatalogoModal } from './components/PreviewCatalogoModal';
import { ImportarPaginasPdfModal } from './components/ImportarPaginasPdfModal';
import { CapturarPrintModal } from './components/CapturarPrintModal';
import { UnificarCatalogosModal } from './components/UnificarCatalogosModal';
import { ManualUsoModal } from './components/ManualUsoModal';
import type { AreaNormalizada } from './components/PageCanvasEditor';
import {
  anexarPdfsBytes,
  arquivoParaPdfBytes,
  calcularMascaraMarcaDaguaCatalogo,
  carregarCatalogoPdf,
  carregarModeloPdf,
  carregarPaginasIntervaloDoCatalogo,
  combinarCapaECabecalhoPdf,
  contarPaginasPdf,
  criarCapaSimplesPdfBytes,
  extrairEstiloCabecalho,
  extrairPaginasPdf,
  formatarTamanhoLegivel,
  gerarCatalogosExemploPdfs,
  gerarModeloExemploPdf,
  imagemDataUrlParaPdfBytes,
  recortarCabecalhoAltaResolucaoDoPdf,
  renderizarPaginaEmCanvas,
  renderizarPaginaParaLeituraIa,
  renderizarPreviewsPdfGerado,
  restaurarCapaPdfComoPng,
  restaurarPaginaPdfComoPng,
} from './services/catalogoPdfService';
import {
  amostrarCorFundoAoRedor,
  analisarMarcaDaguaCanvas,
  carregarImagemDeUrl,
  comporPreviewCabecalhoComTextos,
  removerMarcaDaguaCanvas,
  restaurarNitidezCanvas,
} from './services/melhorarNitidezService';
import {
  RODAPE_PADRAO,
  SELO_CODIGO_PADRAO,
  calcularAlturaCabecalhoPct,
  calcularQuantidadePaginasSumario,
  formatarTextoRodape,
  inferirLinhaDoCatalogo,
  limparNomeLinha,
  montarCatalogoGeralPdf,
  resolverRodape,
  resolverSeloCodigo,
  unificarCatalogosPdf,
  type ItemMontagemPagina,
} from './services/catalogoBuilderService';
import {
  analisarOrdemEDuplicadosIa,
  consultarAssistenteIa,
  detectarDuplicadosLocais,
  detectarElementosPaginaIa,
  identificarPerfilPaginaIa,
  lerTextosBorradosCabecalhoIa,
} from './services/catalogoAiService';
import { gerarMiniaturaPerfil3d } from './services/perfil3dService';
import { edicaoPaginaVazia } from './services/edicaoPaginaService';
import {
  atualizarRecorteModeloSalvo,
  carregarRascunhoSessao,
  definirModeloPadraoId,
  dispararDownloadPdf,
  excluirCatalogoSalvo,
  limparRascunhoSessao,
  listarCatalogosSalvos,
  listarModelosSalvos,
  obterCatalogoSalvoPorId,
  obterModeloPadraoSalvo,
  obterModeloSalvoPorId,
  renomearCatalogoSalvo,
  salvarCatalogoLocal,
  salvarNovoModeloHistorico,
  salvarRascunhoSessao,
} from './services/catalogoStorageService';
import {
  atualizarTodosProjetosSalvosComModelo,
  voltarProjetoParaModeloAnterior,
} from './services/projetoAtualizacaoService';
import type {
  AcabamentoPerfil3d,
  AcaoAssistente,
  AnaliseOrdemIa,
  AreaCabecalho,
  BlocoTextoCabecalhoCorrigido,
  CaixaEdicaoPagina,
  CatalogoImportado,
  CatalogoSalvoResumo,
  ConfigFormatoLinha,
  ConfigRodape,
  DadosIdentificacaoPagina,
  EdicaoPagina,
  EntradaHistoricoModelo,
  EtapaAssistente,
  ImagemSobrePagina,
  MensagemAssistente,
  ModeloPdf,
  ModeloSalvoResumo,
  PaginaReservada,
  ProjetoSnapshot,
  ResultadoGeracao,
} from './types/catalogo';

const PADRAO_LEGADO_LONGO =
  'Linha {linha} • Perfil {perfil} • Catálogo {catalogo} • Página {pagina}';

const FORMATO_PADRAO: ConfigFormatoLinha = {
  padrao: '{perfil}',
  alinhamento: 'left',
  posicao: 'faixa-abaixo',
  seloCodigo: { ...SELO_CODIGO_PADRAO },
  corCodigoFundo: '#1D4ED8',
  corCodigoTexto: '#FFFFFF',
  corPesoFundo: '#0F2544',
  corPesoTexto: '#FFFFFF',
  rodape: { ...RODAPE_PADRAO },
  correcaoAutomaticaBorrao: true,
  removerMarcaDaguaAutomatico: true,
};

const LIMITE_PAGINAS_PDF_GRANDE = 25;

const REGEX_HEX_COR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;

function nomePadraoCatalogo(): string {
  const hoje = new Date().toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  const capitalizado = hoje.charAt(0).toUpperCase() + hoje.slice(1);
  return `Catálogo Geral — ${capitalizado}`;
}

const MENSAGEM_BOAS_VINDAS_IA: MensagemAssistente = {
  id: 'boas-vindas-ia',
  autor: 'ia',
  texto:
    "Olá! Sou seu Assistente Virtual. Pode me perguntar qualquer dúvida ou pedir uma correção direta — como remover marcas d'água automaticamente, corrigir imagens e letras vermelhas borradas, excluir algum catálogo, colocar o nome da linha nas páginas que você escolher, mudar a cor do destaque do código do perfil, remover perfis repetidos, organizar em ordem alfabética ou gerar o PDF.",
};

const NOMES_ETAPAS_PT: Record<EtapaAssistente, string> = {
  inicio: 'Início (5 passos)',
  modelo: 'Passo 1 — Capa e cabeçalho',
  formato: 'Passo 1.5 — Formato da linha',
  catalogos: 'Passo 2 — Adicionar catálogos',
  selecionar: 'Passo 3 — Selecionar páginas',
  gerar: 'Passo 4 — Identificar e gerar',
  baixar: 'Passo 5 — Baixar e projetos salvos',
};

export default function App() {
  const [etapa, setEtapa] = useState<EtapaAssistente>('inicio');

  // Identificação do projeto atualmente aberto (quando já salvo ou reaberto)
  const [projetoAbertoId, setProjetoAbertoId] = useState<string | null>(null);
  const [historicoModelosAberto, setHistoricoModelosAberto] = useState<
    EntradaHistoricoModelo[]
  >([]);

  // Passo 1 — Modelo atual do projeto + histórico global de modelos
  const [modelo, setModelo] = useState<ModeloPdf | null>(null);
  const [modelosSalvos, setModelosSalvos] = useState<ModeloSalvoResumo[]>([]);
  const [carregandoModelo, setCarregandoModelo] = useState(false);
  const [carregandoModeloTexto, setCarregandoModeloTexto] = useState('');
  const [atualizandoArea, setAtualizandoArea] = useState(false);
  const [corrigindoNitidez, setCorrigindoNitidez] = useState(false);
  const [erroNitidez, setErroNitidez] = useState<string | null>(null);
  const [corrigindoPaginas, setCorrigindoPaginas] = useState(false);
  const [erroModelo, setErroModelo] = useState<string | null>(null);

  // Passo 1.1 — Modal de atualizar modelo
  const [modalAtualizarAberto, setModalAtualizarAberto] = useState(false);
  const [aplicandoTrocaModelo, setAplicandoTrocaModelo] = useState(false);
  const [progressoTrocaModelo, setProgressoTrocaModelo] = useState('');
  const [voltandoModeloAtual, setVoltandoModeloAtual] = useState(false);
  const [processandoProjetoId, setProcessandoProjetoId] = useState<string | null>(null);

  // Passo 1.5 — Formato da linha
  const [formato, setFormato] = useState<ConfigFormatoLinha>(FORMATO_PADRAO);

  // Passo 2 — Catálogos importados
  const [catalogos, setCatalogos] = useState<CatalogoImportado[]>([]);
  const [carregandoCatalogos, setCarregandoCatalogos] = useState(false);
  const [progressoImportacao, setProgressoImportacao] = useState('');
  const [erroCatalogos, setErroCatalogos] = useState<string | null>(null);

  // Passo 3 — Páginas selecionadas (em ordem) + Páginas reservadas (futuras)
  const [idsSelecionados, setIdsSelecionados] = useState<string[]>([]);
  const [paginasReservadas, setPaginasReservadas] = useState<PaginaReservada[]>([]);

  // Passo 4 — Identificação e geração
  const [identificacoes, setIdentificacoes] = useState<
    Record<string, DadosIdentificacaoPagina>
  >({});
  const [lendoIa, setLendoIa] = useState(false);
  const [progressoIa, setProgressoIa] = useState({ atual: 0, total: 0 });
  const [erroGeralIa, setErroGeralIa] = useState<string | null>(null);
  const [analisandoOrdem, setAnalisandoOrdem] = useState(false);
  const [analiseOrdem, setAnaliseOrdem] = useState<AnaliseOrdemIa | null>(null);
  const [tituloCatalogo, setTituloCatalogo] = useState<string>(() => nomePadraoCatalogo());
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [progressoGeracao, setProgressoGeracao] = useState({
    mensagem: '',
    percentual: 0,
  });
  const [erroGeracao, setErroGeracao] = useState<string | null>(null);

  // Passo 5 — Resultado e histórico local
  const [resultado, setResultado] = useState<ResultadoGeracao | null>(null);
  const [salvos, setSalvos] = useState<CatalogoSalvoResumo[]>([]);
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const [manualAberto, setManualAberto] = useState(false);
  const [avisoToast, setAvisoToast] = useState<string | null>(null);

  // Assistente Virtual (IA)
  const [assistenteAberto, setAssistenteAberto] = useState(false);
  const [mensagensAssistente, setMensagensAssistente] = useState<MensagemAssistente[]>([
    MENSAGEM_BOAS_VINDAS_IA,
  ]);
  const [enviandoAssistente, setEnviandoAssistente] = useState(false);

  // Edições por página (borracha, cores de código/peso, textos, prints e 3D)
  const [edicoesPorPagina, setEdicoesPorPagina] = useState<Record<string, EdicaoPagina>>({});
  const [ocupadoElementosIa, setOcupadoElementosIa] = useState(false);

  // Pré-visualização completa antes de gerar
  const [previewAberto, setPreviewAberto] = useState(false);
  const [previewPaginaInicialId, setPreviewPaginaInicialId] = useState<string | null>(null);
  const [previewModoEditar, setPreviewModoEditar] = useState(false);

  // Importação de PDF grande (> 25 páginas, ex: 400 págs.)
  const [pdfGrandePendente, setPdfGrandePendente] = useState<{
    bytes: Uint8Array;
    nomeArquivo: string;
    totalPaginas: number;
    destinoCatId?: string;
    filaRestante: File[];
  } | null>(null);

  // Captura / cola de print da tela (Ctrl+V ou compartilhar tela)
  const [capturaPrintAberto, setCapturaPrintAberto] = useState(false);
  const [capturaPrintImagemInicial, setCapturaPrintImagemInicial] = useState<string | null>(null);
  const [capturaPrintDestinoCatId, setCapturaPrintDestinoCatId] = useState<string | null>(null);
  const [salvandoPrint, setSalvandoPrint] = useState(false);

  // Unificação de catálogos gerados
  const [unificarAberto, setUnificarAberto] = useState(false);
  const [unificando, setUnificando] = useState(false);
  const [unificarProgresso, setUnificarProgresso] = useState('');

  const execucaoIaRef = useRef(0);
  const rascunhoHidratadoRef = useRef(false);
  const paginasCorrigidasPngRef = useRef<Record<string, Uint8Array>>({});

  const mostrarAviso = useCallback((texto: string) => {
    setAvisoToast(texto);
  }, []);

  useEffect(() => {
    if (!avisoToast) return;
    const t = setTimeout(() => setAvisoToast(null), 4000);
    return () => clearTimeout(t);
  }, [avisoToast]);

  const recarregarSalvos = useCallback(async () => {
    const [listaCat, listaMod] = await Promise.all([
      listarCatalogosSalvos(),
      listarModelosSalvos(),
    ]);
    setSalvos(listaCat);
    setModelosSalvos(listaMod);
  }, []);

  // Carrega histórico, modelo padrão e rascunho (catálogos importados + páginas selecionadas) ao abrir o app
  useEffect(() => {
    let ativo = true;
    (async () => {
      const [listaCat, listaMod, modeloPadrao, rascunho] = await Promise.all([
        listarCatalogosSalvos(),
        listarModelosSalvos(),
        obterModeloPadraoSalvo(),
        carregarRascunhoSessao(),
      ]);
      if (!ativo) return;
      setSalvos(listaCat);
      setModelosSalvos(listaMod);
      if (modeloPadrao) {
        setModelo(modeloPadrao);
      }
      if (rascunho) {
        if (rascunho.formato?.padrao) {
          const padraoMigrado =
            rascunho.formato.padrao.trim() === PADRAO_LEGADO_LONGO
              ? '{perfil}'
              : rascunho.formato.padrao;
          setFormato({
            ...rascunho.formato,
            padrao: padraoMigrado,
            seloCodigo: resolverSeloCodigo(rascunho.formato.seloCodigo),
            corCodigoFundo: rascunho.formato.corCodigoFundo || '#1D4ED8',
            corCodigoTexto: rascunho.formato.corCodigoTexto || '#FFFFFF',
            corPesoFundo: rascunho.formato.corPesoFundo || '#0F2544',
            corPesoTexto: rascunho.formato.corPesoTexto || '#FFFFFF',
            rodape: resolverRodape(rascunho.formato.rodape),
            correcaoAutomaticaBorrao: rascunho.formato.correcaoAutomaticaBorrao !== false,
            removerMarcaDaguaAutomatico:
              rascunho.formato.removerMarcaDaguaAutomatico !== false,
          });
        }
        if (rascunho.tituloCatalogo) {
          setTituloCatalogo(rascunho.tituloCatalogo);
        }
        if (rascunho.catalogos.length > 0) {
          setCatalogos(rascunho.catalogos);
        }
        if (rascunho.paginasReservadas.length > 0) {
          setPaginasReservadas(rascunho.paginasReservadas);
        }
        if (rascunho.idsSelecionados.length > 0) {
          setIdsSelecionados(rascunho.idsSelecionados);
        }
        if (Object.keys(rascunho.identificacoes).length > 0) {
          setIdentificacoes(rascunho.identificacoes);
        }
        if (rascunho.edicoesPorPagina && Object.keys(rascunho.edicoesPorPagina).length > 0) {
          setEdicoesPorPagina(rascunho.edicoesPorPagina);
        }
      }
      rascunhoHidratadoRef.current = true;
    })();
    return () => {
      ativo = false;
    };
  }, []);

  // Atalho global Ctrl+V para colar print de página de qualquer lugar do app
  useEffect(() => {
    const aoColar = (e: ClipboardEvent) => {
      if (capturaPrintAberto) return;
      const alvo = e.target as HTMLElement | null;
      if (
        alvo &&
        (alvo.tagName === 'INPUT' ||
          alvo.tagName === 'TEXTAREA' ||
          alvo.isContentEditable)
      ) {
        return;
      }
      const itens = e.clipboardData?.items;
      if (!itens) return;
      for (const item of Array.from(itens)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setCapturaPrintImagemInicial(reader.result);
              setCapturaPrintDestinoCatId(null);
              setCapturaPrintAberto(true);
            }
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', aoColar);
    return () => window.removeEventListener('paste', aoColar);
  }, [capturaPrintAberto]);

  // Salva rascunho automaticamente para não perder catálogos nem páginas selecionadas ao recarregar
  useEffect(() => {
    if (!rascunhoHidratadoRef.current) return;
    if (lendoIa || gerandoPdf || carregandoCatalogos) return;
    const t = setTimeout(() => {
      salvarRascunhoSessao({
        formato,
        tituloCatalogo,
        catalogos,
        idsSelecionados,
        paginasReservadas,
        identificacoes,
        edicoesPorPagina,
      });
    }, 450);
    return () => clearTimeout(t);
  }, [
    formato,
    tituloCatalogo,
    catalogos,
    idsSelecionados,
    paginasReservadas,
    identificacoes,
    edicoesPorPagina,
    lendoIa,
    gerandoPdf,
    carregandoCatalogos,
  ]);

  const irParaEtapa = useCallback((novaEtapa: EtapaAssistente) => {
    setEtapa(novaEtapa);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // --- PASSO 1: MODELO ---
  const registrarModeloInicial = async (carregado: ModeloPdf) => {
    const persistido = await salvarNovoModeloHistorico(carregado, true);
    setModelo((anterior) => {
      if (anterior?.id && anterior.id !== persistido.id) {
        setHistoricoModelosAberto((hist) => [
          ...hist,
          {
            modeloId: anterior.id!,
            nomeArquivo: anterior.nomeArquivo,
            versao: anterior.versao ?? 1,
            aplicadoEm: new Date().toISOString(),
            alturaCabecalhoPct: calcularAlturaCabecalhoPct(anterior, formato),
          },
        ]);
      }
      return persistido;
    });
    await recarregarSalvos();
    return persistido;
  };

  const handleEnviarModelo = async (arquivo: File) => {
    setErroModelo(null);
    setErroNitidez(null);
    setCarregandoModelo(true);
    setCarregandoModeloTexto(`Abrindo "${arquivo.name}"...`);
    try {
      const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
      const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
      const { bytes, nomeArquivo, corrigiuNitidez, removeuMarcaDagua } =
        await arquivoParaPdfBytes(arquivo, 'pagina-a4', {
          corrigirAutomatico: corrigirAuto,
          removerMarcaDagua: removerMdAuto,
        });
      const carregado = await carregarModeloPdf(bytes, nomeArquivo, false, undefined, {
        removerMarcaDagua: removerMdAuto,
        corrigirNitidez: corrigirAuto,
      });
      await registrarModeloInicial(carregado);
      const autoCorrigido =
        corrigiuNitidez || carregado.cabecalhoNitidezAtiva || carregado.capaNitidezAtiva;
      const limpouMd =
        removeuMarcaDagua ||
        carregado.cabecalhoMarcaDaguaRemovida ||
        carregado.capaMarcaDaguaRemovida;
      const extras: string[] = [];
      if (limpouMd) extras.push("marca d'água removida");
      if (autoCorrigido) extras.push('nitidez melhorada');
      mostrarAviso(
        extras.length > 0
          ? `Modelo carregado! Aplicamos automaticamente: ${extras.join(' e ')}.`
          : 'Modelo carregado e salvo! Capa e cabeçalho detectados.',
      );
    } catch (err) {
      setErroModelo(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir este arquivo. Envie um PDF, JPG ou PNG.',
      );
    } finally {
      setCarregandoModelo(false);
      setCarregandoModeloTexto('');
    }
  };

  const handleEnviarSoCapa = async (arquivo: File) => {
    setErroModelo(null);
    setErroNitidez(null);
    setCarregandoModelo(true);
    setCarregandoModeloTexto(`Carregando capa "${arquivo.name}"...`);
    try {
      const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
      const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
      const {
        bytes: capaBytes,
        nomeArquivo,
        corrigiuNitidez,
        removeuMarcaDagua,
      } = await arquivoParaPdfBytes(arquivo, 'pagina-a4', {
        corrigirAutomatico: corrigirAuto,
        removerMarcaDagua: removerMdAuto,
      });
      if (modelo) {
        const combinado = await combinarCapaECabecalhoPdf(
          capaBytes,
          modelo.bytes,
          Math.max(0, modelo.paginaCabecalho - 1),
        );
        const lido = await carregarModeloPdf(
          combinado,
          `Capa ${nomeArquivo.replace(/\.[^.]+$/, '')} + Cabeçalho`,
          false,
          2,
          { removerMarcaDagua: removerMdAuto, corrigirNitidez: corrigirAuto },
        );
        await registrarModeloInicial({
          ...lido,
          capaMarcaDaguaRemovida:
            Boolean(removeuMarcaDagua || lido.capaMarcaDaguaRemovida),
          areaCabecalho: { ...modelo.areaCabecalho },
          cabecalhoRecorteUrl: modelo.cabecalhoRecorteUrl,
          cabecalhoOriginalRecorteUrl:
            modelo.cabecalhoOriginalRecorteUrl ?? lido.cabecalhoOriginalRecorteUrl,
          cabecalhoCorrigidoPngBase64: modelo.cabecalhoCorrigidoPngBase64,
          cabecalhoNitidezAtiva: modelo.cabecalhoNitidezAtiva,
          cabecalhoModoCorrecao: modelo.cabecalhoModoCorrecao,
          cabecalhoNotaOriginal: modelo.cabecalhoNotaOriginal,
          cabecalhoTemVermelhoBorrado: modelo.cabecalhoTemVermelhoBorrado,
          cabecalhoTemMarcaDagua: modelo.cabecalhoTemMarcaDagua,
          cabecalhoMarcaDaguaRemovida: modelo.cabecalhoMarcaDaguaRemovida,
          cabecalhoTextosCorrigidos: modelo.cabecalhoTextosCorrigidos,
          estilo: { ...modelo.estilo },
        });
        const extras: string[] = [];
        if (removeuMarcaDagua || lido.capaMarcaDaguaRemovida) {
          extras.push("marca d'água removida");
        }
        if (corrigiuNitidez || lido.capaNitidezAtiva) {
          extras.push('nitidez melhorada');
        }
        mostrarAviso(
          extras.length > 0
            ? `Capa atualizada (${extras.join(' e ')})! O cabeçalho foi mantido.`
            : 'Capa atualizada! O cabeçalho foi mantido.',
        );
      } else {
        const carregado = await carregarModeloPdf(capaBytes, nomeArquivo, false, 1, {
          removerMarcaDagua: removerMdAuto,
          corrigirNitidez: corrigirAuto,
        });
        await registrarModeloInicial({
          ...carregado,
          capaMarcaDaguaRemovida:
            Boolean(removeuMarcaDagua || carregado.capaMarcaDaguaRemovida),
        });
        const extras: string[] = [];
        if (removeuMarcaDagua || carregado.capaMarcaDaguaRemovida) {
          extras.push("marca d'água removida");
        }
        if (corrigiuNitidez || carregado.capaNitidezAtiva) {
          extras.push('nitidez melhorada');
        }
        mostrarAviso(
          extras.length > 0
            ? `Capa carregada (${extras.join(' e ')})! Se o cabeçalho estiver em outro arquivo, clique em "Trocar só o CABEÇALHO".`
            : 'Capa carregada! Se o cabeçalho estiver em outro arquivo, clique em "Trocar só o CABEÇALHO".',
        );
      }
    } catch (err) {
      setErroModelo(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir o arquivo da capa. Envie um PDF, JPG ou PNG.',
      );
    } finally {
      setCarregandoModelo(false);
      setCarregandoModeloTexto('');
    }
  };

  const handleEnviarSoCabecalho = async (arquivo: File) => {
    setErroModelo(null);
    setErroNitidez(null);
    setCarregandoModelo(true);
    setCarregandoModeloTexto(`Carregando cabeçalho "${arquivo.name}"...`);
    try {
      const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
      const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
      const {
        bytes: cabBytes,
        nomeArquivo,
        corrigiuNitidez,
        removeuMarcaDagua,
      } = await arquivoParaPdfBytes(arquivo, 'faixa-cabecalho', {
        corrigirAutomatico: corrigirAuto,
        removerMarcaDagua: removerMdAuto,
      });
      const capaBytes = modelo ? modelo.bytes : await criarCapaSimplesPdfBytes();
      const combinado = await combinarCapaECabecalhoPdf(capaBytes, cabBytes, 0);
      const nomeCombinado = modelo
        ? `${modelo.nomeArquivo.replace(/\.pdf$/i, '')} + Cabeçalho`
        : `Cabeçalho ${nomeArquivo.replace(/\.[^.]+$/, '')}`;
      const carregado = await carregarModeloPdf(combinado, nomeCombinado, false, 2, {
        removerMarcaDagua: removerMdAuto,
        corrigirNitidez: corrigirAuto,
      });
      const cabMdRemovida = Boolean(
        removeuMarcaDagua || carregado.cabecalhoMarcaDaguaRemovida,
      );
      await registrarModeloInicial(
        modelo
          ? {
              ...carregado,
              cabecalhoMarcaDaguaRemovida: cabMdRemovida,
              capaImagemUrl: modelo.capaImagemUrl,
              capaOriginalImagemUrl: modelo.capaOriginalImagemUrl,
              capaCorrigidaPngBase64: modelo.capaCorrigidaPngBase64,
              capaNitidezAtiva: modelo.capaNitidezAtiva,
              capaMarcaDaguaRemovida: modelo.capaMarcaDaguaRemovida,
              capaNotaOriginal: modelo.capaNotaOriginal,
            }
          : { ...carregado, cabecalhoMarcaDaguaRemovida: cabMdRemovida },
      );
      const extras: string[] = [];
      if (cabMdRemovida) extras.push("marca d'água removida");
      if (corrigiuNitidez || carregado.cabecalhoNitidezAtiva) {
        extras.push('nitidez melhorada');
      }
      mostrarAviso(
        modelo
          ? extras.length > 0
            ? `Cabeçalho atualizado (${extras.join(' e ')})! A capa foi mantida.`
            : 'Cabeçalho atualizado! A capa foi mantida.'
          : extras.length > 0
            ? `Cabeçalho carregado (${extras.join(' e ')})! Agora você também pode clicar em "Trocar só a CAPA".`
            : 'Cabeçalho carregado! Agora você também pode clicar em "Trocar só a CAPA".',
      );
    } catch (err) {
      setErroModelo(
        err instanceof Error
          ? err.message
          : 'Não conseguimos abrir o arquivo do cabeçalho. Envie um PDF, JPG ou PNG.',
      );
    } finally {
      setCarregandoModelo(false);
      setCarregandoModeloTexto('');
    }
  };

  const handleVoltarTelaInicialModelo = () => {
    setErroModelo(null);
    setErroNitidez(null);
    setModelo(null);
  };

  const handleUsarModeloExemplo = async () => {
    setErroModelo(null);
    setErroNitidez(null);
    setCarregandoModelo(true);
    setCarregandoModeloTexto('Criando modelo de exemplo...');
    try {
      const { bytes, nomeArquivo } = await gerarModeloExemploPdf();
      const carregado = await carregarModeloPdf(bytes, nomeArquivo, true);
      await registrarModeloInicial(carregado);
      mostrarAviso('Modelo de exemplo carregado.');
    } catch {
      setErroModelo('Não foi possível criar o modelo de exemplo agora.');
    } finally {
      setCarregandoModelo(false);
      setCarregandoModeloTexto('');
    }
  };

  const handleAtualizarAreaCabecalho = async (novaArea: AreaCabecalho) => {
    if (!modelo) return;
    setAtualizandoArea(true);
    setErroNitidez(null);
    try {
      const [recorteAlta, novoEstilo] = await Promise.all([
        recortarCabecalhoAltaResolucaoDoPdf(
          modelo.bytes,
          modelo.paginaCabecalho,
          novaArea,
          1800,
        ),
        extrairEstiloCabecalho(modelo.bytes, modelo.paginaCabecalho, novaArea),
      ]);

      const { originalPngUrl, canvas: cropCanvas, analise } = recorteAlta;
      const analiseMd = !modelo.ehExemplo
        ? analisarMarcaDaguaCanvas(cropCanvas)
        : { temMarcaDagua: false, proporcaoMarcaDagua: 0, fundoClaro: true };
      const removerMdAuto =
        formato.removerMarcaDaguaAutomatico !== false &&
        !modelo.ehExemplo &&
        analiseMd.temMarcaDagua;

      let baseCanvas = cropCanvas;
      let cabecalhoMarcaDaguaRemovida = false;
      if (removerMdAuto) {
        const limpo = removerMarcaDaguaCanvas(cropCanvas, { intensidade: 'automatico' });
        if (limpo.alterou) {
          baseCanvas = limpo.canvas;
          cabecalhoMarcaDaguaRemovida = true;
        }
      }

      const corrigirAuto =
        formato.correcaoAutomaticaBorrao !== false &&
        !modelo.ehExemplo &&
        (analise.estaBorrada || analise.temTextoVermelhoBorrado);

      let cabecalhoRecorteUrl = originalPngUrl;
      let cabecalhoCorrigidoPngBase64: string | undefined;
      let cabecalhoNitidezAtiva = false;
      let cabecalhoModoCorrecao: ModeloPdf['cabecalhoModoCorrecao'] = 'nenhum';

      if (corrigirAuto) {
        const modo = analise.notaNitidez < 40 ? 'forte' : 'automatico';
        const restaurado = restaurarNitidezCanvas(baseCanvas, {
          intensidade: modo,
          larguraMinima: 1800,
          larguraMaxima: 2400,
          focarTextoVermelho: analise.temTextoVermelhoBorrado,
        });
        const pngUrl = restaurado.toDataURL('image/png');
        cabecalhoRecorteUrl = pngUrl;
        cabecalhoCorrigidoPngBase64 = pngUrl;
        cabecalhoNitidezAtiva = true;
        cabecalhoModoCorrecao = modo;
      } else if (cabecalhoMarcaDaguaRemovida) {
        const pngUrl = baseCanvas.toDataURL('image/png');
        cabecalhoRecorteUrl = pngUrl;
        cabecalhoCorrigidoPngBase64 = pngUrl;
      }

      const atualizado: ModeloPdf = {
        ...modelo,
        areaCabecalho: novaArea,
        cabecalhoRecorteUrl,
        cabecalhoOriginalRecorteUrl: originalPngUrl,
        cabecalhoCorrigidoPngBase64,
        cabecalhoNitidezAtiva,
        cabecalhoModoCorrecao,
        cabecalhoNotaOriginal: analise.notaNitidez,
        cabecalhoTemVermelhoBorrado: analise.temTextoVermelhoBorrado,
        cabecalhoTemMarcaDagua: analiseMd.temMarcaDagua,
        cabecalhoMarcaDaguaRemovida,
        cabecalhoTextosCorrigidos: [],
        estilo: novoEstilo,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();
    } finally {
      setAtualizandoArea(false);
    }
  };

  const handleTrocarPaginaCabecalho = async (numeroPagina: number) => {
    if (!modelo) return;
    setAtualizandoArea(true);
    setErroNitidez(null);
    try {
      const lido = await carregarModeloPdf(
        modelo.bytes,
        modelo.nomeArquivo,
        modelo.ehExemplo,
        numeroPagina,
        {
          removerMarcaDagua: formato.removerMarcaDaguaAutomatico !== false,
          corrigirNitidez: formato.correcaoAutomaticaBorrao !== false,
        },
      );
      const atualizado: ModeloPdf = {
        ...lido,
        id: modelo.id,
        versao: modelo.versao,
        criadoEm: modelo.criadoEm,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();
    } finally {
      setAtualizandoArea(false);
    }
  };

  const handleRestaurarAreaAutomatica = () => {
    if (!modelo) return;
    handleAtualizarAreaCabecalho({ ...modelo.areaAutomatica });
  };

  // --- CORREÇÃO AUTOMÁTICA DE NITIDEZ E LETRAS VERMELHAS BORRADAS ---
  const handleMelhorarCabecalho = async (
    modo: 'automatico' | 'forte' | 'desfazer',
    modeloBase?: ModeloPdf,
  ): Promise<ModeloPdf | null> => {
    const alvo = modeloBase ?? modelo;
    if (!alvo) return null;

    setErroNitidez(null);
    setCorrigindoNitidez(true);
    try {
      if (modo === 'desfazer') {
        let originalUrl = alvo.cabecalhoOriginalRecorteUrl;
        if (!originalUrl) {
          const rec = await recortarCabecalhoAltaResolucaoDoPdf(
            alvo.bytes,
            alvo.paginaCabecalho,
            alvo.areaCabecalho,
            1800,
          );
          originalUrl = rec.originalPngUrl;
        }
        const atualizado: ModeloPdf = {
          ...alvo,
          cabecalhoRecorteUrl: originalUrl,
          cabecalhoOriginalRecorteUrl: originalUrl,
          cabecalhoCorrigidoPngBase64: undefined,
          cabecalhoNitidezAtiva: false,
          cabecalhoMarcaDaguaRemovida: false,
          cabecalhoModoCorrecao: 'nenhum',
          cabecalhoTextosCorrigidos: [],
        };
        setModelo(atualizado);
        await atualizarRecorteModeloSalvo(atualizado);
        await recarregarSalvos();
        mostrarAviso('Cabeçalho restaurado para a imagem original.');
        return atualizado;
      }

      const recorteAlta = await recortarCabecalhoAltaResolucaoDoPdf(
        alvo.bytes,
        alvo.paginaCabecalho,
        alvo.areaCabecalho,
        1900,
      );
      let canvasBase = recorteAlta.canvas;
      let mdRemovida = false;
      if (
        !alvo.ehExemplo &&
        (alvo.cabecalhoMarcaDaguaRemovida ||
          (formato.removerMarcaDaguaAutomatico !== false &&
            analisarMarcaDaguaCanvas(recorteAlta.canvas).temMarcaDagua))
      ) {
        const limpo = removerMarcaDaguaCanvas(recorteAlta.canvas, {
          intensidade: 'automatico',
        });
        if (limpo.alterou) {
          canvasBase = limpo.canvas;
          mdRemovida = true;
        }
      }
      const restaurado = restaurarNitidezCanvas(canvasBase, {
        intensidade: modo,
        larguraMinima: 1850,
        larguraMaxima: 2450,
        focarTextoVermelho:
          recorteAlta.analise.temTextoVermelhoBorrado || modo === 'forte',
      });
      const basePngUrl = restaurado.toDataURL('image/png');
      const blocosAtuais = alvo.cabecalhoTextosCorrigidos ?? [];
      const previewUrl =
        blocosAtuais.some((b) => b.ativo && b.texto.trim())
          ? await comporPreviewCabecalhoComTextos(basePngUrl, blocosAtuais)
          : basePngUrl;

      const atualizado: ModeloPdf = {
        ...alvo,
        cabecalhoRecorteUrl: previewUrl,
        cabecalhoOriginalRecorteUrl: recorteAlta.originalPngUrl,
        cabecalhoCorrigidoPngBase64: basePngUrl,
        cabecalhoNitidezAtiva: true,
        cabecalhoMarcaDaguaRemovida: mdRemovida || alvo.cabecalhoMarcaDaguaRemovida,
        cabecalhoModoCorrecao:
          blocosAtuais.some((b) => b.ativo && b.texto.trim()) ? 'ia-letras' : modo,
        cabecalhoNotaOriginal: recorteAlta.analise.notaNitidez,
        cabecalhoTemVermelhoBorrado: recorteAlta.analise.temTextoVermelhoBorrado,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();
      mostrarAviso(
        modo === 'forte'
          ? 'Nitidez reforçada no cabeçalho (letras vermelhas tratadas).'
          : 'Nitidez do cabeçalho melhorada.',
      );
      return atualizado;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível melhorar a nitidez do cabeçalho agora.';
      setErroNitidez(msg);
      return null;
    } finally {
      setCorrigindoNitidez(false);
    }
  };

  const handleRefazerLetrasCabecalhoIa = async (
    apenasVermelho: boolean,
    modeloBase?: ModeloPdf,
  ): Promise<{ modeloAtualizado: ModeloPdf; totalBlocos: number; resumo: string } | null> => {
    const alvo = modeloBase ?? modelo;
    if (!alvo) return null;

    setErroNitidez(null);
    setCorrigindoNitidez(true);
    try {
      // 1) Sempre recorta o cabeçalho direto do PDF em alta resolução e aplica limpeza/nitidez na base
      const recorteAlta = await recortarCabecalhoAltaResolucaoDoPdf(
        alvo.bytes,
        alvo.paginaCabecalho,
        alvo.areaCabecalho,
        1950,
      );
      const canvasLimpo = restaurarNitidezCanvas(recorteAlta.canvas, {
        intensidade: recorteAlta.analise.notaNitidez < 42 ? 'forte' : 'automatico',
        larguraMinima: 1850,
        larguraMaxima: 2450,
        focarTextoVermelho: true,
      });
      const basePngUrl = canvasLimpo.toDataURL('image/png');

      // 2) Pede à IA para ler os textos borrados (ou em vermelho) e suas posições exatas
      const resp = await lerTextosBorradosCabecalhoIa({
        imagemBase64: basePngUrl,
        apenasVermelho,
      });

      // 3) Amostra a cor exata do fundo ao redor de cada texto para cobrir o borrão sem emenda
      const blocosFinais: BlocoTextoCabecalhoCorrigido[] = resp.blocos
        .filter((b) => b.texto && b.texto.trim())
        .map((b, idx) => {
          const corFundoExata = amostrarCorFundoAoRedor(
            canvasLimpo,
            { x: b.x, y: b.y, largura: b.largura, altura: b.altura },
            b.corFundo || '#FFFFFF',
          );
          return {
            id: b.id || `txt_cab_${idx + 1}`,
            texto: b.texto.trim(),
            x: b.x,
            y: b.y,
            largura: b.largura,
            altura: b.altura,
            corTexto: b.corTexto || (b.ehVermelho ? '#DC2626' : '#0F172A'),
            corFundo: corFundoExata,
            negrito: Boolean(b.negrito),
            italico: Boolean(b.italico),
            alinhamento: b.alinhamento ?? 'left',
            ehVermelho: Boolean(b.ehVermelho),
            ativo: true,
          };
        });

      const previewUrl =
        blocosFinais.length > 0
          ? await comporPreviewCabecalhoComTextos(basePngUrl, blocosFinais)
          : basePngUrl;

      const atualizado: ModeloPdf = {
        ...alvo,
        cabecalhoRecorteUrl: previewUrl,
        cabecalhoOriginalRecorteUrl: recorteAlta.originalPngUrl,
        cabecalhoCorrigidoPngBase64: basePngUrl,
        cabecalhoNitidezAtiva: true,
        cabecalhoModoCorrecao: blocosFinais.length > 0 ? 'ia-letras' : 'forte',
        cabecalhoNotaOriginal: recorteAlta.analise.notaNitidez,
        cabecalhoTemVermelhoBorrado:
          recorteAlta.analise.temTextoVermelhoBorrado ||
          blocosFinais.some((b) => b.ehVermelho),
        cabecalhoTextosCorrigidos: blocosFinais,
      };

      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();

      if (blocosFinais.length > 0) {
        mostrarAviso(
          `${blocosFinais.length} ${blocosFinais.length === 1 ? 'texto refeito' : 'textos refeitos'} com letra bem nítida no cabeçalho!`,
        );
      } else {
        mostrarAviso(
          apenasVermelho
            ? 'Melhoramos a nitidez da imagem do cabeçalho. Não encontramos letras vermelhas isoladas — tente "Refazer todas as letras (IA)" se precisar.'
            : 'Melhoramos a nitidez da imagem do cabeçalho.',
        );
      }

      return {
        modeloAtualizado: atualizado,
        totalBlocos: blocosFinais.length,
        resumo: resp.resumo,
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível refazer as letras do cabeçalho agora.';
      setErroNitidez(msg);
      return null;
    } finally {
      setCorrigindoNitidez(false);
    }
  };

  const handleAtualizarBlocoTextoCabecalho = async (
    blocoId: string,
    patch: Partial<BlocoTextoCabecalhoCorrigido>,
  ) => {
    if (!modelo) return;
    const blocosNovos = (modelo.cabecalhoTextosCorrigidos ?? []).map((b) =>
      b.id === blocoId ? { ...b, ...patch } : b,
    );
    const baseUrl =
      modelo.cabecalhoCorrigidoPngBase64 ||
      modelo.cabecalhoOriginalRecorteUrl ||
      modelo.cabecalhoRecorteUrl;

    // Atualiza texto/checkbox imediatamente para digitação fluida
    const parcial: ModeloPdf = {
      ...modelo,
      cabecalhoTextosCorrigidos: blocosNovos,
    };
    setModelo(parcial);

    try {
      const previewUrl = await comporPreviewCabecalhoComTextos(baseUrl, blocosNovos);
      const atualizado: ModeloPdf = {
        ...parcial,
        cabecalhoRecorteUrl: previewUrl,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
    } catch {
      // Mantém edição em memória se a prévia demorar
    }
  };

  const handleMelhorarCapa = async (
    acao: 'automatico' | 'forte' | 'desfazer',
    modeloBase?: ModeloPdf,
  ): Promise<ModeloPdf | null> => {
    const alvo = modeloBase ?? modelo;
    if (!alvo) return null;

    setErroNitidez(null);
    setCorrigindoNitidez(true);
    try {
      if (acao === 'desfazer') {
        const orig = alvo.capaOriginalImagemUrl || alvo.capaImagemUrl;
        const atualizado: ModeloPdf = {
          ...alvo,
          capaImagemUrl: orig,
          capaCorrigidaPngBase64: undefined,
          capaNitidezAtiva: false,
          capaMarcaDaguaRemovida: false,
        };
        setModelo(atualizado);
        await atualizarRecorteModeloSalvo(atualizado);
        await recarregarSalvos();
        mostrarAviso('Capa restaurada para a imagem original.');
        return atualizado;
      }

      const rest = await restaurarCapaPdfComoPng(alvo.bytes, acao, 1550, {
        removerMarcaDagua:
          Boolean(alvo.capaMarcaDaguaRemovida) ||
          formato.removerMarcaDaguaAutomatico !== false,
        intensidadeMarcaDagua: 'automatico',
      });
      const imgPreview = await carregarImagemDeUrl(rest.pngDataUrl);
      const prevW = 960;
      const prevH = Math.max(
        1,
        Math.round(
          ((imgPreview.naturalHeight || imgPreview.height) /
            Math.max(1, imgPreview.naturalWidth || imgPreview.width)) *
            prevW,
        ),
      );
      const pCanvas = document.createElement('canvas');
      pCanvas.width = prevW;
      pCanvas.height = prevH;
      const pCtx = pCanvas.getContext('2d');
      if (pCtx) {
        pCtx.imageSmoothingEnabled = true;
        pCtx.imageSmoothingQuality = 'high';
        pCtx.drawImage(imgPreview, 0, 0, prevW, prevH);
      }
      const capaPreviewUrl = pCtx ? pCanvas.toDataURL('image/png') : rest.pngDataUrl;

      const atualizado: ModeloPdf = {
        ...alvo,
        capaOriginalImagemUrl: alvo.capaOriginalImagemUrl || alvo.capaImagemUrl,
        capaImagemUrl: capaPreviewUrl,
        capaCorrigidaPngBase64: rest.pngDataUrl,
        capaNitidezAtiva: true,
        capaMarcaDaguaRemovida: Boolean(
          rest.removeuMarcaDagua || alvo.capaMarcaDaguaRemovida,
        ),
        capaNotaOriginal: rest.analiseAntes.notaNitidez,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();
      mostrarAviso(
        rest.removeuMarcaDagua
          ? "Marca d'água removida e nitidez da capa melhorada."
          : 'Nitidez da capa melhorada.',
      );
      return atualizado;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível melhorar a nitidez da capa agora.';
      setErroNitidez(msg);
      return null;
    } finally {
      setCorrigindoNitidez(false);
    }
  };

  const handleRemoverMarcaDaguaModelo = async (
    alvoParte: 'cabecalho' | 'capa',
    intensidade: 'automatico' | 'forte' = 'forte',
    modeloBase?: ModeloPdf,
  ): Promise<ModeloPdf | null> => {
    const alvo = modeloBase ?? modelo;
    if (!alvo) return null;

    setErroNitidez(null);
    setCorrigindoNitidez(true);
    try {
      if (alvoParte === 'cabecalho') {
        const recorteAlta = await recortarCabecalhoAltaResolucaoDoPdf(
          alvo.bytes,
          alvo.paginaCabecalho,
          alvo.areaCabecalho,
          1900,
        );
        const limpo = removerMarcaDaguaCanvas(recorteAlta.canvas, { intensidade });
        let finalCanvas = limpo.canvas;
        if (alvo.cabecalhoNitidezAtiva) {
          finalCanvas = restaurarNitidezCanvas(limpo.canvas, {
            intensidade: alvo.cabecalhoModoCorrecao === 'forte' ? 'forte' : 'automatico',
            larguraMinima: 1850,
            larguraMaxima: 2450,
            focarTextoVermelho: Boolean(alvo.cabecalhoTemVermelhoBorrado),
          });
        }
        const basePngUrl = finalCanvas.toDataURL('image/png');
        const blocosAtuais = alvo.cabecalhoTextosCorrigidos ?? [];
        const previewUrl =
          blocosAtuais.some((b) => b.ativo && b.texto.trim())
            ? await comporPreviewCabecalhoComTextos(basePngUrl, blocosAtuais)
            : basePngUrl;

        const atualizado: ModeloPdf = {
          ...alvo,
          cabecalhoOriginalRecorteUrl:
            alvo.cabecalhoOriginalRecorteUrl || recorteAlta.originalPngUrl,
          cabecalhoRecorteUrl: limpo.alterou ? previewUrl : alvo.cabecalhoRecorteUrl,
          cabecalhoCorrigidoPngBase64: limpo.alterou
            ? basePngUrl
            : alvo.cabecalhoCorrigidoPngBase64,
          cabecalhoMarcaDaguaRemovida: limpo.alterou || alvo.cabecalhoMarcaDaguaRemovida,
        };
        setModelo(atualizado);
        await atualizarRecorteModeloSalvo(atualizado);
        await recarregarSalvos();
        if (!modeloBase) {
          mostrarAviso(
            limpo.alterou
              ? "Marca d'água removida do cabeçalho."
              : "Nenhuma marca d'água encontrada no cabeçalho.",
          );
        }
        return atualizado;
      }

      const rest = await restaurarCapaPdfComoPng(alvo.bytes, 'automatico', 1550, {
        removerMarcaDagua: true,
        intensidadeMarcaDagua: intensidade,
      });
      if (!rest.removeuMarcaDagua) {
        if (!modeloBase) {
          mostrarAviso("Nenhuma marca d'água encontrada na capa.");
        }
        return alvo;
      }

      const imgPreview = await carregarImagemDeUrl(rest.pngDataUrl);
      const prevW = 960;
      const prevH = Math.max(
        1,
        Math.round(
          ((imgPreview.naturalHeight || imgPreview.height) /
            Math.max(1, imgPreview.naturalWidth || imgPreview.width)) *
            prevW,
        ),
      );
      const pCanvas = document.createElement('canvas');
      pCanvas.width = prevW;
      pCanvas.height = prevH;
      const pCtx = pCanvas.getContext('2d');
      if (pCtx) {
        pCtx.imageSmoothingEnabled = true;
        pCtx.imageSmoothingQuality = 'high';
        pCtx.drawImage(imgPreview, 0, 0, prevW, prevH);
      }
      const capaPreviewUrl = pCtx ? pCanvas.toDataURL('image/png') : rest.pngDataUrl;

      const atualizado: ModeloPdf = {
        ...alvo,
        capaOriginalImagemUrl: alvo.capaOriginalImagemUrl || alvo.capaImagemUrl,
        capaImagemUrl: capaPreviewUrl,
        capaCorrigidaPngBase64: rest.pngDataUrl,
        capaMarcaDaguaRemovida: true,
      };
      setModelo(atualizado);
      await atualizarRecorteModeloSalvo(atualizado);
      await recarregarSalvos();
      if (!modeloBase) {
        mostrarAviso("Marca d'água removida da capa.");
      }
      return atualizado;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Não foi possível remover a marca d'água agora.";
      setErroNitidez(msg);
      return null;
    } finally {
      setCorrigindoNitidez(false);
    }
  };

  const handleCorrigirPaginasBorradas = async (opcoes?: {
    pageIds?: string[];
    intensidade?: 'automatico' | 'forte';
    forcarTodas?: boolean;
  }): Promise<number> => {
    const intensidade = opcoes?.intensidade ?? 'automatico';
    const alvoSet =
      opcoes?.pageIds && opcoes.pageIds.length > 0 ? new Set(opcoes.pageIds) : null;

    const listaAlvos: Array<{ catId: string; pageId: string; numeroPagina: number; bytes: Uint8Array; forcar: boolean }> = [];
    for (const cat of catalogos) {
      for (const pag of cat.paginas) {
        if (alvoSet) {
          if (!alvoSet.has(pag.id)) continue;
          listaAlvos.push({
            catId: cat.id,
            pageId: pag.id,
            numeroPagina: pag.numeroPagina,
            bytes: cat.bytes,
            forcar: true,
          });
        } else {
          const selecionada =
            idsSelecionados.length === 0 || idsSelecionados.includes(pag.id);
          if (!selecionada) continue;
          const precisa =
            Boolean(opcoes?.forcarTodas) ||
            Boolean(pag.estaBorrada || pag.temVermelhoBorrado);
          if (!precisa) continue;
          if (pag.nitidezCorrigida && intensidade !== 'forte' && !opcoes?.forcarTodas) {
            continue;
          }
          listaAlvos.push({
            catId: cat.id,
            pageId: pag.id,
            numeroPagina: pag.numeroPagina,
            bytes: cat.bytes,
            forcar: Boolean(opcoes?.forcarTodas || pag.temVermelhoBorrado),
          });
        }
      }
    }

    if (listaAlvos.length === 0) return 0;

    setCorrigindoPaginas(true);
    let corrigidas = 0;
    const atualizacoes = new Map<string, string>();
    try {
      for (const item of listaAlvos) {
        try {
          const rest = await restaurarPaginaPdfComoPng(item.bytes, item.numeroPagina, {
            intensidade,
            larguraAlvo: 1550,
            forcar: item.forcar,
            removerMarcaDagua: formato.removerMarcaDaguaAutomatico !== false,
          });
          if (rest.aplicouCorrecao && rest.pngBytes) {
            paginasCorrigidasPngRef.current[item.pageId] = rest.pngBytes;
            if (rest.miniaturaUrl) {
              atualizacoes.set(item.pageId, rest.miniaturaUrl);
            }
            corrigidas++;
          }
        } catch {
          // Segue para a próxima página sem travar o lote
        }
      }

      if (corrigidas > 0) {
        setCatalogos((prev) =>
          prev.map((cat) => ({
            ...cat,
            paginas: cat.paginas.map((p) => {
              const novaMini = atualizacoes.get(p.id);
              if (!novaMini && !paginasCorrigidasPngRef.current[p.id]) return p;
              return {
                ...p,
                miniaturaUrl: novaMini ?? p.miniaturaUrl,
                nitidezCorrigida: true,
              };
            }),
          })),
        );
      }
      return corrigidas;
    } finally {
      setCorrigindoPaginas(false);
    }
  };

  const handleRemoverMarcasDaguaPaginas = async (opcoes?: {
    pageIds?: string[];
    intensidade?: 'automatico' | 'forte';
    forcarTodas?: boolean;
  }): Promise<number> => {
    const intensidade = opcoes?.intensidade ?? 'automatico';
    const alvoSet =
      opcoes?.pageIds && opcoes.pageIds.length > 0 ? new Set(opcoes.pageIds) : null;

    const listaAlvos: Array<{
      catId: string;
      pageId: string;
      numeroPagina: number;
      bytes: Uint8Array;
    }> = [];
    for (const cat of catalogos) {
      if (cat.ehExemplo) continue;
      for (const pag of cat.paginas) {
        if (alvoSet) {
          if (!alvoSet.has(pag.id)) continue;
        } else {
          const selecionada =
            idsSelecionados.length === 0 || idsSelecionados.includes(pag.id);
          if (!selecionada) continue;
          if (!opcoes?.forcarTodas && intensidade !== 'forte' && pag.marcaDaguaRemovida) {
            continue;
          }
        }
        listaAlvos.push({
          catId: cat.id,
          pageId: pag.id,
          numeroPagina: pag.numeroPagina,
          bytes: cat.bytes,
        });
      }
    }

    if (listaAlvos.length === 0) return 0;

    setCorrigindoPaginas(true);
    let limpas = 0;
    const miniaturasNovas = new Map<string, string>();
    const idsLimpos = new Set<string>();
    const mascarasCache = new Map<
      string,
      { data: Uint8Array; width: number; height: number } | null
    >();

    try {
      for (const item of listaAlvos) {
        try {
          if (!mascarasCache.has(item.catId)) {
            mascarasCache.set(
              item.catId,
              await calcularMascaraMarcaDaguaCatalogo(item.bytes),
            );
          }
          const mascaraRepetida = mascarasCache.get(item.catId) ?? null;
          const rest = await restaurarPaginaPdfComoPng(item.bytes, item.numeroPagina, {
            larguraAlvo: 1550,
            aplicarNitidez: formato.correcaoAutomaticaBorrao !== false,
            removerMarcaDagua: true,
            intensidadeMarcaDagua: intensidade,
            forcarMarcaDagua:
              Boolean(opcoes?.forcarTodas) || Boolean(alvoSet) || intensidade === 'forte',
            mascaraRepetida,
          });
          if (rest.removeuMarcaDagua && rest.pngBytes) {
            paginasCorrigidasPngRef.current[item.pageId] = rest.pngBytes;
            idsLimpos.add(item.pageId);
            if (rest.miniaturaUrl) {
              miniaturasNovas.set(item.pageId, rest.miniaturaUrl);
            }
            limpas++;
          }
        } catch {
          // Segue para a próxima página sem travar o lote
        }
      }

      if (idsLimpos.size > 0) {
        setCatalogos((prev) =>
          prev.map((cat) => ({
            ...cat,
            paginas: cat.paginas.map((p) => {
              if (!idsLimpos.has(p.id)) return p;
              return {
                ...p,
                miniaturaUrl: miniaturasNovas.get(p.id) ?? p.miniaturaUrl,
                marcaDaguaRemovida: true,
              };
            }),
          })),
        );
      }
      return limpas;
    } finally {
      setCorrigindoPaginas(false);
    }
  };

  const handleCorrigirTodasImagensAgora = async () => {
    const partes: string[] = [];
    if (modelo) {
      const resLetras = await handleRefazerLetrasCabecalhoIa(true, modelo);
      if (resLetras && resLetras.totalBlocos > 0) {
        partes.push(
          `${resLetras.totalBlocos} ${resLetras.totalBlocos === 1 ? 'texto do cabeçalho' : 'textos do cabeçalho'}`,
        );
      } else if (resLetras) {
        partes.push('cabeçalho');
      }
    }
    const qtdPags = await handleCorrigirPaginasBorradas({
      forcarTodas: false,
      intensidade: 'automatico',
    });
    if (qtdPags > 0) {
      partes.push(`${qtdPags} ${qtdPags === 1 ? 'página' : 'páginas'}`);
    } else if (idsSelecionados.length > 0 && partes.length === 0) {
      const forcadas = await handleCorrigirPaginasBorradas({
        forcarTodas: true,
        intensidade: 'automatico',
      });
      if (forcadas > 0) {
        partes.push(`${forcadas} ${forcadas === 1 ? 'página' : 'páginas'}`);
      }
    }

    if (partes.length > 0) {
      mostrarAviso(`Nitidez corrigida em: ${partes.join(' e ')}.`);
    } else {
      mostrarAviso('Todas as imagens já estão com boa nitidez.');
    }
  };

  // --- PASSO 1.1: ATUALIZAR MODELO QUANDO PRECISAR ---
  const temProjetoAberto = catalogos.length > 0 || paginasReservadas.length > 0 || Boolean(resultado);
  const projetosAtualizaveisCount = useMemo(
    () => salvos.filter((s) => s.podeAtualizarModelo).length,
    [salvos],
  );

  const handleConfirmarTrocaModelo = async (
    candidato: ModeloPdf,
    escopo: EscopoAtualizacaoModelo,
  ) => {
    setAplicandoTrocaModelo(true);
    setProgressoTrocaModelo('Salvando novo modelo no histórico...');

    try {
      // Se já veio do histórico sem alteração de recorte, apenas define como padrão; senão salva nova versão
      let modeloFinal: ModeloPdf;
      if (candidato.id) {
        await definirModeloPadraoId(candidato.id);
        modeloFinal = candidato;
      } else {
        modeloFinal = await salvarNovoModeloHistorico(candidato, true);
      }

      const anterior = modelo;
      const alturaAnteriorPct = anterior
        ? calcularAlturaCabecalhoPct(anterior, formato)
        : null;
      const alturaNovaPct = calcularAlturaCabecalhoPct(modeloFinal, formato);
      const alturaMudou =
        alturaAnteriorPct !== null && Math.abs(alturaNovaPct - alturaAnteriorPct) >= 0.8;

      if (escopo === 'somente-novos') {
        // Só altera o padrão para projetos novos. Se o usuário ainda não começou um projeto (sem catálogos/resultado), já mostra o novo modelo no Passo 1.
        if (!temProjetoAberto) {
          if (anterior?.id && anterior.id !== modeloFinal.id) {
            setHistoricoModelosAberto((prev) => [
              ...prev,
              {
                modeloId: anterior.id!,
                nomeArquivo: anterior.nomeArquivo,
                versao: anterior.versao ?? 1,
                aplicadoEm: new Date().toISOString(),
                alturaCabecalhoPct: alturaAnteriorPct ?? 12,
              },
            ]);
          }
          setModelo(modeloFinal);
          mostrarAviso('Novo modelo salvo como padrão para projetos novos.');
        } else {
          mostrarAviso(
            'Novo modelo salvo para projetos novos. Este projeto e os salvos continuam com o modelo anterior.',
          );
        }
        await recarregarSalvos();
        setModalAtualizarAberto(false);
        return;
      }

      // Escopo: 'todos-existentes'
      // 1) Atualiza TODOS os projetos salvos no IndexedDB, mantendo páginas, ordem, linhas e páginas reservadas
      const { atualizados, recalculados } = await atualizarTodosProjetosSalvosComModelo(
        modeloFinal,
        (atual, total, nomeProj) => {
          setProgressoTrocaModelo(
            `Atualizando projeto ${atual} de ${total}: "${nomeProj}"...`,
          );
        },
      );

      // 2) Atualiza o projeto aberto em memória (mantendo 100% das páginas, linhas e páginas reservadas!)
      if (anterior?.id && anterior.id !== modeloFinal.id) {
        setHistoricoModelosAberto((prev) => [
          ...prev,
          {
            modeloId: anterior.id!,
            nomeArquivo: anterior.nomeArquivo,
            versao: anterior.versao ?? 1,
            aplicadoEm: new Date().toISOString(),
            alturaCabecalhoPct: alturaAnteriorPct ?? 12,
          },
        ]);
      }
      setModelo(modeloFinal);

      // 3) Se o usuário já está vendo um resultado gerado (Passo 5), recarrega a versão atualizada com novas prévias
      if (resultado) {
        setProgressoTrocaModelo('Atualizando a prévia do catálogo aberto...');
        const salvoAtualizado = await obterCatalogoSalvoPorId(resultado.idSalvo);
        if (salvoAtualizado) {
          const previews = await renderizarPreviewsPdfGerado(
            salvoAtualizado.bytes,
            4,
            salvoAtualizado.paginasSumario,
          );
          setResultado({
            idSalvo: salvoAtualizado.id,
            nome: salvoAtualizado.nome,
            criadoEm: salvoAtualizado.criadoEm,
            atualizadoEm: salvoAtualizado.atualizadoEm,
            bytes: salvoAtualizado.bytes,
            totalPaginas: salvoAtualizado.totalPaginas,
            paginasPerfis: salvoAtualizado.paginasPerfis,
            paginasReservadasCount: salvoAtualizado.paginasReservadasCount,
            paginasSumario: salvoAtualizado.paginasSumario,
            tamanhoLegivel: salvoAtualizado.tamanhoLegivel,
            recalculouConteudo: alturaMudou || recalculados > 0,
            modeloNome: modeloFinal.nomeArquivo,
            modeloVersao: modeloFinal.versao,
            previewsIniciais: previews,
          });
          if (salvoAtualizado.snapshot) {
            setHistoricoModelosAberto(salvoAtualizado.snapshot.historicoModelos);
          }
        }
      }

      await recarregarSalvos();
      setModalAtualizarAberto(false);

      const detalheAltura =
        alturaMudou || recalculados > 0
          ? ' Área de conteúdo recalculada automaticamente.'
          : '';
      if (atualizados > 0) {
        mostrarAviso(
          `Modelo atualizado em ${atualizados} ${atualizados === 1 ? 'projeto salvo' : 'projetos salvos'}!${detalheAltura}`,
        );
      } else {
        mostrarAviso(`Novo modelo aplicado no projeto atual!${detalheAltura}`);
      }
    } catch (err) {
      mostrarAviso(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a troca do modelo.',
      );
    } finally {
      setAplicandoTrocaModelo(false);
      setProgressoTrocaModelo('');
    }
  };

  // Voltar o projeto aberto (em memória ou já salvo) para o modelo anterior
  const handleVoltarModeloAnteriorAberto = async () => {
    if (historicoModelosAberto.length === 0) return;

    // Se o projeto aberto está salvo e tem resultado no Passo 5, reverte via serviço (recriando PDF também)
    if (projetoAbertoId && resultado && resultado.idSalvo === projetoAbertoId) {
      await handleVoltarModeloAnteriorProjeto(projetoAbertoId);
      return;
    }

    setVoltandoModeloAtual(true);
    try {
      const ultimo = historicoModelosAberto[historicoModelosAberto.length - 1];
      const restaurado = await obterModeloSalvoPorId(ultimo.modeloId);
      if (!restaurado) {
        mostrarAviso('O modelo anterior não foi encontrado no histórico.');
        return;
      }
      setModelo(restaurado);
      setHistoricoModelosAberto((prev) => prev.slice(0, -1));
      if (projetoAbertoId) {
        try {
          await voltarProjetoParaModeloAnterior(projetoAbertoId);
          await recarregarSalvos();
        } catch {
          // Projeto ainda não salvo com esse histórico — já revertido em memória
        }
      }
      mostrarAviso(
        `Voltamos para "${restaurado.nomeArquivo}" (v${restaurado.versao ?? 1}).`,
      );
    } finally {
      setVoltandoModeloAtual(false);
    }
  };

  // Voltar um projeto salvo específico para o modelo anterior
  const handleVoltarModeloAnteriorProjeto = async (projetoId: string) => {
    setProcessandoProjetoId(projetoId);
    try {
      const { resumo, bytes, modeloRestaurado, recalculouConteudo } =
        await voltarProjetoParaModeloAnterior(projetoId);

      // Se esse projeto for o que está aberto agora na tela, atualiza prévia e modelo ativo também
      if (resultado?.idSalvo === projetoId || projetoAbertoId === projetoId) {
        setModelo(modeloRestaurado);
        setHistoricoModelosAberto(resumo.historicoModelos);
        if (resultado?.idSalvo === projetoId) {
          const previews = await renderizarPreviewsPdfGerado(
            bytes,
            4,
            resumo.paginasSumario,
          );
          setResultado({
            idSalvo: resumo.id,
            nome: resumo.nome,
            criadoEm: resumo.criadoEm,
            atualizadoEm: resumo.atualizadoEm,
            bytes,
            totalPaginas: resumo.totalPaginas,
            paginasPerfis: resumo.paginasPerfis,
            paginasReservadasCount: resumo.paginasReservadasCount,
            paginasSumario: resumo.paginasSumario,
            tamanhoLegivel: resumo.tamanhoLegivel,
            recalculouConteudo,
            modeloNome: modeloRestaurado.nomeArquivo,
            modeloVersao: modeloRestaurado.versao,
            previewsIniciais: previews,
          });
        }
      }

      await recarregarSalvos();
      mostrarAviso(
        `"${resumo.nome}" voltou para o modelo ${modeloRestaurado.nomeArquivo} (v${modeloRestaurado.versao ?? 1}).`,
      );
    } catch (err) {
      mostrarAviso(
        err instanceof Error
          ? err.message
          : 'Não foi possível restaurar o modelo anterior.',
      );
    } finally {
      setProcessandoProjetoId(null);
    }
  };

  // Reabrir um projeto salvo dentro do assistente (sempre funciona — com fallback para PDFs sem snapshot)
  const handleAbrirProjetoSalvo = async (
    projetoId: string,
    destinoEtapa: EtapaAssistente = 'gerar',
  ) => {
    setProcessandoProjetoId(projetoId);
    try {
      const completo = await obterCatalogoSalvoPorId(projetoId);
      if (!completo) {
        mostrarAviso('Não encontramos esse catálogo salvo.');
        return;
      }

      const bytesPdf =
        completo.bytes instanceof Uint8Array
          ? new Uint8Array(completo.bytes)
          : new Uint8Array(completo.bytes as unknown as ArrayBuffer);

      let previews: Array<{ titulo: string; imagemUrl: string }> = [];
      try {
        previews = await renderizarPreviewsPdfGerado(
          bytesPdf,
          4,
          completo.paginasSumario ?? 1,
        );
      } catch {
        previews = [];
      }

      if (!completo.snapshot) {
        // Fallback: importa o próprio PDF salvo como catálogo editável
        const catImportado = await carregarCatalogoPdf(
          bytesPdf,
          `${completo.nome}.pdf`,
          false,
        );
        const todasIds = catImportado.paginas.map((p) => p.id);
        const modAtual = modelo ?? (await obterModeloPadraoSalvo());
        if (modAtual) setModelo(modAtual);

        setProjetoAbertoId(completo.id);
        setHistoricoModelosAberto(completo.historicoModelos ?? []);
        setCatalogos([catImportado]);
        setPaginasReservadas([]);
        setIdsSelecionados(todasIds);
        setIdentificacoes({});
        setEdicoesPorPagina({});
        paginasCorrigidasPngRef.current = {};
        setTituloCatalogo(completo.nome);
        setAnaliseOrdem(null);
        setResultado({
          idSalvo: completo.id,
          nome: completo.nome,
          criadoEm: completo.criadoEm,
          atualizadoEm: completo.atualizadoEm,
          bytes: bytesPdf,
          totalPaginas: completo.totalPaginas,
          paginasPerfis: completo.paginasPerfis,
          paginasReservadasCount: completo.paginasReservadasCount,
          paginasSumario: completo.paginasSumario,
          tamanhoLegivel: completo.tamanhoLegivel,
          modeloNome: modAtual?.nomeArquivo,
          modeloVersao: modAtual?.versao,
          previewsIniciais: previews,
        });

        setHistoricoAberto(false);
        irParaEtapa(destinoEtapa);
        mostrarAviso(
          destinoEtapa === 'catalogos'
            ? `Catálogo "${completo.nome}" aberto! Adicione as novas páginas ou linhas abaixo.`
            : `Catálogo "${completo.nome}" aberto para edição.`,
        );
        return;
      }

      const snap = completo.snapshot;
      const modProjeto =
        (snap.modeloAtualId ? await obterModeloSalvoPorId(snap.modeloAtualId) : null) ??
        (await obterModeloPadraoSalvo()) ??
        modelo;

      const catsCarregados: CatalogoImportado[] = [];
      for (const fonte of snap.catalogosFontes ?? []) {
        const raw = fonte.pdfBuffer as unknown;
        const fonteBytes =
          raw instanceof Uint8Array
            ? new Uint8Array(raw)
            : raw instanceof ArrayBuffer
              ? new Uint8Array(raw.slice(0))
              : new Uint8Array();
        if (fonteBytes.byteLength === 0) continue;
        const lido = await carregarCatalogoPdf(
          fonteBytes,
          fonte.nomeArquivo,
          Boolean(fonte.ehExemplo),
        );
        // Preserva o identificador original do catálogo para bater com páginas selecionadas e edições
        catsCarregados.push({
          ...lido,
          id: fonte.id,
          nomeExibicao: fonte.nomeExibicao,
          paginas: lido.paginas.map((p) => ({
            ...p,
            id: `${fonte.id}::${p.numeroPagina}`,
            catalogoId: fonte.id,
          })),
        });
      }

      const formatoRestaurado: ConfigFormatoLinha = {
        ...snap.formato,
        padrao:
          snap.formato?.padrao?.trim() === PADRAO_LEGADO_LONGO
            ? '{perfil}'
            : snap.formato?.padrao || '{perfil}',
        seloCodigo: resolverSeloCodigo(snap.formato?.seloCodigo),
        corCodigoFundo: snap.formato?.corCodigoFundo || '#1D4ED8',
        corCodigoTexto: snap.formato?.corCodigoTexto || '#FFFFFF',
        corPesoFundo: snap.formato?.corPesoFundo || '#0F2544',
        corPesoTexto: snap.formato?.corPesoTexto || '#FFFFFF',
        rodape: resolverRodape(snap.formato?.rodape),
        correcaoAutomaticaBorrao: snap.formato?.correcaoAutomaticaBorrao !== false,
        removerMarcaDaguaAutomatico: snap.formato?.removerMarcaDaguaAutomatico !== false,
      };

      setProjetoAbertoId(completo.id);
      if (modProjeto) setModelo(modProjeto);
      setHistoricoModelosAberto(snap.historicoModelos ?? []);
      setFormato(formatoRestaurado);
      setCatalogos(catsCarregados);
      setPaginasReservadas(snap.paginasReservadas ?? []);
      setIdsSelecionados(snap.idsSelecionados ?? []);
      setIdentificacoes(snap.identificacoes ?? {});
      setEdicoesPorPagina(snap.edicoesPorPagina ?? {});
      paginasCorrigidasPngRef.current = {};
      setTituloCatalogo(completo.nome);
      setAnaliseOrdem(null);
      setResultado({
        idSalvo: completo.id,
        nome: completo.nome,
        criadoEm: completo.criadoEm,
        atualizadoEm: completo.atualizadoEm,
        bytes: bytesPdf,
        totalPaginas: completo.totalPaginas,
        paginasPerfis: completo.paginasPerfis,
        paginasReservadasCount: completo.paginasReservadasCount,
        paginasSumario: completo.paginasSumario,
        tamanhoLegivel: completo.tamanhoLegivel,
        modeloNome: modProjeto?.nomeArquivo,
        modeloVersao: modProjeto?.versao,
        previewsIniciais: previews,
      });

      setHistoricoAberto(false);
      irParaEtapa(destinoEtapa);
      mostrarAviso(
        destinoEtapa === 'catalogos'
          ? `Projeto "${completo.nome}" aberto! Adicione as novas páginas ou linhas abaixo e gere novamente.`
          : `Projeto "${completo.nome}" aberto para edição.`,
      );
    } catch {
      mostrarAviso('Não foi possível abrir este projeto agora.');
    } finally {
      setProcessandoProjetoId(null);
    }
  };

  // --- PASSO 2: IMPORTAR CATÁLOGOS ---
  const anexarBytesEmCatalogoExistente = async (
    catalogoId: string,
    bytesExtras: Uint8Array,
    incluirNaSelecao = true,
  ): Promise<string[]> => {
    const alvo = catalogos.find((c) => c.id === catalogoId);
    if (!alvo) return [];
    const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
    const { bytes: combinados, paginaInicialAnexada, totalPaginas } = await anexarPdfsBytes(
      alvo.bytes,
      [bytesExtras],
    );
    const novasPaginas = await carregarPaginasIntervaloDoCatalogo(
      combinados,
      catalogoId,
      paginaInicialAnexada,
      totalPaginas,
      { removerMarcaDagua: removerMdAuto },
    );
    setCatalogos((prev) =>
      prev.map((c) =>
        c.id === catalogoId
          ? {
              ...c,
              bytes: combinados,
              totalPaginas: c.paginas.length + novasPaginas.length,
              paginas: [...c.paginas, ...novasPaginas],
            }
          : c,
      ),
    );
    const novosIds = novasPaginas.map((p) => p.id);
    if (incluirNaSelecao && novosIds.length > 0) {
      setIdsSelecionados((prev) => [...prev, ...novosIds]);
    }
    return novosIds;
  };

  const handleAdicionarCatalogos = async (arquivos: File[]) => {
    if (arquivos.length === 0) return;

    setErroCatalogos(null);
    setCarregandoCatalogos(true);
    const erros: string[] = [];
    try {
      const novos: CatalogoImportado[] = [];
      let totalImagensAutoCorrigidas = 0;
      let totalComMarcaDaguaLimpa = 0;
      const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
      const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
      for (let i = 0; i < arquivos.length; i++) {
        const arq = arquivos[i];
        setProgressoImportacao(`Abrindo "${arq.name}"...`);
        try {
          const { bytes, nomeArquivo, corrigiuNitidez, removeuMarcaDagua } =
            await arquivoParaPdfBytes(arq, 'pagina-a4', {
              corrigirAutomatico: corrigirAuto,
              removerMarcaDagua: removerMdAuto,
            });
          // Detecta PDF grande (> 25 páginas, ex: 400 págs.) e pergunta quais páginas importar
          const ehPdf =
            arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name || nomeArquivo);
          if (ehPdf) {
            const totalPags = await contarPaginasPdf(bytes);
            if (totalPags > LIMITE_PAGINAS_PDF_GRANDE) {
              if (novos.length > 0) {
                setCatalogos((prev) => [...prev, ...novos]);
              }
              setPdfGrandePendente({
                bytes,
                nomeArquivo,
                totalPaginas: totalPags,
                filaRestante: arquivos.slice(i + 1),
              });
              return;
            }
          }

          if (corrigiuNitidez) totalImagensAutoCorrigidas++;
          const cat = await carregarCatalogoPdf(
            bytes,
            nomeArquivo,
            false,
            (atual, total) => {
              setProgressoImportacao(
                `Lendo "${arq.name}" (${atual} de ${total} ${total === 1 ? 'página' : 'páginas'})...`,
              );
            },
            { removerMarcaDagua: removerMdAuto },
          );
          if (corrigiuNitidez && cat.paginas.length === 1) {
            cat.paginas[0].nitidezCorrigida = true;
          }
          if (removeuMarcaDagua && cat.paginas.length === 1) {
            cat.paginas[0].temMarcaDagua = true;
            cat.paginas[0].marcaDaguaRemovida = true;
          }
          if (
            removeuMarcaDagua ||
            cat.paginas.some((p) => p.marcaDaguaRemovida || (p.temMarcaDagua && removerMdAuto))
          ) {
            totalComMarcaDaguaLimpa++;
          }
          novos.push(cat);
        } catch (err) {
          erros.push(
            err instanceof Error
              ? err.message
              : `Não foi possível abrir "${arq.name}".`,
          );
        }
      }

      if (novos.length > 0) {
        setCatalogos((prev) => [...prev, ...novos]);
        const extras: string[] = [];
        if (totalComMarcaDaguaLimpa > 0) extras.push("marca d'água limpa automaticamente");
        if (totalImagensAutoCorrigidas > 0) extras.push('nitidez melhorada automaticamente');
        const sufixo = extras.length > 0 ? ` (${extras.join(' · ')}).` : '.';
        mostrarAviso(
          novos.length === 1
            ? `Catálogo "${novos[0].nomeExibicao}" adicionado${sufixo}`
            : `${novos.length} catálogos adicionados${sufixo}`,
        );
      }
      if (erros.length > 0) {
        setErroCatalogos(erros.join(' '));
      }
    } finally {
      setCarregandoCatalogos(false);
      setProgressoImportacao('');
    }
  };

  const handleAdicionarArquivosAoCatalogo = async (
    catalogoId: string,
    arquivos: File[],
  ) => {
    if (arquivos.length === 0) return;
    const alvo = catalogos.find((c) => c.id === catalogoId);
    if (!alvo) return;

    setErroCatalogos(null);
    setCarregandoCatalogos(true);
    const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
    const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
    let totalAdicionadas = 0;
    const erros: string[] = [];

    try {
      let bytesBase = alvo.bytes;
      const paginasNovasAcumuladas: typeof alvo.paginas = [];

      for (let i = 0; i < arquivos.length; i++) {
        const arq = arquivos[i];
        setProgressoImportacao(`Adicionando "${arq.name}" em "${alvo.nomeExibicao}"...`);
        try {
          const { bytes, nomeArquivo } = await arquivoParaPdfBytes(arq, 'pagina-a4', {
            corrigirAutomatico: corrigirAuto,
            removerMarcaDagua: removerMdAuto,
          });
          const ehPdf =
            arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name || nomeArquivo);
          if (ehPdf) {
            const totalPags = await contarPaginasPdf(bytes);
            if (totalPags > LIMITE_PAGINAS_PDF_GRANDE) {
              if (paginasNovasAcumuladas.length > 0) {
                const novasRef = [...paginasNovasAcumuladas];
                const bytesRef = bytesBase;
                setCatalogos((prev) =>
                  prev.map((c) =>
                    c.id === catalogoId
                      ? {
                          ...c,
                          bytes: bytesRef,
                          totalPaginas: c.paginas.length + novasRef.length,
                          paginas: [...c.paginas, ...novasRef],
                        }
                      : c,
                  ),
                );
                setIdsSelecionados((prev) => [...prev, ...novasRef.map((p) => p.id)]);
              }
              setPdfGrandePendente({
                bytes,
                nomeArquivo,
                totalPaginas: totalPags,
                destinoCatId: catalogoId,
                filaRestante: arquivos.slice(i + 1),
              });
              return;
            }
          }

          const anexado = await anexarPdfsBytes(bytesBase, [bytes]);
          bytesBase = anexado.bytes;
          const lidas = await carregarPaginasIntervaloDoCatalogo(
            bytesBase,
            catalogoId,
            anexado.paginaInicialAnexada,
            anexado.totalPaginas,
            { removerMarcaDagua: removerMdAuto },
          );
          paginasNovasAcumuladas.push(...lidas);
          totalAdicionadas += lidas.length;
        } catch (err) {
          erros.push(
            err instanceof Error
              ? err.message
              : `Não foi possível adicionar "${arq.name}".`,
          );
        }
      }

      if (paginasNovasAcumuladas.length > 0) {
        const novasRef = paginasNovasAcumuladas;
        const bytesRef = bytesBase;
        setCatalogos((prev) =>
          prev.map((c) =>
            c.id === catalogoId
              ? {
                  ...c,
                  bytes: bytesRef,
                  totalPaginas: c.paginas.length + novasRef.length,
                  paginas: [...c.paginas, ...novasRef],
                }
              : c,
          ),
        );
        setIdsSelecionados((prev) => [...prev, ...novasRef.map((p) => p.id)]);
        mostrarAviso(
          totalAdicionadas === 1
            ? `1 página adicionada em "${alvo.nomeExibicao}".`
            : `${totalAdicionadas} páginas adicionadas em "${alvo.nomeExibicao}".`,
        );
      }
      if (erros.length > 0) {
        setErroCatalogos(erros.join(' '));
      }
    } finally {
      setCarregandoCatalogos(false);
      setProgressoImportacao('');
    }
  };

  const handleConfirmarPdfGrande = async (numerosPaginas: number[] | 'todas') => {
    const pendente = pdfGrandePendente;
    if (!pendente) return;
    setCarregandoCatalogos(true);
    setErroCatalogos(null);
    const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
    try {
      setProgressoImportacao(
        numerosPaginas === 'todas'
          ? `Carregando todas as ${pendente.totalPaginas} páginas de "${pendente.nomeArquivo}"...`
          : `Extraindo ${numerosPaginas.length} ${numerosPaginas.length === 1 ? 'página' : 'páginas'} de "${pendente.nomeArquivo}"...`,
      );
      const bytesEscolhidos =
        numerosPaginas === 'todas'
          ? pendente.bytes
          : await extrairPaginasPdf(pendente.bytes, numerosPaginas);

      if (pendente.destinoCatId) {
        const novosIds = await anexarBytesEmCatalogoExistente(
          pendente.destinoCatId,
          bytesEscolhidos,
          true,
        );
        mostrarAviso(
          novosIds.length === 1
            ? '1 página adicionada ao catálogo.'
            : `${novosIds.length} páginas adicionadas ao catálogo.`,
        );
      } else {
        const sufixoNome =
          numerosPaginas === 'todas'
            ? pendente.nomeArquivo
            : pendente.nomeArquivo.replace(/\.pdf$/i, '') +
              ` (${numerosPaginas.length} págs).pdf`;
        const cat = await carregarCatalogoPdf(
          bytesEscolhidos,
          sufixoNome,
          false,
          (atual, total) => {
            setProgressoImportacao(
              `Lendo "${pendente.nomeArquivo}" (${atual} de ${total} ${total === 1 ? 'página' : 'páginas'})...`,
            );
          },
          { removerMarcaDagua: removerMdAuto },
        );
        setCatalogos((prev) => [...prev, cat]);
        setIdsSelecionados((prev) => [...prev, ...cat.paginas.map((p) => p.id)]);
        mostrarAviso(
          `Catálogo "${cat.nomeExibicao}" importado com ${cat.paginas.length} ${cat.paginas.length === 1 ? 'página' : 'páginas'}.`,
        );
      }

      const restantes = pendente.filaRestante;
      const destRestante = pendente.destinoCatId;
      setPdfGrandePendente(null);

      if (restantes.length > 0) {
        setCarregandoCatalogos(false);
        setProgressoImportacao('');
        if (destRestante) {
          await handleAdicionarArquivosAoCatalogo(destRestante, restantes);
        } else {
          await handleAdicionarCatalogos(restantes);
        }
      }
    } catch (err) {
      setErroCatalogos(
        err instanceof Error
          ? err.message
          : 'Não foi possível extrair as páginas escolhidas desse PDF.',
      );
    } finally {
      setCarregandoCatalogos(false);
      setProgressoImportacao('');
    }
  };

  const handleSalvarPrintComoPagina = async (params: {
    dataUrl: string;
    destinoCatId: string | 'novo';
    tipologia: string;
    incluirNaSelecao: boolean;
  }) => {
    setSalvandoPrint(true);
    try {
      const corrigirAuto = formato.correcaoAutomaticaBorrao !== false;
      const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
      const bytesPrint = await imagemDataUrlParaPdfBytes(params.dataUrl, {
        corrigirAutomatico: corrigirAuto,
        removerMarcaDagua: removerMdAuto,
      });

      let novoPageId = '';
      if (params.destinoCatId !== 'novo' && catalogos.some((c) => c.id === params.destinoCatId)) {
        const ids = await anexarBytesEmCatalogoExistente(
          params.destinoCatId,
          bytesPrint,
          params.incluirNaSelecao,
        );
        novoPageId = ids[0] ?? '';
      } else {
        const printsExistente = catalogos.find(
          (c) => c.nomeExibicao.trim().toLowerCase() === 'prints de páginas',
        );
        if (printsExistente) {
          const ids = await anexarBytesEmCatalogoExistente(
            printsExistente.id,
            bytesPrint,
            params.incluirNaSelecao,
          );
          novoPageId = ids[0] ?? '';
        } else {
          const cat = await carregarCatalogoPdf(
            bytesPrint,
            'Prints de páginas.pdf',
            false,
            undefined,
            { removerMarcaDagua: removerMdAuto },
          );
          cat.nomeExibicao = 'Prints de páginas';
          setCatalogos((prev) => [...prev, cat]);
          novoPageId = cat.paginas[0]?.id ?? '';
          if (params.incluirNaSelecao && novoPageId) {
            setIdsSelecionados((prev) => [...prev, novoPageId]);
          }
        }
      }

      const tip = params.tipologia.trim();
      if (novoPageId && tip) {
        setIdentificacoes((prev) => ({
          ...prev,
          [novoPageId]: {
            status: 'manual',
            perfil: tip,
            linha: prev[novoPageId]?.linha ?? '',
            linhaManualCompleta: '',
            usarLinhaManual: false,
          },
        }));
      }

      setCapturaPrintAberto(false);
      setCapturaPrintImagemInicial(null);
      setCapturaPrintDestinoCatId(null);
      mostrarAviso(
        tip
          ? `Print "${tip}" adicionado como página do catálogo.`
          : 'Print adicionado como página do catálogo.',
      );
    } catch (err) {
      mostrarAviso(
        err instanceof Error ? err.message : 'Não foi possível salvar o print.',
      );
    } finally {
      setSalvandoPrint(false);
    }
  };

  const handleExcluirPaginaCatalogo = (catalogoId: string, pageId: string) => {
    const proximosCatalogos = catalogos
      .map((c) => {
        if (c.id !== catalogoId) return c;
        const restantes = c.paginas.filter((p) => p.id !== pageId);
        return {
          ...c,
          paginas: restantes,
          totalPaginas: restantes.length,
        };
      })
      .filter((c) => c.paginas.length > 0);

    const proximosIds = idsSelecionados.filter((id) => id !== pageId);
    const proximasIdent = { ...identificacoes };
    delete proximasIdent[pageId];
    const proximasEdicoes = { ...edicoesPorPagina };
    delete proximasEdicoes[pageId];
    delete paginasCorrigidasPngRef.current[pageId];

    setCatalogos(proximosCatalogos);
    setIdsSelecionados(proximosIds);
    setIdentificacoes(proximasIdent);
    setEdicoesPorPagina(proximasEdicoes);
    setAnaliseOrdem(null);

    void salvarRascunhoSessao({
      formato,
      tituloCatalogo,
      catalogos: proximosCatalogos,
      idsSelecionados: proximosIds,
      paginasReservadas,
      identificacoes: proximasIdent,
      edicoesPorPagina: proximasEdicoes,
    });

    mostrarAviso('Página excluída do catálogo.');
  };

  const handleExcluirPaginaGeral = (pageId: string, catalogoId?: string) => {
    if (pageId.startsWith('res::')) {
      const proxRes = paginasReservadas.filter((r) => r.id !== pageId);
      const proxIds = idsSelecionados.filter((id) => id !== pageId);
      setPaginasReservadas(proxRes);
      setIdsSelecionados(proxIds);
      void salvarRascunhoSessao({
        formato,
        tituloCatalogo,
        catalogos,
        idsSelecionados: proxIds,
        paginasReservadas: proxRes,
        identificacoes,
        edicoesPorPagina,
      });
      mostrarAviso('Página reservada excluída.');
      return;
    }
    const catId =
      catalogoId ??
      catalogos.find((c) => c.paginas.some((p) => p.id === pageId))?.id;
    if (catId) {
      handleExcluirPaginaCatalogo(catId, pageId);
    } else {
      setIdsSelecionados((prev) => prev.filter((id) => id !== pageId));
    }
  };

  const handleAdicionarExemplos = async () => {
    setErroCatalogos(null);
    setCarregandoCatalogos(true);
    setProgressoImportacao('Criando catálogos de exemplo...');
    try {
      const arquivos = await gerarCatalogosExemploPdfs();
      const novos: CatalogoImportado[] = [];
      for (const arq of arquivos) {
        const cat = await carregarCatalogoPdf(arq.bytes, arq.nomeArquivo, true);
        novos.push(cat);
      }
      setCatalogos((prev) => [...prev, ...novos]);
      const novosIds = novos.flatMap((c) => c.paginas.map((p) => p.id));
      setIdsSelecionados((prev) => [...prev, ...novosIds]);
      mostrarAviso('2 catálogos de exemplo adicionados.');
    } catch {
      setErroCatalogos('Não foi possível criar os catálogos de exemplo.');
    } finally {
      setCarregandoCatalogos(false);
      setProgressoImportacao('');
    }
  };

  const handleRenomearCatalogo = (catalogoId: string, novoNome: string) => {
    setCatalogos((prev) =>
      prev.map((c) => (c.id === catalogoId ? { ...c, nomeExibicao: novoNome } : c)),
    );
  };

  const handleRemoverCatalogo = (catalogoId: string) => {
    const alvo = catalogos.find((c) => c.id === catalogoId);
    const proximosCatalogos = catalogos.filter((c) => c.id !== catalogoId);
    const proximosIds = idsSelecionados.filter((id) => !id.startsWith(`${catalogoId}::`));
    const proximasIdent: Record<string, DadosIdentificacaoPagina> = {};
    for (const [k, v] of Object.entries(identificacoes)) {
      if (!k.startsWith(`${catalogoId}::`)) proximasIdent[k] = v;
    }
    const proximasEdicoes: Record<string, EdicaoPagina> = {};
    for (const [k, v] of Object.entries(edicoesPorPagina)) {
      if (!k.startsWith(`${catalogoId}::`)) proximasEdicoes[k] = v;
    }
    for (const chave of Object.keys(paginasCorrigidasPngRef.current)) {
      if (chave.startsWith(`${catalogoId}::`)) {
        delete paginasCorrigidasPngRef.current[chave];
      }
    }
    setCatalogos(proximosCatalogos);
    setIdsSelecionados(proximosIds);
    setIdentificacoes(proximasIdent);
    setEdicoesPorPagina(proximasEdicoes);
    setAnaliseOrdem(null);

    void salvarRascunhoSessao({
      formato,
      tituloCatalogo,
      catalogos: proximosCatalogos,
      idsSelecionados: proximosIds,
      paginasReservadas,
      identificacoes: proximasIdent,
      edicoesPorPagina: proximasEdicoes,
    });

    mostrarAviso(
      alvo ? `Catálogo "${alvo.nomeExibicao}" excluído.` : 'Catálogo excluído.',
    );
  };

  const handleRemoverTodosCatalogos = () => {
    const total = catalogos.length;
    const proximosIds = idsSelecionados.filter((id) => id.startsWith('res::'));
    const proximasIdent: Record<string, DadosIdentificacaoPagina> = {};
    for (const [k, v] of Object.entries(identificacoes)) {
      if (k.startsWith('res::')) proximasIdent[k] = v;
    }
    setCatalogos([]);
    setIdsSelecionados(proximosIds);
    setIdentificacoes(proximasIdent);
    setEdicoesPorPagina({});
    paginasCorrigidasPngRef.current = {};
    setAnaliseOrdem(null);

    void salvarRascunhoSessao({
      formato,
      tituloCatalogo,
      catalogos: [],
      idsSelecionados: proximosIds,
      paginasReservadas,
      identificacoes: proximasIdent,
      edicoesPorPagina: {},
    });

    if (total > 0) {
      mostrarAviso(
        total === 1
          ? 'Catálogo excluído.'
          : `Todos os ${total} catálogos foram excluídos.`,
      );
    }
  };

  // --- EDIÇÕES POR PÁGINA (CÓDIGO/PESO VIA IA, 3D, PRÉ-VISUALIZAÇÃO) ---
  const handleAbrirPreview = (pageId?: string | null, abrirEmEdicao = false) => {
    setPreviewPaginaInicialId(pageId ?? null);
    setPreviewModoEditar(abrirEmEdicao);
    setPreviewAberto(true);
  };

  const handleAbrirPrint = (destinoCatId?: string) => {
    setCapturaPrintImagemInicial(null);
    setCapturaPrintDestinoCatId(destinoCatId ?? null);
    setCapturaPrintAberto(true);
  };

  const handleAtualizarEdicaoPagina = useCallback((pageId: string, nova: EdicaoPagina) => {
    setEdicoesPorPagina((prev) => ({ ...prev, [pageId]: nova }));
  }, []);

  const localizarPaginaEBytes = (pageId: string) => {
    for (const cat of catalogos) {
      const pag = cat.paginas.find((p) => p.id === pageId);
      if (pag) return { cat, pag };
    }
    return null;
  };

  const handleDetectarEColorirElementosPagina = async (
    pageId: string,
    alvo: 'codigo' | 'peso' | 'ambos',
    cores?: {
      corCodFundo?: string;
      corCodTexto?: string;
      corPesoFundo?: string;
      corPesoTexto?: string;
      soCorTexto?: boolean;
    },
  ): Promise<number> => {
    const info = localizarPaginaEBytes(pageId);
    if (!info) return 0;

    const corCodFundo = cores?.corCodFundo || formato.corCodigoFundo || '#1D4ED8';
    const corCodTexto = cores?.corCodTexto || formato.corCodigoTexto || '#FFFFFF';
    const corPesoFundo = cores?.corPesoFundo || formato.corPesoFundo || '#0F2544';
    const corPesoTexto = cores?.corPesoTexto || formato.corPesoTexto || '#FFFFFF';
    const soCorTexto = Boolean(cores?.soCorTexto);

    setOcupadoElementosIa(true);
    try {
      const imgBase64 = await renderizarPaginaParaLeituraIa(
        info.cat.bytes,
        info.pag.numeroPagina,
      );
      const encontrados = await detectarElementosPaginaIa(imgBase64, alvo);
      if (encontrados.length === 0) {
        mostrarAviso(
          'Não localizamos códigos ou pesos automaticamente nessa página. Você pode arrastar um retângulo por cima para colorir manualmente.',
        );
        return 0;
      }

      const novasCaixas: CaixaEdicaoPagina[] = encontrados.map((el, idx) => {
        const ehPeso = el.tipo === 'peso';
        return {
          id: `ia_${el.tipo}_${Date.now()}_${idx}`,
          tipo: 'recolorir',
          x: Math.max(0, Math.min(0.98, el.x)),
          y: Math.max(0, Math.min(0.98, el.y)),
          largura: Math.max(0.02, Math.min(1 - el.x, el.largura)),
          altura: Math.max(0.014, Math.min(1 - el.y, el.altura)),
          texto: el.texto || undefined,
          corFundo: ehPeso ? corPesoFundo : corCodFundo,
          corTexto: ehPeso ? corPesoTexto : corCodTexto,
          soCorTexto,
          negrito: true,
          alinhamento: 'center',
        };
      });

      setEdicoesPorPagina((prev) => {
        const atual = prev[pageId] ?? edicaoPaginaVazia();
        return {
          ...prev,
          [pageId]: {
            ...atual,
            caixas: [...atual.caixas, ...novasCaixas],
          },
        };
      });

      mostrarAviso(
        novasCaixas.length === 1
          ? '1 código/peso destacado nesta página.'
          : `${novasCaixas.length} códigos e pesos destacados nesta página.`,
      );
      return novasCaixas.length;
    } catch (err) {
      mostrarAviso(
        err instanceof Error
          ? err.message
          : 'Não foi possível localizar códigos e pesos nesta página agora.',
      );
      return 0;
    } finally {
      setOcupadoElementosIa(false);
    }
  };

  const handleColorirCodigosEPesosTodas = async () => {
    const idsReais = idsSelecionados.filter((id) => !id.startsWith('res::'));
    if (idsReais.length === 0) return;
    setOcupadoElementosIa(true);
    let total = 0;
    try {
      for (const pid of idsReais) {
        const qtd = await handleDetectarEColorirElementosPagina(pid, 'ambos');
        total += qtd;
      }
      mostrarAviso(
        total > 0
          ? `${total} códigos e pesos coloridos em ${idsReais.length} ${idsReais.length === 1 ? 'página' : 'páginas'}. Abra "Visualizar catálogo" para conferir.`
          : 'Nenhum código ou peso encontrado automaticamente. Você pode selecionar e colorir manualmente na visualização.',
      );
    } finally {
      setOcupadoElementosIa(false);
    }
  };

  const handleGerar3dPagina = async (
    pageId: string,
    area?: AreaNormalizada | null,
    acabamento: AcabamentoPerfil3d = 'aluminio',
  ): Promise<boolean> => {
    const info = localizarPaginaEBytes(pageId);
    if (!info) return false;
    try {
      const canvasPag = await renderizarPaginaEmCanvas(
        info.cat.bytes,
        info.pag.numeroPagina,
        1200,
      );
      const res3d = gerarMiniaturaPerfil3d(canvasPag, {
        area: area ?? undefined,
        acabamento,
      });
      if (!res3d) {
        mostrarAviso(
          'Não conseguimos identificar o desenho do perfil automaticamente. Selecione o perfil com o mouse e clique em "Gerar 3D".',
        );
        return false;
      }
      const novaImg: ImagemSobrePagina = {
        id: `p3d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tipo: 'perfil3d',
        x: res3d.xSugerido,
        y: res3d.ySugerido,
        largura: res3d.larguraSugerida,
        altura: res3d.alturaSugerida,
        dataUrl: res3d.dataUrl,
        rotulo: 'Vista 3D',
        acabamento,
      };
      setEdicoesPorPagina((prev) => {
        const atual = prev[pageId] ?? edicaoPaginaVazia();
        return {
          ...prev,
          [pageId]: {
            ...atual,
            imagens: [...atual.imagens, novaImg],
          },
        };
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleGerar3dTodas = async (acabamento: AcabamentoPerfil3d = 'aluminio') => {
    const idsReais = idsSelecionados.filter((id) => !id.startsWith('res::'));
    if (idsReais.length === 0) return;
    setOcupadoElementosIa(true);
    let criadas = 0;
    try {
      for (const pid of idsReais) {
        const ok = await handleGerar3dPagina(pid, null, acabamento);
        if (ok) criadas++;
      }
      mostrarAviso(
        criadas > 0
          ? `Miniatura 3D adicionada em ${criadas} ${criadas === 1 ? 'página' : 'páginas'}. Abra "Visualizar catálogo" para ajustar a posição.`
          : 'Não foi possível gerar a vista 3D automaticamente. Abra uma página em edição e selecione o perfil.',
      );
    } finally {
      setOcupadoElementosIa(false);
    }
  };

  const handleUnificarCatalogos = async (params: {
    idsOrdenados: string[];
    titulo: string;
    removerCapasRepetidas: boolean;
    usarCapaModeloAtual: boolean;
  }) => {
    if (params.idsOrdenados.length < 2) {
      mostrarAviso('Escolha pelo menos 2 catálogos para unificar.');
      return;
    }
    setUnificando(true);
    setUnificarProgresso('Abrindo catálogos salvos...');
    try {
      const lista: Array<{
        id: string;
        nome: string;
        bytes: Uint8Array;
        paginasSumario?: number;
      }> = [];
      for (const id of params.idsOrdenados) {
        const item = await obterCatalogoSalvoPorId(id);
        if (!item) continue;
        const b =
          item.bytes instanceof Uint8Array
            ? item.bytes
            : new Uint8Array(item.bytes as unknown as ArrayBuffer);
        lista.push({
          id: item.id,
          nome: item.nome,
          bytes: b,
          paginasSumario: item.paginasSumario,
        });
      }
      if (lista.length < 2) {
        mostrarAviso('Não foi possível abrir 2 catálogos salvos.');
        return;
      }

      const nomeFinal = params.titulo.trim() || 'Catálogo Geral Unificado';
      const unificado = await unificarCatalogosPdf({
        catalogos: lista,
        modeloCapa: params.usarCapaModeloAtual ? modelo : null,
        removerCapasRepetidas: params.removerCapasRepetidas,
        titulo: nomeFinal,
        onProgresso: (msg) => setUnificarProgresso(msg),
      });

      setUnificarProgresso('Gerando prévia e salvando...');
      const previewsIniciais = await renderizarPreviewsPdfGerado(unificado.bytes, 4, 0);
      const resumoSalvo = await salvarCatalogoLocal({
        nome: nomeFinal,
        bytes: unificado.bytes,
        totalPaginas: unificado.totalPaginas,
        paginasPerfis: Math.max(0, unificado.totalPaginas - 1),
        paginasReservadasCount: 0,
        paginasSumario: 0,
        perfisResumo: lista.map((c) => c.nome),
      });

      await recarregarSalvos();
      setProjetoAbertoId(resumoSalvo.id);
      setTituloCatalogo(nomeFinal);
      setResultado({
        idSalvo: resumoSalvo.id,
        nome: nomeFinal,
        criadoEm: resumoSalvo.criadoEm,
        atualizadoEm: resumoSalvo.atualizadoEm,
        bytes: unificado.bytes,
        totalPaginas: unificado.totalPaginas,
        paginasPerfis: Math.max(0, unificado.totalPaginas - 1),
        paginasReservadasCount: 0,
        paginasSumario: 0,
        tamanhoLegivel: formatarTamanhoLegivel(unificado.bytes.byteLength),
        modeloNome: params.usarCapaModeloAtual ? modelo?.nomeArquivo : undefined,
        modeloVersao: params.usarCapaModeloAtual ? modelo?.versao : undefined,
        previewsIniciais,
      });

      setUnificarAberto(false);
      irParaEtapa('baixar');
      mostrarAviso(
        `${lista.length} catálogos unificados em "${nomeFinal}" (${unificado.totalPaginas} páginas)!`,
      );
    } catch (err) {
      mostrarAviso(
        err instanceof Error
          ? err.message
          : 'Não foi possível unificar os catálogos agora.',
      );
    } finally {
      setUnificando(false);
      setUnificarProgresso('');
    }
  };

  // --- PASSO 3: SELECIONAR PÁGINAS + PÁGINAS RESERVADAS ---
  const sanitizarOrdemSelecionada = useCallback(
    (
      ids: string[],
      catsLista: CatalogoImportado[] = catalogos,
      resLista: PaginaReservada[] = paginasReservadas,
    ): string[] => {
      const resSet = new Set(resLista.map((r) => r.id));
      const pagSet = new Set<string>();
      for (const c of catsLista) {
        for (const p of c.paginas) pagSet.add(p.id);
      }
      const vistos = new Set<string>();
      const limpa: string[] = [];
      for (const id of ids) {
        if (!id || vistos.has(id)) continue;
        if (resSet.has(id) || pagSet.has(id)) {
          vistos.add(id);
          limpa.push(id);
        }
      }
      return limpa;
    },
    [catalogos, paginasReservadas],
  );

  const persistirOrdemImediata = useCallback(
    (
      novaOrdem: string[],
      catsLista: CatalogoImportado[] = catalogos,
      resLista: PaginaReservada[] = paginasReservadas,
      identMapa: Record<string, DadosIdentificacaoPagina> = identificacoes,
    ) => {
      if (!rascunhoHidratadoRef.current) return;
      void salvarRascunhoSessao({
        formato,
        tituloCatalogo,
        catalogos: catsLista,
        idsSelecionados: novaOrdem,
        paginasReservadas: resLista,
        identificacoes: identMapa,
        edicoesPorPagina,
      });
    },
    [catalogos, edicoesPorPagina, formato, identificacoes, paginasReservadas, tituloCatalogo],
  );

  const handleReordenarSelecionadas = useCallback(
    (novaOrdem: string[], aviso?: string) => {
      const limpa = sanitizarOrdemSelecionada(novaOrdem);
      setIdsSelecionados(limpa);
      setAnaliseOrdem((prev) =>
        prev ? { ...prev, foraDeOrdem: false, motivoOrdem: '' } : null,
      );
      persistirOrdemImediata(limpa);
      if (aviso) mostrarAviso(aviso);
    },
    [mostrarAviso, persistirOrdemImediata, sanitizarOrdemSelecionada],
  );

  const handleAlternarPagina = (pageId: string) => {
    setIdsSelecionados((prev) => {
      const base = sanitizarOrdemSelecionada(prev);
      const next = base.includes(pageId)
        ? base.filter((id) => id !== pageId)
        : sanitizarOrdemSelecionada([...base, pageId]);
      persistirOrdemImediata(next);
      return next;
    });
    setAnaliseOrdem(null);
  };

  const handleMarcarPaginas = (pageIds: string[]) => {
    if (pageIds.length === 0) return;
    setIdsSelecionados((prev) => {
      const base = sanitizarOrdemSelecionada(prev);
      const set = new Set(base);
      const novas = pageIds.filter((id) => !set.has(id));
      if (novas.length === 0) return base;
      const next = sanitizarOrdemSelecionada([...base, ...novas]);
      persistirOrdemImediata(next);
      return next;
    });
    setAnaliseOrdem(null);
  };

  const handleAdicionarPaginaReservada = (titulo: string, observacao: string) => {
    const id = `res::${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nova: PaginaReservada = {
      id,
      titulo,
      catalogoRotulo: 'Página reservada',
      observacao,
    };
    const novasRes = [...paginasReservadas, nova];
    const novaOrdem = [...sanitizarOrdemSelecionada(idsSelecionados), id];
    const novasIdent: Record<string, DadosIdentificacaoPagina> = {
      ...identificacoes,
      [id]: {
        status: 'manual',
        perfil: titulo,
        linhaManualCompleta: '',
        usarLinhaManual: false,
      },
    };
    setPaginasReservadas(novasRes);
    setIdsSelecionados(novaOrdem);
    setIdentificacoes(novasIdent);
    persistirOrdemImediata(novaOrdem, catalogos, novasRes, novasIdent);
    mostrarAviso(`Página reservada "${titulo}" adicionada.`);
  };

  const handleRemoverPaginaReservada = (id: string) => {
    const novasRes = paginasReservadas.filter((r) => r.id !== id);
    const novaOrdem = idsSelecionados.filter((item) => item !== id);
    setPaginasReservadas(novasRes);
    setIdsSelecionados(novaOrdem);
    setAnaliseOrdem(null);
    persistirOrdemImediata(novaOrdem, catalogos, novasRes);
  };

  const handleSelecionarTodas = () => {
    // Mantém a ordem já escolhida pelo usuário e apenas acrescenta as páginas ainda não marcadas
    const atuais = sanitizarOrdemSelecionada(idsSelecionados);
    const jaMarcadas = new Set(atuais);
    const restantes = catalogos
      .flatMap((c) => c.paginas.map((p) => p.id))
      .filter((id) => !jaMarcadas.has(id));
    const next = [...atuais, ...restantes];
    setIdsSelecionados(next);
    setAnaliseOrdem(null);
    persistirOrdemImediata(next);
  };

  const handleSelecionarCatalogo = (catalogoId: string) => {
    const cat = catalogos.find((c) => c.id === catalogoId);
    if (!cat) return;
    const idsCat = cat.paginas.map((p) => p.id);
    const idsCatSet = new Set(idsCat);
    const atuais = sanitizarOrdemSelecionada(idsSelecionados);
    const todasMarcadas = idsCat.every((id) => atuais.includes(id));
    const next = todasMarcadas
      ? atuais.filter((id) => !idsCatSet.has(id))
      : [...atuais, ...idsCat.filter((id) => !atuais.includes(id))];
    setIdsSelecionados(next);
    setAnaliseOrdem(null);
    persistirOrdemImediata(next);
  };

  const handleLimparSelecao = () => {
    setIdsSelecionados([]);
    setAnaliseOrdem(null);
    persistirOrdemImediata([]);
  };

  // --- PASSO 4: IDENTIFICAÇÃO AUTOMÁTICA ---
  const rodarAnaliseOrdem = useCallback(
    async (
      ordemIds: string[],
      identAtual: Record<string, DadosIdentificacaoPagina>,
      catsAtuais: CatalogoImportado[],
    ) => {
      const lista = ordemIds
        .filter((id) => !id.startsWith('res::'))
        .map((id) => {
          const [catId, numStr] = id.split('::');
          const cat = catsAtuais.find((c) => c.id === catId);
          return {
            id,
            catalogoNome: cat?.nomeExibicao ?? 'Catálogo',
            paginaOriginal: Number(numStr) || 1,
            perfil: identAtual[id]?.perfil?.trim() ?? '',
          };
        });

      const dupLocais = detectarDuplicadosLocais(lista);

      if (lista.filter((x) => x.perfil).length < 2) {
        setAnaliseOrdem(
          dupLocais.length > 0
            ? {
                duplicados: dupLocais,
                foraDeOrdem: false,
                motivoOrdem: '',
                ordemSugeridaIds: ordemIds,
              }
            : null,
        );
        return;
      }

      setAnalisandoOrdem(true);
      try {
        const res = await analisarOrdemEDuplicadosIa(lista);
        const chavesIa = new Set(res.duplicados.map((d) => [...d.pageIds].sort().join('|')));
        const duplicadosMesclados = [...res.duplicados];
        for (const loc of dupLocais) {
          const k = [...loc.pageIds].sort().join('|');
          if (!chavesIa.has(k)) {
            duplicadosMesclados.push(loc);
          }
        }
        // Mantém as páginas reservadas preservadas no final da ordem sugerida caso existam
        const reservadasNoProjeto = ordemIds.filter((id) => id.startsWith('res::'));
        const ordemCompleta = [
          ...res.ordemSugeridaIds,
          ...reservadasNoProjeto.filter((id) => !res.ordemSugeridaIds.includes(id)),
        ];
        setAnaliseOrdem({
          ...res,
          duplicados: duplicadosMesclados,
          ordemSugeridaIds: ordemCompleta,
        });
      } catch {
        setAnaliseOrdem(
          dupLocais.length > 0
            ? {
                duplicados: dupLocais,
                foraDeOrdem: false,
                motivoOrdem: '',
                ordemSugeridaIds: ordemIds,
              }
            : null,
        );
      } finally {
        setAnalisandoOrdem(false);
      }
    },
    [],
  );

  const executarIdentificacao = useCallback(
    async (apenasPendentes: boolean) => {
      const token = ++execucaoIaRef.current;
      const mapaCats = new Map(catalogos.map((c) => [c.id, c]));

      const fila = idsSelecionados.filter((id) => {
        if (id.startsWith('res::')) return false;
        if (!apenasPendentes) return true;
        const st = identificacoes[id]?.status;
        return !st || st === 'pendente';
      });

      if (fila.length === 0) {
        await rodarAnaliseOrdem(idsSelecionados, identificacoes, catalogos);
        return;
      }

      setErroGeralIa(null);
      setLendoIa(true);
      setProgressoIa({ atual: 0, total: fila.length });

      const acumulado: Record<string, DadosIdentificacaoPagina> = { ...identificacoes };
      let primeiroErroFatal: string | null = null;

      for (let i = 0; i < fila.length; i++) {
        if (execucaoIaRef.current !== token) return;
        const pageId = fila[i];
        const [catId, numStr] = pageId.split('::');
        const cat = mapaCats.get(catId);
        const pagNum = Number(numStr) || 1;
        const pagObj = cat?.paginas.find((p) => p.numeroPagina === pagNum);

        setProgressoIa({ atual: i + 1, total: fila.length });
        setIdentificacoes((prev) => ({
          ...prev,
          [pageId]: {
            ...(prev[pageId] ?? {
              perfil: '',
              linhaManualCompleta: '',
              usarLinhaManual: false,
            }),
            status: 'lendo',
          },
        }));

        if (!cat || !pagObj) continue;

        try {
          const img = await renderizarPaginaParaLeituraIa(cat.bytes, pagNum, 780);
          const resp = await identificarPerfilPaginaIa({
            textoPagina: pagObj.textoExtraido,
            imagemBase64: img,
            catalogoNome: cat.nomeExibicao,
            paginaNumero: pagNum,
          });

          if (execucaoIaRef.current !== token) return;

          const linhaDetectada =
            limparNomeLinha(resp.linha) || inferirLinhaDoCatalogo(cat.nomeExibicao);
          const novoDado: DadosIdentificacaoPagina = {
            status: resp.encontrado ? 'identificado' : 'nao-encontrado',
            perfil: resp.encontrado ? resp.perfil : '',
            linha: linhaDetectada,
            linhaManualCompleta: '',
            usarLinhaManual: false,
            confianca: resp.confianca,
            descricaoCurta: resp.descricaoCurta,
          };
          acumulado[pageId] = novoDado;
          setIdentificacoes((prev) => ({ ...prev, [pageId]: novoDado }));
        } catch (err) {
          if (execucaoIaRef.current !== token) return;
          const msg =
            err instanceof Error
              ? err.message
              : 'Erro na leitura automática desta página.';
          if (!primeiroErroFatal) primeiroErroFatal = msg;

          const dadoErro: DadosIdentificacaoPagina = {
            status: 'erro',
            perfil: acumulado[pageId]?.perfil ?? '',
            linha:
              acumulado[pageId]?.linha ?? inferirLinhaDoCatalogo(cat.nomeExibicao),
            linhaManualCompleta: acumulado[pageId]?.linhaManualCompleta ?? '',
            usarLinhaManual: false,
            mensagemErro: msg,
          };
          acumulado[pageId] = dadoErro;
          setIdentificacoes((prev) => ({ ...prev, [pageId]: dadoErro }));

          if (msg.toLowerCase().includes('chave') || msg.toLowerCase().includes('secrets')) {
            for (let rest = i + 1; rest < fila.length; rest++) {
              const restId = fila[rest];
              acumulado[restId] = {
                status: 'nao-encontrado',
                perfil: acumulado[restId]?.perfil ?? '',
                linhaManualCompleta: '',
                usarLinhaManual: false,
              };
            }
            setIdentificacoes({ ...acumulado });
            break;
          }
        }
      }

      if (execucaoIaRef.current !== token) return;
      setLendoIa(false);
      if (primeiroErroFatal) {
        setErroGeralIa(primeiroErroFatal);
      }

      await rodarAnaliseOrdem(idsSelecionados, acumulado, catalogos);
    },
    [catalogos, identificacoes, idsSelecionados, rodarAnaliseOrdem],
  );

  const handleReanalisarPagina = async (pageId: string) => {
    if (pageId.startsWith('res::')) return;
    const [catId, numStr] = pageId.split('::');
    const cat = catalogos.find((c) => c.id === catId);
    const pagNum = Number(numStr) || 1;
    const pagObj = cat?.paginas.find((p) => p.numeroPagina === pagNum);
    if (!cat || !pagObj) return;

    setIdentificacoes((prev) => ({
      ...prev,
      [pageId]: {
        ...(prev[pageId] ?? {
          perfil: '',
          linhaManualCompleta: '',
          usarLinhaManual: false,
        }),
        status: 'lendo',
      },
    }));

    try {
      const img = await renderizarPaginaParaLeituraIa(cat.bytes, pagNum, 860);
      const resp = await identificarPerfilPaginaIa({
        textoPagina: pagObj.textoExtraido,
        imagemBase64: img,
        catalogoNome: cat.nomeExibicao,
        paginaNumero: pagNum,
      });
      const linhaDetectada =
        limparNomeLinha(resp.linha) || inferirLinhaDoCatalogo(cat.nomeExibicao);
      const novoDado: DadosIdentificacaoPagina = {
        status: resp.encontrado ? 'identificado' : 'nao-encontrado',
        perfil: resp.encontrado ? resp.perfil : '',
        linha: linhaDetectada,
        linhaManualCompleta: '',
        usarLinhaManual: false,
        confianca: resp.confianca,
        descricaoCurta: resp.descricaoCurta,
      };
      setIdentificacoes((prev) => {
        const next = { ...prev, [pageId]: novoDado };
        rodarAnaliseOrdem(idsSelecionados, next, catalogos);
        return next;
      });
      setErroGeralIa(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível ler esta página.';
      setErroGeralIa(msg);
      setIdentificacoes((prev) => ({
        ...prev,
        [pageId]: {
          ...(prev[pageId] ?? {
            perfil: '',
            linhaManualCompleta: '',
            usarLinhaManual: false,
          }),
          status: 'erro',
          mensagemErro: msg,
        },
      }));
    }
  };

  const handleAvancarParaPasso4 = () => {
    irParaEtapa('gerar');
    setTimeout(() => {
      executarIdentificacao(true);
    }, 60);
  };

  const handleAtualizarIdentificacao = (
    pageId: string,
    patch: Partial<DadosIdentificacaoPagina>,
  ) => {
    // Se editar o título de uma página reservada, mantém sincronizado também no objeto da reservada
    if (pageId.startsWith('res::') && typeof patch.perfil === 'string') {
      setPaginasReservadas((prev) =>
        prev.map((r) => (r.id === pageId ? { ...r, titulo: patch.perfil! } : r)),
      );
    }

    setIdentificacoes((prev) => {
      const atual = prev[pageId] ?? {
        status: 'pendente' as const,
        perfil: '',
        linhaManualCompleta: '',
        usarLinhaManual: false,
      };
      const next = { ...prev, [pageId]: { ...atual, ...patch } };
      const lista = idsSelecionados
        .filter((id) => !id.startsWith('res::'))
        .map((id) => {
          const [catId] = id.split('::');
          const cat = catalogos.find((c) => c.id === catId);
          return {
            id,
            catalogoNome: cat?.nomeExibicao ?? 'Catálogo',
            perfil: next[id]?.perfil ?? '',
          };
        });
      const dupLocais = detectarDuplicadosLocais(lista);
      setAnaliseOrdem((prevAnalise) =>
        prevAnalise
          ? { ...prevAnalise, duplicados: dupLocais }
          : dupLocais.length > 0
            ? {
                duplicados: dupLocais,
                foraDeOrdem: false,
                motivoOrdem: '',
                ordemSugeridaIds: idsSelecionados,
              }
            : null,
      );
      return next;
    });
  };

  const handleAplicarOrdemSugerida = (novaOrdem: string[]) => {
    const atuais = sanitizarOrdemSelecionada(idsSelecionados);
    const setAtual = new Set(atuais);
    const filtrada: string[] = [];
    const vistos = new Set<string>();
    for (const id of novaOrdem) {
      if (setAtual.has(id) && !vistos.has(id)) {
        vistos.add(id);
        filtrada.push(id);
      }
    }
    const faltantes = atuais.filter((id) => !vistos.has(id));
    handleReordenarSelecionadas(
      [...filtrada, ...faltantes],
      'Páginas organizadas na ordem sugerida.',
    );
  };

  const handleAplicarLinhaPaginas = (nomeLinha: string, pageIdsAlvo?: string[]) => {
    const limpa = limparNomeLinha(nomeLinha);
    const alvos =
      pageIdsAlvo && pageIdsAlvo.length > 0
        ? pageIdsAlvo.filter((id) => idsSelecionados.includes(id))
        : idsSelecionados;
    if (alvos.length === 0) return;

    const mapaRes = new Map(paginasReservadas.map((r) => [r.id, r]));
    setIdentificacoes((prev) => {
      const next = { ...prev };
      for (const pid of alvos) {
        const res = mapaRes.get(pid);
        const atual = next[pid] ?? {
          status: res ? ('manual' as const) : ('pendente' as const),
          perfil: res ? res.titulo : '',
          linhaManualCompleta: '',
          usarLinhaManual: false,
        };
        next[pid] = {
          ...atual,
          linha: limpa,
        };
      }
      return next;
    });

    // Garante que {linha} apareça no cabeçalho se o usuário estiver usando um formato antigo sem {linha}
    if (limpa && !/\{linha\}/i.test(formato.padrao)) {
      setFormato((prev) =>
        /\{linha\}/i.test(prev.padrao)
          ? prev
          : { ...prev, padrao: `Linha {linha} • ${prev.padrao.trim()}` },
      );
    }

    if (limpa) {
      mostrarAviso(
        alvos.length === idsSelecionados.length
          ? `Linha "${limpa}" aplicada em todas as ${alvos.length} ${alvos.length === 1 ? 'página' : 'páginas'}.`
          : `Linha "${limpa}" aplicada em ${alvos.length} ${alvos.length === 1 ? 'página' : 'páginas'}.`,
      );
    }
  };

  const handleRemoverDuplicadas = (pageIdsParaRemover: string[]) => {
    const removerSet = new Set(pageIdsParaRemover);
    const novaLista = idsSelecionados.filter((id) => !removerSet.has(id));
    setIdsSelecionados(novaLista);
    rodarAnaliseOrdem(novaLista, identificacoes, catalogos);
    mostrarAviso(
      pageIdsParaRemover.length === 1
        ? 'Cópia repetida removida.'
        : `${pageIdsParaRemover.length} cópias repetidas removidas.`,
    );
  };

  // --- GERAR PDF FINAL ---
  const handleGerarCatalogo = async (idsOverride?: string[]) => {
    const ordemBase = Array.isArray(idsOverride) ? idsOverride : idsSelecionados;
    const ordemFinal = sanitizarOrdemSelecionada(ordemBase, catalogos, paginasReservadas);
    if (!modelo || ordemFinal.length === 0) return;
    setErroGeracao(null);
    setGerandoPdf(true);
    setProgressoGeracao({ mensagem: 'Iniciando montagem...', percentual: 5 });

    try {
      // Garante que o modelo ativo esteja salvo no histórico para permitir rollback futuro
      let modeloPersistido = modelo;
      if (!modeloPersistido.id) {
        modeloPersistido = await salvarNovoModeloHistorico(modeloPersistido, true);
        setModelo(modeloPersistido);
      }

      const mapaPaginas = new Map<
        string,
        { cat: CatalogoImportado; pag: CatalogoImportado['paginas'][number] }
      >();
      for (const c of catalogos) {
        for (const p of c.paginas) {
          mapaPaginas.set(p.id, { cat: c, pag: p });
        }
      }
      const mapaRes = new Map(paginasReservadas.map((r) => [r.id, r]));

      const itens: ItemMontagemPagina[] = [];
      for (const id of ordemFinal) {
        const res = mapaRes.get(id);
        if (res) {
          const dados = identificacoes[id];
          itens.push({
            pageId: id,
            catalogoId: 'reservada',
            catalogoNome: res.catalogoRotulo || 'Página reservada',
            numeroPaginaOriginal: 0,
            perfil: dados?.perfil?.trim() || res.titulo.trim() || 'Página reservada',
            linha: dados?.linha?.trim() ?? '',
            linhaManualCompleta: dados?.linhaManualCompleta ?? '',
            usarLinhaManual: Boolean(dados?.usarLinhaManual),
            ehReservada: true,
            observacaoReservada: res.observacao,
          });
          continue;
        }
        const encontrado = mapaPaginas.get(id);
        if (!encontrado) continue;
        const { cat, pag } = encontrado;
        const dados = identificacoes[id];
        const catNome = cat.nomeExibicao.trim() || cat.nomeArquivo;
        const linhaLimpaManual =
          dados?.status === 'manual' && dados.linha !== undefined && !dados.linha.trim();
        itens.push({
          pageId: id,
          catalogoId: cat.id,
          catalogoNome: catNome,
          numeroPaginaOriginal: pag.numeroPagina,
          perfil: dados?.perfil?.trim() ?? '',
          linha: linhaLimpaManual
            ? ''
            : dados?.linha?.trim() || inferirLinhaDoCatalogo(catNome),
          linhaManualCompleta: dados?.linhaManualCompleta ?? '',
          usarLinhaManual: Boolean(dados?.usarLinhaManual),
          ehReservada: false,
        });
      }

      if (itens.length === 0) {
        setErroGeracao('Nenhuma página válida selecionada para gerar o catálogo.');
        return;
      }

      const nomeFinal = tituloCatalogo.trim() || nomePadraoCatalogo();
      const alturaAnterior =
        historicoModelosAberto.length > 0
          ? historicoModelosAberto[historicoModelosAberto.length - 1].alturaCabecalhoPct
          : undefined;

      const montado = await montarCatalogoGeralPdf({
        modelo: modeloPersistido,
        formato,
        catalogos,
        itens,
        tituloCatalogo: nomeFinal,
        alturaCabecalhoAnteriorPct: alturaAnterior,
        paginasCorrigidasPng: paginasCorrigidasPngRef.current,
        edicoesPorPagina,
        onProgresso: (mensagem, percentual) =>
          setProgressoGeracao({ mensagem, percentual }),
      });

      const previewsIniciais = await renderizarPreviewsPdfGerado(
        montado.bytes,
        4,
        montado.paginasSumario,
      );

      const snapshot: ProjetoSnapshot = {
        modeloAtualId: modeloPersistido.id!,
        modeloAtualNome: modeloPersistido.nomeArquivo,
        modeloAtualVersao: modeloPersistido.versao ?? 1,
        alturaCabecalhoPct: calcularAlturaCabecalhoPct(modeloPersistido, formato),
        historicoModelos: historicoModelosAberto,
        formato,
        idsSelecionados: ordemFinal,
        identificacoes,
        paginasReservadas,
        edicoesPorPagina,
        catalogosFontes: catalogos.map((c) => ({
          id: c.id,
          nomeArquivo: c.nomeArquivo,
          nomeExibicao: c.nomeExibicao,
          totalPaginas: c.totalPaginas,
          ehExemplo: c.ehExemplo,
          pdfBuffer: new Uint8Array(c.bytes).buffer,
        })),
      };

      let idSalvo = projetoAbertoId ?? `temp_${Date.now()}`;
      let criadoEm = new Date().toISOString();
      let atualizadoEm: string | undefined;

      try {
        const resumoSalvo = await salvarCatalogoLocal({
          idExistente: projetoAbertoId ?? undefined,
          nome: nomeFinal,
          bytes: montado.bytes,
          totalPaginas: montado.totalPaginas,
          paginasPerfis: montado.paginasPerfis,
          paginasReservadasCount: montado.paginasReservadasCount,
          paginasSumario: montado.paginasSumario,
          perfisResumo: itens.map((it) => it.perfil).filter(Boolean),
          snapshot,
        });
        idSalvo = resumoSalvo.id;
        criadoEm = resumoSalvo.criadoEm;
        atualizadoEm = resumoSalvo.atualizadoEm;
        setProjetoAbertoId(resumoSalvo.id);
        await recarregarSalvos();
      } catch {
        // Mesmo sem armazenamento local disponível, permite baixar o PDF gerado.
      }

      setResultado({
        idSalvo,
        nome: nomeFinal,
        criadoEm,
        atualizadoEm,
        bytes: montado.bytes,
        totalPaginas: montado.totalPaginas,
        paginasPerfis: montado.paginasPerfis,
        paginasReservadasCount: montado.paginasReservadasCount,
        paginasSumario: montado.paginasSumario,
        tamanhoLegivel: formatarTamanhoLegivel(montado.bytes.byteLength),
        recalculouConteudo: montado.recalculouConteudo,
        modeloNome: modeloPersistido.nomeArquivo,
        modeloVersao: modeloPersistido.versao,
        previewsIniciais,
      });

      irParaEtapa('baixar');
      const detalhesPronto: string[] = [];
      if (montado.paginasMarcaDaguaRemovida && montado.paginasMarcaDaguaRemovida > 0) {
        detalhesPronto.push(
          `marca d'água removida em ${montado.paginasMarcaDaguaRemovida} ${montado.paginasMarcaDaguaRemovida === 1 ? 'página' : 'páginas'}`,
        );
      }
      if (montado.paginasNitidezCorrigidas && montado.paginasNitidezCorrigidas > 0) {
        detalhesPronto.push(
          `nitidez melhorada em ${montado.paginasNitidezCorrigidas} ${montado.paginasNitidezCorrigidas === 1 ? 'página' : 'páginas'}`,
        );
      }
      if (detalhesPronto.length > 0) {
        mostrarAviso(`Catálogo pronto! Aplicamos automaticamente: ${detalhesPronto.join(' e ')}.`);
      }
    } catch (err) {
      setErroGeracao(
        err instanceof Error
          ? err.message
          : 'Não foi possível montar o arquivo PDF final. Tente novamente.',
      );
    } finally {
      setGerandoPdf(false);
    }
  };

  // --- PASSO 5 & HISTÓRICO ---
  const handleBaixarSalvo = async (id: string) => {
    const item = await obterCatalogoSalvoPorId(id);
    if (!item) {
      mostrarAviso('Não encontramos esse arquivo salvo.');
      return;
    }
    dispararDownloadPdf(item.bytes, item.nome);
    mostrarAviso(`Baixando "${item.nome}.pdf"...`);
  };

  const handleExcluirSalvo = async (id: string) => {
    const alvo = salvos.find((s) => s.id === id);
    // Remoção otimista imediata da interface para nunca parecer travado
    setSalvos((prev) => prev.filter((s) => s.id !== id));
    if (projetoAbertoId === id) {
      setProjetoAbertoId(null);
    }
    if (resultado?.idSalvo === id) {
      setResultado(null);
    }
    try {
      await excluirCatalogoSalvo(id);
    } catch {
      // Ainda assim recarrega a lista real do armazenamento local
    }
    await recarregarSalvos();
    mostrarAviso(
      alvo ? `Catálogo "${alvo.nome}" excluído.` : 'Catálogo excluído.',
    );
  };

  const handleRenomearAtual = async (novoNome: string) => {
    if (!resultado) return;
    setResultado((prev) => (prev ? { ...prev, nome: novoNome } : prev));
    setTituloCatalogo(novoNome);
    await renomearCatalogoSalvo(resultado.idSalvo, novoNome);
    await recarregarSalvos();
  };

  const handleNovoCatalogo = async () => {
    // Carrega o modelo padrão mais recente (respeitando "Aplicar só em projetos novos"!)
    const padrao = await obterModeloPadraoSalvo();
    if (padrao) setModelo(padrao);

    setProjetoAbertoId(null);
    setHistoricoModelosAberto([]);
    setCatalogos([]);
    setPaginasReservadas([]);
    setIdsSelecionados([]);
    setIdentificacoes({});
    setEdicoesPorPagina({});
    paginasCorrigidasPngRef.current = {};
    setAnaliseOrdem(null);
    setResultado(null);
    setTituloCatalogo(nomePadraoCatalogo());
    setErroGeralIa(null);
    setErroGeracao(null);
    setErroNitidez(null);
    paginasCorrigidasPngRef.current = {};
    await limparRascunhoSessao();
    irParaEtapa(padrao || modelo ? 'catalogos' : 'modelo');
    mostrarAviso(
      padrao || modelo
        ? `Novo projeto iniciado com o modelo "${(padrao ?? modelo)!.nomeArquivo}".`
        : 'Vamos começar um novo catálogo.',
    );
  };

  const modeloAnteriorAtual =
    historicoModelosAberto.length > 0
      ? historicoModelosAberto[historicoModelosAberto.length - 1]
      : null;

  const totalPerfisPendentes = useMemo(() => {
    const resSet = new Set(paginasReservadas.map((r) => r.id));
    return idsSelecionados.filter((id) => {
      if (resSet.has(id)) return false;
      const d = identificacoes[id];
      if (!d) return true;
      if (d.usarLinhaManual && d.linhaManualCompleta.trim()) return false;
      return !d.perfil.trim();
    }).length;
  }, [idsSelecionados, identificacoes, paginasReservadas]);

  const duplicadosAtuais = useMemo(() => {
    if (analiseOrdem && analiseOrdem.duplicados.length > 0) {
      return analiseOrdem.duplicados;
    }
    const lista = idsSelecionados
      .filter((id) => !id.startsWith('res::'))
      .map((id) => {
        const [catId] = id.split('::');
        const cat = catalogos.find((c) => c.id === catId);
        return {
          id,
          catalogoNome: cat?.nomeExibicao ?? 'Catálogo',
          perfil: identificacoes[id]?.perfil ?? '',
        };
      });
    return detectarDuplicadosLocais(lista);
  }, [analiseOrdem, idsSelecionados, catalogos, identificacoes]);

  const totalPaginasBorradas = useMemo(() => {
    const selSet = new Set(idsSelecionados);
    let count = 0;
    for (const cat of catalogos) {
      for (const pag of cat.paginas) {
        if (selSet.size > 0 && !selSet.has(pag.id)) continue;
        if (!pag.nitidezCorrigida && (pag.estaBorrada || pag.temVermelhoBorrado)) {
          count++;
        }
      }
    }
    return count;
  }, [catalogos, idsSelecionados]);

  const temImagemBorrada = useMemo(() => {
    const cabPrecisa =
      Boolean(modelo?.cabecalhoTemVermelhoBorrado) &&
      !(modelo?.cabecalhoTextosCorrigidos?.some((b) => b.ativo && b.texto.trim()) ?? false);
    return cabPrecisa || totalPaginasBorradas > 0;
  }, [modelo, totalPaginasBorradas]);

  const totalPaginasComMarcaDagua = useMemo(() => {
    const selSet = new Set(idsSelecionados);
    let count = 0;
    for (const cat of catalogos) {
      for (const pag of cat.paginas) {
        if (selSet.size > 0 && !selSet.has(pag.id)) continue;
        if (!pag.marcaDaguaRemovida && pag.temMarcaDagua) {
          count++;
        }
      }
    }
    return count;
  }, [catalogos, idsSelecionados]);

  const temMarcaDagua = useMemo(() => {
    const cabTem =
      Boolean(modelo?.cabecalhoTemMarcaDagua) && !modelo?.cabecalhoMarcaDaguaRemovida;
    return cabTem || totalPaginasComMarcaDagua > 0;
  }, [modelo, totalPaginasComMarcaDagua]);

  // --- ASSISTENTE VIRTUAL (IA QUE EXPLICA E EXECUTA CORREÇÕES) ---
  const montarContextoAssistente = () => {
    const mapaCats = new Map(catalogos.map((c) => [c.id, c]));
    const mapaRes = new Map(paginasReservadas.map((r) => [r.id, r]));

    return {
      etapaAtual: etapa,
      correcaoAutomaticaBorrao: formato.correcaoAutomaticaBorrao !== false,
      removerMarcaDaguaAutomatico: formato.removerMarcaDaguaAutomatico !== false,
      totalPaginasBorradas,
      totalPaginasComMarcaDagua,
      modelo: modelo
        ? {
            nomeArquivo: modelo.nomeArquivo,
            versao: modelo.versao ?? 1,
            totalPaginas: modelo.totalPaginas,
            alturaCabecalhoPct: Math.round(modelo.areaCabecalho.altura * 100),
            temModeloAnterior: Boolean(modeloAnteriorAtual),
            modeloAnteriorNome: modeloAnteriorAtual?.nomeArquivo ?? null,
            cabecalhoNitidezAtiva: Boolean(modelo.cabecalhoNitidezAtiva),
            cabecalhoModoCorrecao: modelo.cabecalhoModoCorrecao ?? 'nenhum',
            cabecalhoNotaOriginal: modelo.cabecalhoNotaOriginal ?? null,
            cabecalhoTemVermelhoBorrado: Boolean(modelo.cabecalhoTemVermelhoBorrado),
            cabecalhoTemMarcaDagua: Boolean(modelo.cabecalhoTemMarcaDagua),
            cabecalhoMarcaDaguaRemovida: Boolean(modelo.cabecalhoMarcaDaguaRemovida),
            totalLetrasCorrigidasCabecalho:
              modelo.cabecalhoTextosCorrigidos?.filter((b) => b.ativo).length ?? 0,
            capaNitidezAtiva: Boolean(modelo.capaNitidezAtiva),
            capaMarcaDaguaRemovida: Boolean(modelo.capaMarcaDaguaRemovida),
          }
        : null,
      formatoLinha: {
        padrao: formato.padrao,
        alinhamento: formato.alinhamento,
        posicao: formato.posicao,
        seloCodigo: resolverSeloCodigo(formato.seloCodigo),
        correcaoAutomaticaBorrao: formato.correcaoAutomaticaBorrao !== false,
        removerMarcaDaguaAutomatico: formato.removerMarcaDaguaAutomatico !== false,
      },
      catalogosImportados: catalogos.map((c) => ({
        id: c.id,
        nome: c.nomeExibicao,
        nomeArquivo: c.nomeArquivo,
        totalPaginas: c.totalPaginas,
        pageIds: c.paginas.map((p) => p.id),
      })),
      paginasSelecionadas: (() => {
        const qtdSum = modelo
          ? calcularQuantidadePaginasSumario(idsSelecionados.length, modelo, formato)
          : Math.max(1, Math.ceil(Math.max(1, idsSelecionados.length) / 24));
        const offsetFinal = (modelo ? 1 : 0) + qtdSum;
        return idsSelecionados.map((id, idx) => {
          const paginaFinal = offsetFinal + idx + 1;
          const res = mapaRes.get(id);
          if (res) {
            return {
              pageId: id,
              ordem: idx + 1,
              paginaFinal,
              ehReservada: true,
              catalogoNome: res.catalogoRotulo || 'Página reservada',
              paginaOriginal: 0,
              perfil: identificacoes[id]?.perfil || res.titulo,
              linha: identificacoes[id]?.linha || '',
              usarLinhaManual: Boolean(identificacoes[id]?.usarLinhaManual),
              linhaManualCompleta: identificacoes[id]?.linhaManualCompleta || '',
            };
          }
          const [catId, numStr] = id.split('::');
          const cat = mapaCats.get(catId);
          const pagObj = cat?.paginas.find((p) => p.id === id);
          const pagNum = pagObj?.numeroPagina ?? (Number(numStr) || 1);
          const dados = identificacoes[id];
          const nomeCat = cat?.nomeExibicao ?? 'Catálogo';
          return {
            pageId: id,
            ordem: idx + 1,
            paginaFinal,
            ehReservada: false,
            catalogoNome: nomeCat,
            paginaOriginal: pagNum,
            perfil: dados?.perfil ?? '',
            linha: dados?.linha ?? inferirLinhaDoCatalogo(nomeCat),
            status: dados?.status ?? 'pendente',
            usarLinhaManual: Boolean(dados?.usarLinhaManual),
            linhaManualCompleta: dados?.linhaManualCompleta ?? '',
            estaBorrada: Boolean(pagObj?.estaBorrada),
            temVermelhoBorrado: Boolean(pagObj?.temVermelhoBorrado),
            nitidezCorrigida: Boolean(pagObj?.nitidezCorrigida),
            temMarcaDagua: Boolean(pagObj?.temMarcaDagua),
            marcaDaguaRemovida: Boolean(pagObj?.marcaDaguaRemovida),
          };
        });
      })(),
      totalPerfisPendentes,
      perfisRepetidos: duplicadosAtuais.map((d) => ({
        perfil: d.perfil,
        pageIds: d.pageIds,
        explicacao: d.explicacao,
      })),
      tituloCatalogoFinal: tituloCatalogo,
      catalogoJaGerado: Boolean(resultado),
      nomeCatalogoGerado: resultado?.nome ?? null,
      totalProjetosSalvos: salvos.length,
      projetosSalvos: salvos.map((s) => ({
        id: s.id,
        nome: s.nome,
        totalPaginas: s.totalPaginas,
      })),
    };
  };

  const executarAcoesAssistente = async (
    acoes: AcaoAssistente[],
    foco?: { pageId?: string | null; area?: AreaNormalizada | null },
  ): Promise<string[]> => {
    const realizadas: string[] = [];
    let ordemCorrente = [...idsSelecionados];
    let catsCorrentes = [...catalogos];
    let salvosCorrentes = [...salvos];
    const identCorrentes: Record<string, DadosIdentificacaoPagina> = { ...identificacoes };
    const etapasValidas = new Set<EtapaAssistente>([
      'inicio',
      'modelo',
      'formato',
      'catalogos',
      'selecionar',
      'gerar',
      'baixar',
    ]);

    const norm = (s?: string | null) =>
      (s ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    const resolverCatalogoRef = (ref?: string | null) => {
      if (!ref) return catsCorrentes.length === 1 ? catsCorrentes[0] : undefined;
      const exato = catsCorrentes.find((c) => c.id === ref);
      if (exato) return exato;
      const n = norm(ref);
      return (
        catsCorrentes.find(
          (c) => norm(c.nomeExibicao) === n || norm(c.nomeArquivo) === n,
        ) ??
        catsCorrentes.find(
          (c) =>
            norm(c.nomeExibicao).includes(n) ||
            n.includes(norm(c.nomeExibicao)) ||
            norm(c.nomeArquivo).includes(n),
        )
      );
    };

    const resolverSalvoRef = (ref?: string | null) => {
      if (!ref) return salvosCorrentes.length === 1 ? salvosCorrentes[0] : undefined;
      const exato = salvosCorrentes.find((s) => s.id === ref);
      if (exato) return exato;
      const n = norm(ref);
      return (
        salvosCorrentes.find((s) => norm(s.nome) === n) ??
        salvosCorrentes.find((s) => norm(s.nome).includes(n) || n.includes(norm(s.nome)))
      );
    };

    const resolverPageIdRef = (ref?: string | null): string | null => {
      const todas = catsCorrentes.flatMap((c) => c.paginas);
      if (ref) {
        if (todas.some((p) => p.id === ref) || paginasReservadas.some((r) => r.id === ref)) {
          return ref;
        }
        const matchNum = ref.match(/(\d+)/);
        if (matchNum) {
          const num = parseInt(matchNum[1], 10);
          if (num >= 1 && num <= ordemCorrente.length) {
            return ordemCorrente[num - 1];
          }
          const porNum = todas.find((p) => p.numeroPagina === num);
          if (porNum) return porNum.id;
        }
        const n = norm(ref);
        const porPerfil = ordemCorrente.find((pid) => {
          const d = identCorrentes[pid];
          return d && norm(d.perfil).includes(n);
        });
        if (porPerfil) return porPerfil;
      }
      if (foco?.pageId) return foco.pageId;
      return null;
    };

    for (const acao of acoes) {
      if (!acao || typeof acao.tipo !== 'string') continue;

      switch (acao.tipo) {
        case 'ir_para_etapa': {
          if (acao.etapa && etapasValidas.has(acao.etapa)) {
            irParaEtapa(acao.etapa);
            realizadas.push(`Aberto: ${NOMES_ETAPAS_PT[acao.etapa]}`);
          }
          break;
        }

        case 'abrir_atualizar_modelo': {
          setModalAtualizarAberto(true);
          realizadas.push('Janela "Atualizar modelo" aberta');
          break;
        }

        case 'abrir_historico': {
          setHistoricoAberto(true);
          realizadas.push('Lista "Meus catálogos" aberta');
          break;
        }

        case 'ajustar_cabecalho': {
          if (!modelo) break;
          const atual = modelo.areaCabecalho;
          let novaArea: AreaCabecalho = { ...atual };
          let desc = 'Área do cabeçalho ajustada';

          if (acao.modoCabecalho === 'automatico') {
            novaArea = { ...modelo.areaAutomatica };
            desc = 'Cabeçalho restaurado para a detecção automática';
          } else if (acao.modoCabecalho === 'largura-total') {
            novaArea = { ...atual, x: 0, largura: 1 };
            desc = 'Cabeçalho ajustado para a largura total da página';
          } else if (acao.modoCabecalho === 'mais-alto') {
            const alt = Math.min(0.4, Number((atual.altura + 0.03).toFixed(3)));
            novaArea = { ...atual, altura: alt };
            desc = `Altura do cabeçalho aumentada para ${Math.round(alt * 100)}%`;
          } else if (acao.modoCabecalho === 'mais-baixo') {
            const alt = Math.max(0.05, Number((atual.altura - 0.03).toFixed(3)));
            novaArea = { ...atual, altura: alt };
            desc = `Altura do cabeçalho reduzida para ${Math.round(alt * 100)}%`;
          } else if (
            acao.modoCabecalho === 'percentual' &&
            typeof acao.alturaCabecalhoPct === 'number' &&
            Number.isFinite(acao.alturaCabecalhoPct)
          ) {
            const pct = Math.min(35, Math.max(6, Math.round(acao.alturaCabecalhoPct)));
            novaArea = { ...atual, y: 0, altura: pct / 100 };
            desc = `Altura do cabeçalho definida para ${pct}% da página`;
          }

          await handleAtualizarAreaCabecalho(novaArea);
          realizadas.push(desc);
          break;
        }

        case 'alterar_formato_linha': {
          const patch: Partial<ConfigFormatoLinha> = {};
          const partes: string[] = [];

          if (typeof acao.padraoLinha === 'string' && acao.padraoLinha.trim()) {
            patch.padrao = acao.padraoLinha.trim();
            partes.push(`texto "${patch.padrao}"`);
          }
          if (
            acao.alinhamento === 'left' ||
            acao.alinhamento === 'center' ||
            acao.alinhamento === 'right'
          ) {
            patch.alinhamento = acao.alinhamento;
            const mapaAlin = {
              left: 'alinhamento à esquerda',
              center: 'alinhamento centralizado',
              right: 'alinhamento à direita',
            };
            partes.push(mapaAlin[acao.alinhamento]);
          }
          if (
            acao.posicaoLinha === 'faixa-abaixo' ||
            acao.posicaoLinha === 'base-cabecalho' ||
            acao.posicaoLinha === 'centro-cabecalho'
          ) {
            patch.posicao = acao.posicaoLinha;
            const mapaPos = {
              'faixa-abaixo': 'faixa logo abaixo',
              'base-cabecalho': 'dentro, embaixo',
              'centro-cabecalho': 'dentro, no meio',
            };
            partes.push(`posição: ${mapaPos[acao.posicaoLinha]}`);
          }

          if (Object.keys(patch).length > 0) {
            setFormato((prev) => ({ ...prev, ...patch }));
            realizadas.push(`Formato da linha atualizado (${partes.join(', ')})`);
          }
          break;
        }

        case 'alterar_selo_codigo': {
          const atualSelo = resolverSeloCodigo(formato.seloCodigo);
          const novoSelo = { ...atualSelo };
          const partes: string[] = [];

          if (typeof acao.seloAtivo === 'boolean') {
            novoSelo.ativo = acao.seloAtivo;
            partes.push(acao.seloAtivo ? 'destaque ativado' : 'destaque desativado');
          }
          if (
            typeof acao.seloCorFundo === 'string' &&
            REGEX_HEX_COR.test(acao.seloCorFundo.trim())
          ) {
            novoSelo.corFundo = acao.seloCorFundo.trim().toUpperCase();
            partes.push(`fundo ${novoSelo.corFundo}`);
          }
          if (
            typeof acao.seloCorTexto === 'string' &&
            REGEX_HEX_COR.test(acao.seloCorTexto.trim())
          ) {
            novoSelo.corTexto = acao.seloCorTexto.trim().toUpperCase();
            partes.push(`letra ${novoSelo.corTexto}`);
          }
          if (acao.seloPosicao === 'esquerda' || acao.seloPosicao === 'direita') {
            novoSelo.posicao = acao.seloPosicao;
            partes.push(
              acao.seloPosicao === 'direita' ? 'posição à direita' : 'posição à esquerda',
            );
          }

          if (partes.length > 0) {
            setFormato((prev) => ({ ...prev, seloCodigo: novoSelo }));
            realizadas.push(`Destaque do código atualizado (${partes.join(', ')})`);
          }
          break;
        }

        case 'aplicar_linha_paginas': {
          const linhaLimpa = limparNomeLinha(acao.linha);
          const alvos = acao.aplicarEmTodas
            ? ordemCorrente
            : Array.isArray(acao.pageIds) && acao.pageIds.length > 0
              ? acao.pageIds.filter((id) => ordemCorrente.includes(id))
              : acao.pageId && ordemCorrente.includes(acao.pageId)
                ? [acao.pageId]
                : [];
          if (alvos.length === 0) break;

          for (const pid of alvos) {
            identCorrentes[pid] = {
              ...(identCorrentes[pid] ?? {
                status: 'pendente',
                perfil: '',
                linhaManualCompleta: '',
                usarLinhaManual: false,
              }),
              linha: linhaLimpa,
            };
          }
          setIdentificacoes((prev) => {
            const next = { ...prev };
            for (const pid of alvos) {
              next[pid] = {
                ...(next[pid] ?? {
                  status: 'pendente',
                  perfil: '',
                  linhaManualCompleta: '',
                  usarLinhaManual: false,
                }),
                linha: linhaLimpa,
              };
            }
            return next;
          });

          const temAlterarFormato = acoes.some(
            (a) => a.tipo === 'alterar_formato_linha' && a.padraoLinha,
          );
          if (linhaLimpa && !temAlterarFormato && !/\{linha\}/i.test(formato.padrao)) {
            setFormato((prev) =>
              /\{linha\}/i.test(prev.padrao)
                ? prev
                : { ...prev, padrao: `Linha {linha} • ${prev.padrao.trim()}` },
            );
          }

          realizadas.push(
            linhaLimpa
              ? alvos.length === ordemCorrente.length
                ? `Linha "${linhaLimpa}" aplicada em todas as ${alvos.length} páginas`
                : `Linha "${linhaLimpa}" aplicada em ${alvos.length} ${alvos.length === 1 ? 'página' : 'páginas'}`
              : `Nome da linha limpo em ${alvos.length} ${alvos.length === 1 ? 'página' : 'páginas'}`,
          );
          break;
        }

        case 'corrigir_imagens_borradas': {
          if (typeof acao.ativarAutomatico === 'boolean') {
            setFormato((prev) => ({
              ...prev,
              correcaoAutomaticaBorrao: acao.ativarAutomatico,
            }));
            realizadas.push(
              acao.ativarAutomatico
                ? 'Correção automática de imagens borradas ativada'
                : 'Correção automática de imagens borradas desativada',
            );
          }

          const modo = acao.modoCorrecao ?? 'ia-letras';
          const alvo =
            acao.alvoCorrecao ??
            (acao.pageIds && acao.pageIds.length > 0
              ? 'paginas'
              : modo === 'ia-letras' && acao.apenasVermelho
                ? 'cabecalho'
                : 'tudo');
          const apenasVermelho = Boolean(acao.apenasVermelho);

          let modeloCorrente = modelo;

          // 1) Cabeçalho do modelo
          if ((alvo === 'cabecalho' || alvo === 'tudo') && modeloCorrente) {
            if (modo === 'desfazer') {
              const res = await handleMelhorarCabecalho('desfazer', modeloCorrente);
              if (res) {
                modeloCorrente = res;
                realizadas.push('Cabeçalho restaurado para a imagem original');
              }
            } else if (modo === 'ia-letras') {
              const res = await handleRefazerLetrasCabecalhoIa(
                apenasVermelho,
                modeloCorrente,
              );
              if (res) {
                modeloCorrente = res.modeloAtualizado;
                if (res.totalBlocos > 0) {
                  realizadas.push(
                    apenasVermelho
                      ? `${res.totalBlocos} ${res.totalBlocos === 1 ? 'letra/texto em vermelho refeito' : 'textos em vermelho refeitos'} com nitidez no cabeçalho`
                      : `${res.totalBlocos} ${res.totalBlocos === 1 ? 'texto refeito' : 'textos refeitos'} com nitidez no cabeçalho`,
                  );
                } else {
                  realizadas.push(
                    'Nitidez do cabeçalho reforçada (nenhum texto extra precisou ser redesenhado)',
                  );
                }
              }
            } else {
              const res = await handleMelhorarCabecalho(modo, modeloCorrente);
              if (res) {
                modeloCorrente = res;
                realizadas.push(
                  modo === 'forte'
                    ? 'Nitidez forte aplicada no cabeçalho (letras vermelhas tratadas)'
                    : 'Nitidez do cabeçalho melhorada automaticamente',
                );
              }
            }
          }

          // 2) Capa do modelo
          if ((alvo === 'capa' || alvo === 'tudo') && modeloCorrente) {
            if (modo === 'desfazer') {
              const res = await handleMelhorarCapa('desfazer', modeloCorrente);
              if (res) {
                modeloCorrente = res;
                realizadas.push('Capa restaurada para a imagem original');
              }
            } else if (
              alvo === 'capa' ||
              !modeloCorrente.capaNitidezAtiva
            ) {
              const res = await handleMelhorarCapa(
                modo === 'forte' ? 'forte' : 'automatico',
                modeloCorrente,
              );
              if (res) {
                modeloCorrente = res;
                realizadas.push('Nitidez da capa melhorada');
              }
            }
          }

          // 3) Páginas dos catálogos
          if ((alvo === 'paginas' || alvo === 'tudo') && catsCorrentes.length > 0) {
            if (modo === 'desfazer') {
              paginasCorrigidasPngRef.current = {};
              setCatalogos((prev) =>
                prev.map((cat) => ({
                  ...cat,
                  paginas: cat.paginas.map((p) => ({ ...p, nitidezCorrigida: false })),
                })),
              );
              realizadas.push('Correção das páginas desfeita');
            } else {
              const idsFiltro =
                Array.isArray(acao.pageIds) && acao.pageIds.length > 0
                  ? acao.pageIds
                  : acao.pageId
                    ? [acao.pageId]
                    : undefined;
              const qtd = await handleCorrigirPaginasBorradas({
                pageIds: idsFiltro,
                intensidade: modo === 'forte' ? 'forte' : 'automatico',
                forcarTodas: Boolean(idsFiltro) || alvo === 'paginas' || modo === 'forte',
              });
              if (qtd > 0) {
                realizadas.push(
                  `${qtd} ${qtd === 1 ? 'página de catálogo corrigida' : 'páginas de catálogo corrigidas'} em alta nitidez`,
                );
              } else if (alvo === 'paginas') {
                realizadas.push('Nenhuma página borrada precisou de correção extra');
              }
            }
          }
          break;
        }

        case 'remover_marca_dagua': {
          if (typeof acao.ativarAutomatico === 'boolean') {
            setFormato((prev) => ({
              ...prev,
              removerMarcaDaguaAutomatico: acao.ativarAutomatico,
            }));
            realizadas.push(
              acao.ativarAutomatico
                ? "Remoção automática de marca d'água ativada"
                : "Remoção automática de marca d'água desativada",
            );
            if (
              acao.ativarAutomatico === false &&
              !acao.alvoCorrecao &&
              !acao.intensidadeMarcaDagua &&
              !acao.pageId &&
              (!acao.pageIds || acao.pageIds.length === 0)
            ) {
              break;
            }
          }

          const intensidade = acao.intensidadeMarcaDagua ?? 'automatico';
          const alvo =
            acao.alvoCorrecao ??
            (acao.pageIds && acao.pageIds.length > 0 ? 'paginas' : 'tudo');
          let modeloCorrente = modelo;

          if ((alvo === 'cabecalho' || alvo === 'tudo') && modeloCorrente) {
            const res = await handleRemoverMarcaDaguaModelo(
              'cabecalho',
              intensidade,
              modeloCorrente,
            );
            if (res && res.cabecalhoMarcaDaguaRemovida) {
              modeloCorrente = res;
              realizadas.push("Marca d'água removida do cabeçalho");
            }
          }

          if ((alvo === 'capa' || alvo === 'tudo') && modeloCorrente) {
            const res = await handleRemoverMarcaDaguaModelo(
              'capa',
              intensidade,
              modeloCorrente,
            );
            if (res && res.capaMarcaDaguaRemovida) {
              modeloCorrente = res;
              realizadas.push("Marca d'água removida da capa");
            }
          }

          if (alvo === 'paginas' || alvo === 'tudo') {
            const idsFiltro =
              Array.isArray(acao.pageIds) && acao.pageIds.length > 0
                ? acao.pageIds
                : acao.pageId
                  ? [acao.pageId]
                  : undefined;
            const qtd = await handleRemoverMarcasDaguaPaginas({
              pageIds: idsFiltro,
              intensidade,
              forcarTodas: true,
            });
            if (qtd > 0) {
              realizadas.push(
                `Marca d'água removida de ${qtd} ${qtd === 1 ? 'página' : 'páginas'}`,
              );
            } else if (alvo === 'paginas' || (realizadas.length === 0 && catsCorrentes.length > 0)) {
              realizadas.push("Nenhuma marca d'água restante foi encontrada");
            }
          }
          break;
        }

        case 'renomear_catalogo': {
          const novo = acao.novoNome?.trim();
          const alvo = resolverCatalogoRef(acao.catalogoId);
          if (alvo && novo) {
            handleRenomearCatalogo(alvo.id, novo);
            realizadas.push(`Catálogo "${alvo.nomeExibicao}" renomeado para "${novo}"`);
          }
          break;
        }

        case 'remover_catalogo': {
          const alvo = resolverCatalogoRef(acao.catalogoId);
          if (alvo) {
            handleRemoverCatalogo(alvo.id);
            catsCorrentes = catsCorrentes.filter((c) => c.id !== alvo.id);
            ordemCorrente = ordemCorrente.filter((id) => !id.startsWith(`${alvo.id}::`));
            realizadas.push(`Catálogo "${alvo.nomeExibicao}" excluído`);
          }
          break;
        }

        case 'remover_todos_catalogos': {
          if (catsCorrentes.length > 0) {
            const qtd = catsCorrentes.length;
            handleRemoverTodosCatalogos();
            catsCorrentes = [];
            ordemCorrente = ordemCorrente.filter((id) => id.startsWith('res::'));
            realizadas.push(
              qtd === 1
                ? 'Catálogo importado excluído'
                : `Todos os ${qtd} catálogos importados foram excluídos`,
            );
          }
          break;
        }

        case 'excluir_catalogo_salvo': {
          const alvoSalvo = resolverSalvoRef(acao.projetoSalvoId || acao.catalogoId);
          if (alvoSalvo) {
            await handleExcluirSalvo(alvoSalvo.id);
            salvosCorrentes = salvosCorrentes.filter((s) => s.id !== alvoSalvo.id);
            realizadas.push(`Catálogo salvo "${alvoSalvo.nome}" excluído`);
          }
          break;
        }

        case 'excluir_pagina_catalogo': {
          const listaRefs =
            Array.isArray(acao.pageIds) && acao.pageIds.length > 0
              ? acao.pageIds
              : [acao.pageId ?? foco?.pageId ?? ''].filter(Boolean);
          const idsParaExcluir = Array.from(
            new Set(
              listaRefs
                .map((r) => resolverPageIdRef(r))
                .filter((id): id is string => Boolean(id)),
            ),
          );
          if (idsParaExcluir.length > 0) {
            for (const pid of idsParaExcluir) {
              const catDono = catsCorrentes.find((c) => c.paginas.some((p) => p.id === pid));
              handleExcluirPaginaGeral(pid, catDono?.id);
              catsCorrentes = catsCorrentes
                .map((c) =>
                  c.id === catDono?.id
                    ? {
                        ...c,
                        paginas: c.paginas.filter((p) => p.id !== pid),
                        totalPaginas: c.paginas.filter((p) => p.id !== pid).length,
                      }
                    : c,
                )
                .filter((c) => c.paginas.length > 0);
              ordemCorrente = ordemCorrente.filter((id) => id !== pid);
            }
            realizadas.push(
              idsParaExcluir.length === 1
                ? '1 página excluída permanentemente do catálogo'
                : `${idsParaExcluir.length} páginas excluídas permanentemente do catálogo`,
            );
          }
          break;
        }

        case 'configurar_rodape': {
          const atualRod = resolverRodape(formato.rodape);
          const novoRod: ConfigRodape = { ...atualRod };
          const partes: string[] = [];

          if (typeof acao.cobrirRodapeAntigo === 'boolean') {
            novoRod.cobrirRodapeAntigo = acao.cobrirRodapeAntigo;
            partes.push(
              acao.cobrirRodapeAntigo
                ? 'número antigo apagado'
                : 'número antigo mantido',
            );
          }
          if (
            typeof acao.alturaRodapePct === 'number' &&
            Number.isFinite(acao.alturaRodapePct)
          ) {
            novoRod.alturaCoberturaPct = Math.max(
              2,
              Math.min(16, Math.round(acao.alturaRodapePct)),
            );
            partes.push(`faixa ${novoRod.alturaCoberturaPct}%`);
          }
          if (typeof acao.mostrarContatoRodape === 'boolean') {
            novoRod.mostrarContato = acao.mostrarContatoRodape;
            partes.push(
              acao.mostrarContatoRodape
                ? 'linha de contato ativada'
                : 'linha de contato desativada',
            );
          }
          if (typeof acao.emailRodape === 'string') {
            novoRod.email = acao.emailRodape.trim();
            if (novoRod.email) novoRod.mostrarContato = true;
            partes.push('e-mail atualizado');
          }
          if (typeof acao.telefoneRodape === 'string') {
            novoRod.telefone = acao.telefoneRodape.trim();
            if (novoRod.telefone) novoRod.mostrarContato = true;
            partes.push('telefone atualizado');
          }
          if (typeof acao.enderecoRodape === 'string') {
            novoRod.endereco = acao.enderecoRodape.trim();
            if (novoRod.endereco) novoRod.mostrarContato = true;
            partes.push('endereço atualizado');
          }
          if (typeof acao.textoRodape === 'string') {
            novoRod.textoPersonalizado = acao.textoRodape.trim();
            if (novoRod.textoPersonalizado) novoRod.mostrarContato = true;
            partes.push('texto do rodapé atualizado');
          }
          if (
            typeof acao.tamanhoFonteRodape === 'number' &&
            Number.isFinite(acao.tamanhoFonteRodape)
          ) {
            novoRod.tamanhoFonte = Math.max(
              7,
              Math.min(14, Number(acao.tamanhoFonteRodape)),
            );
            partes.push(`letra ${novoRod.tamanhoFonte}`);
          }
          if (
            typeof acao.corTextoRodape === 'string' &&
            REGEX_HEX_COR.test(acao.corTextoRodape.trim())
          ) {
            novoRod.corTexto = acao.corTextoRodape.trim().toUpperCase();
          }
          if (
            typeof acao.corFundoRodape === 'string' &&
            REGEX_HEX_COR.test(acao.corFundoRodape.trim())
          ) {
            novoRod.corFundo = acao.corFundoRodape.trim().toUpperCase();
          }
          if (typeof acao.mostrarNumeroPaginaRodape === 'boolean') {
            novoRod.mostrarNumeroPagina = acao.mostrarNumeroPaginaRodape;
          }

          setFormato((prev) => ({ ...prev, rodape: novoRod }));
          realizadas.push(
            partes.length > 0
              ? `Rodapé atualizado (${partes.join(', ')})`
              : 'Rodapé atualizado',
          );
          break;
        }

        case 'editar_elementos_pagina': {
          const op = acao.operacaoElemento ?? 'colorir_codigo_e_peso';
          const corFundo =
            acao.corFundoElemento && REGEX_HEX_COR.test(acao.corFundoElemento.trim())
              ? acao.corFundoElemento.trim().toUpperCase()
              : undefined;
          const corTexto =
            acao.corTextoElemento && REGEX_HEX_COR.test(acao.corTextoElemento.trim())
              ? acao.corTextoElemento.trim().toUpperCase()
              : undefined;

          // Atualiza cores padrão do formato quando o usuário pede cor de código/peso
          if (
            (op === 'colorir_codigo' || op === 'colorir_codigo_e_peso') &&
            (corFundo || corTexto)
          ) {
            setFormato((prev) => ({
              ...prev,
              corCodigoFundo: corFundo ?? prev.corCodigoFundo,
              corCodigoTexto: corTexto ?? prev.corCodigoTexto,
            }));
          }
          if (
            (op === 'colorir_peso' || op === 'colorir_codigo_e_peso') &&
            (corFundo || corTexto)
          ) {
            setFormato((prev) => ({
              ...prev,
              corPesoFundo: corFundo ?? prev.corPesoFundo,
              corPesoTexto: corTexto ?? prev.corPesoTexto,
            }));
          }

          const alvos = acao.aplicarEmTodas
            ? ordemCorrente.filter((id) => !id.startsWith('res::'))
            : Array.isArray(acao.pageIds) && acao.pageIds.length > 0
              ? acao.pageIds
                  .map((r) => resolverPageIdRef(r))
                  .filter((id): id is string => Boolean(id) && !id!.startsWith('res::'))
              : (() => {
                  const unico = resolverPageIdRef(acao.pageId);
                  if (unico && !unico.startsWith('res::')) return [unico];
                  if (
                    op === 'colorir_codigo' ||
                    op === 'colorir_peso' ||
                    op === 'colorir_codigo_e_peso'
                  ) {
                    return ordemCorrente.filter((id) => !id.startsWith('res::'));
                  }
                  return [];
                })();

          if (alvos.length === 0) break;

          if (op === 'limpar_edicoes') {
            setEdicoesPorPagina((prev) => {
              const next = { ...prev };
              for (const pid of alvos) delete next[pid];
              return next;
            });
            realizadas.push(
              alvos.length === 1
                ? 'Edições da página limpas'
                : `Edições limpas em ${alvos.length} páginas`,
            );
            break;
          }

          if (
            op === 'colorir_codigo' ||
            op === 'colorir_peso' ||
            op === 'colorir_codigo_e_peso'
          ) {
            const alvoEl =
              op === 'colorir_codigo'
                ? 'codigo'
                : op === 'colorir_peso'
                  ? 'peso'
                  : 'ambos';
            let totalMarcados = 0;
            for (const pid of alvos) {
              const qtd = await handleDetectarEColorirElementosPagina(pid, alvoEl, {
                corCodFundo: op === 'colorir_peso' ? undefined : corFundo,
                corCodTexto: op === 'colorir_peso' ? undefined : corTexto,
                corPesoFundo: op === 'colorir_codigo' ? undefined : corFundo,
                corPesoTexto: op === 'colorir_codigo' ? undefined : corTexto,
                soCorTexto: Boolean(acao.soCorTexto),
              });
              totalMarcados += qtd;
            }
            realizadas.push(
              totalMarcados > 0
                ? `${totalMarcados} ${totalMarcados === 1 ? 'elemento recolorido' : 'elementos recoloridos'} em ${alvos.length} ${alvos.length === 1 ? 'página' : 'páginas'}`
                : 'Cores padrão atualizadas (nenhum bloco extra detectado automaticamente — selecione na visualização se precisar)',
            );
            break;
          }

          const areaAlvo: AreaNormalizada | null =
            typeof acao.areaX === 'number' &&
            typeof acao.areaY === 'number' &&
            typeof acao.areaLargura === 'number' &&
            typeof acao.areaAltura === 'number'
              ? {
                  x: acao.areaX,
                  y: acao.areaY,
                  largura: acao.areaLargura,
                  altura: acao.areaAltura,
                }
              : foco?.area ?? null;

          const caixaX = areaAlvo?.x ?? 0.08;
          const caixaY = areaAlvo?.y ?? 0.14;
          const caixaW = areaAlvo?.largura ?? 0.24;
          const caixaH = areaAlvo?.altura ?? 0.05;

          const novaCaixa: CaixaEdicaoPagina =
            op === 'apagar_selecao'
              ? {
                  id: `ia_ap_${Date.now()}`,
                  tipo: 'apagar',
                  x: caixaX,
                  y: caixaY,
                  largura: caixaW,
                  altura: caixaH,
                  corFundo: corFundo ?? '#FFFFFF',
                  corTexto: '#0F172A',
                }
              : op === 'alterar_selecao'
                ? {
                    id: `ia_alt_${Date.now()}`,
                    tipo: acao.textoElemento ? 'texto' : 'recolorir',
                    x: caixaX,
                    y: caixaY,
                    largura: caixaW,
                    altura: caixaH,
                    texto: acao.textoElemento?.trim() || undefined,
                    corFundo: corFundo ?? formato.corCodigoFundo ?? '#1D4ED8',
                    corTexto: corTexto ?? formato.corCodigoTexto ?? '#FFFFFF',
                    soCorTexto: Boolean(acao.soCorTexto) && !acao.textoElemento,
                    negrito: true,
                    alinhamento: 'center',
                  }
                : {
                    id: `ia_txt_${Date.now()}`,
                    tipo: 'texto',
                    x: caixaX,
                    y: caixaY,
                    largura: caixaW,
                    altura: caixaH,
                    texto: acao.textoElemento?.trim() || 'NOVO TEXTO',
                    corFundo: corFundo ?? formato.corCodigoFundo ?? '#1D4ED8',
                    corTexto: corTexto ?? formato.corCodigoTexto ?? '#FFFFFF',
                    negrito: true,
                    alinhamento: 'center',
                  };

          setEdicoesPorPagina((prev) => {
            const next = { ...prev };
            for (const pid of alvos) {
              const atual = next[pid] ?? edicaoPaginaVazia();
              next[pid] = {
                ...atual,
                caixas: [...atual.caixas, { ...novaCaixa, id: `${novaCaixa.id}_${pid}` }],
              };
            }
            return next;
          });
          realizadas.push(
            op === 'apagar_selecao'
              ? 'Região selecionada apagada na página'
              : op === 'alterar_selecao'
                ? 'Região selecionada alterada na página'
                : `Texto "${novaCaixa.texto}" adicionado na página`,
          );
          break;
        }

        case 'gerar_3d_perfil': {
          const acabamento: AcabamentoPerfil3d = acao.acabamento3d ?? 'aluminio';
          const alvos = acao.aplicarEmTodas
            ? ordemCorrente.filter((id) => !id.startsWith('res::'))
            : (() => {
                const unico = resolverPageIdRef(acao.pageId);
                return unico && !unico.startsWith('res::')
                  ? [unico]
                  : ordemCorrente.filter((id) => !id.startsWith('res::'));
              })();
          const area3d: AreaNormalizada | null =
            typeof acao.areaX === 'number' &&
            typeof acao.areaY === 'number' &&
            typeof acao.areaLargura === 'number' &&
            typeof acao.areaAltura === 'number'
              ? {
                  x: acao.areaX,
                  y: acao.areaY,
                  largura: acao.areaLargura,
                  altura: acao.areaAltura,
                }
              : alvos.length === 1
                ? foco?.area ?? null
                : null;
          let criadas = 0;
          for (const pid of alvos) {
            const ok = await handleGerar3dPagina(pid, area3d, acabamento);
            if (ok) criadas++;
          }
          if (criadas > 0) {
            realizadas.push(
              criadas === 1
                ? 'Miniatura 3D do perfil criada na página'
                : `Miniatura 3D criada em ${criadas} páginas`,
            );
          }
          break;
        }

        case 'abrir_preview': {
          const pid = resolverPageIdRef(acao.pageId);
          handleAbrirPreview(pid, Boolean(pid));
          realizadas.push('Pré-visualização do catálogo aberta');
          break;
        }

        case 'selecionar_todas_paginas': {
          const todosIds = catsCorrentes.flatMap((c) => c.paginas.map((p) => p.id));
          if (todosIds.length > 0) {
            const atuais = sanitizarOrdemSelecionada(
              ordemCorrente,
              catsCorrentes,
              paginasReservadas,
            );
            const setAtuais = new Set(atuais);
            const restantes = todosIds.filter((id) => !setAtuais.has(id));
            ordemCorrente = [...atuais, ...restantes];
            setIdsSelecionados(ordemCorrente);
            setAnaliseOrdem(null);
            persistirOrdemImediata(ordemCorrente, catsCorrentes, paginasReservadas, identCorrentes);
            realizadas.push(
              `Todas as ${todosIds.length} ${todosIds.length === 1 ? 'página selecionada' : 'páginas selecionadas'}`,
            );
          }
          break;
        }

        case 'limpar_selecao': {
          ordemCorrente = [];
          handleLimparSelecao();
          realizadas.push('Seleção de páginas limpa');
          break;
        }

        case 'alternar_pagina': {
          const pid = acao.pageId;
          if (!pid) break;
          const existe =
            paginasReservadas.some((r) => r.id === pid) ||
            catsCorrentes.some((c) => c.paginas.some((p) => p.id === pid));
          if (!existe) break;
          const jaEsta = ordemCorrente.includes(pid);
          const deveIncluir = typeof acao.incluir === 'boolean' ? acao.incluir : !jaEsta;
          if (deveIncluir && !jaEsta) {
            ordemCorrente = [...ordemCorrente, pid];
            setIdsSelecionados(ordemCorrente);
            setAnaliseOrdem(null);
            realizadas.push('1 página adicionada à seleção');
          } else if (!deveIncluir && jaEsta) {
            ordemCorrente = ordemCorrente.filter((x) => x !== pid);
            setIdsSelecionados(ordemCorrente);
            setAnaliseOrdem(null);
            realizadas.push('1 página removida da seleção');
          }
          break;
        }

        case 'mover_pagina': {
          if (ordemCorrente.length < 2) break;
          const total = ordemCorrente.length;
          const resolverNaOrdem = (ref?: string | null, pos1?: number): string | null => {
            if (ref) {
              const r = resolverPageIdRef(ref);
              if (r && ordemCorrente.includes(r)) return r;
            }
            if (typeof pos1 === 'number' && Number.isFinite(pos1)) {
              const i = Math.max(1, Math.min(total, Math.round(pos1))) - 1;
              return ordemCorrente[i] ?? null;
            }
            return null;
          };

          // Suporta mover 1 página ou um bloco de várias páginas
          const idsMover: string[] = [];
          const vistosMover = new Set<string>();
          if (Array.isArray(acao.pageIds) && acao.pageIds.length > 0) {
            for (const raw of acao.pageIds) {
              const pid = resolverNaOrdem(raw);
              if (pid && !vistosMover.has(pid)) {
                vistosMover.add(pid);
                idsMover.push(pid);
              }
            }
          } else {
            const unico =
              resolverNaOrdem(acao.pageId, acao.posicaoOrigem) ??
              (foco?.pageId && ordemCorrente.includes(foco.pageId) ? foco.pageId : null);
            if (unico) {
              vistosMover.add(unico);
              idsMover.push(unico);
            }
          }
          if (idsMover.length === 0) break;

          const primeiroIdx = ordemCorrente.indexOf(idsMover[0]);
          const restantes = ordemCorrente.filter((id) => !vistosMover.has(id));
          const modo =
            acao.modoMovimento ??
            (typeof acao.posicaoDestino === 'number'
              ? 'posicao'
              : acao.paginaReferenciaId
                ? 'antes_de'
                : undefined);
          if (!modo) break;

          const passo = Math.max(1, Math.round(Number(acao.deslocamento) || 1));
          let inserirEm = primeiroIdx;
          if (modo === 'inicio') {
            inserirEm = 0;
          } else if (modo === 'fim') {
            inserirEm = restantes.length;
          } else if (modo === 'subir') {
            inserirEm = Math.max(0, primeiroIdx - passo);
          } else if (modo === 'descer') {
            inserirEm = Math.min(restantes.length, primeiroIdx + passo);
          } else if (modo === 'posicao') {
            const dest = Math.round(Number(acao.posicaoDestino) || 1);
            inserirEm = Math.max(0, Math.min(restantes.length, dest - 1));
          } else if (modo === 'antes_de' || modo === 'depois_de') {
            const refId = resolverNaOrdem(acao.paginaReferenciaId, acao.posicaoDestino);
            if (!refId || vistosMover.has(refId)) break;
            const idxRef = restantes.indexOf(refId);
            if (idxRef < 0) break;
            inserirEm = modo === 'antes_de' ? idxRef : idxRef + 1;
          }

          const nova = [
            ...restantes.slice(0, inserirEm),
            ...idsMover,
            ...restantes.slice(inserirEm),
          ];
          const mudou = nova.some((id, i) => id !== ordemCorrente[i]);
          ordemCorrente = nova;
          setIdsSelecionados(nova);
          setAnaliseOrdem((prev) =>
            prev ? { ...prev, foraDeOrdem: false, motivoOrdem: '' } : null,
          );
          persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
          if (mudou) {
            realizadas.push(
              idsMover.length === 1
                ? `Página movida para a ${inserirEm + 1}ª posição`
                : `${idsMover.length} páginas movidas para a ${inserirEm + 1}ª posição`,
            );
          }
          break;
        }

        case 'trocar_paginas': {
          if (ordemCorrente.length < 2) break;
          const total = ordemCorrente.length;
          const idxDe = (ref?: string | null, pos1?: number): number => {
            if (ref) {
              const r = resolverPageIdRef(ref);
              if (r) {
                const i = ordemCorrente.indexOf(r);
                if (i >= 0) return i;
              }
            }
            if (typeof pos1 === 'number' && Number.isFinite(pos1)) {
              const i = Math.round(pos1) - 1;
              if (i >= 0 && i < total) return i;
            }
            return -1;
          };

          const a = idxDe(acao.pageId ?? foco?.pageId ?? null, acao.posicaoOrigem);
          const b = idxDe(acao.paginaReferenciaId, acao.posicaoDestino);
          if (a < 0 || b < 0 || a === b) break;

          const nova = [...ordemCorrente];
          [nova[a], nova[b]] = [nova[b], nova[a]];
          ordemCorrente = nova;
          setIdsSelecionados(nova);
          setAnaliseOrdem((prev) =>
            prev ? { ...prev, foraDeOrdem: false, motivoOrdem: '' } : null,
          );
          persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
          realizadas.push(`Posições ${a + 1}ª e ${b + 1}ª trocadas`);
          break;
        }

        case 'reordenar_paginas': {
          if (ordemCorrente.length < 2) break;
          if (Array.isArray(acao.ordemIds) && acao.ordemIds.length > 0) {
            const setAtual = new Set(ordemCorrente);
            const vistos = new Set<string>();
            const filtrada: string[] = [];
            for (const rawId of acao.ordemIds) {
              const id = setAtual.has(rawId) ? rawId : resolverPageIdRef(rawId);
              if (id && setAtual.has(id) && !vistos.has(id)) {
                vistos.add(id);
                filtrada.push(id);
              }
            }
            const faltantes = ordemCorrente.filter((id) => !vistos.has(id));
            const nova = [...filtrada, ...faltantes];
            ordemCorrente = nova;
            setIdsSelecionados(nova);
            setAnaliseOrdem((prev) => (prev ? { ...prev, foraDeOrdem: false } : null));
            persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
            realizadas.push('Ordem das páginas atualizada');
          } else if (acao.criterioOrdem === 'alfabetica') {
            const mapaRes = new Map(paginasReservadas.map((r) => [r.id, r]));
            const textoOrdenacao = (id: string) =>
              (identCorrentes[id]?.perfil || mapaRes.get(id)?.titulo || id).trim();
            const nova = [...ordemCorrente].sort((a, b) =>
              textoOrdenacao(a).localeCompare(textoOrdenacao(b), 'pt-BR', {
                numeric: true,
                sensitivity: 'base',
              }),
            );
            ordemCorrente = nova;
            setIdsSelecionados(nova);
            setAnaliseOrdem((prev) => (prev ? { ...prev, foraDeOrdem: false } : null));
            persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
            realizadas.push('Páginas organizadas em ordem alfabética');
          } else if (acao.criterioOrdem === 'catalogo' || acao.criterioOrdem === 'original') {
            const mapaCatNome = new Map(catsCorrentes.map((c) => [c.id, c.nomeExibicao]));
            const mapaCatIdx = new Map(catsCorrentes.map((c, i) => [c.id, i]));
            const nova = [...ordemCorrente].sort((a, b) => {
              if (a.startsWith('res::') && !b.startsWith('res::')) return 1;
              if (!a.startsWith('res::') && b.startsWith('res::')) return -1;
              const [catA, numA] = a.split('::');
              const [catB, numB] = b.split('::');
              const cmpCat =
                acao.criterioOrdem === 'original'
                  ? (mapaCatIdx.get(catA) ?? 0) - (mapaCatIdx.get(catB) ?? 0)
                  : (mapaCatNome.get(catA) ?? '').localeCompare(
                      mapaCatNome.get(catB) ?? '',
                      'pt-BR',
                      { sensitivity: 'base' },
                    );
              if (cmpCat !== 0) return cmpCat;
              return (Number(numA) || 0) - (Number(numB) || 0);
            });
            ordemCorrente = nova;
            setIdsSelecionados(nova);
            setAnaliseOrdem((prev) => (prev ? { ...prev, foraDeOrdem: false } : null));
            persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
            realizadas.push(
              acao.criterioOrdem === 'original'
                ? 'Ordem original das páginas restaurada'
                : 'Páginas agrupadas por catálogo',
            );
          } else if (acao.criterioOrdem === 'inverter') {
            const nova = [...ordemCorrente].reverse();
            ordemCorrente = nova;
            setIdsSelecionados(nova);
            setAnaliseOrdem(null);
            persistirOrdemImediata(nova, catsCorrentes, paginasReservadas, identCorrentes);
            realizadas.push('Ordem das páginas invertida');
          }
          break;
        }

        case 'adicionar_pagina_reservada': {
          const tit = acao.titulo?.trim() || 'Novo perfil (em breve)';
          const obs = acao.observacao?.trim() || '';
          handleAdicionarPaginaReservada(tit, obs);
          realizadas.push(`Página reservada "${tit}" adicionada`);
          break;
        }

        case 'atualizar_perfil_pagina': {
          const pid = acao.pageId;
          if (!pid || !ordemCorrente.includes(pid)) break;
          const idx = ordemCorrente.indexOf(pid) + 1;
          const temLinhaProp = typeof acao.linha === 'string';
          const linhaLimpa = temLinhaProp ? limparNomeLinha(acao.linha) : undefined;

          if (acao.usarLinhaManual && typeof acao.linhaManualCompleta === 'string') {
            const linha = acao.linhaManualCompleta.trim();
            const patch: Partial<DadosIdentificacaoPagina> = {
              usarLinhaManual: true,
              linhaManualCompleta: linha,
              ...(temLinhaProp ? { linha: linhaLimpa } : {}),
              status: linha ? 'manual' : 'nao-encontrado',
            };
            identCorrentes[pid] = {
              ...(identCorrentes[pid] ?? {
                status: 'manual',
                perfil: '',
                linhaManualCompleta: '',
                usarLinhaManual: true,
              }),
              ...patch,
            };
            handleAtualizarIdentificacao(pid, patch);
            realizadas.push(`Linha personalizada da página ${idx} alterada para "${linha}"`);
          } else if (typeof acao.perfil === 'string' || temLinhaProp) {
            const atual = identCorrentes[pid] ?? {
              status: 'manual' as const,
              perfil: '',
              linhaManualCompleta: '',
              usarLinhaManual: false,
            };
            const patch: Partial<DadosIdentificacaoPagina> = {
              usarLinhaManual: false,
            };
            const descPartes: string[] = [];

            if (typeof acao.perfil === 'string') {
              const perfilLimpo = acao.perfil.trim();
              patch.perfil = perfilLimpo;
              patch.status = perfilLimpo ? 'manual' : 'nao-encontrado';
              descPartes.push(`perfil "${perfilLimpo}"`);
            }
            if (temLinhaProp) {
              patch.linha = linhaLimpa;
              if (atual.perfil.trim() || patch.perfil?.trim()) {
                patch.status = 'manual';
              }
              descPartes.push(linhaLimpa ? `linha "${linhaLimpa}"` : 'linha removida');
              const temAlterarFormato = acoes.some(
                (a) => a.tipo === 'alterar_formato_linha' && a.padraoLinha,
              );
              if (linhaLimpa && !temAlterarFormato && !/\{linha\}/i.test(formato.padrao)) {
                setFormato((prev) =>
                  /\{linha\}/i.test(prev.padrao)
                    ? prev
                    : { ...prev, padrao: `Linha {linha} • ${prev.padrao.trim()}` },
                );
              }
            }

            identCorrentes[pid] = { ...atual, ...patch };
            handleAtualizarIdentificacao(pid, patch);
            realizadas.push(`Página ${idx} atualizada: ${descPartes.join(' e ')}`);
          }
          break;
        }

        case 'remover_duplicados': {
          const extras: string[] = [];
          const listaAtual = ordemCorrente
            .filter((id) => !id.startsWith('res::'))
            .map((id) => {
              const [catId] = id.split('::');
              const cat = catsCorrentes.find((c) => c.id === catId);
              return {
                id,
                catalogoNome: cat?.nomeExibicao ?? 'Catálogo',
                perfil: identCorrentes[id]?.perfil ?? '',
              };
            });
          const dups =
            analiseOrdem && analiseOrdem.duplicados.length > 0
              ? analiseOrdem.duplicados
              : detectarDuplicadosLocais(listaAtual);

          const vistos = new Set<string>();
          for (const grp of dups) {
            for (const pid of grp.pageIds.slice(1)) {
              if (!vistos.has(pid) && ordemCorrente.includes(pid)) {
                vistos.add(pid);
                extras.push(pid);
              }
            }
          }
          if (extras.length > 0) {
            ordemCorrente = ordemCorrente.filter((id) => !vistos.has(id));
            handleRemoverDuplicadas(extras);
            realizadas.push(
              extras.length === 1
                ? '1 página repetida removida'
                : `${extras.length} páginas repetidas removidas`,
            );
          }
          break;
        }

        case 'identificar_perfis_ia': {
          if (ordemCorrente.length === 0) break;
          irParaEtapa('gerar');
          const reler = Boolean(acao.relerTodas);
          setTimeout(() => {
            executarIdentificacao(!reler);
          }, 80);
          realizadas.push(
            reler
              ? 'Leitura automática iniciada para todas as páginas'
              : 'Leitura automática iniciada para páginas pendentes',
          );
          break;
        }

        case 'alterar_titulo_catalogo': {
          const novo = acao.novoNome?.trim();
          if (novo) {
            setTituloCatalogo(novo);
            if (resultado) {
              await handleRenomearAtual(novo);
            }
            realizadas.push(`Nome do catálogo alterado para "${novo}"`);
          }
          break;
        }

        case 'gerar_catalogo_pdf': {
          if (!modelo || ordemCorrente.length === 0) break;
          irParaEtapa('gerar');
          await handleGerarCatalogo(ordemCorrente);
          realizadas.push('Catálogo geral em PDF gerado');
          break;
        }

        case 'baixar_catalogo_atual': {
          if (!resultado) break;
          dispararDownloadPdf(resultado.bytes, resultado.nome);
          realizadas.push(`Download iniciado: "${resultado.nome}.pdf"`);
          break;
        }

        case 'voltar_modelo_anterior': {
          if (!modeloAnteriorAtual) break;
          await handleVoltarModeloAnteriorAberto();
          realizadas.push('Modelo anterior restaurado');
          break;
        }

        case 'carregar_exemplos': {
          const tipo = acao.tipoExemplo ?? 'tudo';
          if (tipo === 'modelo' || tipo === 'tudo') {
            await handleUsarModeloExemplo();
            realizadas.push('Modelo de exemplo carregado');
          }
          if (tipo === 'catalogos' || tipo === 'tudo') {
            await handleAdicionarExemplos();
            realizadas.push('2 catálogos de exemplo carregados e selecionados');
          }
          break;
        }
      }
    }

    return realizadas;
  };

  const handleEnviarMensagemAssistente = async (texto: string) => {
    const limpo = texto.trim();
    if (!limpo || enviandoAssistente) return;

    const msgUsuario: MensagemAssistente = {
      id: `u_${Date.now()}`,
      autor: 'usuario',
      texto: limpo,
    };

    const historicoRecente = mensagensAssistente
      .filter((m) => !m.erro)
      .slice(-8)
      .map((m) => ({ autor: m.autor, texto: m.texto }));

    setMensagensAssistente((prev) => [...prev, msgUsuario]);
    setEnviandoAssistente(true);

    try {
      const resp = await consultarAssistenteIa({
        mensagem: limpo,
        historico: historicoRecente,
        contexto: montarContextoAssistente(),
      });

      const executadas =
        resp.acoes.length > 0 ? await executarAcoesAssistente(resp.acoes) : [];

      setMensagensAssistente((prev) => [
        ...prev,
        {
          id: `ia_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          autor: 'ia',
          texto: resp.resposta,
          acoesExecutadas: executadas.length > 0 ? executadas : undefined,
        },
      ]);
    } catch (err) {
      const msgErro =
        err instanceof Error
          ? err.message
          : 'Não foi possível falar com o assistente agora. Tente novamente em instantes.';
      setMensagensAssistente((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          autor: 'ia',
          texto: msgErro,
          erro: true,
        },
      ]);
    } finally {
      setEnviandoAssistente(false);
    }
  };

  const handleEnviarAssistentePagina = async (
    texto: string,
    pageId: string,
    area: AreaNormalizada | null,
  ): Promise<string> => {
    const limpo = texto.trim();
    if (!limpo) return '';
    setEnviandoAssistente(true);
    try {
      const contextoBase = montarContextoAssistente();
      const resp = await consultarAssistenteIa({
        mensagem: limpo,
        historico: [],
        contexto: {
          ...contextoBase,
          paginaEmFocoPreview: pageId,
          areaSelecionadaPreview: area
            ? {
                x: Number(area.x.toFixed(4)),
                y: Number(area.y.toFixed(4)),
                largura: Number(area.largura.toFixed(4)),
                altura: Number(area.altura.toFixed(4)),
              }
            : null,
        },
      });
      const executadas =
        resp.acoes.length > 0
          ? await executarAcoesAssistente(resp.acoes, { pageId, area })
          : [];
      if (executadas.length > 0) {
        return `${resp.resposta} (${executadas.join(' · ')})`;
      }
      return resp.resposta;
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'Não foi possível aplicar o pedido agora. Tente novamente.';
    } finally {
      setEnviandoAssistente(false);
    }
  };

  const handleAbrirAssistenteComPergunta = (perguntaInicial?: string) => {
    setAssistenteAberto(true);
    if (perguntaInicial) {
      setTimeout(() => {
        handleEnviarMensagemAssistente(perguntaInicial);
      }, 60);
    }
  };

  // TODOS os 5 passos sempre liberados e separados!
  const etapasLiberadas = useMemo<Record<EtapaAssistente, boolean>>(
    () => ({
      inicio: true,
      modelo: true,
      formato: true,
      catalogos: true,
      selecionar: true,
      gerar: true,
      baixar: true,
    }),
    [],
  );

  const etapasConcluidas = useMemo<Record<EtapaAssistente, boolean>>(
    () => ({
      inicio: false,
      modelo: Boolean(modelo),
      formato: Boolean(modelo && formato.padrao.trim()),
      catalogos: catalogos.length > 0,
      selecionar: idsSelecionados.length > 0,
      gerar: Boolean(resultado),
      baixar: Boolean(resultado),
    }),
    [modelo, formato.padrao, catalogos.length, idsSelecionados.length, resultado],
  );

  const podeVoltarGlobal = etapa !== 'inicio';

  const handleVoltarGlobal = () => {
    if (etapa === 'baixar') {
      irParaEtapa(resultado ? 'gerar' : 'inicio');
    } else if (etapa === 'gerar') {
      irParaEtapa(idsSelecionados.length > 0 ? 'selecionar' : 'inicio');
    } else if (etapa === 'selecionar') {
      irParaEtapa(catalogos.length > 0 ? 'catalogos' : 'inicio');
    } else if (etapa === 'catalogos') {
      irParaEtapa('inicio');
    } else if (etapa === 'formato') {
      irParaEtapa(modelo ? 'modelo' : 'inicio');
    } else if (etapa === 'modelo') {
      if (modelo) {
        handleVoltarTelaInicialModelo();
      } else {
        irParaEtapa('inicio');
      }
    }
  };

  const navegarParaEtapa = (destino: EtapaAssistente) => {
    if (destino === 'gerar' && etapa !== 'gerar' && idsSelecionados.length > 0) {
      handleAvancarParaPasso4();
    } else {
      irParaEtapa(destino);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
      <TopWizardBar
        etapaAtual={etapa}
        etapasLiberadas={etapasLiberadas}
        etapasConcluidas={etapasConcluidas}
        totalSalvos={salvos.length}
        podeVoltar={podeVoltarGlobal}
        onVoltar={handleVoltarGlobal}
        onIrParaEtapa={navegarParaEtapa}
        onAbrirHistorico={() => setHistoricoAberto(true)}
        onAbrirManual={() => setManualAberto(true)}
        onAbrirAssistente={() => setAssistenteAberto((v) => !v)}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-9 pb-24 space-y-6">
        {/* Barra discreta dentro de qualquer passo (1.5 a 5) quando há modelo ativo */}
        {modelo && etapa !== 'modelo' && etapa !== 'inicio' && (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={modelo.capaImagemUrl}
                alt="Capa do modelo ativo"
                className="w-8 h-11 object-cover rounded-xs border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-slate-500">
                  Modelo em uso neste projeto
                </p>
                <p className="text-[14px] font-semibold text-slate-900 truncate tabular-nums">
                  {modelo.nomeArquivo}
                  {modelo.versao ? ` · v${modelo.versao}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {modeloAnteriorAtual && (
                <button
                  type="button"
                  disabled={voltandoModeloAtual || Boolean(processandoProjetoId)}
                  onClick={handleVoltarModeloAnteriorAberto}
                  className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  {voltandoModeloAtual || processandoProjetoId === projetoAbertoId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
                  )}
                  <span>Voltar para modelo anterior</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setModalAtualizarAberto(true)}
                className="min-h-[42px] px-4 rounded-lg border border-[#1D4ED8] bg-[#EFF6FF] hover:bg-blue-100 text-[#1D4ED8] text-[13.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Atualizar modelo (capa e cabeçalho)</span>
              </button>
            </div>
          </div>
        )}

        {etapa === 'inicio' && (
          <TelaInicialPassos
            modelo={modelo}
            formato={formato}
            catalogos={catalogos}
            totalPaginasSelecionadas={idsSelecionados.length}
            totalPaginasReservadas={paginasReservadas.length}
            totalPerfisPendentes={totalPerfisPendentes}
            resultado={resultado}
            totalSalvos={salvos.length}
            onIrParaEtapa={navegarParaEtapa}
            onAbrirAtualizarModelo={() => setModalAtualizarAberto(true)}
            onAbrirHistorico={() => setHistoricoAberto(true)}
            onAbrirManual={() => setManualAberto(true)}
            onAbrirAssistente={handleAbrirAssistenteComPergunta}
          />
        )}

        {etapa === 'modelo' && (
          <Step1Modelo
            modelo={modelo}
            modeloAnteriorAtual={modeloAnteriorAtual}
            totalModelosSalvos={modelosSalvos.length}
            voltandoModelo={voltandoModeloAtual}
            carregando={carregandoModelo}
            carregandoTexto={carregandoModeloTexto}
            atualizandoArea={atualizandoArea}
            corrigindoNitidez={corrigindoNitidez}
            erro={erroModelo}
            erroNitidez={erroNitidez}
            onEnviarModeloCompleto={handleEnviarModelo}
            onEnviarSoCapa={handleEnviarSoCapa}
            onEnviarSoCabecalho={handleEnviarSoCabecalho}
            onUsarExemplo={handleUsarModeloExemplo}
            onVoltarInicio={() => irParaEtapa('inicio')}
            onVoltarTelaInicial={handleVoltarTelaInicialModelo}
            onAbrirAtualizarModelo={() => setModalAtualizarAberto(true)}
            onVoltarModeloAnteriorAtual={handleVoltarModeloAnteriorAberto}
            onAtualizarAreaCabecalho={handleAtualizarAreaCabecalho}
            onTrocarPaginaCabecalho={handleTrocarPaginaCabecalho}
            onRestaurarAreaAutomatica={handleRestaurarAreaAutomatica}
            onMelhorarCabecalho={(modo) => {
              void handleMelhorarCabecalho(modo);
            }}
            onRefazerLetrasCabecalhoIa={(apenasVermelho) => {
              void handleRefazerLetrasCabecalhoIa(apenasVermelho);
            }}
            onAtualizarBlocoTextoCabecalho={(blocoId, patch) => {
              void handleAtualizarBlocoTextoCabecalho(blocoId, patch);
            }}
            onMelhorarCapa={(acao) => {
              void handleMelhorarCapa(acao);
            }}
            onRemoverMarcaDaguaModelo={(alvoParte, intensidade) => {
              void handleRemoverMarcaDaguaModelo(alvoParte, intensidade);
            }}
            onAvancar={() => irParaEtapa('formato')}
          />
        )}

        {etapa === 'formato' && (
          <Step15Formato
            modelo={modelo}
            formato={formato}
            onChangeFormato={setFormato}
            onIrParaModelo={() => irParaEtapa('modelo')}
            onVoltar={() => irParaEtapa(modelo ? 'modelo' : 'inicio')}
            onAvancar={() => irParaEtapa('catalogos')}
          />
        )}

        {etapa === 'catalogos' && (
          <Step2Catalogos
            catalogos={catalogos}
            idsSelecionados={idsSelecionados}
            carregando={carregandoCatalogos}
            progressoTexto={progressoImportacao}
            erro={erroCatalogos}
            onAdicionarArquivos={handleAdicionarCatalogos}
            onAdicionarArquivosAoCatalogo={handleAdicionarArquivosAoCatalogo}
            onAbrirPrint={handleAbrirPrint}
            onExcluirPaginaCatalogo={handleExcluirPaginaCatalogo}
            onAdicionarExemplos={handleAdicionarExemplos}
            onRenomearCatalogo={handleRenomearCatalogo}
            onRemoverCatalogo={handleRemoverCatalogo}
            onRemoverTodosCatalogos={handleRemoverTodosCatalogos}
            removerMarcaDaguaAutomatico={formato.removerMarcaDaguaAutomatico !== false}
            onAlternarRemoverMarcaDagua={(ativo) => {
              setFormato((prev) => ({ ...prev, removerMarcaDaguaAutomatico: ativo }));
              mostrarAviso(
                ativo
                  ? "Remoção automática de marca d'água ativada."
                  : "Remoção automática de marca d'água desativada.",
              );
            }}
            onAlternarPagina={handleAlternarPagina}
            onSelecionarCatalogo={handleSelecionarCatalogo}
            onVoltarInicio={() => irParaEtapa('inicio')}
            onVoltar={() => irParaEtapa('inicio')}
            onAvancar={() => irParaEtapa('selecionar')}
          />
        )}

        {etapa === 'selecionar' && (
          <Step3Selecionar
            catalogos={catalogos}
            paginasReservadas={paginasReservadas}
            idsSelecionados={idsSelecionados}
            carregandoCatalogos={carregandoCatalogos}
            progressoImportacao={progressoImportacao}
            erroCatalogos={erroCatalogos}
            onAdicionarArquivos={handleAdicionarCatalogos}
            onAdicionarArquivosAoCatalogo={handleAdicionarArquivosAoCatalogo}
            onAbrirPrint={handleAbrirPrint}
            onAbrirPreview={handleAbrirPreview}
            onExcluirPaginaCatalogo={handleExcluirPaginaCatalogo}
            onAdicionarExemplos={handleAdicionarExemplos}
            onAlternarPagina={handleAlternarPagina}
            onMarcarPaginas={handleMarcarPaginas}
            onAdicionarPaginaReservada={handleAdicionarPaginaReservada}
            onRemoverPaginaReservada={handleRemoverPaginaReservada}
            onSelecionarTodas={handleSelecionarTodas}
            onSelecionarCatalogo={handleSelecionarCatalogo}
            onRemoverCatalogo={handleRemoverCatalogo}
            onLimparSelecao={handleLimparSelecao}
            onReordenarSelecionadas={(nova) => handleReordenarSelecionadas(nova)}
            onIrParaCatalogos={() => irParaEtapa('catalogos')}
            onVoltar={() => irParaEtapa(catalogos.length > 0 ? 'catalogos' : 'inicio')}
            onAvancar={handleAvancarParaPasso4}
          />
        )}

        {etapa === 'gerar' && (
          <Step4Gerar
            modelo={modelo}
            formato={formato}
            catalogos={catalogos}
            paginasReservadas={paginasReservadas}
            idsSelecionados={idsSelecionados}
            identificacoes={identificacoes}
            lendoIa={lendoIa}
            progressoIa={progressoIa}
            erroGeralIa={erroGeralIa}
            analisandoOrdem={analisandoOrdem}
            analiseOrdem={analiseOrdem}
            tituloCatalogo={tituloCatalogo}
            gerandoPdf={gerandoPdf}
            progressoGeracao={progressoGeracao}
            erroGeracao={erroGeracao}
            onChangeTituloCatalogo={setTituloCatalogo}
            onAtualizarIdentificacao={handleAtualizarIdentificacao}
            onReanalisarTodas={() => executarIdentificacao(false)}
            onReanalisarPagina={handleReanalisarPagina}
            onAplicarOrdemSugerida={handleAplicarOrdemSugerida}
            onReordenarSelecionadas={(nova) => handleReordenarSelecionadas(nova)}
            onRemoverPaginasDuplicadas={handleRemoverDuplicadas}
            onAplicarLinhaTodas={(nomeLinha) => handleAplicarLinhaPaginas(nomeLinha)}
            onAbrirFormato={() => irParaEtapa('formato')}
            correcaoAutomaticaBorrao={formato.correcaoAutomaticaBorrao !== false}
            corrigindoPaginas={corrigindoPaginas || corrigindoNitidez}
            onAlternarCorrecaoAutomatica={(ativo) => {
              setFormato((prev) => ({ ...prev, correcaoAutomaticaBorrao: ativo }));
              mostrarAviso(
                ativo
                  ? 'Correção automática de imagens borradas ativada.'
                  : 'Correção automática de imagens borradas desativada.',
              );
            }}
            onCorrigirTodasBorradasAgora={() => {
              void handleCorrigirTodasImagensAgora();
            }}
            onCorrigirPaginaAgora={(pageId) => {
              void handleCorrigirPaginasBorradas({
                pageIds: [pageId],
                intensidade: 'automatico',
              }).then((qtd) => {
                if (qtd > 0) {
                  mostrarAviso('Nitidez da página melhorada.');
                }
              });
            }}
            removerMarcaDaguaAutomatico={formato.removerMarcaDaguaAutomatico !== false}
            onAlternarRemoverMarcaDagua={(ativo) => {
              setFormato((prev) => ({ ...prev, removerMarcaDaguaAutomatico: ativo }));
              mostrarAviso(
                ativo
                  ? "Remoção automática de marca d'água ativada."
                  : "Remoção automática de marca d'água desativada.",
              );
            }}
            onRemoverMarcasDaguaAgora={(intensidade) => {
              void (async () => {
                const partes: string[] = [];
                if (modelo) {
                  const resCab = await handleRemoverMarcaDaguaModelo(
                    'cabecalho',
                    intensidade,
                    modelo,
                  );
                  if (resCab?.cabecalhoMarcaDaguaRemovida && !modelo.cabecalhoMarcaDaguaRemovida) {
                    partes.push('cabeçalho');
                  }
                  const resCapa = await handleRemoverMarcaDaguaModelo(
                    'capa',
                    intensidade,
                    resCab ?? modelo,
                  );
                  if (resCapa?.capaMarcaDaguaRemovida && !modelo.capaMarcaDaguaRemovida) {
                    partes.push('capa');
                  }
                }
                const qtd = await handleRemoverMarcasDaguaPaginas({
                  intensidade,
                  forcarTodas: true,
                });
                if (qtd > 0) {
                  partes.push(`${qtd} ${qtd === 1 ? 'página' : 'páginas'}`);
                }
                mostrarAviso(
                  partes.length > 0
                    ? `Marca d'água removida em: ${partes.join(' e ')}.`
                    : "Nenhuma marca d'água encontrada nas páginas selecionadas.",
                );
              })();
            }}
            onLimparMarcaDaguaPagina={(pageId) => {
              void handleRemoverMarcasDaguaPaginas({
                pageIds: [pageId],
                intensidade: 'forte',
              }).then((qtd) => {
                mostrarAviso(
                  qtd > 0
                    ? "Marca d'água removida da página."
                    : "Nenhuma marca d'água encontrada nesta página.",
                );
              });
            }}
            edicoesPorPagina={edicoesPorPagina}
            ocupadoElementosIa={ocupadoElementosIa}
            onAbrirPreview={handleAbrirPreview}
            onAbrirPrint={() => handleAbrirPrint()}
            onExcluirPagina={handleExcluirPaginaGeral}
            onColorirCodigosEPesosTodas={() => {
              void handleColorirCodigosEPesosTodas();
            }}
            onGerar3dTodas={() => {
              void handleGerar3dTodas('aluminio');
            }}
            onUsarSoTipologia={() => {
              setFormato((prev) => ({
                ...prev,
                padrao: '{perfil}',
                alinhamento: 'left',
              }));
              mostrarAviso('Cabeçalho ajustado para mostrar somente a tipologia no canto esquerdo.');
            }}
            onAtualizarRodape={(novoRodape) => {
              setFormato((prev) => ({ ...prev, rodape: novoRodape }));
            }}
            onIrParaModelo={() => irParaEtapa('modelo')}
            onIrParaCatalogos={() => irParaEtapa('catalogos')}
            onIrParaSelecionar={() => irParaEtapa('selecionar')}
            onAbrirAssistente={() => setAssistenteAberto(true)}
            onVoltar={() => irParaEtapa(idsSelecionados.length > 0 ? 'selecionar' : 'inicio')}
            onGerarCatalogo={() => {
              void handleGerarCatalogo();
            }}
          />
        )}

        {etapa === 'baixar' && (
          <Step5Baixar
            resultado={resultado}
            salvos={salvos}
            processandoProjetoId={processandoProjetoId}
            onBaixarAtual={(nomeArq) => {
              if (!resultado) return;
              dispararDownloadPdf(resultado.bytes, nomeArq);
              mostrarAviso(`Download iniciado: "${nomeArq}.pdf"`);
            }}
            onRenomearAtual={handleRenomearAtual}
            onAbrirProjeto={(id) => {
              void handleAbrirProjetoSalvo(id, 'gerar');
            }}
            onAdicionarPaginasProjeto={(id) => {
              void handleAbrirProjetoSalvo(id, 'catalogos');
            }}
            onAbrirUnificar={() => setUnificarAberto(true)}
            onBaixarSalvo={handleBaixarSalvo}
            onExcluirSalvo={handleExcluirSalvo}
            onVoltarModeloAnteriorProjeto={handleVoltarModeloAnteriorProjeto}
            onAbrirAtualizarModelo={() => setModalAtualizarAberto(true)}
            onIrParaGerar={() => navegarParaEtapa('gerar')}
            onVoltarParaAjustar={() => irParaEtapa(resultado ? 'gerar' : 'inicio')}
            onNovoCatalogo={handleNovoCatalogo}
          />
        )}
      </main>

      <AssistenteVirtual
        aberto={assistenteAberto}
        mensagens={mensagensAssistente}
        enviando={enviandoAssistente}
        temModelo={Boolean(modelo)}
        temCatalogos={catalogos.length > 0}
        totalSelecionadas={idsSelecionados.length}
        temDuplicados={duplicadosAtuais.length > 0}
        temPendentes={totalPerfisPendentes > 0}
        temResultado={Boolean(resultado)}
        temLinhaNoFormato={/\{linha\}/i.test(formato.padrao)}
        temImagemBorrada={temImagemBorrada}
        temMarcaDagua={temMarcaDagua}
        onAbrir={() => setAssistenteAberto(true)}
        onFechar={() => setAssistenteAberto(false)}
        onEnviarMensagem={handleEnviarMensagemAssistente}
        onLimparConversa={() => setMensagensAssistente([MENSAGEM_BOAS_VINDAS_IA])}
      />

      <AtualizarModeloModal
        aberto={modalAtualizarAberto}
        modeloAtual={modelo}
        formatoAtual={formato}
        modelosHistorico={modelosSalvos}
        totalProjetosExistentes={projetosAtualizaveisCount}
        temProjetoAberto={temProjetoAberto}
        aplicando={aplicandoTrocaModelo}
        progressoTexto={progressoTrocaModelo}
        onFechar={() => setModalAtualizarAberto(false)}
        onReutilizarModeloSalvo={obterModeloSalvoPorId}
        onConfirmarTroca={handleConfirmarTrocaModelo}
      />

      <HistoricoModal
        aberto={historicoAberto}
        salvos={salvos}
        processandoProjetoId={processandoProjetoId}
        onFechar={() => setHistoricoAberto(false)}
        onAbrirAtualizarModelo={() => setModalAtualizarAberto(true)}
        onAbrirProjeto={(id) => {
          void handleAbrirProjetoSalvo(id, 'gerar');
        }}
        onAdicionarPaginasProjeto={(id) => {
          void handleAbrirProjetoSalvo(id, 'catalogos');
        }}
        onAbrirUnificar={() => setUnificarAberto(true)}
        onVoltarModeloAnterior={handleVoltarModeloAnteriorProjeto}
        onBaixar={handleBaixarSalvo}
        onExcluir={handleExcluirSalvo}
      />

      <PreviewCatalogoModal
        aberto={previewAberto}
        modelo={modelo}
        formato={formato}
        tituloCatalogo={tituloCatalogo}
        catalogos={catalogos}
        idsSelecionados={idsSelecionados}
        paginasReservadas={paginasReservadas}
        identificacoes={identificacoes}
        edicoesPorPagina={edicoesPorPagina}
        paginasCorrigidasPng={paginasCorrigidasPngRef.current}
        paginaInicialId={previewPaginaInicialId}
        modoEditarInicial={previewModoEditar}
        ocupadoAssistente={enviandoAssistente || ocupadoElementosIa}
        onFechar={() => setPreviewAberto(false)}
        onAtualizarEdicao={handleAtualizarEdicaoPagina}
        onAtualizarTipologia={(pageId, novaTipologia) => {
          handleAtualizarIdentificacao(pageId, {
            perfil: novaTipologia,
            status: novaTipologia.trim() ? 'manual' : 'nao-encontrado',
          });
        }}
        onAtualizarRodapeGlobal={(novoRodape) => {
          setFormato((prev) => ({ ...prev, rodape: novoRodape }));
        }}
        onExcluirPagina={handleExcluirPaginaGeral}
        onReordenarSelecionadas={(nova) => handleReordenarSelecionadas(nova)}
        onDetectarEColorirIa={async (pageId, alvo, cores) => {
          await handleDetectarEColorirElementosPagina(pageId, alvo, cores);
        }}
        onEnviarAssistentePagina={handleEnviarAssistentePagina}
        onGerarAgora={() => {
          setPreviewAberto(false);
          if (!modelo) {
            irParaEtapa('modelo');
            mostrarAviso('Envie a capa e o cabeçalho no Passo 1 para gerar o PDF.');
            return;
          }
          irParaEtapa('gerar');
          void handleGerarCatalogo();
        }}
      />

      <ImportarPaginasPdfModal
        aberto={Boolean(pdfGrandePendente)}
        nomeArquivo={pdfGrandePendente?.nomeArquivo ?? ''}
        totalPaginas={pdfGrandePendente?.totalPaginas ?? 0}
        ocupado={carregandoCatalogos}
        onCancelar={() => {
          const rest = pdfGrandePendente?.filaRestante ?? [];
          const dest = pdfGrandePendente?.destinoCatId;
          setPdfGrandePendente(null);
          if (rest.length > 0) {
            if (dest) {
              void handleAdicionarArquivosAoCatalogo(dest, rest);
            } else {
              void handleAdicionarCatalogos(rest);
            }
          }
        }}
        onConfirmar={(nums) => {
          void handleConfirmarPdfGrande(nums);
        }}
      />

      <CapturarPrintModal
        aberto={capturaPrintAberto}
        imagemInicialUrl={capturaPrintImagemInicial}
        catalogos={catalogos}
        destinoInicialCatId={capturaPrintDestinoCatId}
        ocupado={salvandoPrint}
        onFechar={() => {
          setCapturaPrintAberto(false);
          setCapturaPrintImagemInicial(null);
          setCapturaPrintDestinoCatId(null);
        }}
        onSalvarPrint={handleSalvarPrintComoPagina}
      />

      <UnificarCatalogosModal
        aberto={unificarAberto}
        salvos={salvos}
        temModeloAtual={Boolean(modelo)}
        ocupado={unificando}
        progressoTexto={unificarProgresso}
        onFechar={() => setUnificarAberto(false)}
        onConfirmar={handleUnificarCatalogos}
      />

      <ManualUsoModal
        aberto={manualAberto}
        contatoPadrao={formatarTextoRodape(resolverRodape(formato.rodape))}
        onFechar={() => setManualAberto(false)}
        onNotificar={(msg) => mostrarAviso(msg)}
        onSalvarNosCatalogos={async (bytes, nome, totalPaginas) => {
          await salvarCatalogoLocal({
            nome,
            bytes,
            totalPaginas,
            paginasPerfis: totalPaginas,
            paginasReservadasCount: 0,
            paginasSumario: 1,
            perfisResumo: ['Manual de uso do Catálogo Unificado'],
          });
          const atualizados = await listarCatalogosSalvos();
          setSalvos(atualizados);
        }}
      />

      {avisoToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-[14px] font-medium px-5 py-3 rounded-xl shadow-lg max-w-[92vw] text-center"
        >
          {avisoToast}
        </div>
      )}
    </div>
  );
}
