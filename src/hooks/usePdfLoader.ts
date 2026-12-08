import { useCallback, useRef, useState } from 'react';
import { loadPdfSourceBytes, savePdfSourceBytes } from '../lib/storage';
import { baixarPdfPorUrl } from '../services/downloadService';
import {
  carregarPdfDeBytes,
  extrairArquivosDeDrop,
  extrairArquivosPdfDeInput,
  renderizarPaginaNoCanvas,
  validarArquivoPdf,
} from '../services/pdfService';
import { useStudioStore } from '../store/useStudioStore';
import type {
  EstadoCarregamentoPdf,
  ModoImportacaoPdf,
  OrigemDocumento,
  Pagina,
  ResultadoImportacaoPdf,
} from '../types/types';

const ESTADO_INICIAL: EstadoCarregamentoPdf = {
  ativo: false,
  etapa: 'ocioso',
  mensagem: '',
  paginaAtual: 0,
  totalPaginas: 0,
  bytesRecebidos: 0,
  totalBytes: null,
  progressoPercentual: 0,
};

export interface UsePdfLoaderOptions {
  onLoaded?: (resultado: ResultadoImportacaoPdf, modo: ModoImportacaoPdf) => void;
  onImageFiles?: (arquivos: File[]) => Promise<void> | void;
  onProjectFile?: (arquivo: File) => Promise<void> | void;
  onError?: (mensagem: string) => void;
}

export function usePdfLoader(options?: UsePdfLoaderOptions) {
  const [status, setStatus] = useState<EstadoCarregamentoPdf>(ESTADO_INICIAL);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const dragDepthRef = useRef(0);

  const abrirDocumentoImportado = useStudioStore((s) => s.abrirDocumentoImportado);
  const mesclarPaginasPdf = useStudioStore((s) => s.mesclarPaginasPdf);
  const registrarFontePdf = useStudioStore((s) => s.registrarFontePdf);

  const clearError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev.etapa === 'erro' ? ESTADO_INICIAL : prev));
  }, []);

  const cancelLoad = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus(ESTADO_INICIAL);
  }, []);

  const importarBytes = useCallback(
    async (
      bytes: Uint8Array,
      nomeArquivo: string,
      modo: ModoImportacaoPdf,
      origem: OrigemDocumento,
      urlOrigem?: string,
      signal?: AbortSignal,
    ): Promise<ResultadoImportacaoPdf> => {
      setStatus({
        ativo: true,
        etapa: 'processando',
        mensagem: `Carregando ${nomeArquivo}...`,
        paginaAtual: 0,
        totalPaginas: 0,
        bytesRecebidos: bytes.byteLength,
        totalBytes: bytes.byteLength,
        progressoPercentual: 15,
      });

      const resultado = await carregarPdfDeBytes(bytes, nomeArquivo, {
        origem,
        urlOrigem,
        signal,
        onProgress: (atual, total) => {
          const pct = Math.min(98, Math.round(15 + (atual / Math.max(1, total)) * 83));
          setStatus({
            ativo: true,
            etapa: 'processando',
            mensagem: `Processando página ${atual} de ${total}...`,
            paginaAtual: atual,
            totalPaginas: total,
            bytesRecebidos: bytes.byteLength,
            totalBytes: bytes.byteLength,
            progressoPercentual: pct,
          });
        },
      });

      await savePdfSourceBytes(resultado.sourceId, nomeArquivo, resultado.cleanBytes).catch(
        () => undefined,
      );

      if (modo === 'replace') {
        abrirDocumentoImportado({
          nome: resultado.documento.nome,
          paginas: resultado.paginas,
          sourceId: resultado.sourceId,
          bytes: resultado.cleanBytes,
          origem,
          urlOrigem,
        });
      } else {
        mesclarPaginasPdf(resultado.sourceId, resultado.cleanBytes, resultado.paginas);
      }

      setStatus({
        ativo: false,
        etapa: 'concluido',
        mensagem: `${resultado.paginas.length} página(s) carregada(s).`,
        paginaAtual: resultado.paginas.length,
        totalPaginas: resultado.paginas.length,
        bytesRecebidos: bytes.byteLength,
        totalBytes: bytes.byteLength,
        progressoPercentual: 100,
      });

      options?.onLoaded?.(resultado, modo);
      return resultado;
    },
    [abrirDocumentoImportado, mesclarPaginasPdf, options],
  );

  const openFromFile = useCallback(
    async (file: File, modo: ModoImportacaoPdf = 'replace'): Promise<ResultadoImportacaoPdf> => {
      const check = validarArquivoPdf(file);
      if (!check.valido) {
        const msg = check.erro || 'Arquivo PDF inválido.';
        setError(msg);
        options?.onError?.(msg);
        throw new Error(msg);
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);

      try {
        const buf = await file.arrayBuffer();
        return await importarBytes(
          new Uint8Array(buf),
          file.name,
          modo,
          'arquivo-local',
          undefined,
          controller.signal,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao abrir arquivo PDF.';
        setError(msg);
        setStatus({ ...ESTADO_INICIAL, etapa: 'erro', mensagem: msg });
        options?.onError?.(msg);
        throw err;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [importarBytes, options],
  );

  const openFromFiles = useCallback(
    async (files: File[], modoInicial: ModoImportacaoPdf = 'replace'): Promise<void> => {
      for (let i = 0; i < files.length; i++) {
        const modoAtual: ModoImportacaoPdf = i === 0 ? modoInicial : 'merge';
        await openFromFile(files[i], modoAtual);
      }
    },
    [openFromFile],
  );

  const openFromInputEvent = useCallback(
    async (
      event: React.ChangeEvent<HTMLInputElement>,
      modo: ModoImportacaoPdf = 'replace',
    ): Promise<void> => {
      const pdfs = extrairArquivosPdfDeInput(event.target);
      event.target.value = '';
      if (!pdfs.length) return;
      await openFromFiles(pdfs, modo);
    },
    [openFromFiles],
  );

  const openFromDropEvent = useCallback(
    async (
      event: React.DragEvent,
      modo: ModoImportacaoPdf = 'replace',
    ): Promise<void> => {
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOver(false);

      const { pdfs, imagens, projetos } = extrairArquivosDeDrop(event.dataTransfer);
      if (pdfs.length > 0) {
        await openFromFiles(pdfs, modo);
        return;
      }
      if (projetos.length > 0 && options?.onProjectFile) {
        await options.onProjectFile(projetos[0]);
        return;
      }
      if (imagens.length > 0 && options?.onImageFiles) {
        await options.onImageFiles(imagens);
      }
    },
    [openFromFiles, options],
  );

  const openFromUrl = useCallback(
    async (url: string, modo: ModoImportacaoPdf = 'replace'): Promise<ResultadoImportacaoPdf> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);

      setStatus({
        ativo: true,
        etapa: 'baixando',
        mensagem: 'Baixando PDF da internet...',
        paginaAtual: 0,
        totalPaginas: 0,
        bytesRecebidos: 0,
        totalBytes: null,
        progressoPercentual: 8,
      });

      try {
        const download = await baixarPdfPorUrl(url, {
          signal: controller.signal,
          onProgress: (recebidos, total) => {
            const pct = total
              ? Math.min(45, Math.round(5 + (recebidos / total) * 40))
              : 25;
            const mb = (recebidos / (1024 * 1024)).toFixed(1);
            setStatus({
              ativo: true,
              etapa: 'baixando',
              mensagem: total
                ? `Baixando PDF (${mb} MB)...`
                : `Baixando PDF (${mb} MB recebidos)...`,
              paginaAtual: 0,
              totalPaginas: 0,
              bytesRecebidos: recebidos,
              totalBytes: total,
              progressoPercentual: pct,
            });
          },
        });

        return await importarBytes(
          download.bytes,
          download.filename,
          modo,
          'url',
          download.urlOrigem,
          controller.signal,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao baixar o PDF pela URL.';
        setError(msg);
        setStatus({ ...ESTADO_INICIAL, etapa: 'erro', mensagem: msg });
        options?.onError?.(msg);
        throw err;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [importarBytes, options],
  );

  const ensureSourceBytes = useCallback(
    async (sourceId: string): Promise<Uint8Array | null> => {
      const atual = useStudioStore.getState().fontesPdf[sourceId];
      if (atual) return atual;
      const salvo = await loadPdfSourceBytes(sourceId);
      if (salvo) {
        registrarFontePdf(sourceId, salvo);
        return salvo;
      }
      return null;
    },
    [registrarFontePdf],
  );

  const renderPageOnCanvas = useCallback(
    async (canvas: HTMLCanvasElement, page: Pagina, zoom: number): Promise<boolean> => {
      if (!page.pdfSourceId || typeof page.pdfPageIndex !== 'number') return false;
      const bytes = await ensureSourceBytes(page.pdfSourceId);
      if (!bytes) return false;
      await renderizarPaginaNoCanvas(canvas, page.pdfSourceId, bytes, page.pdfPageIndex, {
        zoom,
      });
      return true;
    },
    [ensureSourceBytes],
  );

  const dragHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingOver(true);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingOver(false);
      }
    },
    onDrop: (e: React.DragEvent) => {
      void openFromDropEvent(e, 'replace');
    },
  };

  return {
    status,
    loading: status.ativo,
    error,
    isDraggingOver,
    dragHandlers,
    openFromFile,
    openFromFiles,
    openFromInputEvent,
    openFromDropEvent,
    openFromUrl,
    cancelLoad,
    clearError,
    ensureSourceBytes,
    renderPageOnCanvas,
  };
}
