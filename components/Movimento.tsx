'use client';

import { useEffect } from 'react';

// Luz que segue o ponteiro nos cartões (.card-hover). Um ouvinte só, no documento,
// em vez de um por cartão: grava a posição em --mx/--my e o CSS desenha o brilho.
export default function Movimento() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const mover = (e: PointerEvent) => {
      const c = (e.target as Element | null)?.closest?.('.card-hover') as HTMLElement | null;
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', mover, { passive: true });
    return () => document.removeEventListener('pointermove', mover);
  }, []);
  return null;
}
