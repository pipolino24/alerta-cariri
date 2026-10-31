import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { CATEGORIES } from '@/lib/categories';
import { CITY } from '@/lib/cities';
import { nomeDoMes } from '@/lib/boletim';
import { OFICIAIS, PARES, mesesEntre, oficialNoMes, relatosPorMes } from '@/lib/oficiais';

export const metadata: Metadata = {
  title: 'Relatos e dados oficiais',
  description: `Os relatos da comunidade ao lado dos números oficiais do ${CITY.label} (Sinesp, com dados da SSPDS-CE), sem misturar as duas fontes.`,
};

const COR_OFICIAL = '#8FB3D9';
const COR_RELATO = CATEGORIES.pessoa.color;
const curto = (mes: string) => nomeDoMes(mes).slice(0, 3).toLowerCase();

// Últimos 12 meses que têm dado oficial publicado.
const ATE = OFICIAIS.ate;
const MESES = mesesEntre(OFICIAIS.de, ATE).slice(-12);

function Par({ par, relatos, i }: { par: (typeof PARES)[number]; relatos: Record<string, number>; i: number }) {
  const linhas = MESES.map((m) => ({ m, of: oficialNoMes(par.id, m) ?? 0, re: relatos[m] ?? 0 }));
  const max = Math.max(1, ...linhas.flatMap((l) => [l.of, l.re]));
  const totOf = linhas.reduce((s, l) => s + l.of, 0);
  const totRe = linhas.reduce((s, l) => s + l.re, 0);
  return (
    <section className="card reveal p-7" style={{ '--i': i } as React.CSSProperties} aria-labelledby={`par-${par.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`par-${par.id}`} className="text-lg font-semibold">{par.oficial}</h2>
        <span className="rotulo">{curto(MESES[0])}/{MESES[0].slice(2, 4)} – {curto(ATE)}/{ATE.slice(2, 4)}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <dt className="flex items-center gap-2 text-xs text-ink-muted"><span aria-hidden="true" className="size-2 rounded-sm" style={{ background: COR_OFICIAL }} />Registro oficial</dt>
          <dd className="mt-1 text-3xl font-bold tabular-nums">{totOf}</dd>
          <dd className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">{OFICIAIS.unidade}</dd>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <dt className="flex items-center gap-2 text-xs text-ink-muted"><span aria-hidden="true" className="size-2 rounded-sm" style={{ background: COR_RELATO }} />Relatos no mapa</dt>
          <dd className="mt-1 text-3xl font-bold tabular-nums">{totRe}</dd>
          <dd className="font-mono text-[10.5px] uppercase tracking-wider text-ink-muted">tipo &quot;{par.tipo}&quot;</dd>
        </div>
      </dl>
      {/* barras lado a lado por mês; a tabela escondida é a versão para leitor de tela */}
      <div aria-hidden="true" className="mt-6 flex h-32 items-end gap-1 border-b border-white/10">
        {linhas.map((l, j) => (
          <div key={l.m} className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]" title={`${nomeDoMes(l.m)}: ${l.of} oficial · ${l.re} relato${l.re === 1 ? '' : 's'}`}>
            <span className="coluna w-1/2 max-w-[10px] rounded-t-[2px]" style={{ height: l.of ? `${Math.max(4, (l.of / max) * 100)}%` : '1px', background: COR_OFICIAL, animationDelay: `${j * 40}ms` }} />
            <span className="coluna w-1/2 max-w-[10px] rounded-t-[2px]" style={{ height: l.re ? `${Math.max(4, (l.re / max) * 100)}%` : '1px', background: COR_RELATO, animationDelay: `${j * 40 + 80}ms` }} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-1 font-mono text-[9.5px] uppercase text-ink-muted">
        {linhas.map((l, j) => <span key={l.m} className="min-w-0 flex-1 text-center">{j % 2 === 0 ? curto(l.m) : ''}</span>)}
      </div>
      <table className="sr-only">
        <caption>{par.oficial}: registro oficial e relatos por mês</caption>
        <thead><tr><th scope="col">Mês</th><th scope="col">Oficial ({OFICIAIS.unidade})</th><th scope="col">Relatos</th></tr></thead>
        <tbody>{linhas.map((l) => <tr key={l.m}><th scope="row">{nomeDoMes(l.m)}</th><td>{l.of}</td><td>{l.re}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

async function Pares() {
  await connection(); // lido a cada pedido; a contagem em si fica em cache por uma hora
  const relatos = await relatosPorMes();
  return (
    <div className="mt-10 grid gap-4 lg:grid-cols-3">
      {PARES.map((p, i) => <Par key={p.id} par={p} relatos={relatos[p.tipo] ?? {}} i={i} />)}
    </div>
  );
}

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(143,179,217,0.13),transparent_70%)]" />
      <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-16 md:pt-20">
        <header className="rise max-w-2xl">
          <p className="eyebrow">Relatos × dados oficiais · {CITY.label}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">Duas fontes, lado a lado.</h1>
          <p className="mt-4 leading-relaxed text-ink-muted md:text-lg">
            Os números oficiais não entram no mapa e não se somam aos relatos. Eles aparecem aqui só para comparar o que
            chegou à polícia com o que a comunidade contou.
          </p>
          <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-muted">
            <span className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: COR_OFICIAL }} />Registro oficial (Sinesp, dados da SSPDS-CE)</span>
            <span className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: COR_RELATO }} />Relatos publicados no Alerta Cariri</span>
          </p>
        </header>

        <Suspense fallback={<div className="mt-10 grid gap-4 lg:grid-cols-3">{PARES.map((p) => <div key={p.id} className="shimmer h-80 rounded-3xl" />)}</div>}>
          <Pares />
        </Suspense>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <section className="card reveal p-7" aria-labelledby="por-que">
            <h2 id="por-que" className="text-lg font-semibold">Por que os números não batem</h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-ink-muted">
              {[
                'O oficial conta vítimas; o mapa conta relatos. Um mesmo fato pode ter vários relatos, ou nenhum.',
                'O oficial só tem o que foi registrado na polícia. O mapa só tem o que alguém decidiu contar aqui.',
                'Morte violenta quase sempre vira registro. Por isso, nestes três tipos, o número oficial tende a ser maior: eles servem mais para calibrar o mapa do que para medir subnotificação.',
                'Os meses mais recentes do dado oficial ainda podem ser revisados pelo estado.',
                'Nunca some as duas colunas: o mesmo fato pode estar nas duas.',
              ].map((t) => <li key={t} className="flex gap-3"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />{t}</li>)}
            </ul>
          </section>
          <section className="card reveal p-7" style={{ '--i': 1 } as React.CSSProperties} aria-labelledby="falta">
            <h2 id="falta" className="text-lg font-semibold">O que ainda não dá para comparar</h2>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              <strong className="text-ink">Roubo, furto e estupro</strong>, justamente onde a subnotificação é maior. A base
              nacional do Ministério da Justiça só traz esses crimes como total do Ceará, sem separar por cidade. A SSPDS
              publica os números por município, mas o site dela não aceita leitura automática; eles entram aqui quando os
              arquivos forem baixados e conferidos.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Enquanto isso, a medida de subnotificação do mapa vem da pergunta sobre boletim de ocorrência, na{' '}
              <Link href="/#numeros" className="text-amber hover:underline">seção de números</Link>.
            </p>
          </section>
        </div>

        <section className="mt-10 border-t border-white/10 pt-8 text-xs leading-relaxed text-ink-muted">
          <p>
            <strong className="text-ink">Fonte oficial:</strong> {OFICIAIS.fonte}.{' '}
            <a href={OFICIAIS.url} target="_blank" rel="noopener noreferrer" className="text-amber hover:underline">Base de dados e notas metodológicas</a>.
            Cobertura de {nomeDoMes(OFICIAIS.de).toLowerCase()} a {nomeDoMes(OFICIAIS.ate).toLowerCase()}, baixada em{' '}
            {OFICIAIS.baixado_em.split('-').reverse().join('/')}. Contagem por mês de referência informado pelo estado.
          </p>
          <p className="mt-2">
            <strong className="text-ink">Relatos:</strong> publicados no mapa, contados pelo mês do fato. Mais em{' '}
            <Link href="/boletim" className="text-amber hover:underline">boletim mensal</Link> e{' '}
            <Link href="/dados" className="text-amber hover:underline">dados abertos</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
