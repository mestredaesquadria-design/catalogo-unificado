import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from 'pdf-lib';
import type {
  CatalogoImportado,
  ConfigFormatoLinha,
  ConfigRodape,
  DadosIdentificacaoPagina,
  EdicaoPagina,
  EstiloSeloCodigo,
  FamiliaFontePadrao,
  ModeloPdf,
} from '../types/catalogo';
import { dataUrlParaBytes } from './melhorarNitidezService';
import {
  calcularMascaraMarcaDaguaCatalogo,
  removerAnotacoesMarcaDaguaDaPagina,
  renderizarPaginaEmCanvas,
  restaurarPaginaPdfComoPng,
} from './catalogoPdfService';
import { aplicarEdicoesNoCanvas, temEdicaoNaPagina } from './edicaoPaginaService';

export const SELO_CODIGO_PADRAO: EstiloSeloCodigo = {
  ativo: true,
  corFundo: '#1D4ED8',
  corTexto: '#FFFFFF',
  posicao: 'esquerda',
};

export const RODAPE_PADRAO: ConfigRodape = {
  cobrirRodapeAntigo: true,
  alturaCoberturaPct: 6,
  mostrarContato: false,
  email: '',
  telefone: '',
  endereco: '',
  textoPersonalizado: '',
  tamanhoFonte: 8.5,
  corTexto: '#334155',
  corFundo: '#FFFFFF',
  mostrarLinhaDivisoria: true,
  mostrarNumeroPagina: false,
};

const REGEX_COR_HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;

export function resolverSeloCodigo(
  selo?: Partial<EstiloSeloCodigo> | null,
): EstiloSeloCodigo {
  if (!selo) return { ...SELO_CODIGO_PADRAO };
  const corFundo =
    typeof selo.corFundo === 'string' && REGEX_COR_HEX.test(selo.corFundo.trim())
      ? selo.corFundo.trim().toUpperCase()
      : SELO_CODIGO_PADRAO.corFundo;
  const corTexto =
    typeof selo.corTexto === 'string' && REGEX_COR_HEX.test(selo.corTexto.trim())
      ? selo.corTexto.trim().toUpperCase()
      : SELO_CODIGO_PADRAO.corTexto;
  const posicao = selo.posicao === 'direita' ? 'direita' : 'esquerda';
  const ativo = typeof selo.ativo === 'boolean' ? selo.ativo : SELO_CODIGO_PADRAO.ativo;
  return { ativo, corFundo, corTexto, posicao };
}

export function resolverRodape(r?: Partial<ConfigRodape> | null): ConfigRodape {
  if (!r) return { ...RODAPE_PADRAO };
  const corTexto =
    typeof r.corTexto === 'string' && REGEX_COR_HEX.test(r.corTexto.trim())
      ? r.corTexto.trim().toUpperCase()
      : RODAPE_PADRAO.corTexto;
  const corFundo =
    typeof r.corFundo === 'string' && REGEX_COR_HEX.test(r.corFundo.trim())
      ? r.corFundo.trim().toUpperCase()
      : RODAPE_PADRAO.corFundo;
  const alturaRaw = Number(r.alturaCoberturaPct);
  const alturaCoberturaPct = Number.isFinite(alturaRaw)
    ? Math.max(2, Math.min(16, alturaRaw))
    : RODAPE_PADRAO.alturaCoberturaPct;
  const tamRaw = Number(r.tamanhoFonte);
  const tamanhoFonte = Number.isFinite(tamRaw)
    ? Math.max(6.5, Math.min(14, tamRaw))
    : RODAPE_PADRAO.tamanhoFonte;

  return {
    cobrirRodapeAntigo:
      typeof r.cobrirRodapeAntigo === 'boolean'
        ? r.cobrirRodapeAntigo
        : RODAPE_PADRAO.cobrirRodapeAntigo,
    alturaCoberturaPct,
    mostrarContato:
      typeof r.mostrarContato === 'boolean' ? r.mostrarContato : RODAPE_PADRAO.mostrarContato,
    email: typeof r.email === 'string' ? r.email.trim() : '',
    telefone: typeof r.telefone === 'string' ? r.telefone.trim() : '',
    endereco: typeof r.endereco === 'string' ? r.endereco.trim() : '',
    textoPersonalizado:
      typeof r.textoPersonalizado === 'string' ? r.textoPersonalizado.trim() : '',
    tamanhoFonte,
    corTexto,
    corFundo,
    mostrarLinhaDivisoria:
      typeof r.mostrarLinhaDivisoria === 'boolean'
        ? r.mostrarLinhaDivisoria
        : RODAPE_PADRAO.mostrarLinhaDivisoria,
    mostrarNumeroPagina:
      typeof r.mostrarNumeroPagina === 'boolean'
        ? r.mostrarNumeroPagina
        : RODAPE_PADRAO.mostrarNumeroPagina,
  };
}

export function formatarTextoRodape(r: ConfigRodape, override?: string): string {
  if (override !== undefined && override.trim()) {
    return override.trim();
  }
  if (r.textoPersonalizado?.trim()) {
    return r.textoPersonalizado.trim();
  }
  const partes: string[] = [];
  if (r.telefone.trim()) partes.push(r.telefone.trim());
  if (r.email.trim()) partes.push(r.email.trim());
  if (r.endereco.trim()) partes.push(r.endereco.trim());
  return partes.join('  •  ');
}

export function limparNomeLinha(texto?: string): string {
  if (!texto) return '';
  return texto
    .replace(/^\s*linha\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferirLinhaDoCatalogo(catalogoNome: string): string {
  const base = catalogoNome
    .replace(/\.pdf$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base || /^p[aá]gina reservada$/i.test(base)) return '';

  const matchLinha = base.match(/\blinha\s+([a-zA-ZÀ-ÿ0-9][\wÀ-ÿ\s.-]{0,36})/i);
  if (matchLinha?.[1]) {
    return matchLinha[1].replace(/\s*[-—–|•].*$/, '').trim();
  }

  const semPrefixo = base
    .replace(/^(cat[aá]logo|perfis|tabela)\s+(de\s+|da\s+|do\s+)?/i, '')
    .replace(/^linha\s+/i, '')
    .trim();

  if (!semPrefixo || semPrefixo.length > 38) return '';
  return semPrefixo;
}

export function extrairCodigoPerfil(perfil?: string): string {
  const limpo = (perfil ?? '').replace(/\s+/g, ' ').trim();
  if (!limpo || /^sem identifica[cç][aã]o$/i.test(limpo)) return '';

  const partePrincipal = limpo.split(/\s+[—–-]\s+/)[0]?.trim() || limpo;
  const semDoisPontos = partePrincipal.includes(':')
    ? partePrincipal.split(':')[0].trim() || partePrincipal
    : partePrincipal;

  if (semDoisPontos.length <= 24) return semDoisPontos;
  const corte = semDoisPontos.slice(0, 24);
  const ultimoEspaco = corte.lastIndexOf(' ');
  return (ultimoEspaco >= 8 ? corte.slice(0, ultimoEspaco) : corte).trim();
}

export interface ItemMontagemPagina {
  pageId: string;
  catalogoId: string;
  catalogoNome: string;
  numeroPaginaOriginal: number;
  perfil: string;
  linha?: string;
  linhaManualCompleta?: string;
  usarLinhaManual?: boolean;
  /** Quando true, gera uma página reservada (futura) mantendo cabeçalho e numeração */
  ehReservada?: boolean;
  observacaoReservada?: string;
}

export function hexParaRgb(hex: string): { r: number; g: number; b: number } {
  const limpo = hex.replace('#', '').trim();
  if (limpo.length === 3) {
    const r = parseInt(limpo[0] + limpo[0], 16) || 0;
    const g = parseInt(limpo[1] + limpo[1], 16) || 0;
    const b = parseInt(limpo[2] + limpo[2], 16) || 0;
    return { r: r / 255, g: g / 255, b: b / 255 };
  }
  const r = parseInt(limpo.slice(0, 2), 16);
  const g = parseInt(limpo.slice(2, 4), 16);
  const b = parseInt(limpo.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { r: 0.08, g: 0.12, b: 0.2 };
  }
  return { r: r / 255, g: g / 255, b: b / 255 };
}

/**
 * Converte texto para caracteres suportados com segurança pelas fontes padrão do PDF (WinAnsi),
 * preservando acentos do português e o separador "•".
 */
export function sanitizarTextoPdf(texto: string): string {
  const normalizado = texto
    .replace(/\u00A0/g, ' ')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[·▪■◆●]/g, '•')
    .replace(/×/g, 'x')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let seguro = '';
  for (const ch of normalizado) {
    const code = ch.charCodeAt(0);
    if (
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      ch === '•' ||
      ch === '€'
    ) {
      seguro += ch;
    }
  }
  return seguro;
}

export function formatarLinhaCabecalho(
  padrao: string,
  valores: { perfil: string; catalogo: string; pagina: number | string; linha?: string },
): string {
  const perfilVal = valores.perfil.trim() || 'Sem identificação';
  const catalogoVal = valores.catalogo.trim() || 'Catálogo';
  const paginaVal = String(valores.pagina);
  const linhaVal = limparNomeLinha(valores.linha);

  let texto = padrao;
  if (linhaVal) {
    texto = texto.replace(/\{linha\}/gi, linhaVal);
  } else {
    // Remove "Linha {linha}" ou "{linha}" junto com separador solto quando não houver linha informada
    texto = texto
      .replace(/(?:^|\s*[•|—–/-]\s*)(?:linha\s*)?\{linha\}(?=\s*[•|—–/-]\s*|\s*$)/gi, ' ')
      .replace(/(?:linha\s+)?\{linha\}/gi, ' ')
      .replace(/\{linha\}/gi, '');
  }

  return texto
    .replace(/\{perfil\}/gi, perfilVal)
    .replace(/\{catalogo\}/gi, catalogoVal)
    .replace(/\{pagina\}/gi, paginaVal)
    .replace(/\s*[•|]\s*[•|]\s*/g, ' • ')
    .replace(/\s+/g, ' ')
    .replace(/^[•|—–/-]+\s*/, '')
    .replace(/\s*[•|—–/-]+$/, '')
    .trim();
}

export function resolverLinhaPagina(
  padrao: string,
  dados: DadosIdentificacaoPagina | undefined,
  catalogoNome: string,
  numeroPaginaFinal: number,
  fallbackPerfil = '',
  fallbackLinha = '',
): string {
  const linhaExplicitamenteLimpa =
    dados?.status === 'manual' && dados.linha !== undefined && !dados.linha.trim();
  const linhaVal = linhaExplicitamenteLimpa
    ? ''
    : dados?.linha?.trim() || fallbackLinha || inferirLinhaDoCatalogo(catalogoNome);

  if (dados?.usarLinhaManual && dados.linhaManualCompleta.trim()) {
    return dados.linhaManualCompleta
      .replace(/\{pagina\}/gi, String(numeroPaginaFinal))
      .replace(/\{catalogo\}/gi, catalogoNome)
      .replace(/\{linha\}/gi, limparNomeLinha(linhaVal))
      .replace(/\{perfil\}/gi, dados.perfil?.trim() || fallbackPerfil)
      .replace(/\s+/g, ' ')
      .trim();
  }
  return formatarLinhaCabecalho(padrao, {
    perfil: dados?.perfil?.trim() || fallbackPerfil,
    catalogo: catalogoNome,
    pagina: numeroPaginaFinal,
    linha: linhaVal,
  });
}

function selecionarFontePadrao(
  familia: FamiliaFontePadrao,
  negrito: boolean,
): StandardFonts {
  if (familia === 'serif') {
    return negrito ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  }
  if (familia === 'mono') {
    return negrito ? StandardFonts.CourierBold : StandardFonts.Courier;
  }
  return negrito ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
}

function truncarTextoParaLargura(
  texto: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string {
  const limpo = sanitizarTextoPdf(texto);
  if (font.widthOfTextAtSize(limpo, fontSize) <= maxWidth) {
    return limpo;
  }
  let atual = limpo;
  while (atual.length > 3) {
    atual = atual.slice(0, -1).trimEnd();
    const candidato = `${atual}...`;
    if (font.widthOfTextAtSize(candidato, fontSize) <= maxWidth) {
      return candidato;
    }
  }
  return limpo.slice(0, 3);
}

/**
 * Calcula a altura total (em % da página) ocupada pelo cabeçalho + faixa da linha.
 */
export function calcularAlturaCabecalhoPct(
  modelo: Pick<ModeloPdf, 'areaCabecalho' | 'paginaCabecalhoAltura' | 'paginaCabecalhoLargura' | 'estilo'>,
  formato: Pick<ConfigFormatoLinha, 'posicao' | 'seloCodigo'>,
): number {
  const pageW = modelo.paginaCabecalhoLargura || 595.28;
  const pageH = modelo.paginaCabecalhoAltura || 841.89;
  const cropW = Math.max(1, modelo.areaCabecalho.largura * pageW);
  const cropH = Math.max(1, modelo.areaCabecalho.altura * pageH);
  const headerH = Math.min(pageH * 0.3, pageW * (cropH / cropW));
  const selo = resolverSeloCodigo(formato.seloCodigo);
  const faixaExtra =
    formato.posicao === 'faixa-abaixo'
      ? selo.ativo
        ? Math.max(25, modelo.estilo.tamanhoFonte * 2.5)
        : Math.max(22, modelo.estilo.tamanhoFonte * 2.25)
      : 0;
  return Number((((headerH + faixaExtra) / pageH) * 100).toFixed(1));
}

/**
 * Calcula quantas páginas o Sumário vai ocupar para que os números de página
 * mostrados no Passo 4 sejam exatamente iguais aos do PDF final.
 */
export function calcularQuantidadePaginasSumario(
  totalPaginasPerfis: number,
  modelo: ModeloPdf,
  formato: ConfigFormatoLinha,
): number {
  if (totalPaginasPerfis <= 0) return 1;
  const pageW = modelo.paginaCabecalhoLargura || 595.28;
  const pageH = modelo.paginaCabecalhoAltura || 841.89;
  const cropW = Math.max(1, modelo.areaCabecalho.largura * pageW);
  const cropH = Math.max(1, modelo.areaCabecalho.altura * pageH);
  const headerH = Math.min(pageH * 0.3, pageW * (cropH / cropW));
  const selo = resolverSeloCodigo(formato.seloCodigo);
  const faixaExtra =
    formato.posicao === 'faixa-abaixo'
      ? selo.ativo
        ? Math.max(25, modelo.estilo.tamanhoFonte * 2.5)
        : Math.max(22, modelo.estilo.tamanhoFonte * 2.25)
      : 0;
  const topoConteudo = headerH + faixaExtra + 92;
  const rodape = 54;
  const alturaLinha = 24;
  const linhasPorPagina = Math.max(6, Math.floor((pageH - topoConteudo - rodape) / alturaLinha));
  return Math.max(1, Math.ceil(totalPaginasPerfis / linhasPorPagina));
}

export async function montarCatalogoGeralPdf(params: {
  modelo: ModeloPdf;
  formato: ConfigFormatoLinha;
  catalogos: Array<Pick<CatalogoImportado, 'id' | 'bytes'> & Partial<Pick<CatalogoImportado, 'ehExemplo' | 'paginas'>>>;
  itens: ItemMontagemPagina[];
  tituloCatalogo: string;
  /** Altura percentual do cabeçalho anterior (quando estiver atualizando um projeto existente) */
  alturaCabecalhoAnteriorPct?: number;
  /** PNGs já restaurados em memória (pageId -> bytes PNG) */
  paginasCorrigidasPng?: Record<string, Uint8Array>;
  /** Edições visuais não-destrutivas por página (borracha, cores de código/peso, textos, 3D, imagens) */
  edicoesPorPagina?: Record<string, EdicaoPagina>;
  onProgresso?: (mensagem: string, percentual: number) => void;
}): Promise<{
  bytes: Uint8Array;
  totalPaginas: number;
  paginasSumario: number;
  paginasPerfis: number;
  paginasReservadasCount: number;
  recalculouConteudo: boolean;
  paginasNitidezCorrigidas: number;
  paginasMarcaDaguaRemovida: number;
}> {
  const {
    modelo,
    formato,
    catalogos,
    itens,
    tituloCatalogo,
    alturaCabecalhoAnteriorPct,
    paginasCorrigidasPng,
    edicoesPorPagina,
    onProgresso,
  } = params;

  const rodapeCfg = resolverRodape(formato.rodape);
  const corRodapeTexto = hexParaRgb(rodapeCfg.corTexto);
  const corRodapeFundo = hexParaRgb(rodapeCfg.corFundo);

  onProgresso?.('Preparando a capa do modelo...', 8);

  const finalDoc = await PDFDocument.create();
  finalDoc.setTitle(sanitizarTextoPdf(tituloCatalogo || 'Catálogo Geral'));
  finalDoc.setCreator('Catálogo Unificado');
  finalDoc.setCreationDate(new Date());

  const modeloDoc = await PDFDocument.load(new Uint8Array(modelo.bytes), {
    ignoreEncryption: true,
  });

  const fonteLinha = await finalDoc.embedFont(
    selecionarFontePadrao(modelo.estilo.familiaFonte, modelo.estilo.negrito),
  );
  const fonteTitulo = await finalDoc.embedFont(
    selecionarFontePadrao(modelo.estilo.familiaFonte, true),
  );
  const fonteCorpo = await finalDoc.embedFont(
    selecionarFontePadrao(modelo.estilo.familiaFonte, false),
  );

  const fonteCabReg = await finalDoc.embedFont(StandardFonts.Helvetica);
  const fonteCabBold = await finalDoc.embedFont(StandardFonts.HelveticaBold);
  const fonteCabItal = await finalDoc.embedFont(StandardFonts.HelveticaOblique);
  const fonteCabBoldItal = await finalDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  const removerMdAuto = formato.removerMarcaDaguaAutomatico !== false;
  if (removerMdAuto && !modelo.ehExemplo) {
    removerAnotacoesMarcaDaguaDaPagina(modeloDoc, modeloDoc.getPage(0));
  }

  // 1. CAPA (página 1 do modelo — usa PNG restaurado nítido se a capa original estava borrada ou com marca d'água)
  const capaOrigemSize = modeloDoc.getPage(0).getSize();
  let capaEmbedPng: PDFImage | null = null;
  if (
    (modelo.capaNitidezAtiva || modelo.capaMarcaDaguaRemovida) &&
    modelo.capaCorrigidaPngBase64
  ) {
    try {
      capaEmbedPng = await finalDoc.embedPng(dataUrlParaBytes(modelo.capaCorrigidaPngBase64));
    } catch {
      capaEmbedPng = null;
    }
  }
  if (capaEmbedPng) {
    const capaPage = finalDoc.addPage([capaOrigemSize.width, capaOrigemSize.height]);
    capaPage.drawImage(capaEmbedPng, {
      x: 0,
      y: 0,
      width: capaOrigemSize.width,
      height: capaOrigemSize.height,
    });
  } else {
    const [capaCopiada] = await finalDoc.copyPages(modeloDoc, [0]);
    finalDoc.addPage(capaCopiada);
  }

  // Prepara recorte do CABEÇALHO do modelo (PNG restaurado em alta resolução ou recorte vetorial original)
  const indicePaginaCab = Math.max(
    0,
    Math.min(modeloDoc.getPageCount() - 1, modelo.paginaCabecalho - 1),
  );
  const paginaOrigemCab = modeloDoc.getPage(indicePaginaCab);
  const { width: modW, height: modH } = paginaOrigemCab.getSize();

  const cropLeft = Math.max(0, modelo.areaCabecalho.x * modW);
  const cropRight = Math.min(modW, (modelo.areaCabecalho.x + modelo.areaCabecalho.largura) * modW);
  const cropTop = Math.min(modH, modH - modelo.areaCabecalho.y * modH);
  const cropBottom = Math.max(
    0,
    modH - (modelo.areaCabecalho.y + modelo.areaCabecalho.altura) * modH,
  );

  const recorteCabecalho = await finalDoc.embedPage(paginaOrigemCab, {
    left: cropLeft,
    bottom: cropBottom,
    right: Math.max(cropLeft + 10, cropRight),
    top: Math.max(cropBottom + 10, cropTop),
  });

  let cabecalhoEmbedPng: PDFImage | null = null;
  if (modelo.cabecalhoNitidezAtiva && modelo.cabecalhoCorrigidoPngBase64) {
    try {
      cabecalhoEmbedPng = await finalDoc.embedPng(
        dataUrlParaBytes(modelo.cabecalhoCorrigidoPngBase64),
      );
    } catch {
      cabecalhoEmbedPng = null;
    }
  }

  const blocosTextoCabecalhoAtivos = (modelo.cabecalhoTextosCorrigidos ?? []).filter(
    (b) => b.ativo && b.texto.trim(),
  );

  const corFundoCab = hexParaRgb(modelo.estilo.corFundo);
  const corTextoCab = hexParaRgb(modelo.estilo.corTexto);
  const corFundoFaixa = hexParaRgb(modelo.estilo.corFundoFaixa);
  const corBordaFaixa = hexParaRgb(modelo.estilo.corBordaFaixa);
  const seloConfig = resolverSeloCodigo(formato.seloCodigo);
  const corSeloFundo = hexParaRgb(seloConfig.corFundo);
  const corSeloTexto = hexParaRgb(seloConfig.corTexto);

  const medirTopoCabecalho = (pw: number, ph: number) => {
    const proporcao = recorteCabecalho.height / Math.max(1, recorteCabecalho.width);
    const alturaCab = Math.min(ph * 0.3, pw * proporcao);
    const tamFonte = Math.max(
      8,
      Math.min(13, modelo.estilo.tamanhoFonte * (pw / Math.max(300, modW))),
    );
    const alturaFaixa =
      formato.posicao === 'faixa-abaixo'
        ? seloConfig.ativo
          ? Math.max(25, tamFonte * 2.5)
          : Math.max(22, tamFonte * 2.25)
        : 0;
    return { alturaCab, tamFonte, alturaFaixa, totalTopo: alturaCab + alturaFaixa };
  };

  const carimbarCabecalho = (
    page: ReturnType<PDFDocument['addPage']>,
    linhaTexto: string,
    codigoSelo?: string,
  ): number => {
    const { width: pw, height: ph } = page.getSize();
    const { alturaCab, tamFonte, alturaFaixa, totalTopo } = medirTopoCabecalho(pw, ph);

    // Cobre completamente a faixa superior reservada ao cabeçalho
    page.drawRectangle({
      x: 0,
      y: ph - totalTopo,
      width: pw,
      height: totalTopo + 2,
      color: rgb(corFundoCab.r, corFundoCab.g, corFundoCab.b),
    });

    // Carimba o cabeçalho (PNG restaurado em alta nitidez quando ativo, ou recorte vetorial original)
    const cabBottomY = ph - alturaCab;
    if (cabecalhoEmbedPng) {
      page.drawImage(cabecalhoEmbedPng, {
        x: 0,
        y: cabBottomY,
        width: pw,
        height: alturaCab,
      });
    } else {
      page.drawPage(recorteCabecalho, {
        x: 0,
        y: cabBottomY,
        width: pw,
        height: alturaCab,
      });
    }

    // Sobrepõe letras borradas (ex.: letras em vermelho) redesenhadas em VETOR PURO de nitidez infinita
    if (blocosTextoCabecalhoAtivos.length > 0) {
      for (const bloco of blocosTextoCabecalhoAtivos) {
        const textoSeguro = sanitizarTextoPdf(bloco.texto);
        if (!textoSeguro) continue;

        const padX = Math.max(1.2, pw * 0.004);
        const padY = Math.max(1.0, alturaCab * 0.02);
        const bx = Math.max(0, bloco.x * pw - padX);
        const bw = Math.min(pw - bx, bloco.largura * pw + padX * 2);
        const bh = Math.min(alturaCab, bloco.altura * alturaCab + padY * 2);
        const byTop = ph - bloco.y * alturaCab + padY;
        const by = Math.max(cabBottomY, byTop - bh);

        const bgC = hexParaRgb(bloco.corFundo || '#FFFFFF');
        page.drawRectangle({
          x: bx,
          y: by,
          width: bw,
          height: Math.min(bh, ph - by),
          color: rgb(bgC.r, bgC.g, bgC.b),
        });

        const fontBloco = bloco.negrito
          ? bloco.italico
            ? fonteCabBoldItal
            : fonteCabBold
          : bloco.italico
            ? fonteCabItal
            : fonteCabReg;

        let fSize = Math.max(5.5, bloco.altura * alturaCab * 0.8);
        const larguraAlvo = Math.max(10, bloco.largura * pw * 1.02);
        const medido = fontBloco.widthOfTextAtSize(textoSeguro, fSize);
        if (medido > larguraAlvo && medido > 0) {
          fSize = Math.max(4.8, fSize * (larguraAlvo / medido));
        }
        const larguraReal = fontBloco.widthOfTextAtSize(textoSeguro, fSize);

        let tx = bloco.x * pw;
        if (bloco.alinhamento === 'center') {
          tx = bloco.x * pw + (bloco.largura * pw - larguraReal) / 2;
        } else if (bloco.alinhamento === 'right') {
          tx = bloco.x * pw + bloco.largura * pw - larguraReal;
        }
        const centroBoxY = ph - (bloco.y + bloco.altura / 2) * alturaCab;
        const ty = centroBoxY - fSize * 0.34;

        const fgC = hexParaRgb(bloco.corTexto || '#DC2626');
        page.drawText(textoSeguro, {
          x: Math.max(1, tx),
          y: Math.max(cabBottomY + 1, ty),
          size: fSize,
          font: fontBloco,
          color: rgb(fgC.r, fgC.g, fgC.b),
        });
      }
    }

    const yFaixa = ph - alturaCab - alturaFaixa;
    let textY = ph - alturaCab + Math.max(6, tamFonte * 0.55);

    if (formato.posicao === 'faixa-abaixo') {
      page.drawRectangle({
        x: 0,
        y: yFaixa,
        width: pw,
        height: alturaFaixa,
        color: rgb(corFundoFaixa.r, corFundoFaixa.g, corFundoFaixa.b),
      });
      page.drawLine({
        start: { x: 0, y: yFaixa },
        end: { x: pw, y: yFaixa },
        color: rgb(corBordaFaixa.r, corBordaFaixa.g, corBordaFaixa.b),
        thickness: 0.75,
      });
      textY = yFaixa + (alturaFaixa - tamFonte * 0.72) / 2;
    } else if (formato.posicao === 'centro-cabecalho') {
      textY = ph - alturaCab / 2 - tamFonte * 0.35;
    }

    const margemX = Math.max(24, pw * 0.055);
    const codigoBase =
      seloConfig.ativo && codigoSelo?.trim()
        ? sanitizarTextoPdf(extrairCodigoPerfil(codigoSelo))
        : '';

    let areaLeft = margemX;
    let areaRight = pw - margemX;

    const soTipologia = formato.padrao.trim().toLowerCase() === '{perfil}';
    let codigoDesenhado = '';

    // Desenha o selo destacado do código/tipologia (padrão: fundo azul #1D4ED8 e letra branca #FFFFFF)
    if (codigoBase) {
      const seloFonteSize = Math.max(7.5, Math.min(11.5, tamFonte * 0.96));
      const seloPadX = 9;
      const maxSeloLargura = soTipologia
        ? Math.min(pw * 0.62, 340)
        : Math.min(pw * 0.36, 190);
      const codigoFinal = truncarTextoParaLargura(
        soTipologia ? sanitizarTextoPdf(codigoSelo?.trim() || codigoBase) : codigoBase,
        fonteTitulo,
        seloFonteSize,
        Math.max(24, maxSeloLargura - seloPadX * 2),
      );
      codigoDesenhado = codigoFinal;
      const larguraCodigo = fonteTitulo.widthOfTextAtSize(codigoFinal, seloFonteSize);
      const seloW = Math.max(42, larguraCodigo + seloPadX * 2);
      const seloH =
        formato.posicao === 'faixa-abaixo'
          ? Math.max(15, alturaFaixa - 7)
          : Math.max(15, Math.min(alturaCab - 6, seloFonteSize * 1.9));

      const seloX =
        seloConfig.posicao === 'direita' ? pw - margemX - seloW : margemX;
      let seloY = yFaixa + (alturaFaixa - seloH) / 2;
      if (formato.posicao === 'centro-cabecalho') {
        seloY = ph - alturaCab / 2 - seloH / 2;
      } else if (formato.posicao === 'base-cabecalho') {
        seloY = ph - alturaCab + Math.max(3, tamFonte * 0.3);
      }

      page.drawRectangle({
        x: seloX,
        y: seloY,
        width: seloW,
        height: seloH,
        color: rgb(corSeloFundo.r, corSeloFundo.g, corSeloFundo.b),
      });

      const codTextX = seloX + (seloW - larguraCodigo) / 2;
      const codTextY = seloY + (seloH - seloFonteSize * 0.72) / 2;
      page.drawText(codigoFinal, {
        x: codTextX,
        y: codTextY,
        size: seloFonteSize,
        font: fonteTitulo,
        color: rgb(corSeloTexto.r, corSeloTexto.g, corSeloTexto.b),
      });

      const gapSelo = 10;
      if (seloConfig.posicao === 'direita') {
        areaRight = Math.max(areaLeft + 60, seloX - gapSelo);
      } else {
        areaLeft = Math.min(areaRight - 60, seloX + seloW + gapSelo);
      }
    }

    // Evita repetir a mesma palavra (ex.: "VENEZIANA" no selo e "VENEZIANA" logo ao lado!)
    const linhaSanit = sanitizarTextoPdf(linhaTexto);
    const ehRepetido =
      Boolean(codigoDesenhado) &&
      (linhaSanit.trim().toLowerCase() === codigoDesenhado.trim().toLowerCase() ||
        (soTipologia &&
          linhaSanit.trim().toLowerCase() === sanitizarTextoPdf(codigoSelo ?? '').trim().toLowerCase()));

    if (!ehRepetido && linhaSanit) {
      const larguraMaxTexto = Math.max(60, areaRight - areaLeft);
      const textoFinal = truncarTextoParaLargura(linhaTexto, fonteLinha, tamFonte, larguraMaxTexto);
      const larguraTexto = fonteLinha.widthOfTextAtSize(textoFinal, tamFonte);

      let textX = areaLeft;
      if (formato.alinhamento === 'center') {
        textX = areaLeft + (larguraMaxTexto - larguraTexto) / 2;
      } else if (formato.alinhamento === 'right') {
        textX = areaRight - larguraTexto;
      }

      if (textoFinal) {
        page.drawText(textoFinal, {
          x: textX,
          y: textY,
          size: tamFonte,
          font: fonteLinha,
          color: rgb(corTextoCab.r, corTextoCab.g, corTextoCab.b),
        });
      }
    }

    return totalTopo;
  };

  /**
   * Cobre o rodapé antigo (para apagar numeração do catálogo de origem) e/ou
   * desenha o rodapé limpo de 1 linha com os dados de contato do cliente.
   */
  const carimbarRodape = (
    page: ReturnType<PDFDocument['addPage']>,
    numeroPaginaFinal: number,
    edicao?: EdicaoPagina,
  ) => {
    const { width: pw, height: ph } = page.getSize();
    const cobrirAntigo = rodapeCfg.cobrirRodapeAntigo && !edicao?.ocultarRodape;
    const textoContato = edicao?.ocultarRodape
      ? ''
      : rodapeCfg.mostrarContato || Boolean(edicao?.rodapePersonalizado?.trim())
        ? formatarTextoRodape(rodapeCfg, edicao?.rodapePersonalizado)
        : '';
    const mostrarNum = rodapeCfg.mostrarNumeroPagina && !edicao?.ocultarRodape;

    if (!cobrirAntigo && !textoContato && !mostrarNum) return;

    const alturaFaixa = Math.max(
      24,
      Math.min(ph * 0.16, ph * (rodapeCfg.alturaCoberturaPct / 100)),
    );

    if (cobrirAntigo || textoContato || mostrarNum) {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: pw,
        height: alturaFaixa,
        color: rgb(corRodapeFundo.r, corRodapeFundo.g, corRodapeFundo.b),
      });
    }

    if (!textoContato && !mostrarNum) return;

    const margemX = Math.max(24, pw * 0.055);
    const tam = rodapeCfg.tamanhoFonte;

    if (rodapeCfg.mostrarLinhaDivisoria) {
      page.drawLine({
        start: { x: margemX, y: Math.max(18, Math.min(alturaFaixa - 1, tam + 16)) },
        end: { x: pw - margemX, y: Math.max(18, Math.min(alturaFaixa - 1, tam + 16)) },
        color: rgb(0.84, 0.87, 0.91),
        thickness: 0.6,
      });
    }

    const baseY = Math.max(8, Math.min(alturaFaixa - tam - 4, 11));
    let numLargura = 0;

    if (mostrarNum) {
      const labelNum = `Pág. ${numeroPaginaFinal}`;
      numLargura = fonteCorpo.widthOfTextAtSize(labelNum, tam) + 14;
      page.drawText(labelNum, {
        x: pw - margemX - fonteCorpo.widthOfTextAtSize(labelNum, tam),
        y: baseY,
        size: tam,
        font: fonteCorpo,
        color: rgb(corRodapeTexto.r, corRodapeTexto.g, corRodapeTexto.b),
      });
    }

    if (textoContato) {
      const maxW = Math.max(60, pw - margemX * 2 - numLargura);
      const linhaSegura = truncarTextoParaLargura(textoContato, fonteCorpo, tam, maxW);
      const wLinha = fonteCorpo.widthOfTextAtSize(linhaSegura, tam);
      const xLinha = mostrarNum ? margemX : (pw - wLinha) / 2;
      page.drawText(linhaSegura, {
        x: Math.max(margemX, xLinha),
        y: baseY,
        size: tam,
        font: fonteCorpo,
        color: rgb(corRodapeTexto.r, corRodapeTexto.g, corRodapeTexto.b),
      });
    }
  };

  // 2. SUMÁRIO AUTOMÁTICO (recalculado conforme a altura real do novo cabeçalho)
  onProgresso?.('Recalculando e montando o sumário...', 20);
  const sumW = modW || 595.28;
  const sumH = modH || 841.89;
  const { totalTopo: topoSumRef } = medirTopoCabecalho(sumW, sumH);
  const alturaLinhaSumario = 24;
  const linhasPorPagina = Math.max(
    6,
    Math.floor((sumH - (topoSumRef + 92) - 54) / alturaLinhaSumario),
  );
  const paginasSumario = Math.max(1, Math.ceil(itens.length / linhasPorPagina));
  const paginasReservadasCount = itens.filter((it) => it.ehReservada).length;

  const margemSum = 44;
  for (let s = 0; s < paginasSumario; s++) {
    const sumPage = finalDoc.addPage([sumW, sumH]);
    const numeroPagAtual = 2 + s;
    const linhaCabSum =
      paginasSumario > 1
        ? `Sumário (${s + 1} de ${paginasSumario}) • Página ${numeroPagAtual}`
        : `Sumário • Página ${numeroPagAtual}`;
    const topoOcupado = carimbarCabecalho(sumPage, linhaCabSum);

    let yCursor = sumH - topoOcupado - 42;

    sumPage.drawText(s === 0 ? 'SUMÁRIO' : 'SUMÁRIO (continuação)', {
      x: margemSum,
      y: yCursor,
      size: 19,
      font: fonteTitulo,
      color: rgb(0.08, 0.13, 0.23),
    });

    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const resumoRes =
      paginasReservadasCount > 0
        ? ` • ${paginasReservadasCount} ${paginasReservadasCount === 1 ? 'página reservada' : 'páginas reservadas'}`
        : '';
    const subtitulo = sanitizarTextoPdf(
      `${itens.length} ${itens.length === 1 ? 'item incluído' : 'itens incluídos'}${resumoRes} • Atualizado em ${dataHoje}`,
    );
    sumPage.drawText(subtitulo, {
      x: margemSum,
      y: yCursor - 17,
      size: 9.5,
      font: fonteCorpo,
      color: rgb(0.42, 0.47, 0.55),
    });

    yCursor -= 30;
    sumPage.drawLine({
      start: { x: margemSum, y: yCursor },
      end: { x: sumW - margemSum, y: yCursor },
      color: rgb(0.82, 0.85, 0.9),
      thickness: 1,
    });

    yCursor -= 22;

    const inicio = s * linhasPorPagina;
    const fim = Math.min(itens.length, inicio + linhasPorPagina);

    for (let i = inicio; i < fim; i++) {
      const item = itens[i];
      const paginaFinal = 1 + paginasSumario + i + 1;

      if ((i - inicio) % 2 === 1) {
        sumPage.drawRectangle({
          x: margemSum - 6,
          y: yCursor - 6,
          width: sumW - margemSum * 2 + 12,
          height: alturaLinhaSumario,
          color: rgb(0.968, 0.973, 0.982),
        });
      }

      const rotuloBase = item.ehReservada
        ? `${item.perfil.trim() || 'Página reservada'} (futura)`
        : item.perfil.trim() || `Página ${item.numeroPaginaOriginal} (sem perfil)`;

      const nomePerfil = truncarTextoParaLargura(
        rotuloBase,
        item.ehReservada ? fonteCorpo : fonteTitulo,
        10.5,
        (sumW - margemSum * 2) * 0.54,
      );
      const linhaLimpaSum = limparNomeLinha(item.linha);
      const rotuloOrigem = item.ehReservada
        ? linhaLimpaSum
          ? `Linha ${linhaLimpaSum} • Reservada`
          : 'Reservada'
        : linhaLimpaSum &&
            !item.catalogoNome.toLowerCase().includes(linhaLimpaSum.toLowerCase())
          ? `Linha ${linhaLimpaSum} • ${item.catalogoNome}`
          : item.catalogoNome;

      const nomeCat = truncarTextoParaLargura(
        rotuloOrigem,
        fonteCorpo,
        9,
        (sumW - margemSum * 2) * 0.32,
      );
      const numStr = String(paginaFinal);
      const numW = fonteTitulo.widthOfTextAtSize(numStr, 10.5);

      sumPage.drawText(nomePerfil, {
        x: margemSum,
        y: yCursor,
        size: 10.5,
        font: item.ehReservada ? fonteCorpo : fonteTitulo,
        color: item.ehReservada ? rgb(0.38, 0.44, 0.52) : rgb(0.09, 0.14, 0.22),
      });

      const xCat = sumW - margemSum - numW - 22 - fonteCorpo.widthOfTextAtSize(nomeCat, 9);
      const xFimPerfil =
        margemSum +
        (item.ehReservada ? fonteCorpo : fonteTitulo).widthOfTextAtSize(nomePerfil, 10.5) +
        10;

      if (xCat - xFimPerfil > 16) {
        sumPage.drawLine({
          start: { x: xFimPerfil, y: yCursor + 3 },
          end: { x: xCat - 10, y: yCursor + 3 },
          color: rgb(0.82, 0.85, 0.9),
          thickness: 0.7,
          dashArray: [2, 3],
        });
      }

      sumPage.drawText(nomeCat, {
        x: Math.max(xFimPerfil, xCat),
        y: yCursor + 0.5,
        size: 9,
        font: fonteCorpo,
        color: rgb(0.42, 0.48, 0.56),
      });

      sumPage.drawText(numStr, {
        x: sumW - margemSum - numW,
        y: yCursor,
        size: 10.5,
        font: fonteTitulo,
        color: rgb(0.11, 0.3, 0.82),
      });

      yCursor -= alturaLinhaSumario;
    }

    // Rodapé do sumário (usa contato do cliente se configurado)
    const textoSumRodape = rodapeCfg.mostrarContato
      ? formatarTextoRodape(rodapeCfg)
      : tituloCatalogo || 'Catálogo Geral';
    sumPage.drawLine({
      start: { x: margemSum, y: 40 },
      end: { x: sumW - margemSum, y: 40 },
      color: rgb(0.88, 0.9, 0.93),
      thickness: 0.6,
    });
    const pagLabel = `Página ${numeroPagAtual}`;
    const pagLabelW = fonteCorpo.widthOfTextAtSize(pagLabel, 8);
    const sumRodapeSeguro = truncarTextoParaLargura(
      textoSumRodape,
      fonteCorpo,
      Math.min(10, Math.max(7.5, rodapeCfg.tamanhoFonte)),
      sumW - margemSum * 2 - pagLabelW - 14,
    );
    sumPage.drawText(sumRodapeSeguro, {
      x: margemSum,
      y: 26,
      size: Math.min(10, Math.max(7.5, rodapeCfg.tamanhoFonte)),
      font: fonteCorpo,
      color: rgb(corRodapeTexto.r, corRodapeTexto.g, corRodapeTexto.b),
    });
    sumPage.drawText(pagLabel, {
      x: sumW - margemSum - pagLabelW,
      y: 26,
      size: 8,
      font: fonteCorpo,
      color: rgb(0.5, 0.55, 0.62),
    });
  }

  // 3. PÁGINAS DOS CATÁLOGOS + PÁGINAS RESERVADAS (com recálculo automático da área de conteúdo!)
  const docsCache = new Map<string, PDFDocument>();
  const mascarasMdCache = new Map<
    string,
    { data: Uint8Array; width: number; height: number } | null
  >();
  const catalogosPorId = new Map(catalogos.map((c) => [c.id, c]));
  const alturaNovaPct = calcularAlturaCabecalhoPct(modelo, formato);
  let recalculouConteudo =
    alturaCabecalhoAnteriorPct !== undefined &&
    Math.abs(alturaNovaPct - alturaCabecalhoAnteriorPct) >= 0.8;
  let paginasNitidezCorrigidas = 0;
  let paginasMarcaDaguaRemovida = 0;

  for (let i = 0; i < itens.length; i++) {
    const item = itens[i];
    const pct = 28 + Math.round(((i + 1) / Math.max(1, itens.length)) * 64);
    onProgresso?.(`Montando página ${i + 1} de ${itens.length}...`, pct);

    const paginaFinal = 1 + paginasSumario + i + 1;
    const linhaItemLimpa = limparNomeLinha(item.linha);
    const linhaCabecalho =
      item.usarLinhaManual && item.linhaManualCompleta?.trim()
        ? item.linhaManualCompleta
            .replace(/\{pagina\}/gi, String(paginaFinal))
            .replace(/\{catalogo\}/gi, item.catalogoNome)
            .replace(/\{linha\}/gi, linhaItemLimpa)
            .replace(/\{perfil\}/gi, item.perfil)
            .replace(/\s+/g, ' ')
            .trim()
        : formatarLinhaCabecalho(formato.padrao, {
            perfil: item.perfil,
            catalogo: item.catalogoNome,
            pagina: paginaFinal,
            linha: linhaItemLimpa,
          });
    const codigoSelo =
      formato.padrao.trim().toLowerCase() === '{perfil}'
        ? item.perfil.trim()
        : extrairCodigoPerfil(item.perfil);
    const edicaoPag = edicoesPorPagina?.[item.pageId];

    // Caso A: Página reservada (futura) — preserva título, linha e adapta área livre ao novo cabeçalho
    if (item.ehReservada) {
      const novaPagina = finalDoc.addPage([sumW, sumH]);
      novaPagina.drawRectangle({
        x: 0,
        y: 0,
        width: sumW,
        height: sumH,
        color: rgb(1, 1, 1),
      });
      const topoOcupado = carimbarCabecalho(novaPagina, linhaCabecalho, codigoSelo);

      const margem = 48;
      const boxTop = sumH - topoOcupado - 36;
      const boxBottom = 56;
      const boxH = Math.max(140, boxTop - boxBottom);
      const boxW = sumW - margem * 2;

      novaPagina.drawRectangle({
        x: margem,
        y: boxBottom,
        width: boxW,
        height: boxH,
        color: rgb(0.975, 0.98, 0.988),
        borderColor: rgb(0.78, 0.82, 0.88),
        borderWidth: 1.2,
        borderDashArray: [6, 5],
      });

      const centroY = boxBottom + boxH / 2;
      const etiqueta = sanitizarTextoPdf('PÁGINA RESERVADA PARA CONTEÚDO FUTURO');
      const etW = fonteTitulo.widthOfTextAtSize(etiqueta, 10);
      novaPagina.drawText(etiqueta, {
        x: (sumW - etW) / 2,
        y: centroY + 26,
        size: 10,
        font: fonteTitulo,
        color: rgb(0.38, 0.45, 0.54),
      });

      const tituloRes = truncarTextoParaLargura(
        item.perfil.trim() || 'Novo perfil em breve',
        fonteTitulo,
        20,
        boxW - 48,
      );
      const titW = fonteTitulo.widthOfTextAtSize(tituloRes, 20);
      novaPagina.drawText(tituloRes, {
        x: (sumW - titW) / 2,
        y: centroY - 6,
        size: 20,
        font: fonteTitulo,
        color: rgb(0.12, 0.17, 0.25),
      });

      if (item.observacaoReservada?.trim()) {
        const obs = truncarTextoParaLargura(
          item.observacaoReservada.trim(),
          fonteCorpo,
          11,
          boxW - 64,
        );
        const obsW = fonteCorpo.widthOfTextAtSize(obs, 11);
        novaPagina.drawText(obs, {
          x: (sumW - obsW) / 2,
          y: centroY - 34,
          size: 11,
          font: fonteCorpo,
          color: rgb(0.45, 0.5, 0.58),
        });
      }
      carimbarRodape(novaPagina, paginaFinal, edicaoPag);
      continue;
    }

    // Caso B: Página importada de um catálogo PDF
    const cat = catalogosPorId.get(item.catalogoId);
    if (!cat) continue;

    let srcDoc = docsCache.get(cat.id);
    if (!srcDoc) {
      srcDoc = await PDFDocument.load(new Uint8Array(cat.bytes), {
        ignoreEncryption: true,
      });
      docsCache.set(cat.id, srcDoc);
    }

    const srcIndex = Math.max(
      0,
      Math.min(srcDoc.getPageCount() - 1, item.numeroPaginaOriginal - 1),
    );
    const srcPage = srcDoc.getPage(srcIndex);
    if (removerMdAuto && !cat.ehExemplo) {
      if (removerAnotacoesMarcaDaguaDaPagina(srcDoc, srcPage)) {
        paginasMarcaDaguaRemovida++;
      }
    }
    const { width: pw, height: ph } = srcPage.getSize();
    const { totalTopo } = medirTopoCabecalho(pw, ph);

    const novaPagina = finalDoc.addPage([pw, ph]);
    novaPagina.drawRectangle({
      x: 0,
      y: 0,
      width: pw,
      height: ph,
      color: rgb(1, 1, 1),
    });

    // Verifica se há versão PNG nítida/limpa já pronta ou se devemos remover marca d'água / corrigir borramento automaticamente
    const correcaoAutoAtiva = formato.correcaoAutomaticaBorrao !== false;
    let pngRestauradoBytes: Uint8Array | undefined = paginasCorrigidasPng?.[item.pageId];
    let removeuMdNestaPagina = false;
    let corrigiuNitNestaPagina = Boolean(pngRestauradoBytes);

    if (!pngRestauradoBytes && (correcaoAutoAtiva || removerMdAuto) && !cat.ehExemplo) {
      const metaPagina = cat.paginas?.find(
        (p) => p.numeroPagina === item.numeroPaginaOriginal,
      );
      const deveChecarNitidez =
        correcaoAutoAtiva &&
        Boolean(metaPagina?.estaBorrada || metaPagina?.temVermelhoBorrado);

      // Se a remoção automática de marca d'água está ligada, sempre checamos páginas sinalizadas
      // OU páginas de projetos reabertos sem flag prévia
      let mascaraRep: { data: Uint8Array; width: number; height: number } | null = null;
      if (removerMdAuto) {
        if (!mascarasMdCache.has(cat.id)) {
          mascarasMdCache.set(
            cat.id,
            srcDoc.getPageCount() >= 3
              ? await calcularMascaraMarcaDaguaCatalogo(cat.bytes)
              : null,
          );
        }
        mascaraRep = mascarasMdCache.get(cat.id) ?? null;
      }

      const deveChecarMd =
        removerMdAuto &&
        (metaPagina === undefined || Boolean(metaPagina.temMarcaDagua) || Boolean(mascaraRep));

      if (deveChecarNitidez || deveChecarMd) {
        onProgresso?.(
          deveChecarMd
            ? `Limpando marca d'água e ajustando página ${i + 1} de ${itens.length}...`
            : `Melhorando nitidez da página ${i + 1} de ${itens.length}...`,
          pct,
        );
        try {
          const rest = await restaurarPaginaPdfComoPng(
            cat.bytes,
            item.numeroPaginaOriginal,
            {
              intensidade:
                metaPagina && (metaPagina.notaNitidez ?? 60) < 40
                  ? 'forte'
                  : 'automatico',
              larguraAlvo: 1550,
              forcar: Boolean(deveChecarNitidez && metaPagina?.temVermelhoBorrado),
              aplicarNitidez: correcaoAutoAtiva,
              removerMarcaDagua: deveChecarMd,
              intensidadeMarcaDagua: 'automatico',
              mascaraRepetida: mascaraRep,
            },
          );
          if (rest.aplicouCorrecao && rest.pngBytes) {
            pngRestauradoBytes = rest.pngBytes;
            removeuMdNestaPagina = rest.removeuMarcaDagua;
            corrigiuNitNestaPagina = rest.aplicouNitidez;
          }
        } catch {
          // Se falhar em alguma página isolada, mantém o conteúdo original sem travar o PDF
        }
      }
    }

    // Se a página tiver edições manuais/IA (borracha, cores de código/peso, textos, imagens ou 3D),
    // aplica tudo de forma nítida sobre o canvas antes de embutir no PDF final.
    if (temEdicaoNaPagina(edicaoPag) && edicaoPag) {
      onProgresso?.(`Aplicando ajustes visuais da página ${i + 1} de ${itens.length}...`, pct);
      try {
        let baseCanvas: HTMLCanvasElement;
        if (pngRestauradoBytes) {
          const blob = new Blob([new Uint8Array(pngRestauradoBytes)], { type: 'image/png' });
          const url = URL.createObjectURL(blob);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Falha ao carregar imagem base.'));
              el.src = url;
            });
            baseCanvas = document.createElement('canvas');
            baseCanvas.width = img.naturalWidth || img.width;
            baseCanvas.height = img.naturalHeight || img.height;
            const bctx = baseCanvas.getContext('2d');
            if (bctx) bctx.drawImage(img, 0, 0);
          } finally {
            URL.revokeObjectURL(url);
          }
        } else {
          baseCanvas = await renderizarPaginaEmCanvas(cat.bytes, item.numeroPaginaOriginal, 1550);
        }
        const editado = await aplicarEdicoesNoCanvas(baseCanvas, edicaoPag);
        pngRestauradoBytes = dataUrlParaBytes(editado.toDataURL('image/png'));
      } catch {
        // Mantém a base se houver erro isolado na composição
      }
    }

    let pngEmbed: PDFImage | null = null;
    if (pngRestauradoBytes) {
      try {
        pngEmbed = await finalDoc.embedPng(pngRestauradoBytes);
        if (corrigiuNitNestaPagina) paginasNitidezCorrigidas++;
        if (removeuMdNestaPagina) paginasMarcaDaguaRemovida++;
      } catch {
        pngEmbed = null;
      }
    }

    // Se o cabeçalho novo for alto (> 12% da página), recorta a faixa antiga do topo
    // e ajusta proporcionalmente a área de conteúdo para baixo, evitando cortar títulos/desenhos!
    const limitePadraoSemEscala = ph * 0.125;
    if (totalTopo > limitePadraoSemEscala) {
      recalculouConteudo = true;
      const corteTopoFornecedor = Math.min(ph * 0.085, totalTopo * 0.65);
      const alturaConteudoOrigem = Math.max(40, ph - corteTopoFornecedor);
      const folgaSuperior = 4;
      const margemInferior = 6;
      const alturaDisponivel = Math.max(40, ph - totalTopo - folgaSuperior - margemInferior);
      const escala = Math.min(1, alturaDisponivel / alturaConteudoOrigem);

      if (pngEmbed) {
        const drawW = pw * escala;
        const drawH = ph * escala;
        const drawX = (pw - drawW) / 2;
        const drawY = ph - totalTopo - folgaSuperior - alturaConteudoOrigem * escala;
        novaPagina.drawImage(pngEmbed, {
          x: drawX,
          y: Math.max(0, drawY),
          width: drawW,
          height: drawH,
        });
      } else {
        const embeddedConteudo = await finalDoc.embedPage(srcPage, {
          left: 0,
          bottom: 0,
          right: pw,
          top: ph - corteTopoFornecedor,
        });

        const drawW = pw * escala;
        const drawH = alturaConteudoOrigem * escala;
        const drawX = (pw - drawW) / 2;
        const drawY = ph - totalTopo - folgaSuperior - drawH;

        novaPagina.drawPage(embeddedConteudo, {
          x: drawX,
          y: Math.max(0, drawY),
          width: drawW,
          height: drawH,
        });
      }
    } else if (pngEmbed) {
      novaPagina.drawImage(pngEmbed, {
        x: 0,
        y: 0,
        width: pw,
        height: ph,
      });
    } else {
      const embeddedPage = await finalDoc.embedPage(srcPage);
      novaPagina.drawPage(embeddedPage, {
        x: 0,
        y: 0,
        width: pw,
        height: ph,
      });
    }

    carimbarRodape(novaPagina, paginaFinal, edicaoPag);
    carimbarCabecalho(novaPagina, linhaCabecalho, codigoSelo);
  }

  onProgresso?.('Finalizando o arquivo PDF...', 95);
  const bytes = await finalDoc.save();
  onProgresso?.('Catálogo pronto!', 100);

  return {
    bytes,
    totalPaginas: finalDoc.getPageCount(),
    paginasSumario,
    paginasPerfis: itens.length - paginasReservadasCount,
    paginasReservadasCount,
    recalculouConteudo,
    paginasNitidezCorrigidas,
    paginasMarcaDaguaRemovida,
  };
}

/**
 * Unifica vários catálogos gerados salvos em um único arquivo PDF final.
 */
export async function unificarCatalogosPdf(params: {
  catalogos: Array<{ id: string; nome: string; bytes: Uint8Array; paginasSumario?: number }>;
  modeloCapa?: ModeloPdf | null;
  removerCapasRepetidas: boolean;
  titulo?: string;
  onProgresso?: (msg: string, pct: number) => void;
}): Promise<{ bytes: Uint8Array; totalPaginas: number }> {
  const { catalogos, modeloCapa, removerCapasRepetidas, titulo, onProgresso } = params;
  if (catalogos.length === 0) {
    throw new Error('Escolha pelo menos um catálogo para unificar.');
  }

  const out = await PDFDocument.create();
  out.setTitle(sanitizarTextoPdf(titulo || 'Catálogo Geral Unificado'));
  out.setCreator('Catálogo Unificado');
  out.setCreationDate(new Date());

  let jaTemCapa = false;
  if (modeloCapa) {
    onProgresso?.('Aplicando a capa do modelo atual...', 10);
    if (modeloCapa.capaNitidezAtiva && modeloCapa.capaCorrigidaPngBase64) {
      const png = await out.embedPng(dataUrlParaBytes(modeloCapa.capaCorrigidaPngBase64));
      const cw = modeloCapa.capaLargura || 595.28;
      const ch = modeloCapa.capaAltura || 841.89;
      const p = out.addPage([cw, ch]);
      p.drawImage(png, { x: 0, y: 0, width: cw, height: ch });
      jaTemCapa = true;
    } else {
      const mDoc = await PDFDocument.load(new Uint8Array(modeloCapa.bytes), {
        ignoreEncryption: true,
      });
      if (mDoc.getPageCount() > 0) {
        const [capaPag] = await out.copyPages(mDoc, [0]);
        out.addPage(capaPag);
        jaTemCapa = true;
      }
    }
  }

  for (let i = 0; i < catalogos.length; i++) {
    const cat = catalogos[i];
    const pct = 18 + Math.round(((i + 1) / catalogos.length) * 74);
    onProgresso?.(`Unificando "${cat.nome}" (${i + 1} de ${catalogos.length})...`, pct);
    const src = await PDFDocument.load(new Uint8Array(cat.bytes), {
      ignoreEncryption: true,
    });
    const count = src.getPageCount();
    if (count === 0) continue;

    let inicio = 0;
    if (removerCapasRepetidas && (jaTemCapa || i > 0) && count > 1) {
      inicio = 1;
    }
    const indices: number[] = [];
    for (let p = inicio; p < count; p++) indices.push(p);
    if (indices.length === 0) indices.push(0);

    const copiadas = await out.copyPages(src, indices);
    for (const pag of copiadas) {
      out.addPage(pag);
    }
    jaTemCapa = true;
  }

  onProgresso?.('Salvando catálogo unificado...', 96);
  const bytes = await out.save();
  onProgresso?.('Catálogo unificado pronto!', 100);
  return { bytes, totalPaginas: out.getPageCount() };
}

