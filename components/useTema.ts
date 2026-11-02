'use client';

import { useSyncExternalStore } from 'react';

// Tema em vigor: o escolhido (data-theme no <html>, vindo do cookie) ou, sem escolha,
// o do aparelho.
export type Tema = 'light' | 'dark';
const aparelhoClaro = () => matchMedia('(prefers-color-scheme: light)').matches;
export const temaAtual = (): Tema => {
  const t = document.documentElement.dataset.theme;
  return t === 'light' || t === 'dark' ? t : aparelhoClaro() ? 'light' : 'dark';
};
const assinar = (avisar: () => void) => {
  const mo = new MutationObserver(avisar);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const mq = matchMedia('(prefers-color-scheme: light)');
  mq.addEventListener('change', avisar);
  return () => { mo.disconnect(); mq.removeEventListener('change', avisar); };
};
export function useTema(): Tema {
  return useSyncExternalStore(assinar, temaAtual, () => 'dark');
}
