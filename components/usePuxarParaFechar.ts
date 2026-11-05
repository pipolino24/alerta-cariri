'use client';

import { useRef, type TouchEvent } from 'react';

// A alça de uma folha: arrastar para baixo faz a folha acompanhar o dedo e, passando de 80 px, fecha.
// Vai na alça, com touch-action: none; o resto da folha continua rolando.
const FECHA = 80;
export function usePuxarParaFechar(fechar: () => void) {
  const inicio = useRef<number | null>(null);
  const folha = (e: TouchEvent<HTMLElement>) => e.currentTarget.parentElement;
  return {
    onTouchStart: (e: TouchEvent<HTMLElement>) => { inicio.current = e.touches[0].clientY; const f = folha(e); if (f) f.style.transitionDuration = '0s'; },
    onTouchMove: (e: TouchEvent<HTMLElement>) => { if (inicio.current === null) return; const f = folha(e); if (f) f.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - inicio.current)}px)`; },
    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      const f = folha(e);
      const andou = inicio.current === null ? 0 : e.changedTouches[0].clientY - inicio.current;
      inicio.current = null;
      if (f) { f.style.transitionDuration = ''; f.style.transform = ''; }
      if (andou > FECHA) fechar();
    },
    onTouchCancel: (e: TouchEvent<HTMLElement>) => { inicio.current = null; const f = folha(e); if (f) { f.style.transitionDuration = ''; f.style.transform = ''; } },
  };
}
