'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ALL_SUBTYPES, CATEGORIES, CATEGORY_IDS, categoryOf, type CategoryId } from '@/lib/categories';
import { CITY } from '@/lib/cities';
import type { Mode, ReportFC } from './MapView';
import BoasVindas, { ReabrirBoasVindas } from './BoasVindas';

const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div className="shimmer h-full w-full" role="status" aria-label="Carregando mapa" />,
});

const MIN_AGGREGATE = 5; // limiar mínimo para exibir agregados (mapa de calor)
const DAYS = [7, 30, 90, 365] as const;
const EMPTY: ReportFC = { type: 'FeatureCollection', features: [] };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const fmt = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

// Número que sobe até o valor novo (desligado quando a pessoa prefere menos movimento).
function useCountUp(target: number, ms = 700) {
  const [value, setValue] = useState(target);
  const prev = useRef(target);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = reduce || from === target ? 1 : Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

function Stat({ label, value, note, compact, delay }: { label: string; value: string | number; note?: string; compact?: boolean; delay: number }) {
  return (
    <div className="card card-hover rise p-6" style={{ animationDelay: `${delay}ms` }}>
      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
      <dd className={`mt-3 font-bold leading-none tracking-[-0.02em] tabular-nums ${compact ? 'text-2xl break-words' : 'text-4xl truncate'}`}>{value}</dd>
      {note && <dd className="mt-2 text-xs text-ink-muted">{note}</dd>}
    </div>
  );
}

function Bars({ rows, max }: { rows: { key: string; label: string; color: string; n: number }[]; max: number }) {
  if (rows.length === 0) return <p className="mt-6 text-sm text-ink-muted">Nenhum relato no recorte atual.</p>;
  return (
    <ul className="mt-6 space-y-4">
      {rows.map((r, i) => (
        <li key={r.key} className="rise" style={{ animationDelay: `${i * 40}ms` }}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="tabular-nums text-ink-muted">{r.n}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/7">
            <div className="bar h-full rounded-full" style={{ width: `${(r.n / max) * 100}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Mede o cabeçalho (que inclui o aviso permanente) e guarda a altura em --chrome,
// para o mapa ocupar o resto da tela mesmo quando o aviso quebra em mais linhas.
function useChromeHeight() {
  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;
    const apply = () => document.documentElement.style.setProperty('--chrome', `${Math.round(header.getBoundingClientRect().height)}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);
}

export default function Explorer() {
  useChromeHeight();
  const [cats, setCats] = useState<Set<CategoryId>>(() => new Set(CATEGORY_IDS));
  const [subtype, setSubtype] = useState('');
  const [days, setDays] = useState<number>(30);
  const [mode, setMode] = useState<Mode>('pontos');
  const [data, setData] = useState<ReportFC | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [err, setErr] = useState<string | null>(null);
  // Números agregados da seção pública: subnotificação e quando foi o último relato.
  const [estat, setEstat] = useState<{ janela_dias: number; subnotificacao: { percentual: number | null; base: number | null } } | null>(null);
  const urlLida = useRef(false);
  const marcarLido = () => { urlLida.current = true; };

  // O recorte vive na URL, então dá para mandar o link de um bairro ou de um tipo
  // para um vizinho, para a imprensa ou para a própria polícia.
  //
  // A leitura é feita depois da montagem de propósito: a página é renderizada no
  // servidor, onde window não existe, e ler a URL direto no estado inicial faria o
  // HTML do servidor divergir do cliente. A URL aqui é o sistema externo de onde o
  // componente se sincroniza uma vez, que é o caso que a regra abaixo permite.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const d = Number(q.get('dias'));
    if (DAYS.includes(d as (typeof DAYS)[number])) setDays(d);
    const c = q.get('categorias');
    if (c) {
      const lista = c.split(',').filter((x): x is CategoryId => (CATEGORY_IDS as readonly string[]).includes(x));
      if (lista.length) setCats(new Set(lista));
    }
    const t = q.get('tipo');
    if (t && ALL_SUBTYPES.includes(t)) setSubtype(t);
    if (q.get('mapa') === 'calor') setMode('calor');
    marcarLido();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */


  // Tipo escolhido só vale se a categoria dele estiver ativa.
  const subtypeCat = subtype ? categoryOf(subtype) : undefined;
  const activeSubtype = subtypeCat && cats.has(subtypeCat) ? subtype : '';
  const key = `${days}|${[...cats].join(',')}|${activeSubtype}`;
  const loading = cats.size > 0 && key !== loadedKey;

  // Guarda o recorte na URL sem recarregar a página nem empilhar histórico a cada clique.
  useEffect(() => {
    if (!urlLida.current) return;
    const q = new URLSearchParams();
    if (days !== 30) q.set('dias', String(days));
    if (cats.size !== CATEGORY_IDS.length) q.set('categorias', [...cats].join(','));
    if (activeSubtype) q.set('tipo', activeSubtype);
    if (mode === 'calor') q.set('mapa', 'calor');
    const busca = q.toString();
    const alvo = busca ? `?${busca}` : window.location.pathname;
    if (alvo !== window.location.search && !(busca === '' && window.location.search === '')) {
      window.history.replaceState(null, '', alvo + window.location.hash);
    }
  });

  useEffect(() => {
    if (cats.size === 0) return;
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - days);
    const ctrl = new AbortController();
    const params = new URLSearchParams({ from: iso(from), to: iso(to), category: [...cats].join(',') });
    if (activeSubtype) params.set('subtype', activeSubtype);
    fetch(`/api/reports?${params}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: ReportFC) => { setData(d); setErr(null); setLoadedKey(key); })
      .catch((e: Error) => { if (e.name !== 'AbortError') { setErr('Não foi possível carregar os relatos.'); setLoadedKey(key); } });
    return () => ctrl.abort();
  }, [cats, days, activeSubtype, key]);

  // A estatística só existe em janelas fixas de 30, 90 ou 365 dias (ver a rota):
  // no recorte de 7 dias ela mostra os últimos 30.
  useEffect(() => {
    const ctrl = new AbortController();
    const janela = days >= 365 ? 365 : days >= 90 ? 90 : 30;
    fetch(`/api/estatisticas?dias=${janela}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setEstat)
      .catch(() => {});
    return () => ctrl.abort();
  }, [days]);

  const sub = estat?.subnotificacao;
  const shown = cats.size === 0 ? EMPTY : data;
  const total = shown?.features.length ?? 0;
  const animatedTotal = useCountUp(total);
  const perCat = useMemo(() => {
    const m = new Map<CategoryId, number>();
    for (const f of shown?.features ?? []) {
      const c = f.properties.category as CategoryId;
      m.set(c, (m.get(c) ?? 0) + 1);
    }
    return m;
  }, [shown]);
  const perSub = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of shown?.features ?? []) {
      const s = f.properties.subtype ?? '';
      m.set(s, (m.get(s) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [shown]);
  const ranked = useMemo(() => [...perCat.entries()].sort((a, b) => b[1] - a[1]), [perCat]);
  const bairros = useMemo(() => new Set(shown?.features.map((f) => f.properties.neighborhood)).size, [shown]);
  const maxCat = Math.max(1, ...perCat.values());
  const maxSub = Math.max(1, ...perSub.map(([, n]) => n));
  const canHeat = total >= MIN_AGGREGATE;
  const effectiveMode: Mode = canHeat ? mode : 'pontos';
  const latest = shown?.features[0]?.properties.occurred_on;
  const allOn = cats.size === CATEGORY_IDS.length;
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // o que está restringindo o mapa agora, para o selo no botão do celular
  const restricoes = (allOn ? 0 : 1) + (activeSubtype ? 1 : 0);

  // Esc fecha a folha de filtros do celular.
  useEffect(() => {
    if (!filtrosAbertos) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setFiltrosAbertos(false); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [filtrosAbertos]);

  const toggle = (id: CategoryId) =>
    setCats((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const periodSelect = (
    <select aria-label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))} className="pill-select w-full min-w-0 md:w-auto">
      {DAYS.map((d) => <option key={d} value={d}>Últimos {d} dias</option>)}
    </select>
  );
  const subtypeSelect = (
    <select aria-label="Tipo de ocorrência" value={activeSubtype} onChange={(e) => setSubtype(e.target.value)} className="pill-select w-full min-w-0 md:w-auto md:max-w-[230px]">
      <option value="">Todos os tipos</option>
      {CATEGORY_IDS.filter((id) => cats.has(id)).map((id) => (
        <optgroup key={id} label={CATEGORIES[id].label}>
          {CATEGORIES[id].subtypes.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
  const modeToggle = (
    <div role="group" aria-label="Visualização" className="relative col-span-2 grid grid-cols-2 rounded-full bg-white/7 p-1 text-xs font-semibold md:col-span-1">
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white/14 shadow-[0_1px_2px_rgba(0,0,0,.4)] transition-transform duration-300 ease-out ${effectiveMode === 'calor' ? 'translate-x-full' : ''}`}
      />
      {(['pontos', 'calor'] as Mode[]).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={effectiveMode === m}
          disabled={m === 'calor' && !canHeat}
          title={m === 'calor' && !canHeat ? `Mapa de calor a partir de ${MIN_AGGREGATE} relatos` : undefined}
          onClick={() => setMode(m)}
          className={`relative z-10 rounded-full px-4 py-1.5 max-lg:py-2 pointer-coarse:py-2 transition-colors duration-200 disabled:opacity-40 ${effectiveMode === m ? 'text-ink' : 'text-ink-muted hover:text-ink'}`}
        >
          {m === 'pontos' ? 'Pontos' : 'Calor'}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <BoasVindas />
      {/* Barra de filtros fixa + mapa ocupando o resto da tela */}
      <section id="mapa" aria-label="Mapa de relatos" className="flex h-[calc(100dvh-var(--chrome))] min-h-[520px] flex-col baixo:min-h-[240px]">
        {/* Desktop: a barra de sempre. No celular ela daria três fileiras de controles
            em cima do mapa (153px de 812), e só 2 das 8 categorias apareciam sem rolar. */}
        <div className="hidden border-b border-white/5 bg-night px-5 py-3 amplo:block">
          <div className="grid grid-cols-2 items-center gap-2 md:flex md:flex-wrap">
            {periodSelect}
            {subtypeSelect}
            <div className="col-span-2 md:col-span-1 md:ml-auto">{modeToggle}</div>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <span className="hidden shrink-0 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted md:inline">Categorias</span>
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_calc(100%_-_36px),transparent)] md:flex-wrap md:[mask-image:none]">
              {CATEGORY_IDS.map((id) => {
                const on = cats.has(id);
                const n = perCat.get(id) ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 max-lg:py-2 pointer-coarse:py-2 text-xs font-medium transition-[background-color,border-color,transform] duration-200 active:scale-95 ${on ? 'border-white/12 bg-white/10 text-ink' : 'border-white/8 text-ink-muted hover:bg-white/5'}`}
                  >
                    <span aria-hidden="true" className="size-2 rounded-full transition-colors" style={{ background: on ? CATEGORIES[id].color : '#3A444E' }} />
                    {CATEGORIES[id].label}
                    {on && !activeSubtype && <span className="tabular-nums text-ink-muted">{n}</span>}
                  </button>
                );
              })}
              <button type="button" onClick={() => setCats(allOn ? new Set() : new Set(CATEGORY_IDS))} className="shrink-0 px-2 py-2 text-xs font-medium text-amber hover:underline">
                {allOn ? 'limpar' : 'todas'}
              </button>
            </div>
          </div>
        </div>

        {/* Celular: uma linha só. O resto mora na folha que abre de baixo. */}
        <div className="flex items-center gap-2 border-b border-white/5 bg-night px-4 py-2.5 amplo:hidden">
          <button
            type="button"
            onClick={() => setFiltrosAbertos(true)}
            aria-haspopup="dialog"
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-white/7 px-4 py-2 text-xs font-semibold"
          >
            <span className="truncate">Filtros · {days} dias</span>
            {restricoes > 0 && (
              <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-night">{restricoes}</span>
            )}
            <svg viewBox="0 0 24 24" className="size-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <div className="w-[146px] shrink-0">{modeToggle}</div>
        </div>

        <div className="relative min-h-0 flex-1 bg-surface">
          <div className="absolute inset-0">
            <MapView data={shown} mode={effectiveMode} />
          </div>
          {loading && <div className="progress absolute inset-x-0 top-0 z-10 h-0.5" aria-hidden="true" />}
          <ReabrirBoasVindas className="absolute right-3 top-3 z-10 amplo:right-5 amplo:top-5" />

          {/* Contagem: cartão no desktop, pílula no celular */}
          <div className="glass rise pointer-events-none absolute left-5 top-5 hidden rounded-2xl px-4 py-3 amplo:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">{CITY.label} · últimos {days} dias</p>
            <p className={`mt-1 text-3xl font-bold leading-none tabular-nums transition-opacity ${loading ? 'opacity-50' : ''}`}>
              {shown ? animatedTotal : '—'} <span className="text-sm font-medium text-ink-muted">relatos</span>
            </p>
            <p className="mt-1.5 text-[11px] text-ink-muted">{activeSubtype ? activeSubtype : 'relatos enviados pela comunidade'}</p>
          </div>
          <p className="glass pointer-events-none absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold tabular-nums amplo:hidden">
            {shown ? animatedTotal : '—'} <span className="font-medium text-ink-muted">relatos · {days} dias</span>
          </p>

          <a href="#numeros" className="glass absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors hover:bg-white/10 md:bottom-5">
            Ver números
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </a>

          {err && <p role="alert" className="glass absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-4 py-2 text-sm">{err}</p>}
        </div>

        {/* Folha de filtros do celular: as 7 categorias cabem todas de uma vez,
            em vez de 2 visíveis num trilho que rolava para o lado sem avisar. */}
        {filtrosAbertos && (
          <div className="fixed inset-0 z-50 amplo:hidden">
            <button
              type="button"
              aria-label="Fechar filtros"
              onClick={() => setFiltrosAbertos(false)}
              className="absolute inset-0 bg-night/70 backdrop-blur-sm"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Filtros do mapa"
              className="rise absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl border-t border-white/10 bg-surface px-5 pb-8 pt-3"
            >
              <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-white/20" />
              <div className="mt-5 flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-[-0.01em]">Filtros</h2>
                <button type="button" onClick={() => setCats(allOn ? new Set() : new Set(CATEGORY_IDS))} className="-my-2 py-3 text-xs font-medium text-amber">
                  {allOn ? 'limpar categorias' : 'marcar todas'}
                </button>
              </div>

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">Período</p>
              <div className="mt-2">{periodSelect}</div>

              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">Tipo</p>
              <div className="mt-2">{subtypeSelect}</div>

              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">Categorias</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {CATEGORY_IDS.map((id) => {
                  const on = cats.has(id);
                  const n = perCat.get(id) ?? 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(id)}
                      className={`flex min-h-[44px] items-start gap-2 rounded-2xl border px-3 py-3 text-left text-xs font-medium leading-snug transition-colors ${on ? 'border-white/12 bg-white/10 text-ink' : 'border-white/8 text-ink-muted'}`}
                    >
                      {/* o rótulo quebra em duas linhas em vez de cortar: "Dignidade sexu…" não ajuda ninguém */}
                      <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full" style={{ background: on ? CATEGORIES[id].color : '#3A444E' }} />
                      <span className="min-w-0 flex-1">{CATEGORIES[id].label}</span>
                      {on && !activeSubtype && <span className="shrink-0 tabular-nums text-ink-muted">{n}</span>}
                    </button>
                  );
                })}
              </div>

              <button type="button" onClick={() => setFiltrosAbertos(false)} className="btn-primary mt-7 w-full">
                Ver no mapa
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Números abaixo da dobra */}
      <section id="numeros" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Termômetro · {CITY.label}</p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] md:text-5xl">O que a comunidade relatou.</h2>
          <p className="mt-4 text-ink-muted md:text-lg">Somente relatos publicados, no recorte escolhido no mapa.</p>
        </div>
        <dl className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat delay={0} label="Relatos elegíveis" value={shown ? animatedTotal : '—'} note={`últimos ${days} dias`} />
          <Stat delay={60} label="Bairros com relato" value={shown ? bairros : '—'} />
          <Stat delay={120} compact label="Tipo mais relatado" value={perSub[0] ? perSub[0][0] : '—'} note={perSub[0] ? `${perSub[0][1]} relatos` : undefined} />
          <Stat delay={180} label="Relato mais recente" value={latest ? fmt(latest) : '—'} note="data do fato" />
        </dl>

        {/* Subnotificação: o número que nenhuma fonte oficial pode ter, porque o
            que não foi registrado na polícia não está no banco da polícia. */}
        {sub?.percentual != null && (
          <div className="card mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 p-7">
            <div>
              <p className="eyebrow">Subnotificação</p>
              <p className="mt-2 text-4xl font-bold leading-none tabular-nums text-accent">{sub.percentual}%</p>
            </div>
            <p className="min-w-[260px] flex-1 text-sm leading-relaxed text-ink-muted">
              dos relatos dos últimos {estat?.janela_dias ?? days} dias <span className="text-ink">não viraram boletim de ocorrência</span>.
              Quem relatou aqui respondeu que não registrou na polícia. É o tipo de crime que não aparece em nenhuma
              estatística oficial, porque o que não foi registrado não está no banco da polícia.
              <span className="mt-1 block text-xs">
                Base: mais de {sub.base} relatos em que a pessoa soube responder, até ontem. Quem respondeu &quot;não sei&quot; fica de
                fora da conta. O número é arredondado e só aparece com pelo menos 30 respostas, para nenhum relato poder ser
                identificado por ele.
              </span>
            </p>
          </div>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Tipos mais relatados</h3>
            <Bars max={maxSub} rows={perSub.slice(0, 8).map(([s, n]) => { const c = categoryOf(s); return { key: s, label: s, color: c ? CATEGORIES[c].color : '#C9D1D9', n }; })} />
          </div>
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Por categoria</h3>
            <Bars max={maxCat} rows={ranked.map(([id, n]) => ({ key: id, label: CATEGORIES[id].label, color: CATEGORIES[id].color, n }))} />
          </div>
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Como ler este mapa</h3>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-ink-muted">
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Cada ponto é um relato da comunidade, não uma ocorrência policial confirmada.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Agrupamentos mostram quantos relatos há na área; o calor mostra volume, nunca gravidade.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />A localização é generalizada (~100 m). Casos sensíveis aparecem por zona (~1 km) e só com o mês, então entram em qualquer recorte que toque aquele mês.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Mais relatos em um bairro pode significar mais participação, não mais crime.</li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
