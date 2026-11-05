import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { hojeNoCrato } from '@/lib/report-schema';
import { CITY } from '@/lib/cities';
import { mesesComRelato, nomeDoMes } from '@/lib/boletim';

export const metadata: Metadata = {
  title: 'Boletim mensal',
  description: `Um resumo por mês dos relatos publicados no Alerta Cariri sobre o ${CITY.label}, com nota de interpretação e sem ranking de bairros.`,
};

async function Meses() {
  await connection(); // lista lida a cada pedido (os dados em si ficam em cache por uma hora)
  const meses = await mesesComRelato();
  if (!meses.length) return <p className="mt-10 text-sm text-ink-muted">Ainda não há relatos de segurança publicados.</p>;
  // o mês em andamento não entra na escala nem ganha barra: 16% ao lado de 100% pareceria queda
  const aberto = hojeNoCrato().slice(0, 7);
  const max = Math.max(1, ...meses.filter((m) => m.mes !== aberto).map((m) => m.n));
  return (
    <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {meses.map((m, i) => (
        <li key={m.mes}>
          <Link href={`/boletim/${m.mes}`} className="card card-hover group block p-6">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-lg font-semibold">{nomeDoMes(m.mes)}</span>
              {i === 0 && <span className="text-xs font-semibold text-accent">Mais recente</span>}
            </span>
            <span className="mt-1 block text-sm text-ink-muted">{m.n} relato{m.n === 1 ? '' : 's'} de segurança{m.mes === aberto ? ' até agora' : ''}</span>
            {m.mes !== aberto && <span aria-hidden="true" className="mt-4 block h-1 overflow-hidden rounded-full bg-white/7">
              <span className="bar block h-full rounded-full bg-accent/70 group-hover:bg-accent" style={{ width: `${(m.n / max) * 100}%` }} />
            </span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-16 md:pt-20">
        <header className="max-w-2xl">
          <h1 className="text-4xl font-bold tracking-[-0.03em] md:text-5xl">Boletim, mês a mês.</h1>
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
