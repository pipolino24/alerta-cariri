'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type Ret = { x: number; y: number; w: number; h: number };
const LADO = 1600;

// Mosaico: cada bloco vira a média das cores dele. Depois de salvo (e regravado em JPEG
// no servidor) o que estava embaixo não volta.
function mosaico(ctx: CanvasRenderingContext2D, r: Ret) {
  const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
  const w = Math.min(ctx.canvas.width - x, Math.round(r.w)), h = Math.min(ctx.canvas.height - y, Math.round(r.h));
  if (w < 2 || h < 2) return;
  // uns 5 blocos no lado MAIOR: numa área fina (placa, linha de texto) o lado menor dava blocos
  // do tamanho de uma letra, e os caracteres podiam ser reconstruídos
  const bloco = Math.max(16, Math.round(Math.max(w, h) / 5));
  const img = ctx.getImageData(x, y, w, h);
  const d = img.data;
  for (let by = 0; by < h; by += bloco) {
    for (let bx = 0; bx < w; bx += bloco) {
      let rr = 0, gg = 0, bb = 0, n = 0;
      for (let yy = by; yy < Math.min(by + bloco, h); yy++) for (let xx = bx; xx < Math.min(bx + bloco, w); xx++) { const i = (yy * w + xx) * 4; rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
      ctx.fillStyle = `rgb(${rr / n | 0},${gg / n | 0},${bb / n | 0})`;
      ctx.fillRect(x + bx, y + by, Math.min(bloco, w - bx), Math.min(bloco, h - by));
    }
  }
}

async function desenhar(canvas: HTMLCanvasElement, fonte: Blob) {
  const bmp = await createImageBitmap(fonte, { imageOrientation: 'from-image' });
  const k = Math.min(1, LADO / Math.max(bmp.width, bmp.height));
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
}

// Editor da curadoria: arraste sobre rosto, placa ou documento e a área vira mosaico.
// Também baixa a original e aceita um arquivo corrigido em outro programa.
export default function EditorFoto({ id, aoFechar, aoSalvar }: { id: string; aoFechar: () => void; aoSalvar: (aprovada: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [original, setOriginal] = useState<string>('');
  const [sel, setSel] = useState<Ret | null>(null);
  const inicio = useRef<{ x: number; y: number } | null>(null);
  const historico = useRef<ImageData[]>([]);
  const [passos, setPassos] = useState(0);
  const [carregada, setCarregada] = useState(false);
  const [st, setSt] = useState('Carregando…'); // aviso: não trava o editor (só carregar e salvar travam)
  const [ocupado, setOcupado] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  // Diálogo nativo em modo modal: o foco fica dentro e a página de trás fica inerte (um clique
  // atrás re-renderizava a fila e o editor recarregava a original por cima do mosaico).
  useEffect(() => { dialogo.current?.showModal(); }, []);
  // carrega UMA vez por foto: depender de aoFechar (função nova a cada render) recarregava
  useEffect(() => {
    let url = '';
    let vivo = true;
    fetch(`/api/admin/fotos/${id}`).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then(async (b) => {
      if (!vivo || !canvas.current) return;
      url = URL.createObjectURL(b);
      setOriginal(url);
      await desenhar(canvas.current, b);
      setCarregada(true);
      setSt('');
    }).catch(() => setSt('Não deu para abrir a foto.'));
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);

  // posição do ponteiro em pixels do canvas (ele aparece reduzido na tela)
  const ponto = (e: React.PointerEvent) => {
    const c = canvas.current!; const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height, cx: e.clientX - r.left, cy: e.clientY - r.top };
  };
  const tela = useRef<{ x: number; y: number } | null>(null);
  function baixo(e: React.PointerEvent) {
    if (!carregada || ocupado) return;
    setSt('');
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = ponto(e);
    inicio.current = { x: p.x, y: p.y };
    tela.current = { x: p.cx, y: p.cy };
    setSel({ x: p.cx, y: p.cy, w: 0, h: 0 });
  }
  function move(e: React.PointerEvent) {
    if (!tela.current) return;
    const p = ponto(e);
    setSel({ x: Math.min(tela.current.x, p.cx), y: Math.min(tela.current.y, p.cy), w: Math.abs(p.cx - tela.current.x), h: Math.abs(p.cy - tela.current.y) });
  }
  function solta(e: React.PointerEvent) {
    if (!inicio.current) return;
    const p = ponto(e);
    const a = inicio.current;
    inicio.current = null; tela.current = null; setSel(null);
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
    historico.current = [...historico.current.slice(-5), ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)];
    setPassos(historico.current.length);
    mosaico(ctx, { x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
  }
  // Sem mouse ou toque, o arraste não funciona: borra a foto toda em blocos grandes
  function borrarTudo() {
    const ctx = canvas.current!.getContext('2d', { willReadFrequently: true })!;
    historico.current = [...historico.current.slice(-5), ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)];
    setPassos(historico.current.length);
    mosaico(ctx, { x: 0, y: 0, w: ctx.canvas.width, h: ctx.canvas.height });
  }
  function desfazer() {
    const ultimo = historico.current.pop();
    if (ultimo) canvas.current!.getContext('2d')!.putImageData(ultimo, 0, 0);
    setPassos(historico.current.length);
  }
  async function trocarArquivo(f: File | undefined) {
    if (!f || !canvas.current) return;
    try { await desenhar(canvas.current, f); historico.current = []; setPassos(0); setSt(''); setCarregada(true); } catch { setSt('Esse arquivo não abriu. Use JPG ou PNG.'); }
  }
  async function salvar(aprovar: boolean) {
    setSt('');
    setOcupado(true);
    const blob = await new Promise<Blob | null>((ok) => canvas.current!.toBlob(ok, 'image/jpeg', 0.9));
    const r = blob && await fetch(`/api/admin/fotos/${id}${aprovar ? '?aprovar=1' : ''}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob }).catch(() => null);
    setOcupado(false);
    if (r?.ok) return aoSalvar(aprovar);
    const j = await r?.json().catch(() => null);
    setSt(j?.error ?? 'Não deu para salvar. Tente de novo.');
  }

  return createPortal(
    <dialog ref={dialogo} aria-label="Corrigir foto" onCancel={(e) => { e.preventDefault(); aoFechar(); }} className="m-0 h-dvh max-h-none w-screen max-w-none flex-col border-0 bg-night/95 p-4 text-ink backdrop:bg-black/60 open:flex">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm"><span className="font-semibold">Arraste sobre rostos, placas e documentos.</span> <span className="text-ink-muted">A área vira mosaico e não volta depois de salva.</span></p>
        <button type="button" onClick={aoFechar} className="btn-secondary !px-4 !py-2 text-xs">Fechar</button>
      </div>
      <div className="relative mx-auto mt-4 flex min-h-0 flex-1 items-center justify-center">
        <div className="relative max-h-full">
          <canvas
            ref={canvas}
            onPointerDown={baixo}
            onPointerMove={move}
            onPointerUp={solta}
            className="block max-h-[70dvh] max-w-full cursor-crosshair touch-none rounded-lg"
          />
          {sel && <span aria-hidden="true" className="pointer-events-none absolute border-2 border-dashed border-accent bg-accent/15" style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h }} />}
        </div>
        {st && <p role="status" className="absolute rounded-full bg-night/80 px-3 py-1 text-sm text-ink-muted">{st}</p>}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={desfazer} disabled={!passos} className="btn-secondary !px-4 !py-2 text-xs disabled:opacity-40">Desfazer</button>
        <button type="button" onClick={borrarTudo} disabled={!carregada || ocupado} className="btn-secondary !px-4 !py-2 text-xs disabled:opacity-40">Borrar a foto inteira</button>
        {original && <a href={original} download={`foto-${id.slice(0, 8)}.jpg`} className="btn-secondary !px-4 !py-2 text-xs">Baixar original</a>}
        <label className="btn-secondary cursor-pointer !px-4 !py-2 text-xs">
          Enviar arquivo corrigido
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => trocarArquivo(e.target.files?.[0])} />
        </label>
        <button type="button" onClick={() => salvar(false)} disabled={ocupado || !carregada} className="btn-secondary !px-4 !py-2 text-xs disabled:opacity-40">Salvar sem aprovar</button>
        <button type="button" onClick={() => salvar(true)} disabled={ocupado || !carregada} className="btn-primary !px-4 !py-2 text-xs disabled:opacity-40">{ocupado ? 'Salvando…' : 'Salvar e aprovar'}</button>
      </div>
    </dialog>,
    document.body,
  );
}
