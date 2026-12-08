import { openDB, type IDBPDatabase } from 'idb';
import type {
  AreaCabecalho,
  BlocoTextoCabecalhoCorrigido,
  CatalogoImportado,
  CatalogoSalvoCompleto,
  CatalogoSalvoResumo,
  ConfigFormatoLinha,
  DadosIdentificacaoPagina,
  EdicaoPagina,
  EntradaHistoricoModelo,
  EstiloCabecalho,
  ModeloPdf,
  ModeloSalvoResumo,
  ModoCorrecaoNitidez,
  PaginaCatalogo,
  PaginaReservada,
  ProjetoSnapshot,
} from '../types/catalogo';
import { formatarTamanhoLegivel } from './catalogoPdfService';

const DB_NAME = 'catalogo-unificado-db';
const DB_VERSION = 3;
const STORE_CATALOGOS = 'catalogos_gerados';
const STORE_MODELOS = 'modelos_salvos';
const STORE_CONFIG = 'config_app';
const STORE_RASCUNHO = 'rascunho_atual';

interface CatalogoRecord {
  id: string;
  nome: string;
  criadoEm: string;
  atualizadoEm?: string;
  totalPaginas: number;
  paginasPerfis: number;
  paginasReservadasCount?: number;
  paginasSumario: number;
  tamanhoLegivel: string;
  perfisResumo: string[];
  pdfBuffer: ArrayBuffer;
  snapshot?: ProjetoSnapshot;
}

interface ModeloRecord {
  id: string;
  versao: number;
  nomeArquivo: string;
  criadoEm: string;
  totalPaginas: number;
  paginaCabecalho: number;
  capaLargura: number;
  capaAltura: number;
  paginaCabecalhoLargura: number;
  paginaCabecalhoAltura: number;
  areaCabecalho: AreaCabecalho;
  areaAutomatica: AreaCabecalho;
  capaImagemUrl: string;
  capaOriginalImagemUrl?: string;
  capaCorrigidaPngBase64?: string;
  capaNitidezAtiva?: boolean;
  capaMarcaDaguaRemovida?: boolean;
  capaNotaOriginal?: number;
  paginaCabecalhoImagemUrl: string;
  cabecalhoRecorteUrl: string;
  cabecalhoOriginalRecorteUrl?: string;
  cabecalhoCorrigidoPngBase64?: string;
  cabecalhoNitidezAtiva?: boolean;
  cabecalhoModoCorrecao?: ModoCorrecaoNitidez;
  cabecalhoNotaOriginal?: number;
  cabecalhoTemVermelhoBorrado?: boolean;
  cabecalhoTemMarcaDagua?: boolean;
  cabecalhoMarcaDaguaRemovida?: boolean;
  cabecalhoTextosCorrigidos?: BlocoTextoCabecalhoCorrigido[];
  estilo: EstiloCabecalho;
  ehExemplo: boolean;
  pdfBuffer: ArrayBuffer;
}

interface ConfigRecord {
  chave: string;
  valor: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_CATALOGOS)) {
          const store = db.createObjectStore(STORE_CATALOGOS, { keyPath: 'id' });
          store.createIndex('criadoEm', 'criadoEm');
        }
        if (!db.objectStoreNames.contains(STORE_MODELOS)) {
          const mStore = db.createObjectStore(STORE_MODELOS, { keyPath: 'id' });
          mStore.createIndex('criadoEm', 'criadoEm');
        }
        if (!db.objectStoreNames.contains(STORE_CONFIG)) {
          db.createObjectStore(STORE_CONFIG, { keyPath: 'chave' });
        }
        if (!db.objectStoreNames.contains(STORE_RASCUNHO)) {
          db.createObjectStore(STORE_RASCUNHO, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

function resumirCatalogo(r: CatalogoRecord): CatalogoSalvoResumo {
  const hist: EntradaHistoricoModelo[] = Array.isArray(r.snapshot?.historicoModelos)
    ? r.snapshot.historicoModelos
    : [];
  return {
    id: r.id,
    nome: r.nome,
    criadoEm: r.criadoEm,
    atualizadoEm: r.atualizadoEm,
    totalPaginas: r.totalPaginas,
    paginasPerfis: r.paginasPerfis,
    paginasReservadasCount: r.paginasReservadasCount ?? 0,
    paginasSumario: r.paginasSumario,
    tamanhoLegivel: r.tamanhoLegivel,
    perfisResumo: Array.isArray(r.perfisResumo) ? r.perfisResumo : [],
    modeloAtualId: r.snapshot?.modeloAtualId,
    modeloAtualNome: r.snapshot?.modeloAtualNome,
    modeloAtualVersao: r.snapshot?.modeloAtualVersao,
    alturaCabecalhoPct: r.snapshot?.alturaCabecalhoPct,
    podeAtualizarModelo: Boolean(r.snapshot && Array.isArray(r.snapshot.idsSelecionados)),
    modeloAnteriorDisponivel: hist.length > 0 ? hist[hist.length - 1] : null,
    historicoModelos: hist,
  };
}

function recordParaModeloPdf(r: ModeloRecord): ModeloPdf {
  return {
    id: r.id,
    versao: r.versao,
    criadoEm: r.criadoEm,
    nomeArquivo: r.nomeArquivo,
    totalPaginas: r.totalPaginas,
    bytes: new Uint8Array(r.pdfBuffer.slice(0)),
    ehExemplo: r.ehExemplo,
    capaImagemUrl: r.capaImagemUrl,
    capaOriginalImagemUrl: r.capaOriginalImagemUrl,
    capaCorrigidaPngBase64: r.capaCorrigidaPngBase64,
    capaNitidezAtiva: r.capaNitidezAtiva,
    capaMarcaDaguaRemovida: r.capaMarcaDaguaRemovida,
    capaNotaOriginal: r.capaNotaOriginal,
    capaLargura: r.capaLargura,
    capaAltura: r.capaAltura,
    paginaCabecalho: r.paginaCabecalho,
    paginaCabecalhoImagemUrl: r.paginaCabecalhoImagemUrl,
    paginaCabecalhoLargura: r.paginaCabecalhoLargura,
    paginaCabecalhoAltura: r.paginaCabecalhoAltura,
    areaAutomatica: { ...r.areaAutomatica },
    areaCabecalho: { ...r.areaCabecalho },
    cabecalhoRecorteUrl: r.cabecalhoRecorteUrl,
    cabecalhoOriginalRecorteUrl: r.cabecalhoOriginalRecorteUrl,
    cabecalhoCorrigidoPngBase64: r.cabecalhoCorrigidoPngBase64,
    cabecalhoNitidezAtiva: r.cabecalhoNitidezAtiva,
    cabecalhoModoCorrecao: r.cabecalhoModoCorrecao,
    cabecalhoNotaOriginal: r.cabecalhoNotaOriginal,
    cabecalhoTemVermelhoBorrado: r.cabecalhoTemVermelhoBorrado,
    cabecalhoTemMarcaDagua: r.cabecalhoTemMarcaDagua,
    cabecalhoMarcaDaguaRemovida: r.cabecalhoMarcaDaguaRemovida,
    cabecalhoTextosCorrigidos: Array.isArray(r.cabecalhoTextosCorrigidos)
      ? r.cabecalhoTextosCorrigidos.map((b) => ({ ...b }))
      : undefined,
    estilo: { ...r.estilo },
  };
}

// =======================
// MODELOS (HISTÓRICO & PADRÃO)
// =======================

export async function salvarNovoModeloHistorico(
  modelo: ModeloPdf,
  definirComoPadrao = true,
): Promise<ModeloPdf> {
  const db = await getDb();
  const existentes = (await db.getAll(STORE_MODELOS)) as ModeloRecord[];
  const maiorVersao = existentes.reduce((m, item) => Math.max(m, item.versao || 0), 0);
  const versao = maiorVersao + 1;
  const id = `mod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const criadoEm = new Date().toISOString();
  const copia = new Uint8Array(modelo.bytes);

  const registro: ModeloRecord = {
    id,
    versao,
    nomeArquivo: modelo.nomeArquivo,
    criadoEm,
    totalPaginas: modelo.totalPaginas,
    paginaCabecalho: modelo.paginaCabecalho,
    capaLargura: modelo.capaLargura,
    capaAltura: modelo.capaAltura,
    paginaCabecalhoLargura: modelo.paginaCabecalhoLargura,
    paginaCabecalhoAltura: modelo.paginaCabecalhoAltura,
    areaCabecalho: { ...modelo.areaCabecalho },
    areaAutomatica: { ...modelo.areaAutomatica },
    capaImagemUrl: modelo.capaImagemUrl,
    capaOriginalImagemUrl: modelo.capaOriginalImagemUrl,
    capaCorrigidaPngBase64: modelo.capaCorrigidaPngBase64,
    capaNitidezAtiva: modelo.capaNitidezAtiva,
    capaMarcaDaguaRemovida: modelo.capaMarcaDaguaRemovida,
    capaNotaOriginal: modelo.capaNotaOriginal,
    paginaCabecalhoImagemUrl: modelo.paginaCabecalhoImagemUrl,
    cabecalhoRecorteUrl: modelo.cabecalhoRecorteUrl,
    cabecalhoOriginalRecorteUrl: modelo.cabecalhoOriginalRecorteUrl,
    cabecalhoCorrigidoPngBase64: modelo.cabecalhoCorrigidoPngBase64,
    cabecalhoNitidezAtiva: modelo.cabecalhoNitidezAtiva,
    cabecalhoModoCorrecao: modelo.cabecalhoModoCorrecao,
    cabecalhoNotaOriginal: modelo.cabecalhoNotaOriginal,
    cabecalhoTemVermelhoBorrado: modelo.cabecalhoTemVermelhoBorrado,
    cabecalhoTemMarcaDagua: modelo.cabecalhoTemMarcaDagua,
    cabecalhoMarcaDaguaRemovida: modelo.cabecalhoMarcaDaguaRemovida,
    cabecalhoTextosCorrigidos: modelo.cabecalhoTextosCorrigidos
      ? modelo.cabecalhoTextosCorrigidos.map((b) => ({ ...b }))
      : undefined,
    estilo: { ...modelo.estilo },
    ehExemplo: modelo.ehExemplo,
    pdfBuffer: copia.buffer,
  };

  await db.put(STORE_MODELOS, registro);
  if (definirComoPadrao) {
    await db.put(STORE_CONFIG, { chave: 'modeloPadraoId', valor: id } satisfies ConfigRecord);
  }

  return {
    ...modelo,
    id,
    versao,
    criadoEm,
    bytes: new Uint8Array(copia),
  };
}

export async function atualizarRecorteModeloSalvo(modelo: ModeloPdf): Promise<void> {
  if (!modelo.id) return;
  const db = await getDb();
  const existente = (await db.get(STORE_MODELOS, modelo.id)) as ModeloRecord | undefined;
  if (!existente) return;
  existente.capaImagemUrl = modelo.capaImagemUrl;
  existente.capaOriginalImagemUrl = modelo.capaOriginalImagemUrl;
  existente.capaCorrigidaPngBase64 = modelo.capaCorrigidaPngBase64;
  existente.capaNitidezAtiva = modelo.capaNitidezAtiva;
  existente.capaMarcaDaguaRemovida = modelo.capaMarcaDaguaRemovida;
  existente.capaNotaOriginal = modelo.capaNotaOriginal;
  existente.paginaCabecalho = modelo.paginaCabecalho;
  existente.paginaCabecalhoImagemUrl = modelo.paginaCabecalhoImagemUrl;
  existente.paginaCabecalhoLargura = modelo.paginaCabecalhoLargura;
  existente.paginaCabecalhoAltura = modelo.paginaCabecalhoAltura;
  existente.areaCabecalho = { ...modelo.areaCabecalho };
  existente.areaAutomatica = { ...modelo.areaAutomatica };
  existente.cabecalhoRecorteUrl = modelo.cabecalhoRecorteUrl;
  existente.cabecalhoOriginalRecorteUrl = modelo.cabecalhoOriginalRecorteUrl;
  existente.cabecalhoCorrigidoPngBase64 = modelo.cabecalhoCorrigidoPngBase64;
  existente.cabecalhoNitidezAtiva = modelo.cabecalhoNitidezAtiva;
  existente.cabecalhoModoCorrecao = modelo.cabecalhoModoCorrecao;
  existente.cabecalhoNotaOriginal = modelo.cabecalhoNotaOriginal;
  existente.cabecalhoTemVermelhoBorrado = modelo.cabecalhoTemVermelhoBorrado;
  existente.cabecalhoTemMarcaDagua = modelo.cabecalhoTemMarcaDagua;
  existente.cabecalhoMarcaDaguaRemovida = modelo.cabecalhoMarcaDaguaRemovida;
  existente.cabecalhoTextosCorrigidos = modelo.cabecalhoTextosCorrigidos
    ? modelo.cabecalhoTextosCorrigidos.map((b) => ({ ...b }))
    : undefined;
  existente.estilo = { ...modelo.estilo };
  await db.put(STORE_MODELOS, existente);
}

export async function listarModelosSalvos(): Promise<ModeloSalvoResumo[]> {
  try {
    const db = await getDb();
    const registros = (await db.getAll(STORE_MODELOS)) as ModeloRecord[];
    return registros
      .map((r) => ({
        id: r.id,
        versao: r.versao,
        nomeArquivo: r.nomeArquivo,
        criadoEm: r.criadoEm,
        totalPaginas: r.totalPaginas,
        paginaCabecalho: r.paginaCabecalho,
        areaCabecalho: { ...r.areaCabecalho },
        areaAutomatica: { ...r.areaAutomatica },
        capaImagemUrl: r.capaImagemUrl,
        cabecalhoRecorteUrl: r.cabecalhoRecorteUrl,
        estilo: { ...r.estilo },
        ehExemplo: r.ehExemplo,
      }))
      .sort((a, b) => b.versao - a.versao);
  } catch {
    return [];
  }
}

export async function obterModeloSalvoPorId(id: string): Promise<ModeloPdf | null> {
  try {
    const db = await getDb();
    const r = (await db.get(STORE_MODELOS, id)) as ModeloRecord | undefined;
    if (!r) return null;
    return recordParaModeloPdf(r);
  } catch {
    return null;
  }
}

export async function definirModeloPadraoId(id: string): Promise<void> {
  const db = await getDb();
  await db.put(STORE_CONFIG, { chave: 'modeloPadraoId', valor: id } satisfies ConfigRecord);
}

export async function obterModeloPadraoSalvo(): Promise<ModeloPdf | null> {
  try {
    const db = await getDb();
    const cfg = (await db.get(STORE_CONFIG, 'modeloPadraoId')) as ConfigRecord | undefined;
    if (cfg?.valor) {
      const m = await obterModeloSalvoPorId(cfg.valor);
      if (m) return m;
    }
    const todos = (await db.getAll(STORE_MODELOS)) as ModeloRecord[];
    if (todos.length === 0) return null;
    todos.sort((a, b) => b.versao - a.versao);
    return recordParaModeloPdf(todos[0]);
  } catch {
    return null;
  }
}

// =======================
// CATÁLOGOS / PROJETOS SALVOS
// =======================

export async function salvarCatalogoLocal(params: {
  idExistente?: string;
  nome: string;
  bytes: Uint8Array;
  totalPaginas: number;
  paginasPerfis: number;
  paginasReservadasCount: number;
  paginasSumario: number;
  perfisResumo: string[];
  snapshot?: ProjetoSnapshot;
}): Promise<CatalogoSalvoResumo> {
  const db = await getDb();
  const agora = new Date().toISOString();
  const existente = params.idExistente
    ? ((await db.get(STORE_CATALOGOS, params.idExistente)) as CatalogoRecord | undefined)
    : undefined;

  const id =
    existente?.id ??
    `gerado_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const copia = new Uint8Array(params.bytes);
  const tamanhoLegivel = formatarTamanhoLegivel(copia.byteLength);

  // Clona buffers das fontes para evitar ArrayBuffer destacado
  const snapshotLimpo: ProjetoSnapshot | undefined = params.snapshot
    ? {
        ...params.snapshot,
        formato: {
          ...params.snapshot.formato,
          rodape: params.snapshot.formato.rodape
            ? { ...params.snapshot.formato.rodape }
            : undefined,
        },
        idsSelecionados: [...params.snapshot.idsSelecionados],
        identificacoes: { ...params.snapshot.identificacoes },
        edicoesPorPagina: params.snapshot.edicoesPorPagina
          ? structuredClone(params.snapshot.edicoesPorPagina)
          : undefined,
        paginasReservadas: params.snapshot.paginasReservadas.map((p) => ({ ...p })),
        historicoModelos: params.snapshot.historicoModelos.map((h) => ({ ...h })),
        catalogosFontes: params.snapshot.catalogosFontes.map((f) => ({
          ...f,
          pdfBuffer: f.pdfBuffer.slice(0),
        })),
      }
    : existente?.snapshot;

  const registro: CatalogoRecord = {
    id,
    nome: params.nome.trim() || 'Catálogo Geral',
    criadoEm: existente?.criadoEm ?? agora,
    atualizadoEm: existente ? agora : undefined,
    totalPaginas: params.totalPaginas,
    paginasPerfis: params.paginasPerfis,
    paginasReservadasCount: params.paginasReservadasCount,
    paginasSumario: params.paginasSumario,
    tamanhoLegivel,
    perfisResumo: params.perfisResumo.filter(Boolean).slice(0, 12),
    pdfBuffer: copia.buffer,
    snapshot: snapshotLimpo,
  };

  await db.put(STORE_CATALOGOS, registro);
  return resumirCatalogo(registro);
}

export async function listarCatalogosSalvos(): Promise<CatalogoSalvoResumo[]> {
  try {
    const db = await getDb();
    const registros = (await db.getAll(STORE_CATALOGOS)) as CatalogoRecord[];
    return registros
      .map(resumirCatalogo)
      .sort((a, b) => {
        const da = a.atualizadoEm ?? a.criadoEm;
        const dbDate = b.atualizadoEm ?? b.criadoEm;
        return da < dbDate ? 1 : -1;
      });
  } catch {
    return [];
  }
}

export async function listarTodosCatalogosCompletos(): Promise<CatalogoSalvoCompleto[]> {
  try {
    const db = await getDb();
    const registros = (await db.getAll(STORE_CATALOGOS)) as CatalogoRecord[];
    return registros.map((r) => ({
      ...resumirCatalogo(r),
      bytes: new Uint8Array(r.pdfBuffer.slice(0)),
      snapshot: r.snapshot,
    }));
  } catch {
    return [];
  }
}

export async function obterCatalogoSalvoPorId(
  id: string,
): Promise<CatalogoSalvoCompleto | null> {
  const db = await getDb();
  const r = (await db.get(STORE_CATALOGOS, id)) as CatalogoRecord | undefined;
  if (!r) return null;
  return {
    ...resumirCatalogo(r),
    bytes: new Uint8Array(r.pdfBuffer.slice(0)),
    snapshot: r.snapshot,
  };
}

export async function renomearCatalogoSalvo(
  id: string,
  novoNome: string,
): Promise<void> {
  const limpo = novoNome.trim();
  if (!limpo) return;
  const db = await getDb();
  const r = (await db.get(STORE_CATALOGOS, id)) as CatalogoRecord | undefined;
  if (!r) return;
  r.nome = limpo;
  await db.put(STORE_CATALOGOS, r);
}

export async function excluirCatalogoSalvo(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_CATALOGOS, id);
}

export function dispararDownloadPdf(bytes: Uint8Array, nome: string): void {
  const copia = new Uint8Array(bytes);
  const blob = new Blob([copia], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const nomeLimpo = (nome.trim() || 'Catalogo_Geral')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ');
  a.href = url;
  a.download = nomeLimpo.toLowerCase().endsWith('.pdf')
    ? nomeLimpo
    : `${nomeLimpo}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatarDataHoraPt(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============================================================================
// RASCUNHO LOCAL (preserva catálogos importados e páginas selecionadas)
// ============================================================================

interface CatalogoRascunhoRecord {
  id: string;
  nomeArquivo: string;
  nomeExibicao: string;
  totalPaginas: number;
  ehExemplo?: boolean;
  pdfBuffer: ArrayBuffer;
  paginas: PaginaCatalogo[];
}

interface RascunhoSessaoRecord {
  id: 'atual';
  atualizadoEm: string;
  formato: ConfigFormatoLinha;
  tituloCatalogo: string;
  catalogos: CatalogoRascunhoRecord[];
  idsSelecionados: string[];
  paginasReservadas: PaginaReservada[];
  identificacoes: Record<string, DadosIdentificacaoPagina>;
  edicoesPorPagina?: Record<string, EdicaoPagina>;
}

export interface DadosRascunhoSessao {
  formato: ConfigFormatoLinha;
  tituloCatalogo: string;
  catalogos: CatalogoImportado[];
  idsSelecionados: string[];
  paginasReservadas: PaginaReservada[];
  identificacoes: Record<string, DadosIdentificacaoPagina>;
  edicoesPorPagina?: Record<string, EdicaoPagina>;
}

export async function salvarRascunhoSessao(
  dados: DadosRascunhoSessao,
): Promise<void> {
  try {
    const db = await getDb();
    const record: RascunhoSessaoRecord = {
      id: 'atual',
      atualizadoEm: new Date().toISOString(),
      formato: dados.formato,
      tituloCatalogo: dados.tituloCatalogo,
      catalogos: dados.catalogos.map((c) => ({
        id: c.id,
        nomeArquivo: c.nomeArquivo,
        nomeExibicao: c.nomeExibicao,
        totalPaginas: c.totalPaginas,
        ehExemplo: c.ehExemplo,
        pdfBuffer: new Uint8Array(c.bytes).buffer,
        paginas: c.paginas,
      })),
      idsSelecionados: dados.idsSelecionados,
      paginasReservadas: dados.paginasReservadas,
      identificacoes: dados.identificacoes,
      edicoesPorPagina: dados.edicoesPorPagina,
    };
    await db.put(STORE_RASCUNHO, record);
  } catch {
    // Se o navegador limitar espaço local, segue funcionando normalmente em memória.
  }
}

export async function carregarRascunhoSessao(): Promise<DadosRascunhoSessao | null> {
  try {
    const db = await getDb();
    const record = (await db.get(STORE_RASCUNHO, 'atual')) as
      | RascunhoSessaoRecord
      | undefined;
    if (!record) return null;
    const catalogos: CatalogoImportado[] = Array.isArray(record.catalogos)
      ? record.catalogos.map((c) => ({
          id: c.id,
          nomeArquivo: c.nomeArquivo,
          nomeExibicao: c.nomeExibicao,
          totalPaginas: c.totalPaginas,
          ehExemplo: c.ehExemplo,
          bytes: new Uint8Array(c.pdfBuffer.slice(0)),
          paginas: Array.isArray(c.paginas) ? c.paginas : [],
        }))
      : [];
    return {
      formato: record.formato,
      tituloCatalogo: record.tituloCatalogo || '',
      catalogos,
      idsSelecionados: Array.isArray(record.idsSelecionados)
        ? record.idsSelecionados
        : [],
      paginasReservadas: Array.isArray(record.paginasReservadas)
        ? record.paginasReservadas
        : [],
      identificacoes:
        record.identificacoes && typeof record.identificacoes === 'object'
          ? record.identificacoes
          : {},
      edicoesPorPagina:
        record.edicoesPorPagina && typeof record.edicoesPorPagina === 'object'
          ? record.edicoesPorPagina
          : {},
    };
  } catch {
    return null;
  }
}

export async function limparRascunhoSessao(): Promise<void> {
  try {
    const db = await getDb();
    await db.delete(STORE_RASCUNHO, 'atual');
  } catch {
    // noop
  }
}
