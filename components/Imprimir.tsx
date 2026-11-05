'use client';

import { useSyncExternalStore } from 'react';

// Navegador dentro de aplicativo (Instagram, Facebook, WebView do Android, iPhone sem "Safari" no nome): o print() não faz nada e o botão parecia quebrado
const SEM_IMPRESSAO = /; wv\)|FBAN|FBAV|Instagram|Line\/|iPhone(?!.*Safari)/;
const semImpressao = () => typeof window.print !== 'function' || SEM_IMPRESSAO.test(navigator.userAgent);
const nada = () => () => {};

export default function Imprimir({ rotulo = 'Imprimir ou salvar em PDF' }: { rotulo?: string }) {
  const sem = useSyncExternalStore(nada, semImpressao, () => false);
  if (sem) return <p className="text-xs text-ink-muted print:hidden">Para imprimir ou salvar em PDF, abra esta página no Chrome ou no Safari: este navegador, dentro do aplicativo, não imprime.</p>;
  return (
    <button type="button" onClick={() => window.print()} className="btn-secondary text-xs print:hidden">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />
      </svg>
      {rotulo}
    </button>
  );
}
