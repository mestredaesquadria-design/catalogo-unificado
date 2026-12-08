import type {
  AcaoAssistente,
  AnaliseOrdemIa,
  BlocoTextoCabecalhoCorrigido,
  ElementoDetectadoPagina,
} from '../types/catalogo';

export interface RespostaIdentificacaoIa {
  encontrado: boolean;
  perfil: string;
  linha: string;
  descricaoCurta: string;
  confianca: 'alta' | 'media' | 'baixa';
}

export async function consultarAssistenteIa(params: {
  mensagem: string;
  historico: Array<{ autor: 'usuario' | 'ia'; texto: string }>;
  contexto: Record<string, unknown>;
}): Promise<{ resposta: string; acoes: AcaoAssistente[] }> {
  const res = await fetch('/api/catalogo/assistente', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as {
    resposta?: string;
    acoes?: AcaoAssistente[];
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error || 'O assistente não conseguiu responder agora. Tente novamente em instantes.',
    );
  }

  return {
    resposta:
      typeof data.resposta === 'string' && data.resposta.trim()
        ? data.resposta.trim()
        : 'Tudo certo! Como posso ajudar mais?',
    acoes: Array.isArray(data.acoes) ? data.acoes : [],
  };
}

export async function identificarPerfilPaginaIa(params: {
  textoPagina: string;
  imagemBase64: string;
  catalogoNome: string;
  paginaNumero: number;
}): Promise<RespostaIdentificacaoIa> {
  const res = await fetch('/api/catalogo/identificar-pagina', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<RespostaIdentificacaoIa> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error || 'Não foi possível ler esta página automaticamente. Você pode digitar o perfil abaixo.',
    );
  }

  return {
    encontrado: Boolean(data.encontrado && data.perfil),
    perfil: typeof data.perfil === 'string' ? data.perfil.trim() : '',
    linha: typeof data.linha === 'string' ? data.linha.trim() : '',
    descricaoCurta: typeof data.descricaoCurta === 'string' ? data.descricaoCurta.trim() : '',
    confianca:
      data.confianca === 'alta' || data.confianca === 'media' || data.confianca === 'baixa'
        ? data.confianca
        : 'baixa',
  };
}

export async function analisarOrdemEDuplicadosIa(
  paginas: Array<{
    id: string;
    catalogoNome: string;
    paginaOriginal: number;
    perfil: string;
  }>,
): Promise<AnaliseOrdemIa> {
  const res = await fetch('/api/catalogo/analisar-ordem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paginas }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<AnaliseOrdemIa> & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error || 'Não foi possível verificar a ordem e perfis repetidos agora.',
    );
  }

  return {
    duplicados: Array.isArray(data.duplicados) ? data.duplicados : [],
    foraDeOrdem: Boolean(data.foraDeOrdem),
    motivoOrdem: typeof data.motivoOrdem === 'string' ? data.motivoOrdem : '',
    ordemSugeridaIds: Array.isArray(data.ordemSugeridaIds)
      ? data.ordemSugeridaIds
      : paginas.map((p) => p.id),
  };
}

export async function lerTextosBorradosCabecalhoIa(params: {
  imagemBase64: string;
  apenasVermelho?: boolean;
}): Promise<{
  resumo: string;
  blocos: Array<BlocoTextoCabecalhoCorrigido & { estaBorrado?: boolean }>;
}> {
  const res = await fetch('/api/catalogo/ler-textos-cabecalho', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as {
    resumo?: string;
    blocos?: Array<BlocoTextoCabecalhoCorrigido & { estaBorrado?: boolean }>;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error || 'Não foi possível ler os textos borrados do cabeçalho agora.',
    );
  }

  return {
    resumo: typeof data.resumo === 'string' ? data.resumo.trim() : '',
    blocos: Array.isArray(data.blocos) ? data.blocos : [],
  };
}

export async function detectarElementosPaginaIa(
  imagemBase64: string,
  alvo: 'codigo' | 'peso' | 'ambos' = 'ambos',
): Promise<ElementoDetectadoPagina[]> {
  const res = await fetch('/api/catalogo/detectar-elementos-pagina', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imagemBase64, alvo }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    elementos?: ElementoDetectadoPagina[];
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error || 'Não foi possível localizar códigos e pesos nesta página agora.',
    );
  }

  return Array.isArray(data.elementos) ? data.elementos : [];
}

/**
 * Verificação local complementar de duplicados exatos (instantânea enquanto o usuário edita).
 */
export function detectarDuplicadosLocais(
  paginas: Array<{ id: string; perfil: string; catalogoNome: string }>,
): AnaliseOrdemIa['duplicados'] {
  const mapa = new Map<string, { label: string; ids: string[]; cats: Set<string> }>();

  for (const p of paginas) {
    const bruto = p.perfil.trim();
    if (!bruto) continue;
    // Extrai o código inicial antes de travessão/traço longo ou usa texto normalizado
    const base = bruto.split(/\s+[—–-]\s+/)[0].trim();
    const chave = base.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (chave.length < 2) continue;

    const atual = mapa.get(chave);
    if (atual) {
      atual.ids.push(p.id);
      atual.cats.add(p.catalogoNome);
    } else {
      mapa.set(chave, { label: base, ids: [p.id], cats: new Set([p.catalogoNome]) });
    }
  }

  const resultado: AnaliseOrdemIa['duplicados'] = [];
  for (const item of mapa.values()) {
    if (item.ids.length >= 2) {
      const listaCats = Array.from(item.cats).join(' e ');
      resultado.push({
        perfil: item.label,
        pageIds: item.ids,
        explicacao:
          item.cats.size > 1
            ? `Aparece em ${item.ids.length} páginas (${listaCats}).`
            : `Aparece ${item.ids.length} vezes no mesmo catálogo.`,
      });
    }
  }
  return resultado;
}
