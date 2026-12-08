import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { dispararDownloadPdf } from './catalogoStorageService';

export interface SecaoManualUso {
  id: string;
  numero: string;
  titulo: string;
  resumo: string;
  passos: string[];
  dica?: string;
}

export interface ConfigManualPersonalizado {
  titulo: string;
  empresa: string;
  contato: string;
  anotacoes: string;
}

export interface ManualSalvoLocal extends ConfigManualPersonalizado {
  id: string;
  salvoEm: string;
}

const CHAVE_MANUAL_ATUAL = 'catalogo_unificado_manual_atual_v1';
const CHAVE_MANUAIS_SALVOS = 'catalogo_unificado_manuais_salvos_v1';

export const MANUAL_PADRAO: ConfigManualPersonalizado = {
  titulo: 'Manual de Uso — Catálogo Unificado',
  empresa: '',
  contato: '',
  anotacoes: '',
};

export const SECOES_MANUAL_USO: SecaoManualUso[] = [
  {
    id: 'visao-geral',
    numero: '01',
    titulo: 'Visão geral dos 5 passos',
    resumo:
      'O Catálogo Unificado junta páginas de vários catálogos de perfis em um único PDF organizado, com a sua capa, o seu cabeçalho e sumário automático.',
    passos: [
      'Os 5 passos são independentes e ficam sempre liberados no menu superior e na tela inicial.',
      'Você pode começar pelo Passo 1 (capa e cabeçalho) ou direto pelo Passo 2 (enviar catálogos).',
      'Seu progresso é salvo automaticamente neste computador, evitando perder páginas ao fechar ou recarregar.',
      'Use o botão Voltar no canto superior esquerdo ou o botão Início a qualquer momento.',
    ],
    dica: 'Para testar rapidamente sem enviar arquivos, use os botões de exemplo no Passo 1 e no Passo 2.',
  },
  {
    id: 'passo-1-modelo',
    numero: '02',
    titulo: 'Passo 1 — Capa, cabeçalho e troca de modelo',
    resumo:
      'Envie o modelo visual da sua empresa. A capa vai na página 1 e o cabeçalho se repete automaticamente no topo de todas as páginas.',
    passos: [
      'Envie um PDF completo (com capa e cabeçalho) ou clique nos botões separados para enviar só a capa e só o cabeçalho (PDF, JPG ou PNG).',
      'A ferramenta identifica a altura do cabeçalho sozinha. Se quiser ajustar, desenhe o retângulo direto sobre a prévia.',
      'Se o cabeçalho tiver letras borradas (inclusive em vermelho), clique em melhorar nitidez ou refazer letras automaticamente.',
      'Quando precisar trocar o visual no futuro, clique em "Atualizar modelo (capa e cabeçalho)" e escolha: aplicar só em projetos novos ou atualizar também os projetos já salvos.',
      'Os modelos anteriores ficam guardados no histórico. Se não gostar da troca, clique em "Voltar para modelo anterior" sem perder suas páginas nem a ordem.',
    ],
    dica: 'Ao trocar para um modelo com cabeçalho mais alto ou mais baixo, a área útil de todas as páginas é recalculada automaticamente.',
  },
  {
    id: 'passo-15-formato',
    numero: '03',
    titulo: 'Passo 1.5 — Cabeçalho, cores e rodapé',
    resumo:
      'Defina exatamente o texto que aparece no canto esquerdo do cabeçalho, as cores padrão de código/peso e a linha de contato do rodapé.',
    passos: [
      'Por padrão, o cabeçalho exibe apenas a tipologia no canto esquerdo (ex.: VENEZIANA), que você pode editar manualmente em cada página.',
      'Se quiser incluir também o nome da linha (ex.: Linha Suprema), escolha um dos modelos de frase ou adicione o nome da linha no Passo 4.',
      'Escolha a cor do fundo e da letra do selo do código (padrão fundo azul com letra branca) e altere quando quiser.',
      'Em Rodapé, ative "Apagar número antigo da página" para cobrir a numeração antiga e ajuste a altura da faixa se necessário.',
      'Ative "Mostrar 1 linha de contato" para colocar e-mail, telefone e endereço do cliente com o tamanho de letra que preferir.',
    ],
  },
  {
    id: 'passo-2-catalogos',
    numero: '04',
    titulo: 'Passo 2 — Adicionar catálogos, PDFs grandes e prints',
    resumo:
      'Reúna quantos catálogos ou fotos precisar, importe apenas as páginas desejadas de arquivos muito grandes ou cole prints da tela.',
    passos: [
      'Clique em "Adicionar catálogo" para selecionar um ou vários arquivos (PDF, JPG ou PNG). Todos os arquivos da pasta ficam visíveis.',
      'Em PDFs grandes (por exemplo, 400 páginas), abre uma janela para você digitar apenas as páginas que deseja importar (ex.: 12, 15, 20-28).',
      'Para adicionar uma página por print: tire o print no computador, clique em "Colar Print" (ou aperte Ctrl+V) e salve como página de um catálogo.',
      'Você também pode acrescentar novas imagens/PDFs dentro de um catálogo já enviado clicando em "+ Imagem / PDF".',
      'Para remover um catálogo inteiro, clique em "Excluir catálogo" e confirme na própria tela.',
    ],
    dica: 'Você pode digitar intervalos na ordem que quiser (ex.: 10-7 traz 10, 9, 8 e 7 exatamente nessa sequência).',
  },
  {
    id: 'passo-3-selecionar',
    numero: '05',
    titulo: 'Passo 3 — Selecionar e colocar páginas em ordem',
    resumo:
      'Escolha quais páginas entram no catálogo final e organize a sequência exata em que elas vão aparecer no sumário e no PDF.',
    passos: [
      'Clique em qualquer miniatura para marcar (azul com o número 1º, 2º, 3º...) ou clique de novo para desmarcar.',
      'Use o campo "Marcar nºs" para selecionar várias páginas de uma vez (ex.: 1, 3, 5-8 ou 12-9).',
      'Para reordenar na faixa superior "Ordem escolhida": clique e arraste o cartão, clique nas setas < > ou escolha direto a posição (1º, 2º, 3º...).',
      'Quando tiver muitas páginas, clique em "Ver todas em grade" para visualizar e arrastar todas juntas sem rolar de lado.',
      'Você também pode arrastar uma página já selecionada direto na grade principal, usar as setas < > na barra azul do cartão ou pedir ao Assistente Virtual para mover ou trocar páginas de lugar.',
      'Use "Reservar página futura" para deixar uma página em espera já numerada no sumário.',
      'Para apagar definitivamente uma página do catálogo importado, clique no ícone de lixeira no canto superior esquerdo da miniatura.',
    ],
    dica: 'Clicar em "Selecionar todas" preserva a ordem das páginas que você já organizou e apenas acrescenta as que faltavam no final.',
  },
  {
    id: 'passo-4-gerar',
    numero: '06',
    titulo: 'Passo 4 — Identificação, nitidez, marca d\'água e ordem',
    resumo:
      'Revise a tipologia de cada página, elimine borrões e marcas d\'água, confira a ordem final e gere o PDF unificado.',
    passos: [
      'A leitura automática identifica os perfis de cada página. Clique em qualquer campo para digitar ou corrigir manualmente a tipologia.',
      'Arraste pela alça à esquerda de cada cartão (ou use as setas para cima/baixo, o seletor 1º, 2º... ou o Assistente Virtual) para ajustar a ordem também aqui. A mudança fica salva na hora.',
      'Mantenha "Nitidez automática" ativada para corrigir imagens e letras vermelhas borradas, ou clique em "Corrigir imagens agora".',
      'Mantenha "Remover marca d\'água" ativada para limpar carimbos e textos de fundo automaticamente (ou use "Modo forte" quando necessário).',
      'Se houver perfis repetidos, o aviso em amarelo permite remover as cópias extras com um clique.',
      'Use "Colorir códigos e pesos" para destacar automaticamente na cor escolhida, ou "Gerar 3D em todas" para adicionar miniatura 3D.',
      'Digite o nome do catálogo final e clique em "Visualizar antes de gerar" para conferir tudo antes de clicar no botão verde "GERAR CATÁLOGO GERAL".',
    ],
  },
  {
    id: 'preview-editor',
    numero: '07',
    titulo: 'Pré-visualização e editor da página',
    resumo:
      'Veja capa, sumário e cada página exatamente como sairão no PDF e faça ajustes manuais precisos sem alterar o arquivo original.',
    passos: [
      'Clique em qualquer página na lista lateral esquerda para abrir. Você também pode arrastar, usar as setas ou escolher a posição na lateral para reordenar.',
      'Altere a tipologia do cabeçalho no campo acima da página e ajuste o rodapé pelo botão "Rodapé".',
      'Clique em "Editar / Borracha / 3D" para abrir as ferramentas manuais sobre a página:',
      'Borracha: pinte ou arraste para apagar manchas, textos antigos ou defeitos.',
      'Selecionar / Recolorir: selecione a área do código ou peso para trocar cor de fundo, cor do texto, apagar ou escrever um novo valor.',
      'Texto: adicione textos novos na cor e tamanho desejados.',
      'Miniatura 3D: gere e posicione uma pequena imagem 3D ao lado do desenho do perfil.',
      'Use a barra rápida de IA acima da página (longe do rodapé) para pedir ajustes ou mover a página aberta (ex.: "Mova esta página para a 1ª posição" ou "Jogue para o final"). A tela acompanha a página movida automaticamente.',
    ],
  },
  {
    id: 'passo-5-baixar',
    numero: '08',
    titulo: 'Passo 5 — Baixar, salvar, adicionar páginas e unificar',
    resumo:
      'Baixe o PDF finalizado, reabra projetos anteriores, inclua novas linhas depois de pronto ou junte vários catálogos em um único arquivo.',
    passos: [
      'Após gerar, o catálogo fica salvo automaticamente em "Meus catálogos" neste computador.',
      'Clique em "Baixar PDF" para salvar o arquivo na pasta de downloads e renomeie quando quiser.',
      'Em "Meus catálogos", clique em "Abrir" para revisar, reordenar, editar páginas ou gerar uma nova versão.',
      'Clique em "+ Páginas" (ou abra o projeto e vá ao Passo 2) para incluir novas linhas ou páginas em um catálogo já gerado.',
      'Clique em "Unificar catálogos" para juntar dois ou mais catálogos salvos em um único PDF geral.',
    ],
  },
  {
    id: 'assistente-ia',
    numero: '09',
    titulo: 'Assistente Virtual (IA) — correções e mover páginas',
    resumo:
      'Um ajudante sempre acessível pelo botão circular azul no canto superior direito para tirar dúvidas, executar correções automáticas e mover ou trocar páginas de posição.',
    passos: [
      'Clique no pequeno círculo azul com ícone de robô no topo direito para abrir a janela compacta do assistente.',
      'A janela abre na parte superior direita (com o rodapé da tela livre para clicar em Enviar sem bloqueios). Use o botão de ampliar/reduzir no topo da janela quando quiser mais espaço.',
      'Escreva o pedido com suas palavras ou clique em uma das sugestões rápidas acima do campo de texto.',
      'Mover uma página: "Mova a página 5 para a 1ª posição", "Coloque a página 8 no início", "Jogue esta página para o final", "Suba a página 4 duas posições" ou "Desça a página 2 uma posição".',
      'Posicionar perto de outro perfil: "Coloque a veneziana antes da correr" ou "Passe a página 6 para depois da 2".',
      'Trocar e reorganizar: "Troque a página 2 com a 4", "Organize em ordem alfabética", "Agrupe por catálogo" ou "Volte para a ordem original".',
      'Correções automáticas: "Remova as marcas d\'água", "Corrija letras borradas", "Deixe só a tipologia no cabeçalho", "Colorir códigos e pesos", "Exclua a página 4" ou "Gerar catálogo geral".',
      'O assistente entende o número da ordem escolhida (1º, 2º...), o número da página final no PDF (contando capa e sumário) e o nome do perfil. Cada mudança fica salva na hora.',
    ],
    dica: 'Na pré-visualização antes de gerar, você pode pedir "Mova esta página para a 3ª posição" direto na barra acima da folha — a visualização continua mostrando a mesma página já no novo lugar.',
  },
  {
    id: 'manual-salvar-exportar',
    numero: '10',
    titulo: 'Como salvar, baixar e exportar este manual',
    resumo:
      'Guarde cópias personalizadas deste guia com o nome e as regras da sua empresa, visualize as páginas em PDF ou compartilhe com a equipe.',
    passos: [
      'Abra o manual a qualquer momento pelo botão "Manual" no menu superior ou na tela inicial e use a barra de busca para achar um assunto.',
      'Alterne entre "Ler" (leitura rápida), "Visualizar PDF" (prévia real de cada folha antes de baixar) e "Salvos" (personalização e cópias guardadas).',
      'Em "Salvos", preencha título, nome da empresa, linha de contato e anotações internas da sua equipe, depois clique em "Salvar" para manter neste computador.',
      'Clique em "Baixar PDF" para gerar e salvar o manual completo em A4 com capa, sumário numerado e suas anotações.',
      'Clique em "Exportar" para escolher entre PDF (.pdf), Word editável (.doc), página offline (.html), texto simples (.txt), guardar em "Meus catálogos", imprimir ou copiar o texto.',
    ],
  },
  {
    id: 'duvidas-rapidas',
    numero: '11',
    titulo: 'Soluções rápidas para problemas comuns',
    resumo:
      'Respostas diretas para as situações mais frequentes no dia a dia.',
    passos: [
      'A pasta parece vazia ao escolher arquivo: a seleção aceita todos os arquivos sem filtro. Verifique se está na pasta correta (Downloads, Documentos ou Área de Trabalho).',
      'Catálogo muito grande (300–400 páginas) demora para abrir: use o seletor de intervalo que aparece automaticamente para importar só as páginas necessárias, ou cole prints das páginas.',
      'Número antigo ainda aparece no rodapé: abra "Configurar rodapé" no Passo 4 ou na pré-visualização e aumente a altura da faixa branca (ex.: de 6% para 9%).',
      'Página fora de ordem: arraste o cartão, use as setas, escolha o número direto (1º, 2º...) ou peça ao Assistente Virtual (ex.: "Mova a página 5 para a 1ª posição", "Troque a 2 com a 4" ou "Volte para a ordem original"). O PDF sai exatamente na sequência mostrada.',
      'Quero limpar uma marca d\'água muito escura: no Passo 4, clique em "Modo forte" ou use a borracha na pré-visualização.',
      'Botão Enviar no assistente: a janela do assistente abre compacta no topo direito e a barra de IA da pré-visualização fica acima da folha, mantendo o botão Enviar sempre livre de ícones no canto inferior da tela.',
    ],
  },
];

export function carregarManualAtual(): ConfigManualPersonalizado {
  try {
    const bruto = localStorage.getItem(CHAVE_MANUAL_ATUAL);
    if (!bruto) return { ...MANUAL_PADRAO };
    const parsed = JSON.parse(bruto) as Partial<ConfigManualPersonalizado>;
    return {
      titulo: typeof parsed.titulo === 'string' && parsed.titulo.trim()
        ? parsed.titulo
        : MANUAL_PADRAO.titulo,
      empresa: typeof parsed.empresa === 'string' ? parsed.empresa : '',
      contato: typeof parsed.contato === 'string' ? parsed.contato : '',
      anotacoes: typeof parsed.anotacoes === 'string' ? parsed.anotacoes : '',
    };
  } catch {
    return { ...MANUAL_PADRAO };
  }
}

export function listarManuaisSalvos(): ManualSalvoLocal[] {
  try {
    const bruto = localStorage.getItem(CHAVE_MANUAIS_SALVOS);
    if (!bruto) return [];
    const arr = JSON.parse(bruto);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (item): item is ManualSalvoLocal =>
        Boolean(item) && typeof item.id === 'string' && typeof item.titulo === 'string',
    );
  } catch {
    return [];
  }
}

export function salvarManualLocal(
  config: ConfigManualPersonalizado,
  idExistente?: string,
): ManualSalvoLocal {
  const limpo: ConfigManualPersonalizado = {
    titulo: config.titulo.trim() || MANUAL_PADRAO.titulo,
    empresa: config.empresa.trim(),
    contato: config.contato.trim(),
    anotacoes: config.anotacoes.trim(),
  };

  try {
    localStorage.setItem(CHAVE_MANUAL_ATUAL, JSON.stringify(limpo));
  } catch {
    // ignora limite de armazenamento
  }

  const existentes = listarManuaisSalvos();
  const agora = new Date().toISOString();
  const registro: ManualSalvoLocal = {
    ...limpo,
    id: idExistente || `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    salvoEm: agora,
  };

  const atualizados = [
    registro,
    ...existentes.filter((m) => m.id !== registro.id),
  ].slice(0, 20);

  try {
    localStorage.setItem(CHAVE_MANUAIS_SALVOS, JSON.stringify(atualizados));
  } catch {
    // ignora limite de armazenamento
  }

  return registro;
}

export function excluirManualSalvoLocal(id: string): ManualSalvoLocal[] {
  const restantes = listarManuaisSalvos().filter((m) => m.id !== id);
  try {
    localStorage.setItem(CHAVE_MANUAIS_SALVOS, JSON.stringify(restantes));
  } catch {
    // ignora
  }
  return restantes;
}

function formatarDataPtBr(iso?: string): string {
  const dt = iso ? new Date(iso) : new Date();
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function nomeArquivoSeguro(titulo: string, extensao: string): string {
  const base = (titulo.trim() || 'Manual_de_Uso_Catalogo_Unificado')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_');
  return base.toLowerCase().endsWith(`.${extensao}`) ? base : `${base}.${extensao}`;
}

function normalizarWinAnsi(texto: string): string {
  return texto
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/[\u2192\u279C]/g, '->')
    .replace(/\u25C0/g, '<')
    .replace(/\u25B6/g, '>')
    .replace(/\u2191/g, '^')
    .replace(/\u2193/g, 'v')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function quebrarLinhasPdf(
  texto: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const limpo = normalizarWinAnsi(texto).trim();
  if (!limpo) return [];
  const paragrafos = limpo.split(/\r?\n/);
  const linhas: string[] = [];

  for (const par of paragrafos) {
    const palavras = par.trim().split(/\s+/).filter(Boolean);
    if (palavras.length === 0) {
      linhas.push('');
      continue;
    }
    let atual = '';
    for (const palavra of palavras) {
      const candidato = atual ? `${atual} ${palavra}` : palavra;
      if (font.widthOfTextAtSize(candidato, fontSize) <= maxWidth) {
        atual = candidato;
      } else {
        if (atual) linhas.push(atual);
        atual = palavra;
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}

/**
 * Gera um PDF A4 completo, limpo e pronto para impressão/compartilhamento do Manual de Uso.
 */
export async function gerarManualUsoPdfBytes(
  config: ConfigManualPersonalizado,
): Promise<{ bytes: Uint8Array; totalPaginas: number }> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const largura = 595.28;
  const altura = 841.89;
  const margemX = 46;
  const larguraUtil = largura - margemX * 2;
  const limiteInferior = 56;

  const corAzulEscuro = rgb(15 / 255, 37 / 255, 68 / 255);
  const corAzul = rgb(29 / 255, 78 / 255, 216 / 255);
  const corAzulClaro = rgb(239 / 255, 246 / 255, 255 / 255);
  const corAzulBorda = rgb(191 / 255, 219 / 255, 254 / 255);
  const corTexto = rgb(30 / 255, 41 / 255, 59 / 255);
  const corCinza = rgb(100 / 255, 116 / 255, 139 / 255);
  const corLinha = rgb(226 / 255, 232 / 255, 240 / 255);
  const corFundoDica = rgb(240 / 255, 253 / 255, 244 / 255);
  const corBordaDica = rgb(187 / 255, 247 / 255, 208 / 255);
  const corVerde = rgb(21 / 255, 128 / 255, 61 / 255);
  const corBranco = rgb(1, 1, 1);

  const paginas: PDFPage[] = [];
  const dataHoje = formatarDataPtBr();
  const tituloDoc = normalizarWinAnsi(config.titulo.trim() || MANUAL_PADRAO.titulo);
  const empresaDoc = normalizarWinAnsi(config.empresa.trim());
  const contatoDoc = normalizarWinAnsi(config.contato.trim());
  const anotacoesDoc = config.anotacoes.trim();

  const criarPaginaInterna = (): { page: PDFPage; y: number } => {
    const p = doc.addPage([largura, altura]);
    paginas.push(p);
    // Faixa discreta no topo
    p.drawRectangle({
      x: 0,
      y: altura - 38,
      width: largura,
      height: 38,
      color: corAzulEscuro,
    });
    p.drawText(tituloDoc.slice(0, 72), {
      x: margemX,
      y: altura - 23,
      size: 9.5,
      font: fontBold,
      color: corBranco,
    });
    const etiquetaDir = empresaDoc ? empresaDoc.slice(0, 32) : `Atualizado em ${dataHoje}`;
    const wDir = fontRegular.widthOfTextAtSize(etiquetaDir, 8.5);
    p.drawText(etiquetaDir, {
      x: largura - margemX - wDir,
      y: altura - 23,
      size: 8.5,
      font: fontRegular,
      color: rgb(203 / 255, 213 / 255, 225 / 255),
    });
    return { page: p, y: altura - 66 };
  };

  // --- PÁGINA 1: CAPA COMPACTA + SUMÁRIO ---
  const capa = doc.addPage([largura, altura]);
  paginas.push(capa);

  capa.drawRectangle({
    x: 0,
    y: altura - 210,
    width: largura,
    height: 210,
    color: corAzulEscuro,
  });
  capa.drawRectangle({
    x: 0,
    y: altura - 216,
    width: largura,
    height: 6,
    color: corAzul,
  });

  capa.drawText('GUIA PRATICO PASSO A PASSO', {
    x: margemX,
    y: altura - 66,
    size: 10,
    font: fontBold,
    color: rgb(147 / 255, 197 / 255, 253 / 255),
  });

  const linhasTitulo = quebrarLinhasPdf(tituloDoc, fontBold, 24, larguraUtil);
  let yCapa = altura - 102;
  for (const l of linhasTitulo.slice(0, 2)) {
    capa.drawText(l, {
      x: margemX,
      y: yCapa,
      size: 24,
      font: fontBold,
      color: corBranco,
    });
    yCapa -= 30;
  }

  const subtituloCapa = empresaDoc
    ? `${empresaDoc}  |  Gerado em ${dataHoje}`
    : `Instrucoes simples para montar, organizar, editar e baixar seu catalogo em PDF  |  ${dataHoje}`;
  const linhasSub = quebrarLinhasPdf(subtituloCapa, fontRegular, 11, larguraUtil);
  for (const l of linhasSub.slice(0, 2)) {
    capa.drawText(l, {
      x: margemX,
      y: yCapa - 4,
      size: 11,
      font: fontRegular,
      color: rgb(226 / 255, 232 / 255, 240 / 255),
    });
    yCapa -= 16;
  }

  // Caixa de resumo rápido dos 5 passos
  capa.drawRectangle({
    x: margemX,
    y: altura - 304,
    width: larguraUtil,
    height: 60,
    color: corAzulClaro,
    borderColor: corAzulBorda,
    borderWidth: 1,
  });
  capa.drawText('Resumo rapido dos 5 passos:', {
    x: margemX + 14,
    y: altura - 266,
    size: 10,
    font: fontBold,
    color: corAzul,
  });
  capa.drawText(
    '1. Envie capa e cabecalho   ->   2. Envie catalogos   ->   3. Escolha e ordene   ->   4. Revise e gere   ->   5. Baixe o PDF',
    {
      x: margemX + 14,
      y: altura - 286,
      size: 9.2,
      font: fontRegular,
      color: corTexto,
    },
  );

  // Sumário (números de página preenchidos depois!)
  capa.drawText('CONTEUDO DESTE MANUAL', {
    x: margemX,
    y: altura - 344,
    size: 11.5,
    font: fontBold,
    color: corAzulEscuro,
  });
  capa.drawLine({
    start: { x: margemX, y: altura - 352 },
    end: { x: largura - margemX, y: altura - 352 },
    thickness: 1,
    color: corLinha,
  });

  // Renderiza as seções a partir da página 2
  const paginaPorSecao = new Map<string, number>();
  let { page, y } = criarPaginaInterna();

  const garantirEspaco = (alturaNecessaria: number) => {
    if (y - alturaNecessaria < limiteInferior) {
      const nova = criarPaginaInterna();
      page = nova.page;
      y = nova.y;
    }
  };

  for (const sec of SECOES_MANUAL_USO) {
    const linhasResumo = quebrarLinhasPdf(sec.resumo, fontRegular, 10, larguraUtil);
    const alturaCabSecao = 32 + linhasResumo.length * 14 + 28;
    garantirEspaco(alturaCabSecao);

    paginaPorSecao.set(sec.id, paginas.length);

    // Badge número da seção
    page.drawRectangle({
      x: margemX,
      y: y - 16,
      width: 28,
      height: 20,
      color: corAzul,
    });
    const wNum = fontBold.widthOfTextAtSize(sec.numero, 10);
    page.drawText(sec.numero, {
      x: margemX + (28 - wNum) / 2,
      y: y - 9.5,
      size: 10,
      font: fontBold,
      color: corBranco,
    });

    page.drawText(normalizarWinAnsi(sec.titulo), {
      x: margemX + 36,
      y: y - 10,
      size: 13.5,
      font: fontBold,
      color: corAzulEscuro,
    });

    y -= 26;
    page.drawLine({
      start: { x: margemX, y },
      end: { x: largura - margemX, y },
      thickness: 0.75,
      color: corLinha,
    });
    y -= 15;

    for (const lr of linhasResumo) {
      page.drawText(lr, {
        x: margemX,
        y,
        size: 10,
        font: fontRegular,
        color: corCinza,
      });
      y -= 14;
    }
    y -= 6;

    // Passos numerados/marcados
    for (let i = 0; i < sec.passos.length; i++) {
      const linhasPasso = quebrarLinhasPdf(sec.passos[i], fontRegular, 10, larguraUtil - 22);
      const alturaPasso = linhasPasso.length * 14 + 6;
      garantirEspaco(alturaPasso);

      // Marcador azul
      page.drawCircle({
        x: margemX + 7,
        y: y + 3.2,
        size: 2.6,
        color: corAzul,
      });

      for (const lp of linhasPasso) {
        page.drawText(lp, {
          x: margemX + 18,
          y,
          size: 10,
          font: fontRegular,
          color: corTexto,
        });
        y -= 14;
      }
      y -= 4;
    }

    if (sec.dica) {
      const linhasDica = quebrarLinhasPdf(`Dica: ${sec.dica}`, fontRegular, 9.5, larguraUtil - 24);
      const alturaBox = linhasDica.length * 13.5 + 16;
      garantirEspaco(alturaBox + 8);
      page.drawRectangle({
        x: margemX,
        y: y - alturaBox + 10,
        width: larguraUtil,
        height: alturaBox,
        color: corFundoDica,
        borderColor: corBordaDica,
        borderWidth: 0.9,
      });
      let yDica = y - 6;
      for (const ld of linhasDica) {
        page.drawText(ld, {
          x: margemX + 12,
          y: yDica,
          size: 9.5,
          font: ld.startsWith('Dica:') ? fontBold : fontRegular,
          color: corVerde,
        });
        yDica -= 13.5;
      }
      y -= alturaBox + 4;
    }

    y -= 18;
  }

  // Seção opcional de anotações salvas pelo usuário
  const numeroAnotacoes = String(SECOES_MANUAL_USO.length + 1).padStart(2, '0');
  let pagAnotacoes: number | null = null;
  if (anotacoesDoc) {
    const linhasNotas = quebrarLinhasPdf(anotacoesDoc, fontRegular, 10, larguraUtil - 24);
    garantirEspaco(90);
    pagAnotacoes = paginas.length;

    page.drawRectangle({
      x: margemX,
      y: y - 16,
      width: 28,
      height: 20,
      color: corVerde,
    });
    const wNotaNum = fontBold.widthOfTextAtSize(numeroAnotacoes, 10);
    page.drawText(numeroAnotacoes, {
      x: margemX + (28 - wNotaNum) / 2,
      y: y - 9.5,
      size: 10,
      font: fontBold,
      color: corBranco,
    });
    page.drawText('Anotacoes e observacoes salvas', {
      x: margemX + 36,
      y: y - 10,
      size: 13.5,
      font: fontBold,
      color: corAzulEscuro,
    });
    y -= 34;

    for (const ln of linhasNotas) {
      garantirEspaco(16);
      if (ln) {
        page.drawText(ln, {
          x: margemX + 8,
          y,
          size: 10,
          font: fontRegular,
          color: corTexto,
        });
      }
      y -= 14.5;
    }
  }

  // Preenche o Sumário na página 1 com os números reais de página
  let ySum = altura - 376;
  const entradasSum = [
    ...SECOES_MANUAL_USO.map((s) => ({
      num: s.numero,
      titulo: normalizarWinAnsi(s.titulo),
      pag: paginaPorSecao.get(s.id) ?? 2,
    })),
    ...(pagAnotacoes
      ? [{ num: numeroAnotacoes, titulo: 'Anotacoes e observacoes salvas', pag: pagAnotacoes }]
      : []),
  ];
  const passoSum = entradasSum.length > 10 ? 25 : 28;

  for (const ent of entradasSum) {
    capa.drawText(ent.num, {
      x: margemX,
      y: ySum,
      size: 10.2,
      font: fontBold,
      color: corAzul,
    });
    capa.drawText(ent.titulo, {
      x: margemX + 28,
      y: ySum,
      size: 10.2,
      font: fontRegular,
      color: corTexto,
    });
    const pagStr = `Pag. ${ent.pag}`;
    const wPag = fontBold.widthOfTextAtSize(pagStr, 9.8);
    capa.drawText(pagStr, {
      x: largura - margemX - wPag,
      y: ySum,
      size: 9.8,
      font: fontBold,
      color: corAzulEscuro,
    });
    capa.drawLine({
      start: { x: margemX, y: ySum - 8 },
      end: { x: largura - margemX, y: ySum - 8 },
      thickness: 0.5,
      color: corLinha,
    });
    ySum -= passoSum;
  }

  if (contatoDoc) {
    capa.drawRectangle({
      x: margemX,
      y: 74,
      width: larguraUtil,
      height: 36,
      color: rgb(248 / 255, 250 / 255, 252 / 255),
      borderColor: corLinha,
      borderWidth: 0.8,
    });
    capa.drawText(`Contato: ${contatoDoc.slice(0, 92)}`, {
      x: margemX + 12,
      y: 88,
      size: 9.2,
      font: fontRegular,
      color: corCinza,
    });
  }

  // Rodapé em todas as páginas
  const totalPaginas = paginas.length;
  for (let i = 0; i < totalPaginas; i++) {
    const p = paginas[i];
    p.drawLine({
      start: { x: margemX, y: 38 },
      end: { x: largura - margemX, y: 38 },
      thickness: 0.6,
      color: corLinha,
    });
    const rodEsq = contatoDoc
      ? `${tituloDoc.slice(0, 42)}  |  ${contatoDoc.slice(0, 42)}`
      : `${tituloDoc.slice(0, 70)}  |  ${dataHoje}`;
    p.drawText(rodEsq, {
      x: margemX,
      y: 23,
      size: 8.2,
      font: fontRegular,
      color: corCinza,
    });
    const rodDir = `Pagina ${i + 1} de ${totalPaginas}`;
    const wRd = fontBold.widthOfTextAtSize(rodDir, 8.2);
    p.drawText(rodDir, {
      x: largura - margemX - wRd,
      y: 23,
      size: 8.2,
      font: fontBold,
      color: corCinza,
    });
  }

  const bytes = await doc.save();
  return { bytes: new Uint8Array(bytes), totalPaginas };
}

function escaparHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function montarManualTexto(config: ConfigManualPersonalizado): string {
  const titulo = config.titulo.trim() || MANUAL_PADRAO.titulo;
  const linhas: string[] = [
    titulo.toUpperCase(),
    '='.repeat(Math.min(72, titulo.length)),
  ];
  if (config.empresa.trim()) linhas.push(`Empresa: ${config.empresa.trim()}`);
  if (config.contato.trim()) linhas.push(`Contato: ${config.contato.trim()}`);
  linhas.push(`Atualizado em: ${formatarDataPtBr()}`);
  linhas.push('');

  for (const sec of SECOES_MANUAL_USO) {
    linhas.push(`${sec.numero}. ${sec.titulo}`);
    linhas.push(sec.resumo);
    for (const passo of sec.passos) {
      linhas.push(`  - ${passo}`);
    }
    if (sec.dica) {
      linhas.push(`  * Dica: ${sec.dica}`);
    }
    linhas.push('');
  }

  if (config.anotacoes.trim()) {
    const numNota = String(SECOES_MANUAL_USO.length + 1).padStart(2, '0');
    linhas.push(`${numNota}. Anotações e observações salvas`);
    linhas.push(config.anotacoes.trim());
    linhas.push('');
  }

  return linhas.join('\n');
}

export function montarManualHtml(config: ConfigManualPersonalizado): string {
  const titulo = escaparHtml(config.titulo.trim() || MANUAL_PADRAO.titulo);
  const empresa = escaparHtml(config.empresa.trim());
  const contato = escaparHtml(config.contato.trim());
  const anotacoes = escaparHtml(config.anotacoes.trim()).replace(/\r?\n/g, '<br/>');
  const dataHoje = escaparHtml(formatarDataPtBr());

  const blocos = SECOES_MANUAL_USO.map((sec) => {
    const passosHtml = sec.passos
      .map((p) => `<li style="margin:6px 0;line-height:1.55;">${escaparHtml(p)}</li>`)
      .join('');
    const dicaHtml = sec.dica
      ? `<div style="margin-top:10px;padding:10px 14px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;color:#15803D;font-size:13px;"><strong>Dica:</strong> ${escaparHtml(sec.dica)}</div>`
      : '';
    return `
      <section style="margin:24px 0;padding-bottom:18px;border-bottom:1px solid #E2E8F0;page-break-inside:avoid;">
        <h2 style="margin:0 0 6px;font-size:18px;color:#0F2544;">
          <span style="display:inline-block;background:#1D4ED8;color:#fff;font-size:12px;padding:2px 8px;border-radius:4px;margin-right:8px;vertical-align:middle;">${escaparHtml(sec.numero)}</span>
          ${escaparHtml(sec.titulo)}
        </h2>
        <p style="margin:4px 0 10px;color:#475569;font-size:14px;">${escaparHtml(sec.resumo)}</p>
        <ul style="margin:0;padding-left:20px;color:#1E293B;font-size:14px;">${passosHtml}</ul>
        ${dicaHtml}
      </section>
    `;
  }).join('');

  const numNotaHtml = String(SECOES_MANUAL_USO.length + 1).padStart(2, '0');
  const notasHtml = anotacoes
    ? `
      <section style="margin:24px 0;padding:16px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;page-break-inside:avoid;">
        <h2 style="margin:0 0 8px;font-size:17px;color:#0F2544;">${numNotaHtml}. Anotações e observações salvas</h2>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#1E293B;">${anotacoes}</p>
      </section>
    `
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${titulo}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1E293B; background: #FFFFFF; margin: 0; padding: 28px; }
  .wrap { max-width: 780px; margin: 0 auto; }
  .hero { background: #0F2544; color: #FFFFFF; padding: 26px 28px; border-radius: 10px; border-bottom: 5px solid #1D4ED8; }
  .hero h1 { margin: 6px 0 6px; font-size: 24px; }
  .hero p { margin: 0; color: #CBD5E1; font-size: 13.5px; }
  .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #CBD5E1; font-size: 12px; color: #64748B; display: flex; justify-content: space-between; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div style="font-size:11px;font-weight:bold;letter-spacing:1px;color:#93C5FD;text-transform:uppercase;">Guia prático passo a passo</div>
      <h1>${titulo}</h1>
      <p>${empresa ? `${empresa} · ` : ''}Atualizado em ${dataHoje}</p>
    </div>
    ${blocos}
    ${notasHtml}
    <div class="footer">
      <span>${titulo}${contato ? ` · ${contato}` : ''}</span>
      <span>${dataHoje}</span>
    </div>
  </div>
</body>
</html>`;
}

function dispararDownloadTexto(conteudo: string, nomeArquivo: string, mime: string): void {
  const blob = new Blob([`\uFEFF${conteudo}`], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function baixarManualPdf(config: ConfigManualPersonalizado): Promise<number> {
  const { bytes, totalPaginas } = await gerarManualUsoPdfBytes(config);
  dispararDownloadPdf(bytes, config.titulo.trim() || 'Manual_de_Uso_Catalogo_Unificado');
  return totalPaginas;
}

export function exportarManualHtml(config: ConfigManualPersonalizado): void {
  const html = montarManualHtml(config);
  dispararDownloadTexto(html, nomeArquivoSeguro(config.titulo, 'html'), 'text/html');
}

export function exportarManualWord(config: ConfigManualPersonalizado): void {
  const html = montarManualHtml(config);
  dispararDownloadTexto(html, nomeArquivoSeguro(config.titulo, 'doc'), 'application/msword');
}

export function exportarManualTexto(config: ConfigManualPersonalizado): void {
  const txt = montarManualTexto(config);
  dispararDownloadTexto(txt, nomeArquivoSeguro(config.titulo, 'txt'), 'text/plain');
}

export function imprimirManualSemPopup(config: ConfigManualPersonalizado): void {
  const html = montarManualHtml(config);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const limpar = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      limpar();
    }
  };

  iframe.srcdoc = html;
}
