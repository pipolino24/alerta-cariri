'use client';

import { useRef, useState } from 'react';

export type FotoPronta = { blob: Blob; url: string };
const MAX = 4;
const LADO = 1600;

// Reduz no próprio aparelho e regrava em JPEG: some o EXIF (GPS, modelo do celular,
// data) antes de sair do aparelho, e a foto de 8 MB vira umas centenas de KB.
async function preparar(arquivo: File): Promise<FotoPronta> {
  const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala);
  c.height = Math.round(img.height * escala);
  const ctx = c.getContext('2d')!;
  // print em PNG com fundo transparente viraria foto preta
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  let q = 0.82;
  let blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
  while (blob && blob.size > 1_900_000 && q > 0.5) {
    q -= 0.12;
    blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
  }
  if (!blob) throw new Error('falhou');
  return { blob, url: URL.createObjectURL(blob) };
}

export default function FotosRelato({ fotos, aoMudar }: { fotos: FotoPronta[]; aoMudar: React.Dispatch<React.SetStateAction<FotoPronta[]>> }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const [preparando, setPreparando] = useState(false);

  async function escolher(lista: FileList | null) {
    if (!lista?.length) return;
    setErro('');
    setPreparando(true);
    const novas: FotoPronta[] = [];
    for (const f of [...lista].slice(0, MAX - fotos.length)) {
      try { novas.push(await preparar(f)); } catch { setErro('Uma das imagens não abriu neste aparelho. Tire a foto pela câmera aqui, ou mande um print dela.'); }
    }
    if (lista.length > MAX - fotos.length) setErro(`No máximo ${MAX} fotos por relato.`);
    // sobre a lista de agora, não a de quando o preparo começou: uma foto tirada no meio não volta
    aoMudar((atual) => [...atual, ...novas].slice(0, MAX));
    setPreparando(false);
    if (entrada.current) entrada.current.value = '';
  }
  const tirar = (i: number) => { setErro(''); const url = fotos[i].url; URL.revokeObjectURL(url); aoMudar((atual) => atual.filter((f) => f.url !== url)); };

  return (
    <div>
      <p className="text-sm font-medium">Fotos <span className="font-normal text-ink-muted">(opcional, até {MAX})</span></p>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        Fotografe o problema, não as pessoas. Rosto, criança, aluno com farda, placa de carro, documento, interior da casa, numeração do hidrômetro e fachada que identifique a casa fazem a foto ser recusada. Toda foto passa
        pela moderação antes de aparecer, e a localização gravada no arquivo é apagada no seu aparelho.
      </p>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {fotos.map((f, i) => (
          <li key={f.url} className="rise relative aspect-square overflow-hidden rounded-2xl border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) */}
            <img src={f.url} alt={`Foto ${i + 1}`} className="size-full object-cover" />
            <button type="button" onClick={() => tirar(i)} aria-label={`Tirar a foto ${i + 1}`} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-night/80 text-sm text-ink">×</button>
          </li>
        ))}
        {fotos.length < MAX && (
          <li>
            <button type="button" onClick={() => entrada.current?.click()} disabled={preparando} className="grid aspect-square w-full place-items-center rounded-2xl border border-dashed border-white/20 text-ink-muted transition-colors hover:border-(--area) hover:text-(--area-tinta) disabled:opacity-50">
              <span className="flex flex-col items-center gap-1 text-[0.6875rem] font-semibold">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" /></svg>
                {preparando ? 'Preparando…' : 'Adicionar'}
              </span>
            </button>
          </li>
        )}
      </ul>
      {/* sem "capture": a pessoa escolhe entre câmera e galeria */}
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => escolher(e.target.files)} />
      {erro && <p role="alert" className="mt-2 text-xs font-medium text-accent">{erro}</p>}
    </div>
  );
}
