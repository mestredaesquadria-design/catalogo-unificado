import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Eraser,
  ImagePlus,
  Loader2,
  MousePointer2,
  Pipette,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import type {
  AcabamentoPerfil3d,
  CaixaEdicaoPagina,
  ConfigFormatoLinha,
  EdicaoPagina,
  ImagemSobrePagina,
  ModeloPdf,
  TracoBorracha,
} from '../types/catalogo';
import {
  aplicarEdicoesNoCanvas,
  edicaoPaginaVazia,
  temEdicaoNaPagina,
} from '../services/edicaoPaginaService';
import { ACABAMENTOS_3D, gerarMiniaturaPerfil3d } from '../services/perfil3dService';
import {
  formatarTextoRodape,
  resolverRodape,
  resolverSeloCodigo,
} from '../services/catalogoBuilderService';

export interface AreaNormalizada {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

type FerramentaAtiva = 'selecionar' | 'borracha' | 'conta-gotas';

interface PageCanvasEditorProps {
  pageId: string;
  baseCanvas: HTMLCanvasElement | null;
  carregandoBase: boolean;
  modelo: ModeloPdf | null;
  formato: ConfigFormatoLinha;
  tipologiaTexto: string;
  linhaCabecalhoTexto: string;
  numeroPaginaFinal: number;
  edicao: EdicaoPagina;
  modoEditar: boolean;
  ocupadoIa?: boolean;
  onAtualizarEdicao: (nova: EdicaoPagina) => void;
  onAreaSelecionadaChange?: (area: AreaNormalizada | null) => void;
  onDetectarEColorirIa: (
    alvo: 'codigo' | 'peso' | 'ambos',
    cores: {
      corCodFundo: string;
      corCodTexto: string;
      corPesoFundo: string;
      corPesoTexto: string;
      soCorTexto: boolean;
    },
  ) => Promise<void>;
}

const CORES_RAPIDAS: Array<{ nome: string; fundo: string; texto: string }> = [
  { nome: 'Azul', fundo: '#1D4ED8', texto: '#FFFFFF' },
  { nome: 'Azul escuro', fundo: '#0F2544', texto: '#FFFFFF' },
  { nome: 'Preto', fundo: '#0F172A', texto: '#FFFFFF' },
  { nome: 'Verde', fundo: '#15803D', texto: '#FFFFFF' },
  { nome: 'Vermelho', fundo: '#B91C1C', texto: '#FFFFFF' },
  { nome: 'Amarelo', fundo: '#EAB308', texto: '#0F172A' },
  { nome: 'Cinza claro', fundo: '#E2E8F0', texto: '#0F172A' },
  { nome: 'Branco', fundo: '#FFFFFF', texto: '#0F172A' },
];

const ESPESSURAS_BORRACHA = [
  { rotulo: 'P', valor: 0.012 },
  { rotulo: 'M', valor: 0.025 },
  { rotulo: 'G', valor: 0.045 },
  { rotulo: 'GG', valor: 0.075 },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function rgbParaHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

export const PageCanvasEditor: React.FC<PageCanvasEditorProps> = ({
  pageId,
  baseCanvas,
  carregandoBase,
  modelo,
  formato,
  tipologiaTexto,
  linhaCabecalhoTexto,
  numeroPaginaFinal,
  edicao,
  modoEditar,
  ocupadoIa = false,
  onAtualizarEdicao,
  onAreaSelecionadaChange,
  onDetectarEColorirIa,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inputImgRef = useRef<HTMLInputElement | null>(null);

  const [ferramenta, setFerramenta] = useState<FerramentaAtiva>('selecionar');
  const [espessuraBorracha, setEspessuraBorracha] = useState(0.025);
  const [corBorracha, setCorBorracha] = useState('#FFFFFF');

  const [corFundoSel, setCorFundoSel] = useState(formato.corCodigoFundo || '#1D4ED8');
  const [corTextoSel, setCorTextoSel] = useState(formato.corCodigoTexto || '#FFFFFF');
  const [corPesoFundo, setCorPesoFundo] = useState(formato.corPesoFundo || '#0F2544');
  const [corPesoTexto, setCorPesoTexto] = useState(formato.corPesoTexto || '#FFFFFF');
  const [soCorTexto, setSoCorTexto] = useState(false);
  const [textoSubstituto, setTextoSubstituto] = useState('');

  const [acabamento3d, setAcabamento3d] = useState<AcabamentoPerfil3d>('aluminio');
  const [gerando3d, setGerando3d] = useState(false);
  const [confirmandoLimpar, setConfirmandoLimpar] = useState(false);
  const [avisoLocal, setAvisoLocal] = useState('');

  const [historicoUndo, setHistoricoUndo] = useState<EdicaoPagina[]>([]);
  const [areaDesenhada, setAreaDesenhada] = useState<AreaNormalizada | null>(null);
  const [itemSelecionado, setItemSelecionado] = useState<{
    colecao: 'caixa' | 'imagem';
    id: string;
  } | null>(null);

  // Estado temporário de desenho com ponteiro
  const desenhoRef = useRef<
    | { modo: 'area'; x0: number; y0: number }
    | { modo: 'borracha'; pontos: Array<{ x: number; y: number }> }
    | {
        modo: 'mover' | 'redimensionar';
        colecao: 'caixa' | 'imagem';
        id: string;
        x0: number;
        y0: number;
        orig: { x: number; y: number; largura: number; altura: number };
      }
    | null
  >(null);

  const [tracoAoVivo, setTracoAoVivo] = useState<Array<{ x: number; y: number }> | null>(null);

  // Limpa seleções ao trocar de página
  useEffect(() => {
    setAreaDesenhada(null);
    setItemSelecionado(null);
    setHistoricoUndo([]);
    setConfirmandoLimpar(false);
    setAvisoLocal('');
    setTextoSubstituto('');
  }, [pageId]);

  useEffect(() => {
    onAreaSelecionadaChange?.(areaDesenhada);
  }, [areaDesenhada, onAreaSelecionadaChange]);

  const commitarEdicao = useCallback(
    (proxima: EdicaoPagina) => {
      setHistoricoUndo((prev) => [...prev.slice(-24), structuredClone(edicao)]);
      onAtualizarEdicao(proxima);
    },
    [edicao, onAtualizarEdicao],
  );

  const handleDesfazer = () => {
    setHistoricoUndo((prev) => {
      if (prev.length === 0) return prev;
      const anterior = prev[prev.length - 1];
      onAtualizarEdicao(anterior);
      return prev.slice(0, -1);
    });
  };

  // Tecla Delete apaga item selecionado
  useEffect(() => {
    if (!modoEditar || !itemSelecionado) return;
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault();
        if (itemSelecionado.colecao === 'caixa') {
          commitarEdicao({
            ...edicao,
            caixas: edicao.caixas.filter((c) => c.id !== itemSelecionado.id),
          });
        } else {
          commitarEdicao({
            ...edicao,
            imagens: edicao.imagens.filter((im) => im.id !== itemSelecionado.id),
          });
        }
        setItemSelecionado(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modoEditar, itemSelecionado, edicao, commitarEdicao]);

  // Recompõe canvas ao vivo sempre que baseCanvas ou edicao mudar
  useEffect(() => {
    const dest = previewCanvasRef.current;
    if (!dest || !baseCanvas) return;
    let cancelado = false;

    const compor = async () => {
      const resultado = await aplicarEdicoesNoCanvas(baseCanvas, edicao);
      if (cancelado || !previewCanvasRef.current) return;
      const target = previewCanvasRef.current;
      target.width = resultado.width;
      target.height = resultado.height;
      const ctx = target.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(resultado, 0, 0);

      // Traço de borracha em andamento
      if (tracoAoVivo && tracoAoVivo.length > 0) {
        ctx.save();
        ctx.strokeStyle = corBorracha;
        ctx.fillStyle = corBorracha;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const lw = Math.max(4, espessuraBorracha * target.width);
        ctx.lineWidth = lw;
        if (tracoAoVivo.length === 1) {
          ctx.beginPath();
          ctx.arc(
            tracoAoVivo[0].x * target.width,
            tracoAoVivo[0].y * target.height,
            lw / 2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(tracoAoVivo[0].x * target.width, tracoAoVivo[0].y * target.height);
          for (let i = 1; i < tracoAoVivo.length; i++) {
            ctx.lineTo(tracoAoVivo[i].x * target.width, tracoAoVivo[i].y * target.height);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    void compor();
    return () => {
      cancelado = true;
    };
  }, [baseCanvas, edicao, tracoAoVivo, corBorracha, espessuraBorracha]);

  const pontoNormalizado = (ev: React.PointerEvent): { x: number; y: number } | null => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((ev.clientX - rect.left) / rect.width),
      y: clamp01((ev.clientY - rect.top) / rect.height),
    };
  };

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!modoEditar || !baseCanvas) return;
    if (ev.button !== 0) return;
    const pt = pontoNormalizado(ev);
    if (!pt) return;

    if (ferramenta === 'conta-gotas') {
      const c = previewCanvasRef.current || baseCanvas;
      const ctx = c.getContext('2d');
      if (ctx) {
        const px = Math.min(c.width - 1, Math.max(0, Math.round(pt.x * c.width)));
        const py = Math.min(c.height - 1, Math.max(0, Math.round(pt.y * c.height)));
        const d = ctx.getImageData(px, py, 1, 1).data;
        const hex = rgbParaHex(d[0], d[1], d[2]);
        setCorBorracha(hex);
        setFerramenta('borracha');
        setAvisoLocal(`Cor do fundo capturada (${hex}). Pode passar a borracha.`);
      }
      return;
    }

    ev.currentTarget.setPointerCapture(ev.pointerId);

    if (ferramenta === 'borracha') {
      setItemSelecionado(null);
      setAreaDesenhada(null);
      const pts = [pt];
      desenhoRef.current = { modo: 'borracha', pontos: pts };
      setTracoAoVivo(pts);
      return;
    }

    // Modo selecionar: desenha novo retângulo
    setItemSelecionado(null);
    desenhoRef.current = { modo: 'area', x0: pt.x, y0: pt.y };
    setAreaDesenhada({ x: pt.x, y: pt.y, largura: 0.002, altura: 0.002 });
  };

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const op = desenhoRef.current;
    if (!op) return;
    const pt = pontoNormalizado(ev);
    if (!pt) return;

    if (op.modo === 'borracha') {
      const ultimo = op.pontos[op.pontos.length - 1];
      if (!ultimo || Math.hypot(pt.x - ultimo.x, pt.y - ultimo.y) >= 0.003) {
        op.pontos.push(pt);
        setTracoAoVivo([...op.pontos]);
      }
      return;
    }

    if (op.modo === 'area') {
      const x = Math.min(op.x0, pt.x);
      const y = Math.min(op.y0, pt.y);
      const largura = Math.abs(pt.x - op.x0);
      const altura = Math.abs(pt.y - op.y0);
      setAreaDesenhada({ x, y, largura, altura });
      return;
    }

    const dx = pt.x - op.x0;
    const dy = pt.y - op.y0;
    if (op.modo === 'mover') {
      const nx = clamp01(Math.min(1 - op.orig.largura, op.orig.x + dx));
      const ny = clamp01(Math.min(1 - op.orig.altura, op.orig.y + dy));
      if (op.colecao === 'caixa') {
        onAtualizarEdicao({
          ...edicao,
          caixas: edicao.caixas.map((c) => (c.id === op.id ? { ...c, x: nx, y: ny } : c)),
        });
      } else {
        onAtualizarEdicao({
          ...edicao,
          imagens: edicao.imagens.map((im) => (im.id === op.id ? { ...im, x: nx, y: ny } : im)),
        });
      }
      return;
    }

    if (op.modo === 'redimensionar') {
      const nw = Math.max(0.025, Math.min(1 - op.orig.x, op.orig.largura + dx));
      const nh = Math.max(0.014, Math.min(1 - op.orig.y, op.orig.altura + dy));
      if (op.colecao === 'caixa') {
        onAtualizarEdicao({
          ...edicao,
          caixas: edicao.caixas.map((c) =>
            c.id === op.id ? { ...c, largura: nw, altura: nh } : c,
          ),
        });
      } else {
        onAtualizarEdicao({
          ...edicao,
          imagens: edicao.imagens.map((im) =>
            im.id === op.id ? { ...im, largura: nw, altura: nh } : im,
          ),
        });
      }
    }
  };

  const handleStagePointerUp = (ev: React.PointerEvent<HTMLDivElement>) => {
    const op = desenhoRef.current;
    if (!op) return;
    desenhoRef.current = null;
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    } catch {
      // noop
    }

    if (op.modo === 'borracha') {
      setTracoAoVivo(null);
      if (op.pontos.length > 0) {
        const novoTraco: TracoBorracha = {
          id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          pontos: op.pontos,
          espessura: espessuraBorracha,
          cor: corBorracha,
        };
        commitarEdicao({ ...edicao, tracos: [...edicao.tracos, novoTraco] });
      }
      return;
    }

    if (op.modo === 'area') {
      setAreaDesenhada((atual) =>
        atual && atual.largura >= 0.012 && atual.altura >= 0.008 ? atual : null,
      );
    }
  };

  const iniciarDragItem = (
    ev: React.PointerEvent,
    modo: 'mover' | 'redimensionar',
    colecao: 'caixa' | 'imagem',
    item: { id: string; x: number; y: number; largura: number; altura: number },
  ) => {
    if (!modoEditar || ferramenta !== 'selecionar') return;
    ev.stopPropagation();
    const pt = pontoNormalizado(ev);
    if (!pt) return;
    setHistoricoUndo((prev) => [...prev.slice(-24), structuredClone(edicao)]);
    setAreaDesenhada(null);
    setItemSelecionado({ colecao, id: item.id });
    desenhoRef.current = {
      modo,
      colecao,
      id: item.id,
      x0: pt.x,
      y0: pt.y,
      orig: { x: item.x, y: item.y, largura: item.largura, altura: item.altura },
    };
    stageRef.current?.setPointerCapture(ev.pointerId);
  };

  // Ações sobre a área retangular desenhada
  const aplicarRecolorirArea = (fundo: string, texto: string, apenasLetra: boolean) => {
    if (!areaDesenhada) return;
    const nova: CaixaEdicaoPagina = {
      id: `cx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: 'recolorir',
      ...areaDesenhada,
      corFundo: fundo,
      corTexto: texto,
      soCorTexto: apenasLetra,
    };
    commitarEdicao({ ...edicao, caixas: [...edicao.caixas, nova] });
    setItemSelecionado({ colecao: 'caixa', id: nova.id });
    setAreaDesenhada(null);
    setAvisoLocal('Cor aplicada na região escolhida.');
  };

  const aplicarApagarArea = () => {
    if (!areaDesenhada) return;
    const nova: CaixaEdicaoPagina = {
      id: `cx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: 'apagar',
      ...areaDesenhada,
      corFundo: corBorracha,
      corTexto: '#0F172A',
    };
    commitarEdicao({ ...edicao, caixas: [...edicao.caixas, nova] });
    setAreaDesenhada(null);
    setAvisoLocal('Região apagada com sucesso.');
  };

  const aplicarSubstituirTextoArea = () => {
    if (!areaDesenhada) return;
    const t = textoSubstituto.trim();
    if (!t) {
      setAvisoLocal('Digite o novo texto antes de substituir.');
      return;
    }
    const nova: CaixaEdicaoPagina = {
      id: `cx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: 'texto',
      ...areaDesenhada,
      texto: t,
      corFundo: corFundoSel,
      corTexto: corTextoSel,
      negrito: true,
      alinhamento: 'center',
    };
    commitarEdicao({ ...edicao, caixas: [...edicao.caixas, nova] });
    setItemSelecionado({ colecao: 'caixa', id: nova.id });
    setAreaDesenhada(null);
    setTextoSubstituto('');
    setAvisoLocal('Texto aplicado na página.');
  };

  const adicionarNovaEtiqueta = (tipo: 'codigo' | 'peso' | 'texto') => {
    const padrao =
      tipo === 'codigo'
        ? { texto: 'NOVO-001', fundo: corFundoSel, cor: corTextoSel, w: 0.2, h: 0.042, y: 0.26 }
        : tipo === 'peso'
          ? { texto: '0,520 kg/m', fundo: corPesoFundo, cor: corPesoTexto, w: 0.2, h: 0.038, y: 0.32 }
          : { texto: 'Digite aqui', fundo: '#FFFFFF', cor: '#0F172A', w: 0.26, h: 0.042, y: 0.38 };

    const base = areaDesenhada ?? { x: 0.12, y: padrao.y, largura: padrao.w, altura: padrao.h };
    const nova: CaixaEdicaoPagina = {
      id: `cx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo,
      x: base.x,
      y: base.y,
      largura: Math.max(0.08, base.largura),
      altura: Math.max(0.024, base.altura),
      texto: textoSubstituto.trim() || padrao.texto,
      corFundo: padrao.fundo,
      corTexto: padrao.cor,
      negrito: tipo !== 'texto',
      alinhamento: 'center',
    };
    commitarEdicao({ ...edicao, caixas: [...edicao.caixas, nova] });
    setItemSelecionado({ colecao: 'caixa', id: nova.id });
    setAreaDesenhada(null);
    setFerramenta('selecionar');
    setAvisoLocal('Etiqueta adicionada. Arraste para posicionar ou edite o texto ao lado.');
  };

  const handleGerar3d = async () => {
    if (!baseCanvas) return;
    setGerando3d(true);
    setAvisoLocal('');
    try {
      const res = gerarMiniaturaPerfil3d(baseCanvas, {
        area: areaDesenhada ?? undefined,
        acabamento: acabamento3d,
      });
      if (!res) {
        setAvisoLocal(
          'Não encontramos o desenho do perfil automaticamente. Desenhe um retângulo ao redor do perfil e tente de novo.',
        );
        return;
      }
      const novaImg: ImagemSobrePagina = {
        id: `im3d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tipo: 'perfil3d',
        x: res.xSugerido,
        y: res.ySugerido,
        largura: res.larguraSugerida,
        altura: res.alturaSugerida,
        dataUrl: res.dataUrl,
        rotulo: `3D • ${ACABAMENTOS_3D[acabamento3d].nome}`,
        acabamento: acabamento3d,
      };
      commitarEdicao({ ...edicao, imagens: [...edicao.imagens, novaImg] });
      setItemSelecionado({ colecao: 'imagem', id: novaImg.id });
      setAreaDesenhada(null);
      setFerramenta('selecionar');
      setAvisoLocal(
        'Miniatura 3D criada! Arraste para posicionar ou puxe o cantinho para mudar o tamanho.',
      );
    } catch {
      setAvisoLocal(
        'Não encontramos o desenho do perfil automaticamente. Desenhe um retângulo ao redor do perfil e tente de novo.',
      );
    } finally {
      setGerando3d(false);
    }
  };

  const handleAdicionarImagemArquivo = async (file: File) => {
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
      reader.readAsDataURL(file);
    });
    if (!dataUrl.startsWith('data:image/')) {
      setAvisoLocal('Escolha uma imagem válida (JPG ou PNG).');
      return;
    }
    const img = await new Promise<HTMLImageElement>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.src = dataUrl;
    });
    const ratio = (img.naturalHeight || 1) / Math.max(1, img.naturalWidth || 1);
    const w = 0.28;
    const h = Math.min(0.45, Math.max(0.08, w * ratio * 0.72));
    const novaImg: ImagemSobrePagina = {
      id: `im_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tipo: 'imagem',
      x: areaDesenhada ? areaDesenhada.x : 0.62,
      y: areaDesenhada ? areaDesenhada.y : 0.24,
      largura: areaDesenhada ? Math.max(0.08, areaDesenhada.largura) : w,
      altura: areaDesenhada ? Math.max(0.06, areaDesenhada.altura) : h,
      dataUrl,
      rotulo: file.name,
    };
    commitarEdicao({ ...edicao, imagens: [...edicao.imagens, novaImg] });
    setItemSelecionado({ colecao: 'imagem', id: novaImg.id });
    setAreaDesenhada(null);
    setFerramenta('selecionar');
    setAvisoLocal('Imagem inserida na página. Arraste para ajustar a posição.');
  };

  // Overlay fiel de cabeçalho e rodapé
  const selo = resolverSeloCodigo(formato.seloCodigo);
  const rodape = resolverRodape(formato.rodape);
  const soTipologia = formato.padrao.trim().toLowerCase() === '{perfil}';
  const textoSelo = selo.ativo && tipologiaTexto.trim() ? tipologiaTexto.trim() : '';
  const textoLinhaMostrar =
    textoSelo &&
    (linhaCabecalhoTexto.trim().toLowerCase() === textoSelo.trim().toLowerCase() || soTipologia)
      ? ''
      : linhaCabecalhoTexto;

  const cabAlturaPct = modelo
    ? Math.min(
        26,
        Math.max(
          7,
          ((modelo.areaCabecalho.altura * (modelo.paginaCabecalhoAltura || 842)) /
            Math.max(1, modelo.paginaCabecalhoAltura || 842)) *
            100,
        ),
      )
    : 10;

  const textoRodapeFinal = edicao.ocultarRodape
    ? ''
    : rodape.mostrarContato || Boolean(edicao.rodapePersonalizado?.trim())
      ? formatarTextoRodape(rodape, edicao.rodapePersonalizado)
      : '';
  const mostrarFaixaRodape =
    !edicao.ocultarRodape &&
    (rodape.cobrirRodapeAntigo || Boolean(textoRodapeFinal) || rodape.mostrarNumeroPagina);

  const caixaAtiva =
    itemSelecionado?.colecao === 'caixa'
      ? edicao.caixas.find((c) => c.id === itemSelecionado.id) ?? null
      : null;
  const imgAtiva =
    itemSelecionado?.colecao === 'imagem'
      ? edicao.imagens.find((im) => im.id === itemSelecionado.id) ?? null
      : null;

  const atualizarCaixaAtiva = (patch: Partial<CaixaEdicaoPagina>) => {
    if (!caixaAtiva) return;
    onAtualizarEdicao({
      ...edicao,
      caixas: edicao.caixas.map((c) => (c.id === caixaAtiva.id ? { ...c, ...patch } : c)),
    });
  };

  const aspectRatio = baseCanvas
    ? `${baseCanvas.width} / ${baseCanvas.height}`
    : '595 / 842';

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Barra de ferramentas (somente no modo Editar) */}
      {modoEditar && (
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFerramenta('selecionar')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              ferramenta === 'selecionar'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-[#F3F5F8] text-[#1E293B] hover:bg-[#E2E8F0]'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Selecionar / Alterar
          </button>

          <button
            type="button"
            onClick={() => {
              setFerramenta('borracha');
              setAreaDesenhada(null);
              setItemSelecionado(null);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              ferramenta === 'borracha'
                ? 'bg-[#0F172A] text-white'
                : 'bg-[#F3F5F8] text-[#1E293B] hover:bg-[#E2E8F0]'
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
            Borracha
          </button>

          {ferramenta === 'borracha' && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E6EC]">
              {ESPESSURAS_BORRACHA.map((e) => (
                <button
                  key={e.rotulo}
                  type="button"
                  onClick={() => setEspessuraBorracha(e.valor)}
                  className={`w-6 h-6 rounded text-[11px] font-bold cursor-pointer ${
                    espessuraBorracha === e.valor
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {e.rotulo}
                </button>
              ))}
              <input
                type="color"
                value={corBorracha}
                onChange={(e) => setCorBorracha(e.target.value)}
                title="Cor da borracha"
                className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer ml-1"
              />
              <button
                type="button"
                onClick={() => setFerramenta('conta-gotas')}
                title="Pegar cor do fundo clicando na página"
                className="px-2 py-1 rounded text-[11px] font-medium bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] inline-flex items-center gap-1 cursor-pointer"
              >
                <Pipette className="w-3 h-3" />
                Cor do fundo
              </button>
            </div>
          )}

          <div className="h-5 w-px bg-[#E2E6EC] mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={() => adicionarNovaEtiqueta('codigo')}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] inline-flex items-center gap-1 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5" />+ Código
          </button>
          <button
            type="button"
            onClick={() => adicionarNovaEtiqueta('peso')}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-[#F1F5F9] text-[#0F2544] border border-[#CBD5E1] hover:bg-[#E2E8F0] inline-flex items-center gap-1 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5" />+ Peso
          </button>
          <button
            type="button"
            onClick={() => adicionarNovaEtiqueta('texto')}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5" />+ Texto
          </button>

          <button
            type="button"
            onClick={() => inputImgRef.current?.click()}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />+ Imagem
          </button>
          <input
            ref={inputImgRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleAdicionarImagemArquivo(f);
              e.target.value = '';
            }}
          />

          <div className="h-5 w-px bg-[#E2E6EC] mx-0.5 hidden sm:block" />

          <button
            type="button"
            disabled={ocupadoIa || !baseCanvas}
            onClick={() =>
              void onDetectarEColorirIa('ambos', {
                corCodFundo: corFundoSel,
                corCodTexto: corTextoSel,
                corPesoFundo,
                corPesoTexto,
                soCorTexto,
              })
            }
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {ocupadoIa ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Colorir código e peso (IA)
          </button>

          <div className="inline-flex items-center gap-1">
            <select
              value={acabamento3d}
              onChange={(e) => setAcabamento3d(e.target.value as AcabamentoPerfil3d)}
              className="px-2 py-2 rounded-lg text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] text-[#1E293B]"
              aria-label="Acabamento da imagem 3D"
            >
              {(Object.keys(ACABAMENTOS_3D) as AcabamentoPerfil3d[]).map((k) => (
                <option key={k} value={k}>
                  {ACABAMENTOS_3D[k].nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={gerando3d || !baseCanvas}
              onClick={() => void handleGerar3d()}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#0F2544] text-white hover:bg-[#1E3A5F] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {gerando3d ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Box className="w-3.5 h-3.5" />
              )}
              Gerar 3D
            </button>
          </div>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              disabled={historicoUndo.length === 0}
              onClick={handleDesfazer}
              className="px-2.5 py-2 rounded-lg text-xs font-medium bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              title="Desfazer último ajuste"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Desfazer
            </button>

            {temEdicaoNaPagina(edicao) && !confirmandoLimpar && (
              <button
                type="button"
                onClick={() => setConfirmandoLimpar(true)}
                className="px-2.5 py-2 rounded-lg text-xs font-medium bg-white border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}
            {confirmandoLimpar && (
              <div className="flex items-center gap-1 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2 py-1">
                <span className="text-[11px] font-semibold text-[#991B1B]">Limpar tudo?</span>
                <button
                  type="button"
                  onClick={() => {
                    commitarEdicao(edicaoPaginaVazia());
                    setItemSelecionado(null);
                    setAreaDesenhada(null);
                    setConfirmandoLimpar(false);
                  }}
                  className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#DC2626] text-white cursor-pointer"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmandoLimpar(false)}
                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-white text-[#334155] border border-[#CBD5E1] cursor-pointer"
                >
                  Não
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {avisoLocal && (
        <div className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-medium text-[#1E3A8A] flex items-center justify-between gap-2">
          <span>{avisoLocal}</span>
          <button
            type="button"
            onClick={() => setAvisoLocal('')}
            className="text-[#1D4ED8] font-bold cursor-pointer px-1"
          >
            ×
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-start justify-center">
        {/* Folha da página com cabeçalho, edições e rodapé ao vivo */}
        <div className="flex-1 flex justify-center w-full min-w-0">
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            style={{ aspectRatio }}
            className={`relative w-full max-w-[660px] bg-white border border-[#CBD5E1] shadow-sm overflow-hidden select-none touch-none ${
              modoEditar
                ? ferramenta === 'borracha'
                  ? 'cursor-cell'
                  : ferramenta === 'conta-gotas'
                    ? 'cursor-crosshair'
                    : 'cursor-crosshair'
                : 'cursor-default'
            }`}
          >
            {carregandoBase || !baseCanvas ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F8FAFC] text-[#475569]">
                <Loader2 className="w-7 h-7 animate-spin text-[#1D4ED8]" />
                <span className="text-sm font-medium">Preparando visualização da página...</span>
              </div>
            ) : (
              <canvas
                ref={previewCanvasRef}
                className="w-full h-full block pointer-events-none"
              />
            )}

            {/* Prévia fiel do cabeçalho do modelo + tipologia no canto esquerdo */}
            {modelo && (
              <div className="absolute top-0 left-0 right-0 pointer-events-none z-10">
                <div
                  style={{ height: `${cabAlturaPct}%` }}
                  className="relative w-full bg-white overflow-hidden"
                >
                  <img
                    src={modelo.cabecalhoRecorteUrl}
                    alt="Cabeçalho do modelo"
                    className="w-full h-full object-cover object-top block"
                  />
                  {formato.posicao !== 'faixa-abaixo' && (textoSelo || textoLinhaMostrar) && (
                    <div
                      className={`absolute inset-x-0 px-[5.5%] flex items-center gap-2 ${
                        formato.posicao === 'centro-cabecalho'
                          ? 'inset-y-0'
                          : 'bottom-1'
                      } ${selo.posicao === 'direita' ? 'flex-row-reverse' : ''}`}
                    >
                      {textoSelo && (
                        <span
                          style={{
                            backgroundColor: selo.corFundo,
                            color: selo.corTexto,
                          }}
                          className="px-2 py-0.5 text-[10px] sm:text-xs font-bold leading-tight truncate max-w-[62%]"
                        >
                          {textoSelo}
                        </span>
                      )}
                      {textoLinhaMostrar && (
                        <span
                          style={{ color: modelo.estilo.corTexto }}
                          className={`text-[10px] sm:text-[11px] font-semibold truncate flex-1 ${
                            formato.alinhamento === 'center'
                              ? 'text-center'
                              : formato.alinhamento === 'right'
                                ? 'text-right'
                                : 'text-left'
                          }`}
                        >
                          {textoLinhaMostrar}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {formato.posicao === 'faixa-abaixo' && (
                  <div
                    style={{
                      backgroundColor: modelo.estilo.corFundoFaixa,
                      borderBottomColor: modelo.estilo.corBordaFaixa,
                    }}
                    className={`w-full px-[5.5%] py-1 border-b flex items-center gap-2 min-h-[24px] ${
                      selo.posicao === 'direita' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {textoSelo && (
                      <span
                        style={{
                          backgroundColor: selo.corFundo,
                          color: selo.corTexto,
                        }}
                        className="px-2 py-0.5 text-[10px] sm:text-xs font-bold leading-tight truncate max-w-[65%]"
                      >
                        {textoSelo}
                      </span>
                    )}
                    {textoLinhaMostrar && (
                      <span
                        style={{ color: modelo.estilo.corTexto }}
                        className={`text-[10px] sm:text-[11px] font-semibold truncate flex-1 ${
                          formato.alinhamento === 'center'
                            ? 'text-center'
                            : formato.alinhamento === 'right'
                              ? 'text-right'
                              : 'text-left'
                        }`}
                      >
                        {textoLinhaMostrar}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Prévia fiel do rodapé (cobrindo numeração antiga + linha de contato) */}
            {mostrarFaixaRodape && (
              <div
                style={{
                  height: `${Math.max(3.2, Math.min(16, rodape.alturaCoberturaPct))}%`,
                  backgroundColor: rodape.corFundo,
                  color: rodape.corTexto,
                }}
                className="absolute bottom-0 left-0 right-0 px-[5.5%] flex items-center pointer-events-none z-10"
              >
                {(textoRodapeFinal || rodape.mostrarNumeroPagina) && (
                  <div
                    className={`w-full flex items-center gap-2 ${
                      rodape.mostrarLinhaDivisoria ? 'border-t border-[#CBD5E1] pt-1' : ''
                    }`}
                  >
                    <span
                      style={{ fontSize: `${Math.max(8, Math.min(13, rodape.tamanhoFonte * 1.05))}px` }}
                      className={`truncate flex-1 ${
                        rodape.mostrarNumeroPagina ? 'text-left' : 'text-center'
                      }`}
                    >
                      {textoRodapeFinal}
                    </span>
                    {rodape.mostrarNumeroPagina && (
                      <span
                        style={{ fontSize: `${Math.max(8, Math.min(12, rodape.tamanhoFonte))}px` }}
                        className="shrink-0 tabular-nums font-medium"
                      >
                        Pág. {numeroPaginaFinal}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Alças interativas de caixas e imagens (no modo Editar + Selecionar) */}
            {modoEditar && ferramenta === 'selecionar' && (
              <>
                {edicao.caixas.map((cx) => {
                  const sel = itemSelecionado?.colecao === 'caixa' && itemSelecionado.id === cx.id;
                  return (
                    <div
                      key={cx.id}
                      onPointerDown={(e) => iniciarDragItem(e, 'mover', 'caixa', cx)}
                      style={{
                        left: `${cx.x * 100}%`,
                        top: `${cx.y * 100}%`,
                        width: `${cx.largura * 100}%`,
                        height: `${cx.altura * 100}%`,
                      }}
                      className={`absolute z-20 cursor-move ${
                        sel
                          ? 'ring-2 ring-[#1D4ED8] bg-[#1D4ED8]/5'
                          : 'hover:ring-1 hover:ring-[#3B82F6]/70'
                      }`}
                    >
                      {sel && (
                        <div
                          onPointerDown={(e) => iniciarDragItem(e, 'redimensionar', 'caixa', cx)}
                          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-[#1D4ED8] border-2 border-white rounded-sm cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                })}

                {edicao.imagens.map((im) => {
                  const sel = itemSelecionado?.colecao === 'imagem' && itemSelecionado.id === im.id;
                  return (
                    <div
                      key={im.id}
                      onPointerDown={(e) => iniciarDragItem(e, 'mover', 'imagem', im)}
                      style={{
                        left: `${im.x * 100}%`,
                        top: `${im.y * 100}%`,
                        width: `${im.largura * 100}%`,
                        height: `${im.altura * 100}%`,
                      }}
                      className={`absolute z-20 cursor-move ${
                        sel
                          ? 'ring-2 ring-[#0F2544]'
                          : 'hover:ring-1 hover:ring-[#0F2544]/60'
                      }`}
                    >
                      {sel && (
                        <div
                          onPointerDown={(e) => iniciarDragItem(e, 'redimensionar', 'imagem', im)}
                          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 bg-[#0F2544] border-2 border-white rounded-sm cursor-nwse-resize"
                        />
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {/* Retângulo desenhado pelo usuário */}
            {modoEditar && areaDesenhada && (
              <div
                style={{
                  left: `${areaDesenhada.x * 100}%`,
                  top: `${areaDesenhada.y * 100}%`,
                  width: `${areaDesenhada.largura * 100}%`,
                  height: `${areaDesenhada.altura * 100}%`,
                }}
                className="absolute z-30 border-2 border-dashed border-[#1D4ED8] bg-[#1D4ED8]/10 pointer-events-none"
              />
            )}
          </div>
        </div>

        {/* Painel contextual à direita (quando no modo Editar) */}
        {modoEditar && (
          <div className="w-full lg:w-[270px] shrink-0 bg-white border border-[#E2E6EC] rounded-xl p-3.5 space-y-4">
            {areaDesenhada ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#1D4ED8]">
                    Área selecionada
                  </h4>
                  <button
                    type="button"
                    onClick={() => setAreaDesenhada(null)}
                    className="text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">Mudar cor (código ou peso)</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CORES_RAPIDAS.map((c) => (
                      <button
                        key={c.nome}
                        type="button"
                        onClick={() => {
                          setCorFundoSel(c.fundo);
                          setCorTextoSel(c.texto);
                          aplicarRecolorirArea(c.fundo, c.texto, soCorTexto);
                        }}
                        style={{ backgroundColor: c.fundo, color: c.texto }}
                        title={c.nome}
                        className="h-7 rounded border border-[#CBD5E1] text-[10px] font-bold cursor-pointer hover:opacity-90"
                      >
                        Aa
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <label className="flex items-center gap-1 text-[11px] text-[#475569]">
                      Fundo
                      <input
                        type="color"
                        value={corFundoSel}
                        onChange={(e) => setCorFundoSel(e.target.value)}
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[11px] text-[#475569]">
                      Letra
                      <input
                        type="color"
                        value={corTextoSel}
                        onChange={(e) => setCorTextoSel(e.target.value)}
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={soCorTexto}
                      onChange={(e) => setSoCorTexto(e.target.checked)}
                      className="rounded border-[#CBD5E1]"
                    />
                    Mudar só a cor da letra
                  </label>
                  <button
                    type="button"
                    onClick={() => aplicarRecolorirArea(corFundoSel, corTextoSel, soCorTexto)}
                    className="w-full py-2 rounded-lg text-xs font-bold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] cursor-pointer"
                  >
                    Aplicar cor nesta área
                  </button>
                </div>

                <div className="border-t border-[#E2E6EC] pt-3 space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">Substituir por novo texto</p>
                  <input
                    type="text"
                    value={textoSubstituto}
                    onChange={(e) => setTextoSubstituto(e.target.value)}
                    placeholder="Ex: SU-040 ou 0,685 kg/m"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs"
                  />
                  <button
                    type="button"
                    onClick={aplicarSubstituirTextoArea}
                    className="w-full py-1.5 rounded-lg text-xs font-semibold bg-[#0F2544] text-white hover:bg-[#1E3A5F] cursor-pointer"
                  >
                    Escrever no lugar
                  </button>
                </div>

                <div className="border-t border-[#E2E6EC] pt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={aplicarApagarArea}
                    className="py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Apagar área
                  </button>
                  <button
                    type="button"
                    disabled={gerando3d}
                    onClick={() => void handleGerar3d()}
                    className="py-2 rounded-lg text-xs font-semibold bg-[#F1F5F9] text-[#0F2544] border border-[#CBD5E1] hover:bg-[#E2E8F0] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Box className="w-3.5 h-3.5" />
                    3D daqui
                  </button>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Dica: você também pode pedir ao assistente lá embaixo para alterar esta área selecionada.
                </p>
              </div>
            ) : caixaAtiva ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                    {caixaAtiva.tipo === 'recolorir'
                      ? 'Cor aplicada'
                      : caixaAtiva.tipo === 'apagar'
                        ? 'Área apagada'
                        : 'Etiqueta de texto'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setItemSelecionado(null)}
                    className="text-xs text-[#64748B] cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>

                {caixaAtiva.tipo !== 'apagar' && caixaAtiva.tipo !== 'recolorir' && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#334155]">Texto</label>
                    <input
                      type="text"
                      value={caixaAtiva.texto ?? ''}
                      onChange={(e) => atualizarCaixaAtiva({ texto: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-medium"
                    />
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-[#334155]">
                    Fundo
                    <input
                      type="color"
                      value={caixaAtiva.corFundo}
                      onChange={(e) => atualizarCaixaAtiva({ corFundo: e.target.value })}
                      className="w-7 h-7 rounded border border-[#CBD5E1] cursor-pointer"
                    />
                  </label>
                  {caixaAtiva.tipo !== 'apagar' && (
                    <label className="flex items-center gap-1.5 text-xs text-[#334155]">
                      Letra
                      <input
                        type="color"
                        value={caixaAtiva.corTexto}
                        onChange={(e) => atualizarCaixaAtiva({ corTexto: e.target.value })}
                        className="w-7 h-7 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                    </label>
                  )}
                </div>

                {caixaAtiva.tipo === 'recolorir' && (
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(caixaAtiva.soCorTexto)}
                      onChange={(e) => atualizarCaixaAtiva({ soCorTexto: e.target.checked })}
                    />
                    Mudar só a cor da letra
                  </label>
                )}

                {caixaAtiva.tipo !== 'apagar' && caixaAtiva.tipo !== 'recolorir' && (
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(caixaAtiva.fundoTransparente)}
                        onChange={(e) =>
                          atualizarCaixaAtiva({ fundoTransparente: e.target.checked })
                        }
                      />
                      Fundo transparente
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={caixaAtiva.negrito !== false}
                        onChange={(e) => atualizarCaixaAtiva({ negrito: e.target.checked })}
                      />
                      Letra em negrito
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    commitarEdicao({
                      ...edicao,
                      caixas: edicao.caixas.filter((c) => c.id !== caixaAtiva.id),
                    });
                    setItemSelecionado(null);
                  }}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remover este item
                </button>
              </div>
            ) : imgAtiva ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                    {imgAtiva.tipo === 'perfil3d' ? 'Miniatura 3D' : 'Imagem inserida'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setItemSelecionado(null)}
                    className="text-xs text-[#64748B] cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
                <p className="text-xs text-[#475569]">
                  Arraste a imagem na folha para mover ou puxe o quadradinho no canto inferior direito para mudar o tamanho.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    commitarEdicao({
                      ...edicao,
                      imagens: edicao.imagens.filter((im) => im.id !== imgAtiva.id),
                    });
                    setItemSelecionado(null);
                  }}
                  className="w-full py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Apagar imagem
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                  Como corrigir esta página
                </h4>
                <ul className="text-xs text-[#475569] space-y-1.5 leading-relaxed">
                  <li>
                    <strong className="text-[#0F172A]">1.</strong> Arraste um retângulo sobre um{' '}
                    <strong>código</strong>, <strong>peso</strong> ou <strong>defeito</strong> para mudar a cor, trocar o texto ou apagar.
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">2.</strong> Use a <strong>Borracha</strong> para apagar riscos ou manchas livres.
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">3.</strong> Ou clique em{' '}
                    <strong>Colorir código e peso (IA)</strong> para localizar e pintar tudo automaticamente.
                  </li>
                </ul>

                <div className="border-t border-[#E2E6EC] pt-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[#334155]">
                    Cores para detecção automática
                  </p>
                  <div className="flex items-center justify-between text-xs text-[#475569]">
                    <span>Código</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={corFundoSel}
                        onChange={(e) => setCorFundoSel(e.target.value)}
                        title="Cor de fundo do código"
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                      <input
                        type="color"
                        value={corTextoSel}
                        onChange={(e) => setCorTextoSel(e.target.value)}
                        title="Cor da letra do código"
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#475569]">
                    <span>Peso</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={corPesoFundo}
                        onChange={(e) => setCorPesoFundo(e.target.value)}
                        title="Cor de fundo do peso"
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                      <input
                        type="color"
                        value={corPesoTexto}
                        onChange={(e) => setCorPesoTexto(e.target.value)}
                        title="Cor da letra do peso"
                        className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={soCorTexto}
                      onChange={(e) => setSoCorTexto(e.target.checked)}
                    />
                    Trocar só a cor da letra
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={ocupadoIa || !baseCanvas}
                      onClick={() =>
                        void onDetectarEColorirIa('codigo', {
                          corCodFundo: corFundoSel,
                          corCodTexto: corTextoSel,
                          corPesoFundo,
                          corPesoTexto,
                          soCorTexto,
                        })
                      }
                      className="py-1.5 rounded-lg text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] hover:bg-[#DBEAFE] disabled:opacity-50 cursor-pointer"
                    >
                      Só códigos (IA)
                    </button>
                    <button
                      type="button"
                      disabled={ocupadoIa || !baseCanvas}
                      onClick={() =>
                        void onDetectarEColorirIa('peso', {
                          corCodFundo: corFundoSel,
                          corCodTexto: corTextoSel,
                          corPesoFundo,
                          corPesoTexto,
                          soCorTexto,
                        })
                      }
                      className="py-1.5 rounded-lg text-[11px] font-semibold bg-[#F1F5F9] text-[#0F2544] border border-[#CBD5E1] hover:bg-[#E2E8F0] disabled:opacity-50 cursor-pointer"
                    >
                      Só pesos (IA)
                    </button>
                  </div>
                </div>

                {/* Rodapé apenas desta página */}
                <div className="border-t border-[#E2E6EC] pt-3 space-y-2">
                  <p className="text-xs font-semibold text-[#334155]">Rodapé desta página</p>
                  <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(edicao.ocultarRodape)}
                      onChange={(e) =>
                        commitarEdicao({ ...edicao, ocultarRodape: e.target.checked })
                      }
                    />
                    Deixar rodapé original sem cobrir
                  </label>
                  {!edicao.ocultarRodape && (
                    <input
                      type="text"
                      value={edicao.rodapePersonalizado ?? ''}
                      onChange={(e) =>
                        onAtualizarEdicao({
                          ...edicao,
                          rodapePersonalizado: e.target.value,
                        })
                      }
                      placeholder="Texto opcional só nesta página..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-xs"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
