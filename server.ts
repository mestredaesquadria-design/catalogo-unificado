import 'dotenv/config';
import express from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MODEL_NAME = 'gemini-4-hydrogen';

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 15000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isPrivateOrBlockedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && parts[2] === 0) return true; // IETF protocol
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrBlockedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrBlockedIPv4(mapped);
    }
    return true;
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (/^fe[89ab]/.test(normalized)) return true; // link-local fe80::/10
  if (normalized.startsWith('ff')) return true; // multicast
  return false;
}

function isBlockedIp(ip: string): boolean {
  const ipType = net.isIP(ip);
  if (ipType === 4) return isPrivateOrBlockedIPv4(ip);
  if (ipType === 6) return isPrivateOrBlockedIPv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Endereço URL inválido.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Apenas links http:// ou https:// são permitidos.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Links com usuário ou senha embutidos não são permitidos.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Este endereço não é permitido por segurança.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Endereços de rede privada ou local não são permitidos.');
    }
    return parsed;
  }

  let resolved: Array<{ address: string }>;
  try {
    resolved = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Não foi possível resolver o domínio informado.');
  }

  if (!resolved.length || resolved.some((entry) => isBlockedIp(entry.address))) {
    throw new Error('O domínio informado aponta para um endereço restrito.');
  }

  return parsed;
}

async function fetchPdfWithRedirects(rawUrl: string): Promise<{ buffer: Buffer; filename: string }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/pdf,application/octet-stream;q=0.9,*/*;q=0.1',
          'User-Agent': 'PDFDesignPro/1.0',
        },
      });
    } catch (err) {
      clearTimeout(timeout);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Tempo limite esgotado ao baixar o PDF.');
      }
      throw new Error('Não foi possível conectar ao servidor do link informado.');
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      clearTimeout(timeout);
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirecionamento inválido do servidor remoto.');
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!response.ok) {
      clearTimeout(timeout);
      throw new Error(`O servidor remoto retornou erro HTTP ${response.status}.`);
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > MAX_PDF_BYTES) {
      clearTimeout(timeout);
      throw new Error('O arquivo PDF excede o limite máximo de 25 MB.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      clearTimeout(timeout);
      throw new Error('Resposta vazia do servidor remoto.');
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_PDF_BYTES) {
            reader.cancel().catch(() => undefined);
            throw new Error('O arquivo PDF excede o limite máximo de 25 MB.');
          }
          chunks.push(value);
        }
      }
    } finally {
      clearTimeout(timeout);
    }

    const buffer = Buffer.concat(chunks);
    const headerStr = buffer.subarray(0, 8).toString('latin1');
    if (!headerStr.includes('%PDF-')) {
      throw new Error('O link informado não retornou um arquivo PDF válido.');
    }

    const urlPathPart = decodeURIComponent(safeUrl.pathname.split('/').pop() || 'documento.pdf');
    const cleanName = urlPathPart
      .replace(/[^a-zA-Z0-9À-ÿ._ -]/g, '_')
      .slice(0, 80);
    const filename = cleanName.toLowerCase().endsWith('.pdf')
      ? cleanName
      : `${cleanName || 'documento'}.pdf`;

    return { buffer, filename };
  }

  throw new Error('Muitos redirecionamentos ao tentar baixar o PDF.');
}

function handleAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'Erro desconhecido na IA.';
  if (message === 'API_KEY_MISSING') {
    return res.status(503).json({
      error: 'Chave da API Gemini não configurada em Settings > Secrets.',
    });
  }
  const lower = message.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return res.status(429).json({
      error: 'Limite de uso da IA atingido no momento. Aguarde alguns instantes e tente novamente.',
    });
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return res.status(403).json({
      error: 'Verifique a chave da API em Settings > Secrets.',
    });
  }
  return res.status(500).json({
    error: `Não foi possível concluir a ação de IA: ${message}`,
  });
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('api_key') || msg.includes('400') || msg.includes('403') || i === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw lastError;
}

const ALLOWED_FONTS = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Playfair Display',
  'Fraunces',
  'Oswald',
  'Lora',
  'Cormorant Garamond',
  'Manrope',
  'JetBrains Mono',
];

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Safe remote PDF download proxy
  app.post('/api/fetch-pdf', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      return res.status(400).json({ error: 'Informe um link (URL) válido de arquivo PDF.' });
    }
    try {
      const { buffer, filename } = await fetchPdfWithRedirects(rawUrl);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-PDF-Filename', encodeURIComponent(filename));
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar o arquivo PDF.';
      res.status(400).json({ error: msg });
    }
  });

  // 1. Generate a complete graphic layout from description
  app.post('/api/ai/generate-layout', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : 'cartaz';
    const width = Math.min(2400, Math.max(200, Number(req.body?.width) || 595));
    const height = Math.min(2400, Math.max(200, Number(req.body?.height) || 842));
    const includePhoto = typeof req.body?.suggestedPhotoUrl === 'string' ? req.body.suggestedPhotoUrl : '';

    if (!prompt) {
      return res.status(400).json({ error: 'Descreva o layout que deseja criar.' });
    }

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Crie um layout gráfico profissional em português do Brasil para a categoria "${category}".
Dimensões exatas da página: largura = ${width} pt, altura = ${height} pt.
Descrição do cliente: "${prompt}".
${includePhoto ? `Se fizer sentido incluir uma fotografia no layout, você pode criar 1 elemento type="image" e deixe o campo text vazio (o frontend preencherá a foto).` : 'Crie o layout usando tipografia forte, blocos geométricos, linhas finas e excelente respiro (sem elementos image).'}

Regras de design obrigatório:
- Gere entre 7 e 14 elementos bem distribuídos, sem sobreposição acidental de textos.
- Mantenha margens seguras de pelo menos ${Math.round(Math.min(width, height) * 0.06)} pt.
- Use hierarquia tipográfica clara (1 título de impacto, 1 subtítulo/kicker, corpo legível, rodapé/contato/chamada).
- Escolha no máximo 2 fontes dentre: ${ALLOWED_FONTS.join(', ')}.
- Garanta contraste alto (WCAG AA) entre cor do texto e o fundo atrás dele.
- Todos os textos devem ser naturais, completos e realistas em português (sem lorem ipsum).
- Retorne coordenadas (x, y, width, height) estritamente dentro de [0..${width}] e [0..${height}].
- Coloque elementos de fundo/formas ANTES dos textos na lista (z-order de trás para frente).`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um diretor de arte sênior especialista em design editorial, identidade visual, cartazes, cartões de visita, catálogos e propostas comerciais. Retorne apenas JSON válido conforme o schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                backgroundColor: { type: Type.STRING },
                backgroundGradient: { type: Type.STRING },
                elements: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, description: 'text, shape, line, or image' },
                      shapeKind: { type: Type.STRING, description: 'rect, rounded, circle, triangle' },
                      name: { type: Type.STRING },
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                      width: { type: Type.NUMBER },
                      height: { type: Type.NUMBER },
                      text: { type: Type.STRING },
                      fontFamily: { type: Type.STRING },
                      fontSize: { type: Type.NUMBER },
                      fontWeight: { type: Type.STRING, description: '400, 500, 600, 700, 800' },
                      textAlign: { type: Type.STRING, description: 'left, center, right' },
                      lineHeight: { type: Type.NUMBER },
                      letterSpacing: { type: Type.NUMBER },
                      color: { type: Type.STRING },
                      fill: { type: Type.STRING },
                      stroke: { type: Type.STRING },
                      strokeWidth: { type: Type.NUMBER },
                      borderRadius: { type: Type.NUMBER },
                      opacity: { type: Type.NUMBER },
                    },
                    required: ['type', 'x', 'y', 'width', 'height'],
                  },
                },
              },
              required: ['title', 'backgroundColor', 'elements'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 2. Automatically improve current page appearance, alignment, spacing, hierarchy
  app.post('/api/ai/improve-layout', async (req, res) => {
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'improve';
    const width = Math.min(2400, Math.max(200, Number(req.body?.width) || 595));
    const height = Math.min(2400, Math.max(200, Number(req.body?.height) || 842));
    const backgroundColor = typeof req.body?.backgroundColor === 'string' ? req.body.backgroundColor : '#FFFFFF';
    const elements = Array.isArray(req.body?.elements) ? req.body.elements.slice(0, 60) : [];

    if (!elements.length) {
      return res.status(400).json({ error: 'Adicione pelo menos um elemento na página antes de otimizar.' });
    }

    const compactElements = elements.map((el: Record<string, unknown>) => ({
      id: String(el.id ?? ''),
      type: String(el.type ?? 'text'),
      name: String(el.name ?? ''),
      x: Math.round(Number(el.x) || 0),
      y: Math.round(Number(el.y) || 0),
      width: Math.round(Number(el.width) || 100),
      height: Math.round(Number(el.height) || 40),
      text: typeof el.text === 'string' ? el.text.slice(0, 240) : undefined,
      fontFamily: typeof el.fontFamily === 'string' ? el.fontFamily : undefined,
      fontSize: typeof el.fontSize === 'number' ? el.fontSize : undefined,
      fontWeight: typeof el.fontWeight === 'string' ? el.fontWeight : undefined,
      color: typeof el.color === 'string' ? el.color : undefined,
      fill: typeof el.fill === 'string' ? el.fill : undefined,
      textAlign: typeof el.textAlign === 'string' ? el.textAlign : undefined,
    }));

    const modeInstructions =
      mode === 'align'
        ? 'Foque em corrigir alinhamentos, margens simétricas, espaçamentos verticais consistentes e evitar sobreposição de textos. Preserve as cores e fontes atuais.'
        : mode === 'presentation'
          ? 'Transforme este documento simples em uma lâmina de apresentação executiva sofisticada: melhore hierarquia tipográfica, adicione espaçamento generoso, harmonize cores com alto contraste e refine o ritmo visual.'
          : 'Melhore automaticamente a aparência geral: refine alinhamento em grade, hierarquia tipográfica, espaçamentos, bordas e harmonia de cores com contraste AA. Preserve todo o conteúdo textual original.';

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Página atual (${width}x${height} pt), fundo atual: ${backgroundColor}.
Instrução: ${modeInstructions}
Fontes disponíveis: ${ALLOWED_FONTS.join(', ')}.

Elementos atuais:
${JSON.stringify(compactElements)}

Retorne ajustes para os IDs existentes (não apague IDs importantes, mantenha cada elemento dentro de [0..${width}] x [0..${height}]) e uma lista curta de 3 melhorias aplicadas em português.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um designer gráfico sênior especialista em diagramação e tipografia. Retorne JSON válido conforme o schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                backgroundColor: { type: Type.STRING },
                summary: { type: Type.STRING },
                improvements: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                updates: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                      width: { type: Type.NUMBER },
                      height: { type: Type.NUMBER },
                      fontFamily: { type: Type.STRING },
                      fontSize: { type: Type.NUMBER },
                      fontWeight: { type: Type.STRING },
                      textAlign: { type: Type.STRING },
                      lineHeight: { type: Type.NUMBER },
                      color: { type: Type.STRING },
                      fill: { type: Type.STRING },
                      borderRadius: { type: Type.NUMBER },
                    },
                    required: ['id'],
                  },
                },
              },
              required: ['summary', 'improvements', 'updates'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 3. Suggest harmonious color palettes
  app.post('/api/ai/suggest-palettes', async (req, res) => {
    const context = typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 600) : 'Documento profissional moderno';
    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Sugira 3 paletas de cores profissionais, sofisticadas e com excelente contraste WCAG AA para o seguinte documento/projeto: "${context}".
Cada paleta deve ter nomes em português, breve justificativa de uso (1 frase), e códigos hexadecimais válidos (#RRGGBB). Varie os estilos (ex: uma clara editorial, uma contemporânea contrastada e uma escura ou arrojada).`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                palettes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                      background: { type: Type.STRING },
                      surface: { type: Type.STRING },
                      primary: { type: Type.STRING },
                      accent: { type: Type.STRING },
                      text: { type: Type.STRING },
                      mutedText: { type: Type.STRING },
                    },
                    required: ['name', 'rationale', 'background', 'surface', 'primary', 'accent', 'text', 'mutedText'],
                  },
                },
              },
              required: ['palettes'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 4. Multimodal OCR for scanned PDFs and imported images
  app.post('/api/ai/ocr', async (req, res) => {
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType =
      req.body?.mimeType === 'image/jpeg' || req.body?.mimeType === 'image/webp'
        ? req.body.mimeType
        : 'image/png';

    if (!imageBase64 || imageBase64.length > 14 * 1024 * 1024) {
      return res.status(400).json({ error: 'Imagem da página inválida ou muito grande para OCR.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              {
                text: `Faça OCR (reconhecimento óptico de texto) preciso desta página de documento.
Retorne:
1. "fullText": todo o texto lido na ordem natural de leitura, com quebras de linha.
2. "blocks": lista de blocos/parágrafos de texto visíveis, cada um com coordenadas normalizadas de 0 a 1000 (x = esquerda, y = topo, w = largura, h = altura), peso estimado ("400", "600", "700"), cor aproximada em hex (#RRGGBB), cor de fundo atrás do texto em hex (#RRGGBB), alinhamento ("left", "center", "right") e tamanho de fonte relativo estimado em pontos (para página A4 de ~595pt de largura).
Preserve acentos, pontuação e números exatamente como aparecem na imagem.`,
              },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fullText: { type: Type.STRING },
                blocks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                      w: { type: Type.NUMBER },
                      h: { type: Type.NUMBER },
                      fontSize: { type: Type.NUMBER },
                      fontWeight: { type: Type.STRING },
                      color: { type: Type.STRING },
                      backgroundColor: { type: Type.STRING },
                      textAlign: { type: Type.STRING },
                    },
                    required: ['text', 'x', 'y', 'w', 'h'],
                  },
                },
              },
              required: ['fullText', 'blocks'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 5. Catálogo Unificado — Identify profile code/name on a catalog page
  app.post('/api/catalogo/identificar-pagina', async (req, res) => {
    const rawText = typeof req.body?.textoPagina === 'string' ? req.body.textoPagina.trim().slice(0, 6000) : '';
    const imageBase64 = typeof req.body?.imagemBase64 === 'string' ? req.body.imagemBase64 : '';
    const catalogoNome = typeof req.body?.catalogoNome === 'string' ? req.body.catalogoNome.trim().slice(0, 120) : '';
    const paginaNumero = Math.max(1, Math.min(9999, Number(req.body?.paginaNumero) || 1));

    if (!rawText && !imageBase64) {
      return res.status(400).json({ error: 'Envie o conteúdo ou a imagem da página para identificação.' });
    }
    if (imageBase64.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'A imagem desta página ficou grande demais para leitura automática.' });
    }

    const mimeType = imageBase64.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    const cleanBase64 = imageBase64 ? imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '') : '';

    const promptText = `Você está lendo a página ${paginaNumero} do catálogo "${catalogoNome || 'Catálogo de perfis'}".
Sua tarefa é identificar:
1. O PERFIL principal apresentado nesta página (código, referência ou nome exato do perfil, como aparece escrito no catálogo — por exemplo: "AL-104", "SU-039", "Perfil U 25x25", "CM-210 Marco Lateral").
2. O NOME DA LINHA (família ou sistema de esquadria/perfis — por exemplo: "Suprema", "Gold", "Integrada", "Mega 25", "Inova", "Fachada Glazing", "25mm"). Procure primeiro dentro da própria página; se não estiver escrito na página, use o nome da linha presente no nome do catálogo ("${catalogoNome || ''}"), removendo a palavra "Linha" no início (ex: retorne "Suprema" em vez de "Linha Suprema"). Se não for possível saber a linha, retorne "".

Regras obrigatórias:
- Copie o código/nome EXATAMENTE como está escrito no catálogo (não invente código).
- Se houver código + nome curto juntos no título principal, prefira a forma curta e clara (ex: "SU-039 — Travessa Inferior" ou "AL-104").
- Se a página mostrar vários perfis de uma mesma família, retorne o código/título do conjunto (ex: "Série AL-200").
- Se a página NÃO tiver nenhum perfil identificável (for página em branco, capa, texto institucional, índice ou ilegível), defina "encontrado": false e "perfil": "".
- Em "confianca", retorne "alta", "media" ou "baixa".
- Em "descricaoCurta", escreva no máximo 8 palavras simples em português explicando o que foi visto (ex: "Código no título principal da página").
${rawText ? `\nTexto extraído desta página:\n"""\n${rawText}\n"""` : '\nNenhum texto digital foi encontrado; leia diretamente pela imagem.'}`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (cleanBase64) {
      parts.push({ inlineData: { mimeType, data: cleanBase64 } });
    }
    parts.push({ text: promptText });

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um especialista em leitura de catálogos técnicos de perfis (alumínio, PVC, aço, vidraçaria, construção). Seja preciso, nunca invente códigos e responda apenas JSON válido.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                encontrado: { type: Type.BOOLEAN },
                perfil: { type: Type.STRING },
                linha: { type: Type.STRING },
                descricaoCurta: { type: Type.STRING },
                confianca: { type: Type.STRING, description: 'alta, media ou baixa' },
              },
              required: ['encontrado', 'perfil', 'linha', 'descricaoCurta', 'confianca'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        encontrado?: boolean;
        perfil?: string;
        linha?: string;
        descricaoCurta?: string;
        confianca?: string;
      };
      const perfilLimpo = typeof parsed.perfil === 'string' ? parsed.perfil.trim().slice(0, 120) : '';
      const linhaLimpa = typeof parsed.linha === 'string'
        ? parsed.linha.trim().replace(/^linha\s+/i, '').trim().slice(0, 80)
        : '';
      const confianca =
        parsed.confianca === 'alta' || parsed.confianca === 'media' || parsed.confianca === 'baixa'
          ? parsed.confianca
          : perfilLimpo
            ? 'media'
            : 'baixa';

      res.json({
        encontrado: Boolean(parsed.encontrado && perfilLimpo),
        perfil: perfilLimpo,
        linha: linhaLimpa,
        descricaoCurta:
          typeof parsed.descricaoCurta === 'string'
            ? parsed.descricaoCurta.trim().slice(0, 140)
            : '',
        confianca,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 6. Catálogo Unificado — Detect duplicate profiles and out-of-order pages
  app.post('/api/catalogo/analisar-ordem', async (req, res) => {
    const rawItems = Array.isArray(req.body?.paginas) ? req.body.paginas.slice(0, 200) : [];
    if (rawItems.length < 2) {
      return res.json({
        duplicados: [],
        foraDeOrdem: false,
        motivoOrdem: '',
        ordemSugeridaIds: rawItems.map((item: Record<string, unknown>) => String(item?.id ?? '')),
      });
    }

    interface PaginaAnalise {
      posicaoAtual: number;
      id: string;
      catalogoNome: string;
      paginaOriginal: number;
      perfil: string;
    }

    const paginas: PaginaAnalise[] = rawItems.map((item: Record<string, unknown>, idx: number) => ({
      posicaoAtual: idx + 1,
      id: String(item?.id ?? '').slice(0, 80),
      catalogoNome: String(item?.catalogoNome ?? '').slice(0, 100),
      paginaOriginal: Number(item?.paginaOriginal) || 1,
      perfil: String(item?.perfil ?? '').trim().slice(0, 120),
    }));

    const validIds = new Set<string>(paginas.map((p) => p.id));

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Analise esta lista de páginas selecionadas para montar um catálogo geral de perfis:
${JSON.stringify(paginas, null, 2)}

Faça duas verificações simples, em português claro e sem termos técnicos:
1. "duplicados": identifique se há perfis repetidos (mesmo código/referência ou claramente o mesmo perfil aparecendo em mais de uma página, inclusive em catálogos diferentes). Ignore páginas com "perfil" vazio.
2. "foraDeOrdem": verifique se a sequência atual está bagunçada (por exemplo, códigos fora da ordem numérica/alfabética natural dentro do mesmo catálogo ou misturados sem critério). Se estiver fora de ordem, retorne "foraDeOrdem": true, explique em 1 frase simples em "motivoOrdem" e devolva TODOS os IDs na melhor ordem em "ordemSugeridaIds" (agrupando por família/linha ou em ordem alfanumérica crescente natural). Se já estiver bem organizada, retorne "foraDeOrdem": false e mantenha a ordem atual.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você ajuda uma pessoa sem experiência técnica a organizar páginas de um catálogo de perfis. Seja objetivo, claro e devolva apenas JSON válido contendo exatamente os mesmos IDs recebidos.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                duplicados: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      perfil: { type: Type.STRING },
                      pageIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                      explicacao: { type: Type.STRING },
                    },
                    required: ['perfil', 'pageIds', 'explicacao'],
                  },
                },
                foraDeOrdem: { type: Type.BOOLEAN },
                motivoOrdem: { type: Type.STRING },
                ordemSugeridaIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['duplicados', 'foraDeOrdem', 'motivoOrdem', 'ordemSugeridaIds'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        duplicados?: Array<{ perfil?: string; pageIds?: string[]; explicacao?: string }>;
        foraDeOrdem?: boolean;
        motivoOrdem?: string;
        ordemSugeridaIds?: string[];
      };

      const duplicados = Array.isArray(parsed.duplicados)
        ? parsed.duplicados
            .map((d) => ({
              perfil: String(d.perfil ?? '').trim(),
              pageIds: Array.isArray(d.pageIds)
                ? d.pageIds.map(String).filter((id) => validIds.has(id))
                : [],
              explicacao: String(d.explicacao ?? '').trim(),
            }))
            .filter((d) => d.perfil && d.pageIds.length >= 2)
        : [];

      const rawSuggested = Array.isArray(parsed.ordemSugeridaIds)
        ? parsed.ordemSugeridaIds.map(String).filter((id) => validIds.has(id))
        : [];
      const uniqueSuggested = Array.from(new Set(rawSuggested));
      for (const p of paginas) {
        if (!uniqueSuggested.includes(p.id)) {
          uniqueSuggested.push(p.id);
        }
      }

      const currentOrder = paginas.map((p) => p.id);
      const changed = uniqueSuggested.some((id, idx) => id !== currentOrder[idx]);

      res.json({
        duplicados,
        foraDeOrdem: Boolean(parsed.foraDeOrdem && changed),
        motivoOrdem: changed ? String(parsed.motivoOrdem ?? '').trim() : '',
        ordemSugeridaIds: uniqueSuggested,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 7. Catálogo Unificado — Virtual assistant that explains and executes corrections on request
  app.post('/api/catalogo/assistente', async (req, res) => {
    const mensagem = typeof req.body?.mensagem === 'string' ? req.body.mensagem.trim().slice(0, 1500) : '';
    const historico = Array.isArray(req.body?.historico) ? req.body.historico.slice(-8) : [];
    const contexto = typeof req.body?.contexto === 'object' && req.body.contexto ? req.body.contexto : {};

    if (!mensagem) {
      return res.status(400).json({ error: 'Escreva uma pergunta ou o ajuste que deseja fazer.' });
    }

    const historicoTexto = historico
      .map((m: Record<string, unknown>) => {
        const quem = m?.autor === 'usuario' ? 'Usuário' : 'Assistente';
        return `${quem}: ${String(m?.texto ?? '').slice(0, 400)}`;
      })
      .join('\n');

    const prompt = `Estado atual do projeto no Catálogo Unificado:
${JSON.stringify(contexto, null, 2)}
${historicoTexto ? `\nConversa recente:\n${historicoTexto}\n` : ''}
Pedido atual do usuário: "${mensagem}"

Responda em português simples, acolhedor e SEM nenhum jargão técnico (sem falar JSON, API, ID, regex, array, pixel, render, banco de dados). Seja breve e direto (1 a 4 frases).

REGRAS DE EXECUÇÃO:
- Se o usuário estiver apenas tirando uma DÚVIDA ("como faço...", "o que falta...", "onde fica..."), responda explicando com clareza e retorne "acoes": [].
- Se o usuário PEDIR ou AUTORIZAR uma correção, organização ou ação ("mude", "mova", "passe", "coloque", "suba", "desça", "troque", "inverta", "jogue", "corrija", "remova", "organize", "selecione", "renomeie", "gere", "baixe", "volte", "ajuste", "crie", "abra", "vá para", "identifique", "faça", "carregue exemplo"), retorne os objetos correspondentes em "acoes" usando EXATAMENTE os IDs fornecidos no estado acima!
- Nunca invente IDs que não existem no estado.

Tipos de ação permitidos em "acoes":
- "ir_para_etapa" -> campo "etapa": "inicio" | "modelo" | "formato" | "catalogos" | "selecionar" | "gerar" | "baixar"
- "abrir_atualizar_modelo" -> abre a tela de trocar/atualizar capa e cabeçalho
- "abrir_historico" -> abre a janela de catálogos salvos
- "ajustar_cabecalho" -> campo "modoCabecalho": "automatico" | "largura-total" | "mais-alto" | "mais-baixo" | "percentual" (se "percentual", informar "alturaCabecalhoPct" entre 6 e 35)
- "alterar_formato_linha" -> campos opcionais: "padraoLinha" (pode usar {linha}, {perfil}, {catalogo}, {pagina}), "alinhamento" ("left"|"center"|"right"), "posicaoLinha" ("faixa-abaixo"|"base-cabecalho"|"centro-cabecalho")
- "alterar_selo_codigo" -> personaliza a caixinha destacada do código do perfil no cabeçalho (padrão: fundo azul #1D4ED8 e letra branca #FFFFFF). Campos opcionais: "seloAtivo" (true/false), "seloCorFundo" (cor em hex #RRGGBB, ex: "#1D4ED8", "#0F2544", "#15803D", "#B91C1C", "#1E293B", "#CA8A04"), "seloCorTexto" (cor em hex #RRGGBB, ex: "#FFFFFF", "#0F172A"), "seloPosicao" ("esquerda" | "direita")
- "aplicar_linha_paginas" -> define o nome da linha (campo "linha", ex: "Suprema", "Gold") em páginas específicas ("pageIds": [...]), em um catálogo inteiro ("catalogoId"), ou em todas as páginas selecionadas ("aplicarEmTodas": true). Se o usuário pedir para incluir o nome da linha no cabeçalho e {linha} ainda não estiver em formatoLinha.padrao, envie também "alterar_formato_linha" incluindo {linha}!
- "corrigir_imagens_borradas" -> VOCÊ CONSEGUE SIM corrigir imagens borradas, fotos sem foco e letras borradas (inclusive letras em vermelho borradas no cabeçalho!). Campos opcionais: "alvoCorrecao": "cabecalho" | "capa" | "paginas" | "tudo" (padrão "tudo"), "modoCorrecao": "automatico" (nitidez inteligente + correção de vermelho), "forte" (nitidez reforçada), "ia-letras" (lê e redesenha letras borradas do cabeçalho com letra vetorial perfeita — USE ESTE quando o usuário reclamar de letras/textos borrados ou letras vermelhas borradas no cabeçalho!), "desfazer" (volta ao original); "apenasVermelho": true/false (true se o usuário pedir para refazer só as letras vermelhas); "pageIds": [...] (se quiser páginas específicas); "ativarAutomatico": true/false (liga/desliga a correção automática em toda imagem borrada).
- "remover_marca_dagua" -> VOCÊ CONSEGUE SIM eliminar marcas d'água, carimbos de fundo e textos apagados ("RASCUNHO", "MODELO", logos repetidos no fundo) automaticamente! Campos opcionais: "alvoCorrecao": "cabecalho" | "capa" | "paginas" | "tudo" (padrão "tudo"), "intensidadeMarcaDagua": "automatico" (padrão, preserva desenhos técnicos e textos coloridos) | "forte" (para marcas d'água mais escuras/marcadas), "pageIds": [...] (se quiser páginas específicas), "ativarAutomatico": true/false (liga/desliga a remoção automática de marca d'água).
- "renomear_catalogo" -> campos "catalogoId" e "novoNome"
- "remover_catalogo" -> exclui um catálogo importado do projeto aberto. Campo "catalogoId" (pode usar o id ou o nome exato do catálogo).
- "remover_todos_catalogos" -> exclui TODOS os catálogos importados do projeto aberto (use quando o usuário pedir para apagar/excluir todos os catálogos adicionados).
- "excluir_catalogo_salvo" -> exclui um catálogo/projeto já salvo no computador. Campo "projetoSalvoId" (use o id ou nome de projetosSalvos no estado).
- "excluir_pagina_catalogo" -> EXCLUI DEFINITIVAMENTE uma ou mais páginas do catálogo importado (e também tira da seleção!). USE SEMPRE que o usuário pedir para "excluir", "apagar" ou "deletar" uma página do catálogo (não use "alternar_pagina" nesses casos!). Campos: "pageId" (ex: id da página) ou "pageIds": [...]. Se houver "paginaEmFocoPreview" no contexto e o usuário disser "exclua esta página", use esse id!
- "selecionar_todas_paginas" -> marca todas as páginas importadas
- "limpar_selecao" -> desmarca todas as páginas
- "alternar_pagina" -> apenas marca ou desmarca da seleção sem apagar do catálogo. Campos "pageId" e "incluir" (true/false).
- "mover_pagina" -> VOCÊ CONSEGUE SIM mover uma ou várias páginas para qualquer posição! Prefira esta ação sempre que o usuário pedir para mover, subir, descer, colocar no início, colocar no fim, ou posicionar uma página antes/depois de outra. Cada item de paginasSelecionadas informa "ordem" (1º, 2º, 3º...), "paginaFinal" (número impresso contando capa e sumário) e "paginaOriginal" (número no PDF importado). Campos:
  * "pageId" (exato de paginasSelecionadas; se o usuário disser "esta página" na pré-visualização, use "paginaEmFocoPreview") OU "pageIds": [...] (para mover várias páginas juntas, ex.: todas de uma tipologia/linha) OU "posicaoOrigem" (1-based em paginasSelecionadas)
  * "modoMovimento": "posicao" (vai para "posicaoDestino" 1-based em paginasSelecionadas) | "inicio" (vira 1ª) | "fim" (vira última) | "subir" (recua "deslocamento" posições, padrão 1) | "descer" (avança "deslocamento" posições, padrão 1) | "antes_de" (coloca antes de "paginaReferenciaId") | "depois_de" (coloca depois de "paginaReferenciaId")
  * "posicaoDestino" (número 1-based na lista de paginasSelecionadas quando "modoMovimento" for "posicao" — ex: 1 para primeira, 3 para terceira)
  * "deslocamento" (inteiro >= 1 quando "subir" ou "descer")
  * "paginaReferenciaId" (pageId exato da página de referência quando "antes_de" ou "depois_de")
- "trocar_paginas" -> troca duas páginas de lugar diretamente! Informe "pageId" e "paginaReferenciaId" (ou "posicaoOrigem" e "posicaoDestino", 1-based em paginasSelecionadas).
- "reordenar_paginas" -> organiza a lista inteira: use "criterioOrdem": "alfabetica" | "catalogo" | "inverter" | "original", OU envie "ordemIds" com os pageIds selecionados na nova ordem desejada.
- "adicionar_pagina_reservada" -> campos "titulo" e opcional "observacao"
- "atualizar_perfil_pagina" -> altera a tipologia/perfil exibido no canto esquerdo do cabeçalho da página. Campo "pageId" e opcionais "perfil" (ex: "VENEZIANA"), "linha", ou "linhaManualCompleta" + "usarLinhaManual": true. Se o usuário pedir para mostrar SOMENTE a tipologia no cabeçalho, envie também "alterar_formato_linha" com "padraoLinha": "{perfil}"!
- "configurar_rodape" -> apaga a numeração antiga no rodapé das páginas e/ou cria um rodapé limpo de 1 linha com contato do cliente! Campos opcionais: "cobrirRodapeAntigo" (true/false), "alturaRodapePct" (2 a 16, padrão 6), "mostrarContatoRodape" (true/false), "emailRodape", "telefoneRodape", "enderecoRodape", "textoRodape", "tamanhoFonteRodape" (7 a 14, padrão 8.5), "corTextoRodape" (#RRGGBB), "corFundoRodape" (#RRGGBB), "mostrarNumeroPaginaRodape" (true/false). Se o usuário pedir para mudar/apagar o rodapé só de uma página específica (ou "desta página"), envie também "pageId".
- "editar_elementos_pagina" -> VOCÊ CONSEGUE SIM mudar a cor do código e do peso DENTRO da imagem da página do catálogo, apagar áreas selecionadas ou defeitos, alterar textos selecionados ou adicionar novo texto/código/peso! Campos:
  * "operacaoElemento": "colorir_codigo" | "colorir_peso" | "colorir_codigo_e_peso" | "colorir_selecao" | "apagar_selecao" | "substituir_selecao" | "adicionar_texto" | "limpar_edicoes"
  * "pageId" ou "pageIds" ou "aplicarEmTodas": true (se houver "paginaEmFocoPreview" e o usuário disser "nesta página" ou "aqui", use "paginaEmFocoPreview"!)
  * "corFundoElemento" (#RRGGBB, ex: "#1D4ED8" azul, "#0F2544" azul escuro, "#DC2626" vermelho, "#15803D" verde, "#FFFFFF" branco)
  * "corTextoElemento" (#RRGGBB, ex: "#FFFFFF" branco, "#0F172A" escuro)
  * "soCorTexto": true/false (true se o usuário pedir para mudar APENAS a cor da letra mantendo o fundo atual!)
  * "textoElemento": novo texto quando "substituir_selecao" ou "adicionar_texto"
  * Se houver "areaSelecionadaPreview" no contexto e o usuário pedir "apague isso", "mude a cor disso", "troque para X", use "apagar_selecao" / "colorir_selecao" / "substituir_selecao" (o sistema usa automaticamente a área desenhada!).
- "gerar_3d_perfil" -> cria uma pequena imagem em 3D metálica ao lado do desenho do perfil! Campos opcionais: "pageId", "pageIds", "aplicarEmTodas": true, "acabamento3d": "aluminio" | "preto" | "branco" | "bronze" | "champanhe".
- "abrir_preview" -> abre a tela de visualização completa do catálogo ANTES de gerar (com capa, sumário, páginas e ferramentas de correção). Campo opcional "pageId".
- "remover_duplicados" -> remove cópias repetidas de perfis mantendo a primeira ocorrência
- "identificar_perfis_ia" -> opcional "relerTodas": true/false
- "alterar_titulo_catalogo" -> campo "novoNome"
- "gerar_catalogo_pdf" -> gera o PDF final (só envie se já houver modelo e pelo menos 1 página selecionada; senão explique o que falta!)
- "baixar_catalogo_atual" -> baixa o PDF gerado (só se já estiver gerado)
- "voltar_modelo_anterior" -> restaura o modelo anterior do projeto aberto (só se houver modelo anterior)
- "carregar_exemplos" -> campo "tipoExemplo": "modelo" | "catalogos" | "tudo"`;

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um assistente virtual paciente, simpático e prático do sistema Catálogo Unificado, feito para pessoas sem experiência em edição ou design. Nunca use jargão técnico. Retorne apenas JSON válido conforme o schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                resposta: { type: Type.STRING },
                acoes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      tipo: { type: Type.STRING },
                      etapa: { type: Type.STRING },
                      alturaCabecalhoPct: { type: Type.NUMBER },
                      modoCabecalho: { type: Type.STRING },
                      padraoLinha: { type: Type.STRING },
                      alinhamento: { type: Type.STRING },
                      posicaoLinha: { type: Type.STRING },
                      seloAtivo: { type: Type.BOOLEAN },
                      seloCorFundo: { type: Type.STRING },
                      seloCorTexto: { type: Type.STRING },
                      seloPosicao: { type: Type.STRING },
                      catalogoId: { type: Type.STRING },
                      novoNome: { type: Type.STRING },
                      pageId: { type: Type.STRING },
                      pageIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                      aplicarEmTodas: { type: Type.BOOLEAN },
                      incluir: { type: Type.BOOLEAN },
                      ordemIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                      criterioOrdem: { type: Type.STRING },
                      posicaoOrigem: { type: Type.NUMBER },
                      posicaoDestino: { type: Type.NUMBER },
                      modoMovimento: { type: Type.STRING },
                      deslocamento: { type: Type.NUMBER },
                      paginaReferenciaId: { type: Type.STRING },
                      titulo: { type: Type.STRING },
                      observacao: { type: Type.STRING },
                      perfil: { type: Type.STRING },
                      linha: { type: Type.STRING },
                      linhaManualCompleta: { type: Type.STRING },
                      usarLinhaManual: { type: Type.BOOLEAN },
                      relerTodas: { type: Type.BOOLEAN },
                      tipoExemplo: { type: Type.STRING },
                      alvoCorrecao: { type: Type.STRING },
                      modoCorrecao: { type: Type.STRING },
                      apenasVermelho: { type: Type.BOOLEAN },
                      ativarAutomatico: { type: Type.BOOLEAN },
                      intensidadeMarcaDagua: { type: Type.STRING },
                      projetoSalvoId: { type: Type.STRING },
                      cobrirRodapeAntigo: { type: Type.BOOLEAN },
                      alturaRodapePct: { type: Type.NUMBER },
                      mostrarContatoRodape: { type: Type.BOOLEAN },
                      emailRodape: { type: Type.STRING },
                      telefoneRodape: { type: Type.STRING },
                      enderecoRodape: { type: Type.STRING },
                      textoRodape: { type: Type.STRING },
                      tamanhoFonteRodape: { type: Type.NUMBER },
                      corTextoRodape: { type: Type.STRING },
                      corFundoRodape: { type: Type.STRING },
                      mostrarNumeroPaginaRodape: { type: Type.BOOLEAN },
                      operacaoElemento: { type: Type.STRING },
                      textoElemento: { type: Type.STRING },
                      corFundoElemento: { type: Type.STRING },
                      corTextoElemento: { type: Type.STRING },
                      soCorTexto: { type: Type.BOOLEAN },
                      areaX: { type: Type.NUMBER },
                      areaY: { type: Type.NUMBER },
                      areaLargura: { type: Type.NUMBER },
                      areaAltura: { type: Type.NUMBER },
                      acabamento3d: { type: Type.STRING },
                    },
                    required: ['tipo'],
                  },
                },
              },
              required: ['resposta', 'acoes'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        resposta?: string;
        acoes?: unknown[];
      };
      res.json({
        resposta:
          typeof parsed.resposta === 'string' && parsed.resposta.trim()
            ? parsed.resposta.trim()
            : 'Entendido! Me diga se precisar de mais algum ajuste.',
        acoes: Array.isArray(parsed.acoes) ? parsed.acoes.slice(0, 40) : [],
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 8. Catálogo Unificado — Detect blurry/red text blocks in header image for crisp vector redraw
  app.post('/api/catalogo/ler-textos-cabecalho', async (req, res) => {
    const imagemBase64 = typeof req.body?.imagemBase64 === 'string' ? req.body.imagemBase64 : '';
    const apenasVermelho = Boolean(req.body?.apenasVermelho);

    if (!imagemBase64) {
      return res.status(400).json({ error: 'Envie a imagem do cabeçalho para corrigir as letras.' });
    }
    if (imagemBase64.length > 14 * 1024 * 1024) {
      return res.status(400).json({ error: 'A imagem do cabeçalho ficou grande demais para análise.' });
    }

    const mimeType = imagemBase64.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    const cleanBase64 = imagemBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

    const promptText = `Analise cuidadosamente esta imagem de CABEÇALHO de catálogo técnico.
Encontre TODAS as linhas/blocos de texto legíveis que estão sobre fundo liso ou uniforme (especialmente textos em VERMELHO, bordô, laranja-avermelhado ou letras pequenas que parecem borradas, com compressão JPEG ou sem nitidez).
${apenasVermelho ? 'PRIORIDADE: foque nos textos em cor vermelha / bordô / avermelhada (marque ehVermelho: true).' : 'Inclua textos em vermelho (marque ehVermelho: true) e também outros textos borrados do cabeçalho.'}

NÃO inclua ícones, símbolos gráficos ou logotipos puramente desenhados — apenas palavras, telefones, sites, e-mails, títulos, subtítulos ou nomes de linha que possam ser reescritos de forma limpa e nítida.
Para cada linha de texto (retorne uma linha separada se o texto tiver várias linhas), informe:
- "texto": o texto EXATO escrito na imagem (preserve maiúsculas/minúsculas, acentos, números, traços e pontuação; nunca invente letras).
- "ymin", "xmin", "ymax", "xmax": caixa delimitadora JUSTA ao redor do texto, em inteiros de 0 a 1000 (onde 0 é topo/esquerda e 1000 é base/direita da imagem).
- "corTexto": cor principal da letra em hexadecimal #RRGGBB (se for vermelho borrado, use o tom de vermelho limpo e vivo correspondente, ex: "#CC0000" ou "#DC2626" ou "#B91C1C").
- "corFundo": cor do fundo liso atrás do texto em hexadecimal #RRGGBB (ex: "#FFFFFF").
- "negrito": true se a fonte for grossa/bold, false se normal.
- "italico": true se for inclinada.
- "alinhamento": "left", "center" ou "right".
- "ehVermelho": true se a letra for vermelha, bordô ou rosada-escura.
- "estaBorrado": true se o texto apresentar borramento, halo, pixelização ou baixa nitidez.`;

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              { text: promptText },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um especialista em restauração tipográfica e OCR preciso de cabeçalhos gráficos. Leia cada letra fielmente sem inventar palavras e devolva coordenadas exatas (0 a 1000) em JSON válido.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                resumo: { type: Type.STRING },
                blocos: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      texto: { type: Type.STRING },
                      ymin: { type: Type.INTEGER },
                      xmin: { type: Type.INTEGER },
                      ymax: { type: Type.INTEGER },
                      xmax: { type: Type.INTEGER },
                      corTexto: { type: Type.STRING },
                      corFundo: { type: Type.STRING },
                      negrito: { type: Type.BOOLEAN },
                      italico: { type: Type.BOOLEAN },
                      alinhamento: { type: Type.STRING },
                      ehVermelho: { type: Type.BOOLEAN },
                      estaBorrado: { type: Type.BOOLEAN },
                    },
                    required: [
                      'texto',
                      'ymin',
                      'xmin',
                      'ymax',
                      'xmax',
                      'corTexto',
                      'corFundo',
                      'negrito',
                      'alinhamento',
                      'ehVermelho',
                      'estaBorrado',
                    ],
                  },
                },
              },
              required: ['resumo', 'blocos'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        resumo?: string;
        blocos?: Array<Record<string, unknown>>;
      };

      const hexOk = (v: unknown, fb: string) => {
        const s = typeof v === 'string' ? v.trim() : '';
        return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : fb;
      };
      const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

      const rawBlocos = Array.isArray(parsed.blocos) ? parsed.blocos.slice(0, 20) : [];
      const blocos = rawBlocos
        .map((b, idx) => {
          const texto = typeof b.texto === 'string' ? b.texto.trim().slice(0, 140) : '';
          const ymin = Number(b.ymin);
          const xmin = Number(b.xmin);
          const ymax = Number(b.ymax);
          const xmax = Number(b.xmax);
          if (!texto || ![ymin, xmin, ymax, xmax].every(Number.isFinite)) return null;

          // Aceita tanto 0..1000 quanto 0..1 caso o modelo retorne fração
          const escala = Math.max(ymax, xmax) <= 1.05 ? 1 : 1000;
          const x = clamp01(Math.min(xmin, xmax) / escala);
          const y = clamp01(Math.min(ymin, ymax) / escala);
          const x2 = clamp01(Math.max(xmin, xmax) / escala);
          const y2 = clamp01(Math.max(ymin, ymax) / escala);
          const largura = x2 - x;
          const altura = y2 - y;
          if (largura < 0.015 || altura < 0.04 || largura > 0.98 || altura > 0.95) return null;

          const alinRaw = String(b.alinhamento ?? 'left').toLowerCase();
          const alinhamento =
            alinRaw === 'center' ? 'center' : alinRaw === 'right' ? 'right' : 'left';
          const ehVermelho = Boolean(b.ehVermelho);
          const estaBorrado = Boolean(b.estaBorrado);

          return {
            id: `txt_${Date.now()}_${idx}`,
            texto,
            x: Number(x.toFixed(4)),
            y: Number(y.toFixed(4)),
            largura: Number(largura.toFixed(4)),
            altura: Number(altura.toFixed(4)),
            corTexto: hexOk(b.corTexto, ehVermelho ? '#DC2626' : '#0F172A'),
            corFundo: hexOk(b.corFundo, '#FFFFFF'),
            negrito: Boolean(b.negrito),
            italico: Boolean(b.italico),
            alinhamento,
            ehVermelho,
            estaBorrado,
            ativo: apenasVermelho ? ehVermelho : ehVermelho || estaBorrado,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // Se pediu apenas vermelho mas nenhum veio marcado e existem borrados, ativa os borrados para o usuário revisar
      const algumAtivo = blocos.some((b) => b.ativo);
      if (!algumAtivo && blocos.length > 0 && !apenasVermelho) {
        for (const b of blocos) b.ativo = true;
      }

      res.json({
        resumo:
          typeof parsed.resumo === 'string'
            ? parsed.resumo.trim().slice(0, 220)
            : `${blocos.length} ${blocos.length === 1 ? 'texto encontrado' : 'textos encontrados'} no cabeçalho.`,
        blocos,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 9. Catálogo Unificado — Detect code & weight bounding boxes inside a catalog page image
  app.post('/api/catalogo/detectar-elementos-pagina', async (req, res) => {
    const imagemBase64 = typeof req.body?.imagemBase64 === 'string' ? req.body.imagemBase64 : '';
    const alvoRaw = typeof req.body?.alvo === 'string' ? req.body.alvo : 'ambos';
    const alvo = alvoRaw === 'codigo' || alvoRaw === 'peso' ? alvoRaw : 'ambos';

    if (!imagemBase64) {
      return res.status(400).json({ error: 'Envie a imagem da página para localizar código e peso.' });
    }
    if (imagemBase64.length > 14 * 1024 * 1024) {
      return res.status(400).json({ error: 'A imagem da página ficou grande demais para análise.' });
    }

    const mimeType = imagemBase64.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    const cleanBase64 = imagemBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

    const focoTexto =
      alvo === 'codigo'
        ? 'Encontre TODOS os CÓDIGOS de perfis (ex.: SU-001, SU039, GL-108, PC-123, CG-021, MP-304, AL-12, etc., incluindo a caixinha/etiqueta onde o código aparece).'
        : alvo === 'peso'
          ? 'Encontre TODOS os PESOS de perfis (ex.: 0,685 kg/m, 1.240 kg/m, 0,415 Kg/m, 450 g/m, "Peso: 0,528", incluindo a caixinha/célula do peso).'
          : 'Encontre TODOS os CÓDIGOS de perfis (tipo: "codigo", ex.: SU-001, SU039, GL-108, PC-123, CG-021, etc.) E TODOS os PESOS lineares de perfis (tipo: "peso", ex.: 0,685 kg/m, 1,24 kg/m, 450 g/m, "Peso: 0,528").';

    const promptText = `Analise esta página de catálogo técnico de perfis (esquadrias de alumínio/PVC/vidro/aço).
${focoTexto}

REGRAS:
- Ignore o cabeçalho da página (acima de ymin 110) e o rodapé (abaixo de ymax 940), a menos que haja um perfil claramente lá.
- Retorne caixas delimitadoras (ymin, xmin, ymax, xmax) JUSTAS (com folga mínima ao redor do texto ou da etiqueta colorida do código/peso), em inteiros de 0 a 1000 (0 = topo/esquerda, 1000 = base/direita).
- Se o código estiver dentro de uma caixinha/tarja retangular própria, cubra essa caixinha inteira com precisão.
- Nunca invente itens que não estejam visíveis na página. Limite de até 40 elementos.`;

    try {
      const ai = getAiClient();
      const response = await callWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              { text: promptText },
            ],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'Você é um especialista em leitura visual de catálogos técnicos de perfis. Retorne coordenadas exatas (0 a 1000) em JSON válido conforme o schema.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                elementos: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      tipo: { type: Type.STRING },
                      texto: { type: Type.STRING },
                      ymin: { type: Type.INTEGER },
                      xmin: { type: Type.INTEGER },
                      ymax: { type: Type.INTEGER },
                      xmax: { type: Type.INTEGER },
                    },
                    required: ['tipo', 'texto', 'ymin', 'xmin', 'ymax', 'xmax'],
                  },
                },
              },
              required: ['elementos'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        elementos?: Array<Record<string, unknown>>;
      };
      const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
      const raw = Array.isArray(parsed.elementos) ? parsed.elementos.slice(0, 40) : [];
      const elementos = raw
        .map((el) => {
          const texto = typeof el.texto === 'string' ? el.texto.trim().slice(0, 80) : '';
          const ymin = Number(el.ymin);
          const xmin = Number(el.xmin);
          const ymax = Number(el.ymax);
          const xmax = Number(el.xmax);
          if (!texto || ![ymin, xmin, ymax, xmax].every(Number.isFinite)) return null;
          const escala = Math.max(ymax, xmax) <= 1.05 ? 1 : 1000;
          const x = clamp01(Math.min(xmin, xmax) / escala);
          const y = clamp01(Math.min(ymin, ymax) / escala);
          const x2 = clamp01(Math.max(xmin, xmax) / escala);
          const y2 = clamp01(Math.max(ymin, ymax) / escala);
          const largura = x2 - x;
          const altura = y2 - y;
          if (largura < 0.01 || altura < 0.006 || largura > 0.7 || altura > 0.25) return null;
          const tipoStr = String(el.tipo ?? '').toLowerCase();
          const tipo =
            tipoStr.includes('peso') || /kg|g\/m/i.test(texto)
              ? 'peso'
              : tipoStr.includes('cod') || alvo === 'codigo'
                ? 'codigo'
                : 'texto';
          if (alvo === 'codigo' && tipo !== 'codigo') return null;
          if (alvo === 'peso' && tipo !== 'peso') return null;
          return {
            tipo,
            texto,
            x: Number(x.toFixed(4)),
            y: Number(y.toFixed(4)),
            largura: Number(largura.toFixed(4)),
            altura: Number(altura.toFixed(4)),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      res.json({ elementos });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { maxAge: '1h' }));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDF Design Pro listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
