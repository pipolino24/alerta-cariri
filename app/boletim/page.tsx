import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { CITY } from '@/lib/cities';
import { mesesComRelato, nomeDoMes } from '@/lib/boletim';

export const metadata: Metadata = {
  title: 'Boletim mensal',
  description: `Um resumo por mês dos relatos publicados no Alerta Cariri sobre o ${CITY.label}, com nota de interpretação e sem ranking de bairros.`,
};

async function Meses() {
  await connection(); // lista lida a cada pedido (os dados em si ficam em cache por uma hora)
  const meses = await mesesComRelato();
  if (!meses.length) return <p className="mt-10 text-sm text-ink-muted">Ainda não há relatos publicados.</p>;
  const max = Math.max(...meses.map((m) => m.n));
  return (
    <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {meses.map((m, i) => (
        <li key={m.mes} className="rise" style={{ animationDelay: `${Math.min(i, 12) * 50}ms` }}>
          <Link href={`/boletim/${m.mes}`} className="card card-hover group block p-6">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-lg font-semibold">{nomeDoMes(m.mes)}</span>
              {i === 0 && <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">mais recente</span>}
            </span>
            <span className="mt-1 block text-sm text-ink-muted">{m.n} relato{m.n === 1 ? '' : 's'}</span>
            <span aria-hidden="true" className="mt-4 block h-1 overflow-hidden rounded-full bg-white/7">
              <span className="bar block h-full rounded-full bg-accent/70 group-hover:bg-accent" style={{ width: `${(m.n / max) * 100}%`, animationDelay: `${Math.min(i, 12) * 50 + 120}ms` }} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.13),transparent_70%)]" />
      <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-16 md:pt-20">
        <header className="rise max-w-2xl">
          <p className="eyebrow">Boletim mensal · {CITY.label}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">Mês a mês.</h1>
          <p className="mt-4 leading-relaxed text-ink-muted md:text-lg">
            Um resumo por mês do que a comunidade relatou, pela data do fato, com uma nota que explica como ler os números.
            Sem ranking de bairros. Para imprimir, levar à reunião do conselho ou mandar para a imprensa.
          </p>
        </header>
        <Suspense fallback={<div className="shimmer mt-10 h-32 rounded-2xl" />}>
          <Meses />
        </Suspense>
      </div>
    </div>
  );
}
