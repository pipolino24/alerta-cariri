'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AREAS, CATEGORIAS, COMUNICADO, type AreaId, type OrgaoId } from '@/lib/areas';
import OrgaoCartao from '../relato/OrgaoCartao';
import IconeArea from '../IconeArea';
import { abrirFotos } from './ficha';
import { haQuanto, type Relato } from './useRelatos';

export function Icone({ d, className = 'size-5', largura = 1.9 }: { d: string; className?: string; largura?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={largura} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// O botão de relatar diz o que se relata ali ("Relatar saúde" não é português de gente).
const RELATAR: Record<AreaId, string> = {
  seguranca: 'Relatar', agua: 'Relatar falta d’água', esgoto: 'Relatar esgoto ou alagamento', saude: 'Relatar problema no posto',
  ruas: 'Relatar buraco ou placa', iluminacao: 'Relatar rua apagada', limpeza: 'Relatar lixo ou coleta', obras: 'Relatar obra parada',
  educacao: 'Relatar problema na escola', ambiente: 'Relatar queimada ou poluição', outros: 'Relatar outro problema',
};

// Topo de cada página de área: o pictograma na cor da área, o título e a situação agora.
export function CabecalhoArea({ area, titulo, texto, aoVivo, erro, children }: {
  area: AreaId; titulo: React.ReactNode; texto: React.ReactNode; aoVivo?: React.ReactNode; erro?: boolean; children?: React.ReactNode;
}) {
  return (
    <header className="entrada-cabecalho mx-auto max-w-6xl px-5 pb-6 pt-12 md:pt-16">
      <IconeArea area={area} anima className="size-10 text-(--area-tinta)" />
      <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-[-0.03em] md:text-6xl">{titulo}</h1>
      <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted md:text-lg">{texto}</p>
      {erro ? (
        <p role="alert" className="mt-5 text-sm text-accent">Não deu para carregar os relatos agora. Os números abaixo podem estar vazios; tente de novo em instantes.</p>
      ) : aoVivo && (
        <p className="mt-5 flex items-center gap-2 text-sm text-ink">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--area)" />
          {aoVivo}
        </p>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href={`/relatar?area=${area}`} className="btn-area">{RELATAR[area]}</Link>
        <a href="#quem-resolve" className="text-sm font-semibold text-ink underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Quem resolve</a>
      </div>
      {children}
    </header>
  );
}

// Fundo e cor da página inteira de uma área.
export function PaginaArea({ area, children, className = '' }: { area: AreaId; children: React.ReactNode; className?: string }) {
  return (
    <div style={{ '--area': AREAS[area].cor } as React.CSSProperties} className={`relative isolate pb-24 ${className}`}>
      {/* fio da cor da área no topo: a única marca de cor fora dos dados */}
      <div aria-hidden="true" className="h-1 bg-(--area)" />
      {children}
    </div>
  );
}

// rotulo: só para quem lê o código (e o aria-label); na tela fica o título, sem rótulo em caixa alta em cima
export function Secao({ id, rotulo, titulo, texto, children, className = '' }: { id?: string; rotulo: string; titulo: React.ReactNode; texto?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-label={rotulo} className={`mx-auto max-w-6xl scroll-mt-20 px-5 pt-14 ${className}`}>
      <div className="max-w-2xl border-t border-white/10 pt-8">
        <h2 className="text-2xl font-bold tracking-[-0.02em] md:text-3xl">{titulo}</h2>
        {texto && <p className="mt-2 text-sm leading-relaxed text-ink-muted md:text-base">{texto}</p>}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Estado({ r }: { r: Relato }) {
  if (r.resolvido_em) return <span className="chip chip-ok">Resolvido</span>;
  if (r.ainda_acontece === 'sim' || r.votos_aberto > r.votos_resolvido) return <span className="chip chip-area">Continua</span>;
  return <span className="chip">Em aberto</span>;
}

// Um relato na lista: toque leva ao ponto no mapa com a ficha aberta.
export function CartaoRelato({ r, aoVer, extra }: { r: Relato; aoVer?: (r: Relato) => void; extra?: React.ReactNode }) {
  const c = CATEGORIAS[r.category];
  return (
    <button
      type="button"
      onClick={() => aoVer?.(r)}
      className="group flex w-full items-stretch gap-3 overflow-hidden rounded-2xl border border-white/8 bg-white/[.03] p-3 text-left transition-[border-color,background-color] duration-300 hover:border-white/15 hover:bg-white/[.06]"
    >
      <span aria-hidden="true" className="w-1 shrink-0 rounded-full" style={{ background: c?.color ?? 'var(--area)' }} />
      {r.fotos[0] && (
        // eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor
        <img src={`/api/fotos/${r.fotos[0]}`} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className="truncate text-sm font-semibold">{r.subtype}</span>
          <Estado r={r} />
        </span>
        <span className="mt-0.5 block truncate text-xs text-ink-muted">
          {r.detalhes.unidade ?? r.neighborhood} · {haQuanto(r.occurred_on)}
        </span>
        {extra ?? (r.comunicado && <span className="mt-1.5 block text-[11px] text-ink-muted">Órgão: {r.comunicado === 'sim' ? 'comunicado' : COMUNICADO[r.comunicado].toLowerCase()}</span>)}
      </span>
    </button>
  );
}

export function ListaRelatos({ relatos, aoVer, max = 9, vazio }: { relatos: Relato[]; aoVer: (r: Relato) => void; max?: number; vazio?: string }) {
  const [todos, setTodos] = useState(false);
  if (!relatos.length) return <p className="text-sm text-ink-muted">{vazio ?? 'Nenhum relato por enquanto.'}</p>;
  const lista = todos ? relatos : relatos.slice(0, max);
  return (
    <>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {lista.map((r) => (
          <li key={r.id} className="min-w-0"><CartaoRelato r={r} aoVer={aoVer} /></li>
        ))}
      </ul>
      {relatos.length > max && (
        <button type="button" onClick={() => setTodos((t) => !t)} className="mt-4 text-xs font-semibold text-amber hover:underline">
          {todos ? 'Mostrar menos' : `Ver todos os ${relatos.length}`}
        </button>
      )}
    </>
  );
}

// Fotos aprovadas pela moderação, em mural. Toque amplia.
export function MuralFotos({ relatos, vazio }: { relatos: Relato[]; vazio: React.ReactNode }) {
  const fotos = relatos.flatMap((r) => r.fotos.map((id, i) => ({ r, id, i })));
  if (!fotos.length) {
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="grid aspect-square place-items-center rounded-2xl border border-dashed border-white/10 bg-white/[.02] text-white/15">
            <Icone d="M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" className="size-6" />
          </div>
        ))}
        <p className="col-span-full mt-2 text-sm text-ink-muted">{vazio}</p>
      </div>
    );
  }
  return (
    <ul className="columns-2 gap-2 sm:columns-3 lg:columns-4">
      {fotos.slice(0, 24).map(({ r, id, i }) => (
        <li key={id} className="mb-2 break-inside-avoid">
          <button type="button" onClick={() => abrirFotos(r.fotos, i)} className="group relative block w-full overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor */}
            <img src={`/api/fotos/${id}`} alt={`${r.subtype}, ${r.neighborhood}`} loading="lazy" className="w-full transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-night/90 to-transparent p-2.5 pt-8 text-left">
              <span className="block truncate text-xs font-semibold">{r.subtype}</span>
              <span className="block truncate text-[11px] text-ink-muted">{r.neighborhood} · {haQuanto(r.occurred_on)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// "Isso é com quem?": a pessoa diz o que é e o site mostra o órgão certo.
export function QuemResolve({ pergunta, opcoes }: { pergunta: string; opcoes: { rotulo: string; orgaos: OrgaoId[]; nota?: string }[] }) {
  const [i, setI] = useState(0);
  const o = opcoes[i];
  return (
    <div className="card p-6 md:p-7">
      <p className="text-sm font-semibold">{pergunta}</p>
      <div role="group" aria-label={pergunta} className="mt-3 flex flex-wrap gap-2">
        {opcoes.map((x, k) => (
          <button
            key={x.rotulo}
            type="button"
            aria-pressed={k === i}
            onClick={() => setI(k)}
            className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-200 active:scale-95 ${k === i ? 'border-(--area) bg-(--area) text-on-vivid' : 'border-white/10 bg-white/5 text-ink-muted hover:text-ink'}`}
          >
            {x.rotulo}
          </button>
        ))}
      </div>
      <div key={i} className="entra-dir mt-5 grid gap-3 sm:grid-cols-2">
        {o.orgaos.map((id, k) => <OrgaoCartao key={id} id={id} destaque={k === 0} />)}
      </div>
      {o.nota && <p className="mt-4 text-xs leading-relaxed text-ink-muted">{o.nota}</p>}
    </div>
  );
}

// Escada de reclamação: a quem ir primeiro e a quem subir quando não resolvem.
export function EscadaReclamacao({ passos }: { passos: { orgao: OrgaoId; quando: string }[] }) {
  return (
    <ol className="relative grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {passos.map((p, i) => (
        <li key={p.orgao} className="relative">
          <div className="mb-3 flex items-center gap-3">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${i === 0 ? 'bg-(--area) text-on-vivid' : 'border border-white/15 text-ink-muted'}`}>{i + 1}</span>
            <span className="h-px flex-1 bg-linear-to-r from-white/15 to-transparent" aria-hidden="true" />
          </div>
          <p className="mb-2 text-xs leading-relaxed text-ink-muted">{p.quando}</p>
          <OrgaoCartao id={p.orgao} compacto destaque={i === 0} />
        </li>
      ))}
    </ol>
  );
}

export function Numero({ rotulo, valor, nota }: { rotulo: string; valor: React.ReactNode; nota?: string; i?: number }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium text-ink-muted">{rotulo}</p>
      <p className="mt-2 text-3xl font-bold leading-none tracking-[-0.02em] tabular-nums">{valor}</p>
      {nota && <p className="mt-2 text-xs text-ink-muted">{nota}</p>}
    </div>
  );
}

// Nenhum relato ainda: convite para o primeiro, na voz da área.
export function Vazio({ area, texto }: { area: AreaId; texto: string }) {
  return (
    <div className="card flex flex-col items-start gap-4 p-7 sm:flex-row sm:items-center">
      <IconeArea area={area} className="size-8 shrink-0 text-(--area-tinta)" />
      <p className="flex-1 text-sm leading-relaxed text-ink-muted">{texto}</p>
      <Link href={`/relatar?area=${area}`} className="btn-area shrink-0">Ser o primeiro a relatar</Link>
    </div>
  );
}

// Barras simples, que crescem quando entram na tela.
export function Barras({ linhas, vazio = 'Sem dados no período.' }: { linhas: { rotulo: string; n: number; cor?: string }[]; vazio?: string }) {
  if (!linhas.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  const max = Math.max(...linhas.map((l) => l.n));
  return (
    <ul className="space-y-3.5">
      {linhas.map((l, i) => (
        <li key={l.rotulo} className="rise" style={{ animationDelay: `${i * 45}ms` }}>
          <div className="flex justify-between gap-3 text-sm"><span className="truncate">{l.rotulo}</span><span className="shrink-0 tabular-nums text-ink-muted">{l.n}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/7">
            <div className="bar h-full rounded-full" style={{ width: `${(l.n / max) * 100}%`, background: l.cor ?? 'var(--area)', animationDelay: `${i * 45 + 120}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Conta respostas de uma pergunta (ou de um campo) nos relatos, das mais citadas para as menos.
export function contar(relatos: Relato[], chave: (r: Relato) => string | undefined, max = 8) {
  const m = new Map<string, number>();
  for (const r of relatos) { const k = chave(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([rotulo, n]) => ({ rotulo, n }));
}

// Pontos que voltam: relatos a menos de ~200 m um do outro. Problema que se repete no
// mesmo lugar é o argumento mais forte para cobrar o órgão. Abrir um ponto mostra a
// história dele, relato por relato.
export function PontosQueVoltam({ relatos, aoVer, vazio }: { relatos: Relato[]; aoVer: (r: Relato) => void; vazio: string }) {
  const [aberto, setAberto] = useState('');
  const grupos = new Map<string, Relato[]>();
  for (const r of relatos) {
    const k = `${Math.round(r.lat / 0.002)}:${Math.round(r.lng / 0.002)}`;
    grupos.set(k, [...(grupos.get(k) ?? []), r]);
  }
  const lista = [...grupos.values()].filter((g) => g.length > 1).sort((a, b) => b[0].occurred_on.localeCompare(a[0].occurred_on)).slice(0, 8);
  if (!lista.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  return (
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {lista.map((g) => {
        const ordem = [...g].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
        const chave = g[0].id;
        const abre = aberto === chave;
        return (
          <li key={chave}>
            <button type="button" onClick={() => setAberto(abre ? '' : chave)} aria-expanded={abre} className="flex w-full items-center gap-4 py-4 text-left">
              <span className="w-10 shrink-0 text-center text-3xl font-bold leading-none tabular-nums text-(--area-tinta)">{g.length}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{g[0].neighborhood}: {contar(g, (r) => r.subtype, 1)[0]?.rotulo.toLowerCase()}</span>
                <span className="block text-xs text-ink-muted">{g.length} relatos no mesmo ponto desde {ordem[0].occurred_on.split('-').reverse().join('/')}</span>
              </span>
              <span aria-hidden="true" className={`text-ink-muted transition-transform duration-200 ${abre ? 'rotate-90' : ''}`}>›</span>
            </button>
            {abre && (
              <ol className="entrada-cabecalho mb-4 ml-14 border-l border-white/12 pl-4">
                {ordem.map((r) => (
                  <li key={r.id} className="relative pb-3 text-sm before:absolute before:-left-[21px] before:top-1.5 before:size-2 before:rounded-full before:bg-(--area)">
                    <span className="font-semibold">{r.occurred_on.split('-').reverse().join('/')}</span> · {r.subtype}
                    {r.resolvido_em && <span className="text-xs text-ok"> · resolvido em {r.resolvido_em.split('-').reverse().join('/')}</span>}
                    <button type="button" onClick={() => aoVer(r)} className="ml-2 text-xs font-semibold text-ink-muted underline decoration-white/20 underline-offset-4 hover:text-ink">no mapa</button>
                  </li>
                ))}
              </ol>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Faixa de emergência: o que não pode esperar relato.
export function AlertaRisco({ itens }: { itens: { texto: string; numero: string; quem: string }[] }) {
  return (
    <div className="mx-auto max-w-6xl px-5">
      <div className="grid gap-2 rounded-2xl border border-accent/30 bg-accent/[.07] p-4 sm:grid-cols-2 sm:p-5">
        {itens.map((x) => (
          <a key={x.texto} href={`tel:${x.numero}`} className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold tabular-nums text-on-accent">{x.numero}</span>
            <span className="text-sm leading-snug"><span className="font-semibold">{x.texto}</span> <span className="text-ink-muted">Ligue para {x.quem}.</span></span>
          </a>
        ))}
      </div>
    </div>
  );
}

// Categorias da área: número grande e um fio da cor da categoria, sem ícone em quadradinho.
export function Categorias({ area, relatos }: { area: AreaId; relatos: Relato[]; icones?: Record<string, string> }) {
  const cats = Object.entries(AREAS[area].categorias) as [string, { label: string; color: string }][];
  const max = Math.max(1, ...cats.map(([id]) => relatos.filter((r) => r.category === id).length));
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
      {cats.map(([id, c], i) => {
        const n = relatos.filter((r) => r.category === id).length;
        return (
          <li key={id}>
            <p className="text-4xl font-bold leading-none tabular-nums">{n}</p>
            <p className="mt-2 text-sm text-ink-muted">{c.label}</p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/8">
              <div className="bar h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: c.color, animationDelay: `${i * 80}ms` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Cor de dado usada como texto: no tema claro escurece (ver --tinta no globals.css).
export const tinta = (cor: string) => `color-mix(in oklab, ${cor} var(--tinta), #000)`;

// "Continua / já resolveu" para um relato, direto na página (sem abrir o mapa).
export function VotoSituacao({ id, continua = 'Continua', resolveu = 'Já resolveram', className = '' }: { id: string; continua?: string; resolveu?: string; className?: string }) {
  const [st, setSt] = useState<{ msg: string; voto?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  async function votar(voto: 'aberto' | 'resolvido') {
    setOcupado(true);
    const r = await fetch(`/api/situacao/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voto }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setOcupado(false);
    setSt(r?.ok && j ? { voto, msg: j.resolvido_em ? 'Anotado. Com os outros votos, ficou como resolvido.' : 'Anotado. Obrigado por atualizar.' } : { msg: j?.error ?? 'Não deu para registrar agora.' });
  }
  return (
    <div className={className}>
      <div className="flex gap-2">
        {([['aberto', continua], ['resolvido', resolveu]] as const).map(([v, rotulo]) => (
          <button
            key={v}
            type="button"
            disabled={ocupado}
            onClick={() => votar(v)}
            aria-pressed={st?.voto === v}
            className={`flex-1 rounded-full border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${st?.voto === v ? 'border-(--area) bg-(--area) text-on-vivid' : 'border-white/12 bg-white/5 hover:bg-white/10'}`}
          >
            {rotulo}
          </button>
        ))}
      </div>
      <p role="status" className="mt-1.5 min-h-4 text-[11px] text-ink-muted">{st?.msg ?? ''}</p>
    </div>
  );
}

// "Avisar no grupo": no celular abre o compartilhar do aparelho; no computador copia texto e link.
export function Compartilhar({ texto, caminho, rotulo = 'Avisar no grupo' }: { texto: string; caminho: string; rotulo?: string }) {
  const [feito, setFeito] = useState(false);
  async function enviar() {
    const url = `${location.origin}${caminho}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share({ text: texto, url }).catch(() => {});
    await navigator.clipboard?.writeText(`${texto} ${url}`).then(() => { setFeito(true); setTimeout(() => setFeito(false), 2400); }).catch(() => {});
  }
  return (
    <button type="button" onClick={enviar} className="text-sm font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">
      {feito ? 'Copiado' : rotulo}<span role="status" className="sr-only">{feito ? 'Texto copiado' : ''}</span>
    </button>
  );
}
