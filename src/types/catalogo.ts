export type EtapaAssistente =
  | 'inicio'
  | 'modelo'
  | 'formato'
  | 'catalogos'
  | 'selecionar'
  | 'gerar'
  | 'baixar';

export type TipoAcaoAssistente =
  | 'ir_para_etapa'
  | 'abrir_atualizar_modelo'
  | 'abrir_historico'
  | 'ajustar_cabecalho'
  | 'alterar_formato_linha'
  | 'alterar_selo_codigo'
  | 'configurar_rodape'
  | 'aplicar_linha_paginas'
  | 'corrigir_imagens_borradas'
  | 'remover_marca_dagua'
  | 'editar_elementos_pagina'
  | 'gerar_3d_perfil'
  | 'abrir_preview'
  | 'renomear_catalogo'
  | 'remover_catalogo'
  | 'remover_todos_catalogos'
  | 'excluir_catalogo_salvo'
  | 'excluir_pagina_catalogo'
  | 'selecionar_todas_paginas'
  | 'limpar_selecao'
  | 'alternar_pagina'
  | 'reordenar_paginas'
  | 'mover_pagina'
  | 'trocar_paginas'
  | 'adicionar_pagina_reservada'
  | 'atualizar_perfil_pagina'
  | 'remover_duplicados'
  | 'identificar_perfis_ia'
  | 'alterar_titulo_catalogo'
  | 'gerar_catalogo_pdf'
  | 'baixar_catalogo_atual'
  | 'voltar_modelo_anterior'
  | 'carregar_exemplos';

export interface AcaoAssistente {
  tipo: TipoAcaoAssistente;
  etapa?: EtapaAssistente;
  alturaCabecalhoPct?: number;
  modoCabecalho?: 'automatico' | 'largura-total' | 'mais-alto' | 'mais-baixo' | 'percentual';
  padraoLinha?: string;
  alinhamento?: AlinhamentoLinha;
  posicaoLinha?: PosicaoLinhaCabecalho;
  seloAtivo?: boolean;
  seloCorFundo?: string;
  seloCorTexto?: string;
  seloPosicao?: PosicaoSeloCodigo;
  catalogoId?: string;
  novoNome?: string;
  pageId?: string;
  pageIds?: string[];
  aplicarEmTodas?: boolean;
  incluir?: boolean;
  ordemIds?: string[];
  criterioOrdem?: 'alfabetica' | 'catalogo' | 'inverter' | 'original';
  posicaoOrigem?: number;
  posicaoDestino?: number;
  modoMovimento?: 'inicio' | 'fim' | 'subir' | 'descer' | 'antes_de' | 'depois_de' | 'posicao';
  deslocamento?: number;
  paginaReferenciaId?: string;
  titulo?: string;
  observacao?: string;
  perfil?: string;
  linha?: string;
  linhaManualCompleta?: string;
  usarLinhaManual?: boolean;
  relerTodas?: boolean;
  tipoExemplo?: 'modelo' | 'catalogos' | 'tudo';
  alvoCorrecao?: 'cabecalho' | 'capa' | 'paginas' | 'tudo';
  modoCorrecao?: 'automatico' | 'forte' | 'ia-letras' | 'desfazer';
  apenasVermelho?: boolean;
  ativarAutomatico?: boolean;
  intensidadeMarcaDagua?: 'automatico' | 'forte';
  projetoSalvoId?: string;
  /** Campos para configurar_rodape */
  cobrirRodapeAntigo?: boolean;
  alturaRodapePct?: number;
  mostrarContatoRodape?: boolean;
  emailRodape?: string;
  telefoneRodape?: string;
  enderecoRodape?: string;
  textoRodape?: string;
  tamanhoFonteRodape?: number;
  corTextoRodape?: string;
  corFundoRodape?: string;
  mostrarNumeroPaginaRodape?: boolean;
  /** Campos para editar_elementos_pagina */
  operacaoElemento?:
    | 'colorir_codigo'
    | 'colorir_peso'
    | 'colorir_codigo_e_peso'
    | 'apagar_selecao'
    | 'alterar_selecao'
    | 'adicionar_texto'
    | 'limpar_edicoes';
  textoElemento?: string;
  corFundoElemento?: string;
  corTextoElemento?: string;
  soCorTexto?: boolean;
  /** Área normalizada (0..1) opcional para editar_elementos_pagina ou gerar_3d_perfil */
  areaX?: number;
  areaY?: number;
  areaLargura?: number;
  areaAltura?: number;
  /** Acabamento para gerar_3d_perfil */
  acabamento3d?: AcabamentoPerfil3d;
}

export interface MensagemAssistente {
  id: string;
  autor: 'usuario' | 'ia';
  texto: string;
  acoesExecutadas?: string[];
  erro?: boolean;
}

/** Coordenadas normalizadas (0 a 1) a partir do canto superior esquerdo da página */
export interface AreaCabecalho {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export type FamiliaFontePadrao = 'sans' | 'serif' | 'mono';

export type AlinhamentoLinha = 'left' | 'center' | 'right';

export type PosicaoLinhaCabecalho =
  | 'faixa-abaixo'
  | 'base-cabecalho'
  | 'centro-cabecalho';

export interface EstiloCabecalho {
  familiaFonte: FamiliaFontePadrao;
  nomeFonteAmigavel: string;
  negrito: boolean;
  tamanhoFonte: number;
  corTexto: string;
  corFundo: string;
  corFundoFaixa: string;
  corBordaFaixa: string;
}

export type PosicaoSeloCodigo = 'esquerda' | 'direita';

export interface EstiloSeloCodigo {
  ativo: boolean;
  corFundo: string;
  corTexto: string;
  posicao: PosicaoSeloCodigo;
}

export type ModoCorrecaoNitidez = 'nenhum' | 'automatico' | 'forte' | 'ia-letras';

/** Bloco de texto borrado no cabeçalho redesenhado com letra vetorial nítida */
export interface BlocoTextoCabecalhoCorrigido {
  id: string;
  texto: string;
  /** Coordenadas normalizadas (0..1) dentro do recorte do cabeçalho */
  x: number;
  y: number;
  largura: number;
  altura: number;
  corTexto: string;
  corFundo: string;
  negrito: boolean;
  italico?: boolean;
  alinhamento: AlinhamentoLinha;
  ehVermelho?: boolean;
  ativo: boolean;
}

export interface ConfigRodape {
  /** Quando true (padrão), cobre o rodapé antigo da página do fornecedor para eliminar números antigos */
  cobrirRodapeAntigo: boolean;
  /** Altura da faixa coberta na base da página em % (2 a 16, padrão 6) */
  alturaCoberturaPct: number;
  /** Quando true, escreve uma linha limpa de contato na base da página */
  mostrarContato: boolean;
  email: string;
  telefone: string;
  endereco: string;
  /** Texto livre opcional que substitui os 3 campos acima se preenchido */
  textoPersonalizado?: string;
  /** Tamanho da letra do rodapé (7 a 14 pt, padrão 8.5) */
  tamanhoFonte: number;
  corTexto: string;
  corFundo: string;
  mostrarLinhaDivisoria: boolean;
  /** Opcional: exibir nova numeração da página no canto direito do rodapé */
  mostrarNumeroPagina?: boolean;
}

export type AcabamentoPerfil3d =
  | 'aluminio'
  | 'preto'
  | 'branco'
  | 'bronze'
  | 'champanhe';

/** Traço de borracha livre (coordenadas normalizadas 0..1 sobre a página) */
export interface TracoBorracha {
  id: string;
  pontos: Array<{ x: number; y: number }>;
  /** Largura relativa à largura da página (0.004 a 0.12) */
  espessura: number;
  cor: string;
}

/** Retângulo apagado, recolorido ou etiqueta de texto/código/peso sobre a página (0..1) */
export interface CaixaEdicaoPagina {
  id: string;
  tipo: 'apagar' | 'recolorir' | 'texto' | 'codigo' | 'peso';
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Texto opcional que substitui ou é adicionado na região */
  texto?: string;
  corFundo: string;
  corTexto: string;
  /** Quando true no tipo 'recolorir', mantém fundo limpo e troca a cor dos traços/letras escuros dentro da caixa */
  soCorTexto?: boolean;
  /** Quando true, fundo transparente (só escreve o texto) */
  fundoTransparente?: boolean;
  negrito?: boolean;
  alinhamento?: AlinhamentoLinha;
  /** Escala opcional da fonte (0.6 a 1.8) */
  escalaFonte?: number;
}

/** Imagem inserida sobre a página (print/foto extra ou mini-imagem 3D do perfil) */
export interface ImagemSobrePagina {
  id: string;
  tipo: 'imagem' | 'perfil3d';
  x: number;
  y: number;
  largura: number;
  altura: number;
  dataUrl: string;
  rotulo?: string;
  acabamento?: AcabamentoPerfil3d;
}

/** Conjunto de edições não-destrutivas aplicadas a uma página específica */
export interface EdicaoPagina {
  tracos: TracoBorracha[];
  caixas: CaixaEdicaoPagina[];
  imagens: ImagemSobrePagina[];
  /** Override opcional do rodapé apenas nesta página */
  ocultarRodape?: boolean;
  rodapePersonalizado?: string;
}

export interface ElementoDetectadoPagina {
  tipo: 'codigo' | 'peso' | 'texto';
  texto: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface ConfigFormatoLinha {
  padrao: string;
  alinhamento: AlinhamentoLinha;
  posicao: PosicaoLinhaCabecalho;
  /** Caixinha destacada do código/tipologia do perfil (padrão: fundo azul #1D4ED8, letra branca #FFFFFF) */
  seloCodigo?: EstiloSeloCodigo;
  /** Cores padrão para destacar códigos e pesos dentro das páginas */
  corCodigoFundo?: string;
  corCodigoTexto?: string;
  corPesoFundo?: string;
  corPesoTexto?: string;
  /** Configuração de limpeza do rodapé antigo e linha de contato opcional */
  rodape?: ConfigRodape;
  /** Quando true (padrão), detecta e melhora automaticamente imagens e letras borradas no PDF final */
  correcaoAutomaticaBorrao?: boolean;
  /** Quando true (padrão), remove automaticamente marcas d'água claras, carimbos de fundo e camadas de rascunho */
  removerMarcaDaguaAutomatico?: boolean;
}

export interface ModeloPdf {
  /** ID persistido no histórico local de modelos */
  id?: string;
  versao?: number;
  criadoEm?: string;
  nomeArquivo: string;
  totalPaginas: number;
  bytes: Uint8Array;
  ehExemplo: boolean;
  /** Miniatura/preview da página 1 (capa) */
  capaImagemUrl: string;
  capaLargura: number;
  capaAltura: number;
  /** Versão PNG nítida da capa (quando a capa enviada estiver borrada) */
  capaOriginalImagemUrl?: string;
  capaCorrigidaPngBase64?: string;
  capaNitidezAtiva?: boolean;
  capaMarcaDaguaRemovida?: boolean;
  capaNotaOriginal?: number;
  /** Página usada como referência para o cabeçalho (1-based: geralmente 2, ou 1 se o PDF tiver só 1 página) */
  paginaCabecalho: number;
  paginaCabecalhoImagemUrl: string;
  paginaCabecalhoLargura: number;
  paginaCabecalhoAltura: number;
  /** Retângulo detectado automaticamente (para poder restaurar) */
  areaAutomatica: AreaCabecalho;
  /** Retângulo atual do cabeçalho (pode ser ajustado desenhando com o mouse) */
  areaCabecalho: AreaCabecalho;
  /** Recorte pronto da imagem do cabeçalho para visualização ao vivo (já com nitidez aplicada se ativa) */
  cabecalhoRecorteUrl: string;
  /** Recorte original em alta resolução (para comparar ou desfazer) */
  cabecalhoOriginalRecorteUrl?: string;
  /** Recorte restaurado em PNG sem perdas (sem os blocos de texto vetorial por cima, pois no PDF vão em vetor) */
  cabecalhoCorrigidoPngBase64?: string;
  cabecalhoNitidezAtiva?: boolean;
  cabecalhoModoCorrecao?: ModoCorrecaoNitidez;
  cabecalhoNotaOriginal?: number;
  cabecalhoTemVermelhoBorrado?: boolean;
  cabecalhoTemMarcaDagua?: boolean;
  cabecalhoMarcaDaguaRemovida?: boolean;
  /** Blocos de texto borrado (ex.: letras em vermelho) redesenhados com nitidez vetorial */
  cabecalhoTextosCorrigidos?: BlocoTextoCabecalhoCorrigido[];
  /** Estilo visual extraído automaticamente do cabeçalho do modelo */
  estilo: EstiloCabecalho;
}

export interface ModeloSalvoResumo {
  id: string;
  versao: number;
  nomeArquivo: string;
  criadoEm: string;
  totalPaginas: number;
  paginaCabecalho: number;
  areaCabecalho: AreaCabecalho;
  areaAutomatica: AreaCabecalho;
  capaImagemUrl: string;
  cabecalhoRecorteUrl: string;
  estilo: EstiloCabecalho;
  ehExemplo: boolean;
}

export interface EntradaHistoricoModelo {
  modeloId: string;
  nomeArquivo: string;
  versao: number;
  aplicadoEm: string;
  alturaCabecalhoPct: number;
}

export interface PaginaCatalogo {
  /** Identificador único: `${catalogoId}::${numeroPagina}` */
  id: string;
  catalogoId: string;
  numeroPagina: number;
  miniaturaUrl: string;
  largura: number;
  altura: number;
  textoExtraido: string;
  /** Indicadores automáticos de nitidez para corrigir páginas/imagens borradas */
  notaNitidez?: number;
  estaBorrada?: boolean;
  temVermelhoBorrado?: boolean;
  nitidezCorrigida?: boolean;
  /** Indicadores automáticos de marca d'água */
  temMarcaDagua?: boolean;
  marcaDaguaRemovida?: boolean;
}

/** Página reservada (em branco/futura) que permanece preservada ao trocar o modelo */
export interface PaginaReservada {
  /** Identificador único: `res::${timestamp}_${rand}` */
  id: string;
  titulo: string;
  catalogoRotulo: string;
  observacao: string;
}

export interface CatalogoImportado {
  id: string;
  nomeArquivo: string;
  /** Nome amigável usado no campo {catalogo} */
  nomeExibicao: string;
  totalPaginas: number;
  bytes: Uint8Array;
  paginas: PaginaCatalogo[];
  ehExemplo?: boolean;
}

export type StatusIdentificacao =
  | 'pendente'
  | 'lendo'
  | 'identificado'
  | 'nao-encontrado'
  | 'manual'
  | 'erro';

export interface DadosIdentificacaoPagina {
  status: StatusIdentificacao;
  perfil: string;
  /** Nome da linha do perfil (ex: Suprema, Gold, Integrada) — preenchido pela IA ou editável */
  linha?: string;
  /** Quando preenchida, substitui a linha formatada inteira apenas nessa página */
  linhaManualCompleta: string;
  usarLinhaManual: boolean;
  confianca?: 'alta' | 'media' | 'baixa';
  descricaoCurta?: string;
  mensagemErro?: string;
}

export interface GrupoDuplicado {
  perfil: string;
  pageIds: string[];
  explicacao: string;
}

export interface AnaliseOrdemIa {
  duplicados: GrupoDuplicado[];
  foraDeOrdem: boolean;
  motivoOrdem: string;
  ordemSugeridaIds: string[];
}

export interface FonteCatalogoSalva {
  id: string;
  nomeArquivo: string;
  nomeExibicao: string;
  totalPaginas: number;
  ehExemplo?: boolean;
  pdfBuffer: ArrayBuffer;
}

export interface ProjetoSnapshot {
  modeloAtualId: string;
  modeloAtualNome: string;
  modeloAtualVersao: number;
  alturaCabecalhoPct: number;
  /** Pilha de modelos anteriores usados por ESTE projeto (o último é o mais recente para desfazer) */
  historicoModelos: EntradaHistoricoModelo[];
  formato: ConfigFormatoLinha;
  idsSelecionados: string[];
  identificacoes: Record<string, DadosIdentificacaoPagina>;
  paginasReservadas: PaginaReservada[];
  catalogosFontes: FonteCatalogoSalva[];
  /** Edições visuais por página (borracha, cores de código/peso, textos, prints e 3D) */
  edicoesPorPagina?: Record<string, EdicaoPagina>;
}

export interface CatalogoSalvoResumo {
  id: string;
  nome: string;
  criadoEm: string;
  atualizadoEm?: string;
  totalPaginas: number;
  paginasPerfis: number;
  paginasReservadasCount: number;
  paginasSumario: number;
  tamanhoLegivel: string;
  perfisResumo: string[];
  /** Metadados do modelo usado neste projeto */
  modeloAtualId?: string;
  modeloAtualNome?: string;
  modeloAtualVersao?: number;
  alturaCabecalhoPct?: number;
  podeAtualizarModelo: boolean;
  modeloAnteriorDisponivel?: EntradaHistoricoModelo | null;
  historicoModelos: EntradaHistoricoModelo[];
}

export interface CatalogoSalvoCompleto extends CatalogoSalvoResumo {
  bytes: Uint8Array;
  snapshot?: ProjetoSnapshot;
}

export interface ResultadoGeracao {
  idSalvo: string;
  nome: string;
  criadoEm: string;
  atualizadoEm?: string;
  bytes: Uint8Array;
  totalPaginas: number;
  paginasPerfis: number;
  paginasReservadasCount: number;
  paginasSumario: number;
  tamanhoLegivel: string;
  recalculouConteudo?: boolean;
  modeloNome?: string;
  modeloVersao?: number;
  previewsIniciais: Array<{
    titulo: string;
    imagemUrl: string;
  }>;
}
