import type { Metadata } from 'next';
import Link from 'next/link';
import Decodifica from '@/components/Decodifica';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NotFound() {
  return (
    <div className="grade relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.14),transparent_70%)]" />
      <div className="relative mx-auto max-w-lg px-5 pb-24 pt-20 text-center md:pt-28">
        <p className="rotulo justify-center">Sinal perdido</p>
        <p className="mt-4 font-mono text-6xl font-medium tracking-[0.08em] text-accent md:text-7xl"><Decodifica texto="404" ms={900} /></p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">Esta página não existe.</h1>
        <p className="mx-auto mt-4 max-w-sm leading-relaxed text-ink-muted">
          O endereço pode ter mudado, ou o link que você seguiu está errado. O mapa continua no lugar.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">Ver o mapa</Link>
          <Link href="/relatar" className="btn-secondary">Relatar</Link>
          <Link href="/protocolo" className="btn-secondary">Consultar protocolo</Link>
        </div>
        <p className="mt-10 text-xs text-ink-muted">Em emergência, ligue 190.</p>
      </div>
    </div>
  );
}
