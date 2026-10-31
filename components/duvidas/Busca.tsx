'use client';

import { forwardRef } from 'react';

// Campo de busca das dúvidas, o mesmo na página e no painel.
const Busca = forwardRef<HTMLInputElement, { valor: string; mudar: (v: string) => void; className?: string }>(function Busca(
  { valor, mudar, className = '' },
  ref,
) {
  return (
    <label className={`group relative block ${className}`}>
      <span className="sr-only">Buscar uma dúvida</span>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted transition-colors group-focus-within:text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
      </svg>
      <input
        ref={ref}
        type="search"
        value={valor}
        onChange={(e) => mudar(e.target.value)}
        placeholder="Digite sua dúvida: denúncia falsa, anônimo, boletim…"
        autoComplete="off"
        enterKeyHint="search"
        className="field !mt-0 !rounded-full !py-3.5 !pl-11 text-base sm:text-sm"
      />
    </label>
  );
});
export default Busca;
