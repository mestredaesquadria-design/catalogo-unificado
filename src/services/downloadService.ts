import { sanitizeFilename, triggerBlobDownload } from '../lib/layoutUtils';
import type { ResultadoDownloadPdf } from '../types/types';
import { TAMANHO_MAX_PDF_BYTES, verificarAssinaturaPdf } from './pdfService';

const PROXY_ENDPOINT = '/api/fetch-pdf';
const DEFAULT_TIMEOUT_MS = 20000;

export interface OpcoesDownloadPdf {
  onProgress?: (recebidos: number, total: number | null) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export function validarUrlPdf(rawUrl: string): { valido: boolean; url?: string; erro?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valido: false, erro: 'Informe o endereço (URL) do arquivo PDF.' };
  }
  if (trimmed.length > 2048) {
    return { valido: false, erro: 'O link informado é longo demais.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valido: false,
      erro: 'Endereço inválido. Use um link completo começando com https:// ou http://.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valido: false, erro: 'Apenas endereços http:// e https:// são suportados.' };
  }

  if (parsed.username || parsed.password) {
    return { valido: false, erro: 'Links com usuário ou senha embutidos não são permitidos.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host === '127.0.0.1' || host === '::1') {
    return { valido: false, erro: 'Endereços locais ou privados não são permitidos.' };
  }

  return { valido: true, url: parsed.toString() };
}

export function extrairNomeArquivoDeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const segment = decodeURIComponent(parsed.pathname.split('/').pop() || '');
    return sanitizeFilename(segment || 'documento', 'pdf');
  } catch {
    return 'documento.pdf';
  }
}

/**
 * Baixa um arquivo PDF a partir de uma URL pública usando o proxy seguro do servidor
 * (`/api/fetch-pdf`), com acompanhamento de progresso em tempo real e suporte a cancelamento.
 */
export async function baixarPdfPorUrl(
  rawUrl: string,
  opcoes?: OpcoesDownloadPdf,
): Promise<ResultadoDownloadPdf> {
  const check = validarUrlPdf(rawUrl);
  if (!check.valido || !check.url) {
    throw new Error(check.erro || 'Endereço URL inválido.');
  }

  const controller = new AbortController();
  const timeoutMs = opcoes?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (opcoes?.signal) {
    if (opcoes.signal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Download cancelado pelo usuário.', 'AbortError');
    }
    opcoes.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(PROXY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: check.url }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let msg = `Erro HTTP ${response.status} ao baixar o PDF.`;
      try {
        const body = (await response.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // mantém mensagem padrão
      }
      throw new Error(msg);
    }

    const headerName = response.headers.get('X-PDF-Filename');
    const filename = headerName
      ? sanitizeFilename(decodeURIComponent(headerName), 'pdf')
      : extrairNomeArquivoDeUrl(check.url);

    const contentLengthHeader = response.headers.get('Content-Length');
    const totalBytes = contentLengthHeader ? Number(contentLengthHeader) || null : null;

    if (totalBytes && totalBytes > TAMANHO_MAX_PDF_BYTES) {
      throw new Error('O arquivo PDF excede o limite máximo permitido de 25 MB.');
    }

    const reader = response.body?.getReader();
    let bytes: Uint8Array;

    if (reader) {
      const chunks: Uint8Array[] = [];
      let recebidos = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          recebidos += value.byteLength;
          if (recebidos > TAMANHO_MAX_PDF_BYTES) {
            reader.cancel().catch(() => undefined);
            throw new Error('O arquivo PDF excede o limite máximo permitido de 25 MB.');
          }
          chunks.push(value);
          opcoes?.onProgress?.(recebidos, totalBytes);
        }
      }

      bytes = new Uint8Array(recebidos);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      const buf = await response.arrayBuffer();
      bytes = new Uint8Array(buf);
      opcoes?.onProgress?.(bytes.byteLength, bytes.byteLength);
    }

    if (!verificarAssinaturaPdf(bytes)) {
      throw new Error('O endereço informado não retornou um arquivo PDF válido.');
    }

    return {
      bytes,
      filename,
      tamanhoBytes: bytes.byteLength,
      urlOrigem: check.url,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (opcoes?.signal?.aborted) {
        throw new Error('Download cancelado.');
      }
      throw new Error('Tempo limite esgotado ao baixar o arquivo PDF.');
    }
    throw err instanceof Error ? err : new Error('Não foi possível baixar o arquivo PDF.');
  } finally {
    clearTimeout(timeoutId);
    opcoes?.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function baixarBlobComoArquivo(blob: Blob, nome: string, extensao: string): void {
  triggerBlobDownload(blob, sanitizeFilename(nome, extensao));
}

export function baixarBytesComoPdf(bytes: Uint8Array, nome: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  baixarBlobComoArquivo(blob, nome, 'pdf');
}

export const downloadService = {
  validarUrlPdf,
  extrairNomeArquivoDeUrl,
  baixarPdfPorUrl,
  baixarBlobComoArquivo,
  baixarBytesComoPdf,
};
