'use client';

export default function Imprimir({ rotulo = 'Imprimir ou salvar em PDF' }: { rotulo?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-secondary text-xs print:hidden">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />
      </svg>
      {rotulo}
    </button>
  );
}
