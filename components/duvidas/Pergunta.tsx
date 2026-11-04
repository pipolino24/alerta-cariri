'use client';

import { useId } from 'react';
import type { Duvida } from '@/lib/duvidas';
import Texto from './Texto';

// Uma pergunta que abre e fecha. A altura anima de 0 ao conteúdo pelo grid
// (0fr → 1fr), sem medir nada em JavaScript; o "+" gira e vira "×".
export default function Pergunta({ d, aberta, alternar, aoNavegar, idAncora }: {
  d: Duvida; aberta: boolean; alternar: () => void; aoNavegar?: () => void; idAncora?: string;
}) {
  const corpo = useId();
  return (
    <div id={idAncora} className={`pergunta scroll-mt-32 border-b border-white/[.07] ${aberta ? 'pergunta-aberta' : ''}`}>
      <h3>
        <button
          type="button"
          onClick={alternar}
          aria-expanded={aberta}
          aria-controls={corpo}
          className="group flex w-full items-start justify-between gap-4 py-4 text-left text-[0.9375rem] font-medium leading-snug transition-colors hover:text-ink"
        >
          <span className={aberta ? 'text-ink' : 'text-ink/90'}>{d.pergunta}</span>
          <span aria-hidden="true" className="pergunta-icone mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-white/7 text-ink-muted transition-colors group-hover:bg-accent/20 group-hover:text-accent">
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
        </button>
      </h3>
      <div id={corpo} role="region" aria-label={d.pergunta} className="pergunta-corpo" inert={!aberta}>
        <div>
          <div className="pergunta-texto space-y-3 pb-5 pr-10 text-sm leading-relaxed text-ink-muted">
            {d.resposta.map((t, i) => <p key={i}><Texto t={t} aoNavegar={aoNavegar} /></p>)}
          </div>
        </div>
      </div>
    </div>
  );
}
