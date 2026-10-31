'use client';

import Link from 'next/link';

// Erro inesperado numa página: em vez da tela padrão em inglês, uma saída em português.
export default function Erro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="grade mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-5 py-24 text-center">
      <p className="rotulo">Falha de sinal</p>
      <h1 className="mt-4 text-3xl font-bold tracking-[-0.02em] md:text-4xl">Algo saiu do ar nesta página.</h1>
      <p className="mt-4 text-ink-muted">Pode ter sido uma falha passageira. Tente de novo; se continuar, volte para o mapa.</p>
      <div className="mt-8 flex gap-3">
        <button type="button" onClick={reset} className="btn-primary">Tentar de novo</button>
        <Link href="/" className="btn-secondary">Ir para o mapa</Link>
      </div>
      <p className="mt-6 text-xs text-ink-muted">Em emergência, ligue 190.</p>
    </div>
  );
}
