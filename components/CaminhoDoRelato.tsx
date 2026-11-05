'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

// O caminho de um relato, do envio aos números, desenhado como uma linha que um
// pulso percorre sem parar: cada etapa acende quando ele passa. Só CSS. Ao lado,
// o desvio que não existe: o relato não vai para a polícia.
const ETAPAS = [
  {
    titulo: 'Você relata',
    texto: 'Dois minutos, sem conta. Sem nome de ninguém.',
    icone: <><path d="M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12Z" /><circle cx="12" cy="10" r="2.5" /></>,
  },
  {
    titulo: 'Checagem automática',
    texto: 'Barra nome, telefone, placa e ofensa. Na dúvida, e em caso sensível, revisão humana.',
    icone: <><path d="M12 3 4 6v6c0 5 3.5 8.6 8 9 4.5-.4 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></>,
  },
  {
    titulo: 'Entra no mapa',
    texto: 'Ponto aproximado, ~100 m. Casos sensíveis, ~1 km, só o mês e sem o texto.',
    icone: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>,
  },
  {
    titulo: 'A comunidade vê',
    texto: 'Qualquer um pode reportar. Com reportes de pessoas diferentes, pode sair do ar até a revisão.',
    icone: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  },
  {
    titulo: 'Vira número',
    texto: 'Boletim mensal, subnotificação, dados abertos. Sem ranking de bairros.',
    icone: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  },
];

export default function CaminhoDoRelato({ className = '' }: { className?: string }) {
  // a passada começa quando o caminho aparece: abaixo da dobra, ela acabava antes de alguém chegar lá
  const ref = useRef<HTMLElement>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisto(true); io.disconnect(); } }, { threshold: 0.2 });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <figure ref={ref} data-visto={visto || undefined} className={`caminho mt-14 ${className}`} aria-label="O caminho de um relato">
      <ol className="relative grid gap-6 md:grid-cols-5 md:gap-4">
        {/* trilho e pulso: na vertical no celular, na horizontal no computador */}
        <span aria-hidden="true" className="caminho-trilho" />
        {ETAPAS.map((e, i) => (
          <li key={e.titulo} className="caminho-etapa relative flex gap-4 md:block md:text-center" style={{ '--n': i } as React.CSSProperties}>
            <span className="caminho-no relative z-[1] grid size-14 shrink-0 place-items-center rounded-2xl border border-white/10 bg-surface text-ink-muted md:mx-auto">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{e.icone}</svg>
              <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-night text-[0.625rem] font-semibold tabular-nums text-ink-muted ring-1 ring-white/10">{i + 1}</span>
            </span>
            <span className="block pt-1 md:pt-4">
              <span className="block text-sm font-semibold">{e.titulo}</span>
              <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{e.texto}</span>
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="mt-8 flex flex-col gap-4 rounded-2xl border border-accent/25 bg-accent/[0.06] p-5 sm:flex-row sm:items-center">
        <span aria-hidden="true" className="shrink-0 text-accent">
          <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3 4 6v6c0 5 3.5 8.6 8 9 4.5-.4 8-4 8-9V6l-8-3Z" />
            <path className="caminho-risco" pathLength="1" d="M5 5l14 14" />
          </svg>
        </span>
        <p className="text-sm leading-relaxed text-ink-muted">
          <strong className="text-ink">O relato não vai para a polícia.</strong> O Alerta Cariri não investiga, não aciona
          ninguém e não procura quem relatou: ele só mapeia, para dar visibilidade. Para um caso ser investigado, é
          preciso o <Link href="/ajuda#bo" className="font-medium text-amber underline underline-offset-4">boletim de ocorrência</Link>.
        </p>
      </figcaption>
    </figure>
  );
}
