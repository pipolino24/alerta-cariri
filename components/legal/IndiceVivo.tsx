'use client';

import { useEffect, useState } from 'react';

// Índice que acompanha a leitura: a seção na tela fica acesa e o marcador desliza até ela.
export default function IndiceVivo({ secoes }: { secoes: { id: string; titulo: string }[] }) {
  const [atual, setAtual] = useState(secoes[0]?.id ?? '');
  useEffect(() => {
    // a seção "atual" é a que cruza a faixa logo abaixo do cabeçalho
    const io = new IntersectionObserver(
      (es) => { for (const e of es) if (e.isIntersecting) setAtual(e.target.id); },
      { rootMargin: '-25% 0px -65% 0px' },
    );
    for (const s of secoes) { const el = document.getElementById(s.id); if (el) io.observe(el); }
    return () => io.disconnect();
  }, [secoes]);
  return (
    <ol className="mt-3 text-sm">
      {secoes.map((s, i) => {
        const ativa = s.id === atual;
        return (
          <li key={s.id} className="relative flex gap-3 md:pl-3">
            {/* marcador da seção atual: um traço que cresce do centro */}
            <span aria-hidden="true" className={`absolute inset-y-1 left-0 hidden w-px bg-accent transition-transform duration-500 ease-out md:block ${ativa ? 'scale-y-100' : 'scale-y-0'}`} />
            <span aria-hidden="true" className={`w-4 shrink-0 text-right font-mono text-[10.5px] leading-8 tabular-nums transition-colors ${ativa ? 'text-accent' : 'text-ink-muted/60'}`}>{String(i + 1).padStart(2, '0')}</span>
            <a href={`#${s.id}`} aria-current={ativa ? 'location' : undefined} className={`block py-1.5 transition-colors hover:text-ink ${ativa ? 'text-ink' : 'text-ink-muted'}`}>{s.titulo}</a>
          </li>
        );
      })}
    </ol>
  );
}
