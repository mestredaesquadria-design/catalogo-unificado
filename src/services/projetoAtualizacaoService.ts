import {
  calcularAlturaCabecalhoPct,
  montarCatalogoGeralPdf,
  type ItemMontagemPagina,
} from './catalogoBuilderService';
import {
  listarTodosCatalogosCompletos,
  obterCatalogoSalvoPorId,
  obterModeloSalvoPorId,
  salvarCatalogoLocal,
} from './catalogoStorageService';
import type {
  CatalogoSalvoResumo,
  EntradaHistoricoModelo,
  ModeloPdf,
  ProjetoSnapshot,
} from '../types/catalogo';

export function construirItensDeSnapshot(snapshot: ProjetoSnapshot): ItemMontagemPagina[] {
  const mapaFontes = new Map(snapshot.catalogosFontes.map((f) => [f.id, f]));
  const mapaReservadas = new Map(snapshot.paginasReservadas.map((r) => [r.id, r]));

  const itens: ItemMontagemPagina[] = [];

  for (const id of snapshot.idsSelecionados) {
    const reservada = mapaReservadas.get(id);
    if (reservada) {
      const dados = snapshot.identificacoes[id];
      itens.push({
        pageId: id,
        catalogoId: 'reservada',
        catalogoNome: reservada.catalogoRotulo.trim() || 'Página reservada',
        numeroPaginaOriginal: 0,
        perfil: dados?.perfil?.trim() || reservada.titulo.trim() || 'Página reservada',
        linha: dados?.linha?.trim() ?? '',
        linhaManualCompleta: dados?.linhaManualCompleta ?? '',
        usarLinhaManual: Boolean(dados?.usarLinhaManual),
        ehReservada: true,
        observacaoReservada: reservada.observacao,
      });
      continue;
    }

    const [catId, numStr] = id.split('::');
    const fonte = mapaFontes.get(catId);
    if (!fonte) continue;
    const dados = snapshot.identificacoes[id];
    itens.push({
      pageId: id,
      catalogoId: fonte.id,
      catalogoNome: fonte.nomeExibicao.trim() || fonte.nomeArquivo,
      numeroPaginaOriginal: Number(numStr) || 1,
      perfil: dados?.perfil?.trim() ?? '',
      linha: dados?.linha?.trim() ?? '',
      linhaManualCompleta: dados?.linhaManualCompleta ?? '',
      usarLinhaManual: Boolean(dados?.usarLinhaManual),
      ehReservada: false,
    });
  }

  return itens;
}

/**
 * Reconstroi um projeto salvo aplicando um novo modelo (capa + cabeçalho),
 * preservando 100% das páginas, ordem, linhas de identificação e páginas reservadas,
 * e recalculando automaticamente a área de conteúdo se a altura do cabeçalho mudou.
 */
export async function aplicarModeloEmProjetoSalvo(params: {
  projetoId: string;
  novoModelo: ModeloPdf;
  modo: 'atualizar' | 'voltar-anterior';
  novoHistoricoManual?: EntradaHistoricoModelo[];
  onProgresso?: (mensagem: string, percentual: number) => void;
}): Promise<{
  resumo: CatalogoSalvoResumo;
  bytes: Uint8Array;
  recalculouConteudo: boolean;
}> {
  const { projetoId, novoModelo, modo, novoHistoricoManual, onProgresso } = params;
  const projeto = await obterCatalogoSalvoPorId(projetoId);
  if (!projeto || !projeto.snapshot) {
    throw new Error('Este projeto foi salvo em uma versão antiga e não possui cópia editável.');
  }

  const snap = projeto.snapshot;
  const itens = construirItensDeSnapshot(snap);
  if (itens.length === 0) {
    throw new Error('Este projeto não tem páginas selecionadas para atualizar.');
  }

  const alturaNovaPct = calcularAlturaCabecalhoPct(novoModelo, snap.formato);
  const catalogos = snap.catalogosFontes.map((f) => ({
    id: f.id,
    bytes: new Uint8Array(f.pdfBuffer.slice(0)),
  }));

  const montado = await montarCatalogoGeralPdf({
    modelo: novoModelo,
    formato: snap.formato,
    catalogos,
    itens,
    tituloCatalogo: projeto.nome,
    alturaCabecalhoAnteriorPct: snap.alturaCabecalhoPct,
    onProgresso,
  });

  let historicoAtualizado: EntradaHistoricoModelo[];
  if (novoHistoricoManual) {
    historicoAtualizado = novoHistoricoManual;
  } else if (modo === 'atualizar') {
    historicoAtualizado = [...snap.historicoModelos];
    if (snap.modeloAtualId && snap.modeloAtualId !== novoModelo.id) {
      historicoAtualizado.push({
        modeloId: snap.modeloAtualId,
        nomeArquivo: snap.modeloAtualNome,
        versao: snap.modeloAtualVersao,
        aplicadoEm: new Date().toISOString(),
        alturaCabecalhoPct: snap.alturaCabecalhoPct,
      });
    }
  } else {
    historicoAtualizado = snap.historicoModelos.slice(0, -1);
  }

  const novoSnapshot: ProjetoSnapshot = {
    ...snap,
    modeloAtualId: novoModelo.id ?? snap.modeloAtualId,
    modeloAtualNome: novoModelo.nomeArquivo,
    modeloAtualVersao: novoModelo.versao ?? 1,
    alturaCabecalhoPct: alturaNovaPct,
    historicoModelos: historicoAtualizado,
  };

  const resumo = await salvarCatalogoLocal({
    idExistente: projeto.id,
    nome: projeto.nome,
    bytes: montado.bytes,
    totalPaginas: montado.totalPaginas,
    paginasPerfis: montado.paginasPerfis,
    paginasReservadasCount: montado.paginasReservadasCount,
    paginasSumario: montado.paginasSumario,
    perfisResumo: itens.map((it) => it.perfil).filter(Boolean),
    snapshot: novoSnapshot,
  });

  return {
    resumo,
    bytes: montado.bytes,
    recalculouConteudo: montado.recalculouConteudo,
  };
}

/**
 * Atualiza TODOS os projetos salvos com o novo modelo, preservando conteúdo e histórico.
 */
export async function atualizarTodosProjetosSalvosComModelo(
  novoModelo: ModeloPdf,
  onProgresso?: (atual: number, total: number, nomeProjeto: string) => void,
): Promise<{
  atualizados: number;
  recalculados: number;
  ignorados: number;
}> {
  const todos = await listarTodosCatalogosCompletos();
  const elegiveis = todos.filter((p) => Boolean(p.snapshot));
  let atualizados = 0;
  let recalculados = 0;
  let ignorados = todos.length - elegiveis.length;

  for (let i = 0; i < elegiveis.length; i++) {
    const proj = elegiveis[i];
    onProgresso?.(i + 1, elegiveis.length, proj.nome);
    try {
      const res = await aplicarModeloEmProjetoSalvo({
        projetoId: proj.id,
        novoModelo,
        modo: 'atualizar',
      });
      atualizados++;
      if (res.recalculouConteudo) recalculados++;
    } catch {
      ignorados++;
    }
  }

  return { atualizados, recalculados, ignorados };
}

/**
 * Restaura o modelo imediatamente anterior salvo no histórico de um projeto específico.
 */
export async function voltarProjetoParaModeloAnterior(projetoId: string): Promise<{
  resumo: CatalogoSalvoResumo;
  bytes: Uint8Array;
  modeloRestaurado: ModeloPdf;
  recalculouConteudo: boolean;
}> {
  const projeto = await obterCatalogoSalvoPorId(projetoId);
  if (!projeto?.snapshot) {
    throw new Error('Não encontramos os dados deste projeto.');
  }
  const hist = projeto.snapshot.historicoModelos;
  if (!hist.length) {
    throw new Error('Este projeto não tem um modelo anterior salvo.');
  }

  const anterior = hist[hist.length - 1];
  const modeloAnterior = await obterModeloSalvoPorId(anterior.modeloId);
  if (!modeloAnterior) {
    throw new Error('O arquivo do modelo anterior não está mais disponível neste navegador.');
  }

  const res = await aplicarModeloEmProjetoSalvo({
    projetoId,
    novoModelo: modeloAnterior,
    modo: 'voltar-anterior',
    novoHistoricoManual: hist.slice(0, -1),
  });

  return {
    ...res,
    modeloRestaurado: modeloAnterior,
  };
}
