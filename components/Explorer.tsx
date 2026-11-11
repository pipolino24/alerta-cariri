'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import SaidaRapida from '@/components/SaidaRapida';
import { SemMapa } from './servicos/MapaDinamico';
import { situacaoDo } from '@/lib/ajuda';
import { tinta } from '@/lib/areas';
import { ALL_SUBTYPES, CATEGORIES, CATEGORY_IDS, PERIODS, PERIOD_IDS, categoryOf, ehSensivel, type CategoryId, type PeriodId } from '@/lib/categories';
import { CITY, hojeNoCrato } from '@/lib/cities';
import { semAcento } from '@/lib/padroes';
import { BAIRROS, OUTRA_LOCALIDADE } from '@/lib/bairros';
import { baixar, paraCsv } from '@/lib/exportar';
import type { Caixa, Destino, Foco, Mode, ReportFC } from './MapView';
import BuscaMapa, { type Lugar } from './BuscaMapa';
import BoasVindas, { ReabrirBoasVindas } from './BoasVindas';
import { usePuxarParaFechar } from './usePuxarParaFechar';
import { useVoltarFecha } from './useVoltarFecha';
import TourMapa from './TourMapa';
import CanalCartao from './CanalCartao';
import Contagem from './Contagem';
import CarregandoMapa from './CarregandoMapa';
import { useTema } from './useTema';
import { comportamento } from '@/lib/movimento';

const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <CarregandoMapa />,
});

const MIN_AGGREGATE = 5; // limiar mínimo para exibir agregados (mapa de calor)
const DAYS = [7, 30, 90, 365] as const;
const EMPTY: ReportFC = { type: 'FeatureCollection', features: [] };
// dia no Crato (AAAA-MM-DD), como a API confere: toISOString daria UTC (um dia à frente
// depois das 21h) e o relógio do aparelho pode estar noutro fuso
const iso = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
const fmt = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

// Compartilha o recorte do mapa: o link já carrega período, categorias, tipo e modo.
// No celular abre o menu de compartilhar do sistema; no computador copia o link.
function Compartilhar({ resumo }: { resumo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function compartilhar() {
    const url = window.location.href;
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      // desistir não é falha; aparelho que recusa o compartilhar cai no copiar, em vez de sumir sem aviso
      try { await navigator.share({ title: 'Alerta Cariri', text: resumo, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const ok = await navigator.clipboard?.writeText(url).then(() => true, () => false);
    if (ok) { setCopiado(true); setTimeout(() => setCopiado(false), 2200); }
    else prompt('Copie o link abaixo:', url);
  }
  // o aviso fora do botão: dentro dele, o conteúdo é só apresentação e o "copiado" não era lido
  return (
    <>
    <button
      type="button"
      onClick={compartilhar}
      aria-label="Compartilhar este mapa, com o filtro"
      title={copiado ? 'Link copiado' : 'Compartilhar este mapa, com o filtro'}
      data-tour="compartilhar"
      className="glass flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ink transition-colors hover:bg-white/10 pointer-coarse:h-10"
    >
      {copiado ? (
        <svg viewBox="0 0 24 24" className="desenha-ja size-4 text-ok" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
        </svg>
      )}
      {copiado ? 'Link copiado' : 'Compartilhar'}
    </button>
    <span role="status" className="sr-only">{copiado ? 'Link copiado' : ''}</span>
    </>
  );
}

const normaliza = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// "hoje", "ontem", "há 5 dias" a partir da data do fato (AAAA-MM-DD, dia local).
function haQuanto(dia: string) {
  // o "hoje" é o do Crato, não o do relógio do celular (que pode estar em outro fuso)
  const hoje = new Date(hojeNoCrato() + 'T00:00:00');
  const n = Math.round((hoje.getTime() - new Date(dia + 'T00:00:00').getTime()) / 86400000);
  return n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`;
}

// Avisa uma vez quando o elemento entra na tela: os números contam e as barras
// crescem na frente de quem está olhando, não lá embaixo sem ninguém ver.
function useNaVista<T extends Element>() {
  const ref = useRef<T>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const alvo = ref.current;
    if (!alvo) return;
    // threshold 0 + margem: seção mais alta que a tela nunca chega a 20% visível
    // (celular deitado), e com threshold 0.2 os números ficavam zerados para sempre.
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVis(true); io.disconnect(); } }, { threshold: 0, rootMargin: '0px 0px -20% 0px' });
    io.observe(alvo);
    // imprimir sem ter rolado até a seção: ela entra "vista", senão o papel sai com zeros
    const imprimir = () => flushSync(() => setVis(true));
    window.addEventListener('beforeprint', imprimir);
    return () => {
      io.disconnect();
      window.removeEventListener('beforeprint', imprimir);
    };
  }, []);
  return [ref, vis] as const;
}

function Stat({ label, value, note, compact }: { label: string; value: React.ReactNode; note?: string; compact?: boolean }) {
  return (
    <div className="card card-hover p-6">
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
        {label}
      </dt>
      <dd className={`mt-3 break-words font-bold leading-none tracking-[-0.02em] tabular-nums ${compact ? 'text-2xl' : 'whitespace-nowrap text-3xl sm:text-4xl print:text-2xl'}`}>{value}</dd>
      {note && <dd className="mt-2 text-xs text-ink-muted">{note}</dd>}
    </div>
  );
}

function Bars({ rows, max, vis, vazio = 'Nenhum relato neste filtro.' }: { rows: { key: string; label: string; color: string; n: number }[]; max: number; vis: boolean; vazio?: string }) {
  if (rows.length === 0) return <p className="mt-6 text-sm text-ink-muted">{vazio}</p>;
  return (
    <ul className="mt-6 space-y-4">
      {rows.map((r, i) => (
        <li key={r.key}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2.5">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="tabular-nums text-ink-muted">{r.n}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/7">
            <div className={`h-full rounded-full ${vis ? 'bar' : 'scale-x-0'}`} style={{ width: `${(r.n / max) * 100}%`, background: tinta(r.color), animationDelay: `${i * 50 + 120}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Relatos por dia (ou por semana, neste filtro de um ano), do mais antigo até hoje.
// Casos sensíveis ficam de fora: a data deles é arredondada para o dia 1º do mês e
// virariam um pico falso no começo de cada mês.
function LinhaDoTempo({ features, days, vis }: { features: ReportFC['features']; days: number; vis: boolean }) {
  const passo = days > 90 ? 7 : 1;
  // "últimos 7 dias" são hoje e os 6 anteriores
  const n = Math.floor((days - 1) / passo) + 1;
  const { hoje, cols, fora } = useMemo(() => {
    const hoje = new Date(hojeNoCrato() + 'T00:00:00');
    const cols = new Array<number>(n).fill(0);
    let fora = 0;
    for (const f of features) {
      if (!f.properties.period) { fora++; continue; }
      const d = new Date(f.properties.occurred_on + 'T00:00:00');
      const dias = Math.round((hoje.getTime() - d.getTime()) / 86400000);
      const i = n - 1 - Math.floor(dias / passo);
      if (i >= 0 && i < n) cols[i]++;
    }
    return { hoje, cols, fora };
  }, [features, n, passo]);
  const max = Math.max(1, ...cols);
  // pico só com um dia à frente dos outros: em [1, 0, 1, 1] o primeiro ganhava destaque e "pico · 1"
  const alto = Math.max(...cols);
  const pico = alto > 1 && cols.filter((c) => c === alto).length === 1 ? cols.indexOf(alto) : -1;
  // primeiro dia (mais antigo) da coluna i: é ele que nomeia a "semana de …"
  // (a primeira coluna semanal pode ser parcial: o rótulo não passa do início do recorte)
  const diaDe = (i: number) => { const d = new Date(hoje); d.setDate(d.getDate() - Math.min(days - 1, (n - 1 - i) * passo + (passo - 1))); return d; };
  const curto = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const total = cols.reduce((a, b) => a + b, 0);
  return (
    <div>
      <div
        role="img"
        aria-label={total ? `Linha do tempo: ${total} ${total === 1 ? 'relato' : 'relatos'} de ${curto(diaDe(0))} até hoje${pico >= 0 ? `, pico de ${cols[pico]} ${passo === 7 ? 'na semana de' : 'em'} ${curto(diaDe(pico))}` : ''}.` : 'Nenhum relato neste filtro.'}
        className="relative mt-6 flex h-36 items-end gap-[2px] border-b border-white/10"
      >
        {/* linhas de referência a cada quarto do máximo */}
        {[0.25, 0.5, 0.75].map((y) => (
          <span key={y} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[.06]" style={{ bottom: `${y * 100}%` }} />
        ))}
        {cols.map((c, i) => (
          <div key={i} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${passo === 7 ? 'Semana de ' : ''}${curto(diaDe(i))}: ${c} relato${c === 1 ? '' : 's'}`}>
            <div
              className={`w-full rounded-t-[2px] transition-colors ${i === pico && c > 0 ? 'bg-accent' : 'bg-accent/45 group-hover:bg-accent/80'} ${vis ? 'coluna' : 'scale-y-0'}`}
              style={{ height: c ? `${Math.max(4, (c / max) * 100)}%` : '1px', animationDelay: `${Math.min(i * 12, 600)}ms` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-ink-muted">
        <span>{curto(diaDe(0))}</span>
        {pico >= 0 && <span className="text-accent">pico · {curto(diaDe(pico))} · {cols[pico]}</span>}
        <span>hoje</span>
      </div>
      {fora > 0 && <p className="mt-3 text-xs text-ink-muted">{fora} caso{fora === 1 ? '' : 's'} sensíve{fora === 1 ? 'l fica' : 'is ficam'} fora: só têm o mês.</p>}
    </div>
  );
}

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const TURNO: Record<PeriodId, [string, string]> = {
  madrugada: ['Madrugada', '0–6h'], manha: ['Manhã', '6–12h'], tarde: ['Tarde', '12–18h'], noite: ['Noite', '18–24h'],
};

// Dia da semana × período do dia. Os sensíveis ficam de fora como na linha do tempo:
// não têm dia nem período publicados.
function QuandoAcontece({ features }: { features: ReportFC['features'] }) {
  const { grade, max, total, pico } = useMemo(() => {
    const grade = PERIOD_IDS.map(() => new Array<number>(7).fill(0));
    let total = 0;
    for (const f of features) {
      const p = PERIOD_IDS.indexOf(f.properties.period as PeriodId);
      if (p < 0 || !f.properties.occurred_on) continue;
      grade[p][new Date(f.properties.occurred_on + 'T00:00:00').getDay()]++;
      total++;
    }
    let max = 0;
    let pico = [0, 0];
    grade.forEach((l, p) => l.forEach((n, d) => { if (n > max) { max = n; pico = [p, d]; } }));
    // "mais relatos" só se uma célula estiver sozinha na frente: com tudo em 1, a primeira levava o título
    const destaque = max > 1 && grade.flat().filter((n) => n === max).length === 1;
    return { grade, max, total, pico: destaque ? pico : null };
  }, [features]);
  if (total < MIN_AGGREGATE) {
    return <p className="mt-6 text-sm text-ink-muted">Aparece a partir de {MIN_AGGREGATE} relatos com dia e período neste filtro.</p>;
  }
  return (
    <>
      <table className="mt-5 w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Relatos por dia da semana e período do dia</caption>
        <thead>
          <tr>
            <td className="w-[4.75rem] sm:w-24" />
            {SEMANA.map((d) => <th key={d} scope="col" className="pb-1 text-xs font-medium text-ink-muted">{d}</th>)}
          </tr>
        </thead>
        <tbody>
          {PERIOD_IDS.map((p, i) => (
            <tr key={p}>
              <th scope="row" className="pr-1 text-left text-xs font-medium leading-tight">
                {TURNO[p][0]}
                <span className="block text-[0.6875rem] font-normal text-ink-muted">{TURNO[p][1]}</span>
              </th>
              {grade[i].map((n, d) => {
                const forca = n / max;
                return (
                  <td key={d} className="p-0">
                    <div
                      title={`${SEMANA_LONGA[d]}, ${TURNO[p][0].toLowerCase()}: ${n} relato${n === 1 ? '' : 's'}`}
                      className={`grid h-10 place-items-center rounded-md text-xs font-semibold tabular-nums ${pico && i === pico[0] && d === pico[1] ? 'ring-1 ring-accent' : ''}`}
                      style={{
                        background: n ? `rgba(255,90,61,${0.14 + 0.76 * forca})` : 'color-mix(in srgb, var(--color-white) 3.5%, transparent)',
                        color: forca > 0.85 ? '#0B0E12' : undefined, // texto escuro só no laranja quase cheio
                      }}
                    >
                      {n || <span className="sr-only">0</span>}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {pico && (
        <p className="mt-3 text-xs text-ink-muted">
          mais relatos · <span className="text-accent">{SEMANA_LONGA[pico[1]]} · {TURNO[PERIOD_IDS[pico[0]]][0].toLowerCase()}</span> · {max}
        </p>
      )}
    </>
  );
}

export default function Explorer() {
  const tema = useTema();
  const [cats, setCats] = useState<Set<CategoryId>>(() => new Set(CATEGORY_IDS));
  const [subtype, setSubtype] = useState('');
  // Meu bairro: recorta mapa, números e listas no navegador (a API continua por cidade)
  const [bairroPedido, setBairro] = useState('');
  const [days, setDays] = useState<number>(30);
  const [mode, setMode] = useState<Mode>('pontos');
  const [data, setData] = useState<ReportFC | null>(null);
  // O bairro que vale é o nome conhecido (lista do Crato ou dados carregados), com a grafia
  // certa: "?bairro=centro" vira "Centro", e texto inventado num link não vai parar no
  // cartão nem no relatório impresso.
  const bairro = useMemo(() => {
    if (!bairroPedido) return '';
    const alvo = normaliza(bairroPedido);
    const conhecidos = [...BAIRROS.map((b) => b.name), ...(data?.features ?? []).map((f) => f.properties.neighborhood ?? '')];
    return conhecidos.find((n) => n && normaliza(n) === alvo) ?? '';
  }, [bairroPedido, data]);
  const [loadedKey, setLoadedKey] = useState('');
  const [atualizado, setAtualizado] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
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
    const b = q.get('bairro');
    if (b) setBairro(b.slice(0, 80));
    marcarLido();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */


  // Tipo escolhido só vale se a categoria dele estiver ativa.
  const subtypeCat = subtype ? categoryOf(subtype) : undefined;
  const activeSubtype = subtypeCat && cats.has(subtypeCat) ? subtype : '';
  const key = `${days}|${[...cats].join(',')}|${activeSubtype}`;
  const loading = cats.size > 0 && key !== loadedKey;
  // filtro em caso sensível: o link diria "violência doméstica, Novo Crato: 1 caso", e quem filtra pode estar procurando saída
  // (a categoria em que todo tipo é sensível também: "discriminação" não é só um filtro qualquer)
  const filtroSensivel = activeSubtype ? ehSensivel(categoryOf(activeSubtype) ?? '', activeSubtype) : cats.size > 0 && [...cats].every((c) => ehSensivel(c, '') || CATEGORIES[c].subtypes.every((s) => ehSensivel(c, s.label)));


  useEffect(() => {
    if (cats.size === 0) return;
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - (days - 1));
    const ctrl = new AbortController();
    const params = new URLSearchParams({ from: iso(from), to: iso(to), category: [...cats].join(',') });
    if (activeSubtype) params.set('subtype', activeSubtype);
    // rede travada: sem limite, o mapa ficava carregando para sempre. O abort da limpeza (troca de filtro) não é falha
    let esgotou = false;
    const limite = setTimeout(() => { esgotou = true; ctrl.abort(); }, 45_000);
    fetch(`/api/reports?${params}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: ReportFC) => {
        clearTimeout(limite);
        // o local digitado é texto livre: "Sítio Belém" e "sitio belem" são um lugar só nas contas e no filtro
        const grafia = new Map<string, string>();
        for (const { properties: p } of d.features) {
          if (!p.neighborhood) continue;
          const k = semAcento(p.neighborhood.trim());
          if (!grafia.has(k)) grafia.set(k, p.neighborhood);
          p.neighborhood = grafia.get(k)!;
        }
        setData(d);
        setErr(null);
        setLoadedKey(key);
        setAtualizado(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      })
      // falhou: sem dados (os números mostram "—"), nunca os do filtro anterior com o rótulo do novo
      .catch((e: Error) => { if (e.name !== 'AbortError' || esgotou) { setData(null); setErr('Não foi possível carregar os relatos.'); setLoadedKey(key); } });
    return () => { clearTimeout(limite); ctrl.abort(); };
  }, [cats, days, activeSubtype, key, tentativa]);
  // a internet voltou: sem isto, o mapa seguia em "não foi possível" até mudar o filtro ou recarregar
  useEffect(() => {
    if (!err) return;
    const denovo = () => setTentativa((n) => n + 1);
    addEventListener('online', denovo);
    return () => removeEventListener('online', denovo);
  }, [err]);

  // A estatística só existe em janelas fixas de 30, 90 ou 365 dias (ver a rota):
  // neste filtro de 7 dias ela mostra os últimos 30.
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
  const catDoFiltro = activeSubtype ? subtypeCat : cats.size === 1 ? [...cats][0] : null;
  const ajudaDoFiltro = catDoFiltro && filtroSensivel ? situacaoDo(catDoFiltro, activeSubtype).id : null;
  // Bairros do recorte, em ordem alfabética e sem contagem: o site não faz ranking de bairros.
  const bairrosDoRecorte = useMemo(() => {
    // todos os bairros, com ou sem relato: faltar na lista soaria como "ali não acontece nada"
    const nomes = new Set([...BAIRROS.map((b) => b.name), ...(data?.features ?? []).map((f) => f.properties.neighborhood ?? '').filter((n) => n && n !== OUTRA_LOCALIDADE)]);
    if (bairro) nomes.add(bairro); // o escolhido continua na lista mesmo se ficar sem relatos
    return [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [data, bairro]);
  // só data e bairro: com cats no memo, marcar uma categoria refiltrava os dados velhos e o
  // mapa reenquadrava duas vezes (agora e quando chegam os novos)
  const filtrado = useMemo(() => {
    if (!data || !bairro) return data;
    return { ...data, features: data.features.filter((f) => semAcento(f.properties.neighborhood ?? '') === semAcento(bairro)) };
  }, [data, bairro]);
  const shown = cats.size === 0 ? EMPTY : filtrado;
  const total = shown?.features.length ?? 0;
  const [numerosRef, numerosVis] = useNaVista<HTMLElement>();
  const [foco, setFoco] = useState<Foco | null>(null);
  const [destino, setDestino] = useState<Destino | null>(null);
  const irPara = (l: Lugar) => {
    setMode('pontos');
    setDestino((ant) => ({ ...l, vez: (ant?.vez ?? 0) + 1 }));
  };
  // Relatório impresso: quando e de onde (o link reabre o mesmo recorte no site)
  const [impressao, setImpressao] = useState({ quando: '', link: '' });
  useEffect(() => {
    const carimbar = () => flushSync(() => setImpressao({ quando: new Date().toLocaleString('pt-BR'), link: window.location.href }));
    // depois de imprimir, a tela volta a ter a contagem animada
    const voltar = () => setImpressao((i) => ({ ...i, quando: '' }));
    window.addEventListener('beforeprint', carimbar);
    window.addEventListener('afterprint', voltar);
    return () => {
      window.removeEventListener('beforeprint', carimbar);
      window.removeEventListener('afterprint', voltar);
    };
  }, []);
  // Últimos relatos com data exata (os sensíveis só têm o mês e ficam fora da lista).
  const ultimos = useMemo(() => (shown?.features ?? []).filter((f) => f.properties.period).slice(0, 6), [shown]);
  function baixarCsv() {
    if (!shown?.features.length) return;
    const partes = ['alerta-cariri', normaliza(bairro || CITY.label).replace(/[^a-z0-9]+/g, '-'), `${days}-dias`, iso(new Date())];
    baixar(`${partes.join('_')}.csv`, paraCsv(shown.features), 'text/csv;charset=utf-8');
  }
  function verNoMapa(f: ReportFC['features'][number]) {
    const [lng, lat] = f.geometry.coordinates;
    setMode('pontos');
    // "vez" muda a cada toque: tocar no mesmo relato de novo volta a voar até ele
    setFoco((ant) => ({ id: f.properties.id ?? '', lng, lat, vez: (ant?.vez ?? 0) + 1 }));
    // até o mapa (agora há uma explicação acima dele); o scroll-padding do html desconta o
    // cabeçalho fixo, para a barra de filtros não ficar escondida embaixo dele
    document.getElementById('mapa')?.scrollIntoView({ behavior: comportamento(), block: 'start' });
  }
  // até 30 dias, caso sensível entra pelo mês inteiro (é a única data dele): as barras diziam "Extorsão 9" numa semana com 1 relato.
  // As contas ficam com o que tem dia, e o caso sensível, na linha dele. Só caso sensível no filtro: é o que há para mostrar
  const contaveis = useMemo(() => {
    const fs = shown?.features ?? [];
    return days <= 30 && fs.some((f) => f.properties.period) ? fs.filter((f) => f.properties.period) : fs;
  }, [shown, days]);
  const perCat = useMemo(() => {
    const m = new Map<CategoryId, number>();
    for (const f of contaveis) {
      const c = f.properties.category as CategoryId;
      m.set(c, (m.get(c) ?? 0) + 1);
    }
    return m;
  }, [contaveis]);
  const perSub = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of contaveis) {
      const s = f.properties.subtype ?? '';
      m.set(s, (m.get(s) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [contaveis]);
  // na barra, "Violência sexual 0" ao lado de "mais 3 casos sensíveis" dizia que não houve nenhum
  const sensPorCat = useMemo(() => { const m = new Map<CategoryId, number>(); for (const f of shown?.features ?? []) if (!f.properties.period) m.set(f.properties.category as CategoryId, (m.get(f.properties.category as CategoryId) ?? 0) + 1); return m; }, [shown]);
  const ranked = useMemo(() => [...perCat.entries()].sort((a, b) => b[1] - a[1]), [perCat]);
  const bairros = useMemo(() => new Set(contaveis.map((f) => f.properties.neighborhood).filter((n) => n !== OUTRA_LOCALIDADE)).size, [contaveis]);
  const porPeriodo = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of shown?.features ?? []) if (f.properties.period) m.set(f.properties.period, (m.get(f.properties.period) ?? 0) + 1);
    return PERIOD_IDS.map((id) => ({ key: id, label: PERIODS[id], color: '#FF5A3D', n: m.get(id) ?? 0 }));
  }, [shown]);
  const maxPeriodo = Math.max(1, ...porPeriodo.map((p) => p.n));
  const maxCat = Math.max(1, ...perCat.values());
  const maxSub = Math.max(1, ...perSub.map(([, n]) => n));
  const sensiveis = shown?.features.filter((f) => !f.properties.period).length ?? 0;
  const comDia = total - sensiveis;
  // só caso sensível neste filtro: o bairro no endereço (e no "ver no site" da impressão) apontaria alguém
  const soSensiveis = total > 0 && comDia === 0;
  // Guarda o recorte na URL sem recarregar a página nem empilhar histórico a cada clique.
  const guardarUrl = useRef(() => {});
  useEffect(() => {
    guardarUrl.current = () => {
    if (!urlLida.current) return;
    const q = new URLSearchParams();
    if (days !== 30) q.set('dias', String(days));
    if (cats.size !== CATEGORY_IDS.length && !filtroSensivel) q.set('categorias', [...cats].join(','));
    if (activeSubtype && !filtroSensivel) q.set('tipo', activeSubtype);
    if (mode === 'calor') q.set('mapa', 'calor');
    if (bairro && !filtroSensivel && !soSensiveis) q.set('bairro', bairro);
    const busca = q.toString();
    const alvo = busca ? `?${busca}` : window.location.pathname;
    if (alvo !== window.location.search && !(busca === '' && window.location.search === '')) {
      window.history.replaceState(null, '', alvo + window.location.hash);
    }
    };
    guardarUrl.current();
  }, [days, cats, activeSubtype, mode, bairro, filtroSensivel, soSensiveis]);
  // caso sensível não vira ponto de calor nem conta para o "mais comum": 1 relato e 4 sensíveis deixavam o calor ligado com um ponto só
  const canHeat = comDia >= MIN_AGGREGATE;
  // Com poucos relatos, contas e gráficos não dizem nada, e "nenhum relato" soaria como "o bairro é seguro"
  const poucos = !!shown && !loading && !err && total < MIN_AGGREGATE;
  const effectiveMode: Mode = canHeat ? mode : 'pontos';
  // o mais recente com data exata: caso sensível tem só o mês (dia 1º) e ficaria parecendo a data real
  const latest = shown?.features.find((f) => f.properties.period)?.properties.occurred_on;
  const allOn = cats.size === CATEGORY_IDS.length;
  // "O tipo mais relatado" da semana só entre os relatos com dia certo: caso sensível só tem o mês, e neste filtro
  // de 7 dias o mês inteiro dele ganhava da semana. Filtrando só por caso sensível, é o que há para mostrar.
  const tiposComDia = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of shown?.features ?? []) if (f.properties.period && f.properties.subtype) m.set(f.properties.subtype, (m.get(f.properties.subtype) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [shown]);
  const comum = tiposComDia[0] ?? perSub[0];
  const semEmpate = !!comum && comum[1] > ((tiposComDia[0] ? tiposComDia[1] : perSub[1])?.[1] ?? 0);
  // O recorte em uma frase: é a alternativa em texto aos gráficos e o que vai no "compartilhar".
  // "Mais comum" só quando é verdade: empate não tem mais comum.
  const turnos = [...porPeriodo].sort((a, b) => b.n - a.n);
  const frase = shown && total && !loading
    ? `${bairro || CITY.label}, últimos ${days} dias${activeSubtype ? `, ${activeSubtype.toLowerCase()}` : ''}: ` +
      [comDia && `${comDia} ${comDia === 1 ? 'relato' : 'relatos'}`, sensiveis && `${sensiveis} ${sensiveis === 1 ? 'caso sensível, que só tem' : 'casos sensíveis, que só têm'} o mês`].filter(Boolean).join(' e ') +
      (comDia >= MIN_AGGREGATE && !activeSubtype && comum && comum[1] > 1 && semEmpate ? `; mais comum, ${comum[0].toLowerCase()}` : '') +
      (comDia >= MIN_AGGREGATE && turnos[0].n > 1 && turnos[0].n > turnos[1].n ? `; período mais citado, ${TURNO[turnos[0].key as PeriodId][0].toLowerCase()}` : '') + '.'
    : '';
  // sem dados: enquanto chegam (ou se a carga falhou), "Nenhum relato" seria mentira
  const semDados = (altura: string) => (err ? <p className="mt-6 text-sm text-ink-muted">{err}</p> : <div className={`shimmer mt-6 ${altura} rounded-lg`} />);
  const contado = (n: number) => n;
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  // o que está restringindo o mapa agora, para o selo no botão do celular
  const restricoes = (allOn ? 0 : 1) + (activeSubtype ? 1 : 0) + (bairro ? 1 : 0);
  // caixa que cobre os relatos do bairro escolhido (o mapa se enquadra nela)
  const caixa = useMemo<Caixa | null>(() => {
    if (!bairro || !shown?.features.length) return null;
    const lngs = shown.features.map((f) => f.geometry.coordinates[0]);
    const lats = shown.features.map((f) => f.geometry.coordinates[1]);
    return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
  }, [bairro, shown]);

  // Folha de filtros do celular: o foco entra nela ao abrir, fica preso enquanto
  // aberta (Tab circula), Esc fecha, e ao fechar volta para o botão "Filtros".
  const gatilhoFiltros = useRef<HTMLButtonElement>(null);
  const folhaFiltros = useRef<HTMLDivElement>(null);
  // o filtro escolhido com a folha aberta fica no passo dela: de volta ao passo de baixo, o endereço precisa dizer o mesmo
  useVoltarFecha(filtrosAbertos, () => setFiltrosAbertos(false), () => guardarUrl.current());
  const puxar = usePuxarParaFechar(() => setFiltrosAbertos(false));
  useEffect(() => {
    if (!filtrosAbertos) return;
    const gatilho = gatilhoFiltros.current;
    const focaveis = () => [...(folhaFiltros.current?.querySelectorAll<HTMLElement>('button, select') ?? [])];
    focaveis()[0]?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return setFiltrosAbertos(false);
      if (e.key !== 'Tab') return;
      const lista = focaveis();
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo?.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro?.focus(); }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      gatilho?.focus();
    };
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
  const bairroSelect = (
    <select aria-label="Bairro" value={bairro} onChange={(e) => setBairro(e.target.value)} className="pill-select w-full min-w-0 md:w-auto md:max-w-[220px]">
      <option value="">Todos os bairros</option>
      {bairrosDoRecorte.map((b) => <option key={b} value={b}>{b}</option>)}
    </select>
  );
  const modeToggle = (
    <div role="group" aria-label="Visualização" data-tour="modo" className="relative col-span-2 grid grid-cols-2 rounded-full bg-white/7 p-1 text-xs font-semibold md:col-span-1">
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
      <TourMapa />
      {/* Barra de filtros fixa + mapa ocupando o resto da tela */}
      <section id="mapa" aria-label="Mapa de relatos" className="flex h-[calc(100dvh-var(--chrome))] min-h-[32.5rem] flex-col baixo:min-h-[240px]">
        {/* Desktop: a barra de sempre. No celular ela daria três fileiras de controles
            em cima do mapa (153px de 812), e só 2 das 8 categorias apareciam sem rolar. */}
        <div data-tour="filtros" className="hidden border-b border-white/5 bg-night px-5 py-3 amplo:block">
          <div className="grid grid-cols-2 items-center gap-2 md:flex md:flex-wrap">
            {periodSelect}
            {subtypeSelect}
            {bairroSelect}
            <div className="col-span-2 md:col-span-1 md:ml-auto">{modeToggle}</div>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <span className="hidden shrink-0 text-xs font-semibold text-ink-muted md:inline">Categorias</span>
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
                    {on && !activeSubtype && <span className="tabular-nums text-ink-muted">{n || (sensPorCat.get(id) ? `${sensPorCat.get(id)} no mês` : 0)}</span>}
                  </button>
                );
              })}
              <button type="button" onClick={() => setCats(allOn ? new Set() : new Set(CATEGORY_IDS))} className="shrink-0 px-2 py-2 text-xs font-medium text-amber underline underline-offset-4">
                {allOn ? 'limpar' : 'todas'}
              </button>
            </div>
          </div>
        </div>

        {/* Celular: uma linha só. O resto mora na folha que abre de baixo. */}
        <div className="flex items-center gap-2 border-b border-white/5 bg-night px-4 py-2.5 amplo:hidden">
          <button
            ref={gatilhoFiltros}
            data-tour="filtros"
            type="button"
            onClick={() => setFiltrosAbertos(true)}
            aria-haspopup="dialog"
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full bg-white/7 px-4 py-2 text-xs font-semibold"
          >
            <span className="truncate">Filtros · {days} dias</span>
            {restricoes > 0 && (
              <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-[0.625rem] font-bold text-on-accent">{restricoes}</span>
            )}
            <svg viewBox="0 0 24 24" className="size-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <div className="w-[9.125rem] shrink-0">{modeToggle}</div>
        </div>

        <div data-tour="mapa" className="relative min-h-0 flex-1 overflow-hidden bg-surface">
          <div className="absolute inset-0">
            <SemMapa key={tema} texto="Não deu para abrir o mapa agora. Os números logo abaixo mostram os mesmos relatos.">
              <MapView data={shown} mode={effectiveMode} foco={foco} caixa={caixa} destino={destino} />
            </SemMapa>
          </div>
          {loading && <div className="progress absolute inset-x-0 top-0 z-10 h-0.5" aria-hidden="true" />}
          {/* sem relato não é sem crime: o mapa vazio não pode parecer boa notícia */}
          {shown && !total && !loading && !err && cats.size > 0 && (
            <p className="glass pointer-events-none absolute inset-x-3 bottom-14 z-10 mx-auto max-w-md rounded-2xl px-4 py-3 text-center text-sm max-sm:bottom-[5.25rem] max-sm:right-[4.75rem] max-sm:mx-0 max-sm:text-xs">Ainda sem relatos neste filtro. Isso não quer dizer que nada aconteceu: o mapa só mostra o que alguém contou aqui.</p>
          )}
          {/* marcar um filtro mudava o total em silêncio: quem usa leitor de tela só ouvia "pressionado" */}
          <p role="status" className="sr-only">{loading ? 'Carregando relatos' : err ?? `${total} ${total === 1 ? 'relato' : 'relatos'}${bairro ? ` em ${bairro}` : ''}, últimos ${days} dias`}</p>
          {/* Como usar, compartilhar e buscar, com o nome escrito: ícone sozinho não diz nada a quem chega pela primeira vez.
              A busca é campo no alto do mapa no computador e botão que abre no celular. */}
          <div className="absolute left-1/2 top-5 z-20 hidden -translate-x-1/2 amplo:block">
            <BuscaMapa aoIr={irPara} />
          </div>
          <div className="botoes-mapa pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col items-end gap-2 amplo:inset-x-auto amplo:right-5 amplo:top-5 baixo:flex-row-reverse [&>*]:pointer-events-auto">
            <ReabrirBoasVindas />
            {/* só caso sensível neste filtro (um bairro e um tipo): o link apontaria alguém, mesmo sem filtrar o tipo */}
            {!filtroSensivel && !(total > 0 && comDia === 0) && (
              <Compartilhar resumo={frase || `Relatos no ${CITY.label} · últimos ${days} dias${activeSubtype ? ` · ${activeSubtype}` : ''}`} />
            )}
            <div className="contents amplo:hidden"><BuscaMapa compacta aoIr={irPara} /></div>
          </div>

          {/* Legenda do calor: a cor é volume de relatos, nunca gravidade (o mesmo aviso de "Como ler"). */}
          {effectiveMode === 'calor' && (
            <div className="glass rise pointer-events-none absolute bottom-16 left-3 z-[1] w-[200px] rounded-2xl px-3.5 py-3 max-sm:bottom-[5.25rem] amplo:left-5 baixo:bottom-12 baixo:py-2">
              <p className="text-xs font-semibold text-ink-muted">Volume de relatos</p>
              <div aria-hidden="true" className="mt-2 h-1.5 rounded-full bg-[linear-gradient(90deg,rgba(228,175,97,.3),rgba(228,175,97,.7),rgba(255,90,61,.9),#FFD9CF)]" />
              <div className="mt-1 flex justify-between text-[0.625rem] text-ink-muted"><span>menos</span><span>mais</span></div>
              {/* celular deitado: o mapa tem ~190 px de altura e a legenda inteira encostava no contador */}
              <p className="mt-2 text-[0.65625rem] leading-snug text-ink-muted baixo:hidden">Mostra onde há mais relatos, não onde é mais perigoso.</p>
            </div>
          )}

          {/* Contagem: cartão no desktop, pílula no celular */}
          <div data-tour="contagem" className="glass pointer-events-none absolute left-5 top-5 hidden rounded-2xl px-4 py-3 amplo:block">
            <p className="text-xs text-ink-muted">
              {bairro || CITY.label}, últimos {days} dias{atualizado && ` (atualizado às ${atualizado})`}
            </p>
            <p className={`mt-1 text-3xl font-bold leading-none tabular-nums transition-opacity ${loading ? 'opacity-50' : ''}`}>
              {shown ? <Contagem valor={comDia || sensiveis} /> : '—'}{data?.truncado && '+'} <span className="text-sm font-medium text-ink-muted">{!comDia && sensiveis ? (sensiveis === 1 ? 'caso sensível' : 'casos sensíveis') : shown && comDia === 1 ? 'relato' : 'relatos'}</span>
            </p>
            <p className="mt-1.5 text-[0.6875rem] text-ink-muted">{activeSubtype ? activeSubtype : 'relatos enviados pela comunidade'}</p>
            {/* caso sensível só tem o mês: somado aos "últimos 7 dias", 2 furtos e 6 ameaças de outubro viravam 8 */}
            {comDia > 0 && sensiveis > 0 && <p className="mt-0.5 text-[0.6875rem] text-ink-muted">mais {sensiveis} {sensiveis === 1 ? 'caso sensível, só com o mês' : 'casos sensíveis, só com o mês'}</p>}
          </div>
          <p data-tour="contagem" className="glass pointer-events-none absolute left-3 top-3 max-w-[calc(100%-9.5rem)] truncate rounded-full px-3 py-1 text-xs font-semibold tabular-nums amplo:hidden baixo:max-w-[calc(100%-22rem)]">
            {shown ? <Contagem valor={comDia || sensiveis} /> : '—'}{data?.truncado && '+'} <span className="font-medium text-ink-muted">{!comDia && sensiveis ? (sensiveis === 1 ? 'caso sensível' : 'casos sensíveis') : shown && comDia === 1 ? 'relato' : 'relatos'} · {bairro ? `${bairro} · ` : ''}{days} dias{comDia > 0 && sensiveis > 0 ? ` · +${sensiveis} no mês` : ''}</span>
          </p>

          {/* tela estreita: sobe acima da linha de créditos do mapa, que ocupa a largura toda */}
          <a href="#numeros" data-tour="numeros" className="glass absolute bottom-4 left-1/2 max-sm:bottom-10 baixo:left-[calc(50%+4.5rem)] flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors hover:bg-white/10 md:bottom-5">
            Ver números
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </a>

          {err && <p role="alert" className="glass absolute left-1/2 top-1/2 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl px-4 py-2 text-center text-sm">{err} <button type="button" onClick={() => setTentativa((n) => n + 1)} className="font-semibold underline underline-offset-4 pointer-coarse:py-1.5">Tentar de novo</button></p>}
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
              ref={folhaFiltros}
              role="dialog"
              aria-modal="true"
              aria-label="Filtros do mapa"
              className="rise absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl transition-transform duration-200 motion-reduce:transition-none border-t border-white/10 bg-surface px-5 pb-8 pt-3"
            >
              {/* a alça puxa de verdade: a folha desce com o dedo e fecha */}
              <div aria-hidden="true" {...puxar} className="-mx-5 -mt-3 touch-none px-5 pb-1 pt-3 pointer-coarse:pb-3"><div className="mx-auto h-1 w-10 rounded-full bg-white/20" /></div>
              <div className="mt-5 flex items-center justify-between pointer-coarse:mt-2">
                <h2 className="text-lg font-semibold tracking-[-0.01em]">Filtros</h2>
                <button type="button" onClick={() => setCats(allOn ? new Set() : new Set(CATEGORY_IDS))} className="-my-2 py-3 text-xs font-medium text-amber">
                  {allOn ? 'limpar categorias' : 'marcar todas'}
                </button>
              </div>

              <p className="mt-6 text-[0.8125rem] font-semibold text-ink-muted">Período</p>
              <div className="mt-2">{periodSelect}</div>

              <p className="mt-5 text-[0.8125rem] font-semibold text-ink-muted">Tipo</p>
              <div className="mt-2">{subtypeSelect}</div>

              <p className="mt-5 text-[0.8125rem] font-semibold text-ink-muted">Meu bairro</p>
              <div className="mt-2">{bairroSelect}</div>

              <p className="mt-5 text-[0.8125rem] font-semibold text-ink-muted">Categorias</p>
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
                      {on && !activeSubtype && <span className="shrink-0 tabular-nums text-ink-muted">{n || (sensPorCat.get(id) ? `${sensPorCat.get(id)} no mês` : 0)}</span>}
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
      <section id="numeros" ref={numerosRef} className="grade mx-auto max-w-6xl px-5 py-24">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-[-0.02em] md:text-5xl">O que a comunidade relatou{bairro ? ` no bairro ${bairro}` : ''}.</h2>
          <p className="mt-4 text-ink-muted md:text-lg">Somente relatos publicados, com o filtro escolhido no mapa.</p>
          {frase && <p className="mt-3 text-sm font-semibold">{frase}</p>}
          {data?.truncado && <p className="mt-3 text-sm">Neste período há mais relatos do que a página carrega: mapa, contas e planilha usam só os mais recentes. Para o total, escolha um período menor ou veja o <Link href="/boletim" className="font-semibold underline underline-offset-4">boletim de cada mês</Link>.</p>}
          {/* quem filtra por violência doméstica pode estar procurando saída, não número */}
          {filtroSensivel && <SaidaRapida />}
          {ajudaDoFiltro && <p className="mt-3 text-sm print:hidden">Você ou alguém perto passa por isso? <Link href={`/ajuda#${ajudaDoFiltro}`} className="font-semibold underline underline-offset-4">Onde buscar ajuda</Link></p>}
          <div className="mt-6 flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={() => window.print()} className="btn-secondary text-xs">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z" />
              </svg>
              Relatório para imprimir ou salvar em PDF
            </button>
            <button type="button" onClick={baixarCsv} disabled={!total} className="btn-secondary text-xs disabled:opacity-40">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
              Baixar contagens (CSV)
            </button>
          </div>
          <p className="mt-3 text-xs text-ink-muted print:hidden">
            <Link href="/boletim" className="text-amber underline underline-offset-4">Boletim mensal</Link> ·{' '}
            <Link href="/dados" className="text-amber underline underline-offset-4">Dados abertos</Link>
          </p>
        </div>

        {/* Só no papel: o que é o recorte, quando foi gerado e como reabrir no site. */}
        <div className="hidden print:block">
          <p className="mt-8 text-sm font-bold uppercase tracking-[0.2em]">Alerta Cariri · Relatório do filtro</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="font-semibold">Local</dt><dd>{bairro ? `${bairro}, ${CITY.label}` : CITY.label}</dd>
            <dt className="font-semibold">Período</dt><dd>últimos {days} dias, pela data do fato</dd>
            <dt className="font-semibold">Categorias</dt><dd>{allOn ? 'todas' : [...cats].map((id) => CATEGORIES[id].label).join(', ') || 'nenhuma'}</dd>
            <dt className="font-semibold">Tipo</dt><dd>{activeSubtype || 'todos'}</dd>
            <dt className="font-semibold">Gerado em</dt><dd>{impressao.quando}</dd>
            <dt className="font-semibold">Ver no site</dt><dd className="break-all">{impressao.link}</dd>
          </dl>
          <p className="mt-3 text-xs">
            Relatos comunitários, não ocorrências policiais confirmadas. Localização generalizada; casos sensíveis só por
            mês e zona. Mais relatos em um lugar pode significar mais participação, não mais crime.
          </p>
        </div>
        {poucos && (
          <div className="card mt-10 p-7">
            <p className="text-lg font-semibold">{cats.size === 0 ? 'Nenhuma categoria marcada.' : total ? 'Ainda são poucos relatos neste filtro: os números aparecem a partir de 5.' : 'Ainda sem relatos neste filtro.'}</p>
            {cats.size > 0 && <p className="mt-2 text-sm leading-relaxed text-ink-muted">Isso não quer dizer que nada aconteceu: o mapa só mostra o que alguém contou aqui. Sem relato não é sem crime.</p>}
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <CanalCartao id="pm" compacto />
              <CanalCartao id="denuncia" compacto />
              <CanalCartao id="boOnline" compacto />
            </div>
            <Link href="/ajuda" className="mt-4 inline-block py-1 text-sm font-semibold underline underline-offset-4">Rede de apoio e onde buscar ajuda</Link>
          </div>
        )}
        {!poucos && <>
        {/* "onde faço o BO?" não some quando há relatos */}
        <p className="mt-6 text-sm leading-relaxed text-ink-muted print:hidden">Aconteceu com você? Emergência, <a href="tel:190" className="font-semibold text-ink underline underline-offset-4">190</a>. Denúncia anônima, <a href="tel:181" className="font-semibold text-ink underline underline-offset-4">181</a>. <Link href="/ajuda#bo" className="font-semibold text-ink underline underline-offset-4">Como fazer o boletim de ocorrência</Link>.</p>
        <dl className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
          {/* contam a partir de zero quando a seção aparece na tela */}
          {/* na impressão o número vai cru: a contagem animada começaria do zero e o papel sairia com 0 */}
          <Stat label="Relatos no período" value={shown ? contado(days <= 30 && comDia ? comDia : total) : '—'} note={loading ? 'carregando…' : `últimos ${days} dias${sensiveis ? (days <= 30 && comDia ? `, mais ${sensiveis} ${sensiveis === 1 ? 'caso sensível, só com o mês' : 'casos sensíveis, só com o mês'}` : `, com ${sensiveis} ${sensiveis === 1 ? 'caso sensível contado' : 'casos sensíveis contados'} pelo mês inteiro`) : ''}`} />
          {bairro ? (
            <Stat compact label="Recorte" value={bairro} note="bairro escolhido" />
          ) : (
            <Stat label="Bairros com relato" value={shown ? contado(bairros) : '—'} />
          )}
          <Stat compact label="Tipo mais relatado" value={semEmpate && (comDia >= MIN_AGGREGATE || !tiposComDia[0]) ? comum[0] : '—'} note={!comum ? undefined : tiposComDia[0] && comDia < MIN_AGGREGATE ? 'poucos relatos com dia certo' : !semEmpate ? 'empate entre tipos' : `${comum[1]} ${comum[1] === 1 ? 'relato' : 'relatos'}${tiposComDia[0] && sensiveis ? ' com dia certo' : ''}`} />
          <Stat label="Relato mais recente" value={latest ? fmt(latest) : '—'} note="data do fato" />
        </dl>

        {/* Linha do tempo e período do dia: quando as coisas acontecem. */}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="card card-hover p-7 md:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold">Linha do tempo</h3>
              <span className="rotulo">{days > 90 ? 'por semana' : 'por dia'} · data do fato</span>
            </div>
            {/* só no navegador, com os dados: a data de hoje não pode ficar congelada na pré-renderização */}
            {shown ? (
              <LinhaDoTempo key={`${loadedKey}|${numerosVis}`} features={shown.features} days={days} vis={numerosVis} />
            ) : semDados('h-36')}
          </div>
          <div className="card card-hover p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold">Hora do dia</h3>
              <span className="rotulo">período</span>
            </div>
            {shown ? <Bars key={`p|${loadedKey}`} vis={numerosVis} max={maxPeriodo} rows={porPeriodo.some((p) => p.n) ? porPeriodo : []} vazio={sensiveis > 0 ? 'Os casos deste filtro são sensíveis: não mostram a hora.' : undefined} /> : semDados('h-36')}
          </div>
        </div>

        {/* Dia da semana × período: o "quando" que a linha do tempo, sozinha, esconde. */}
        <div className="card card-hover mt-4 p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">Quando acontece</h3>
            <span className="rotulo">dia da semana × período</span>
          </div>
          {shown ? (
            <QuandoAcontece features={shown.features} />
          ) : semDados('h-48')}
        </div>

        </>}

        {/* Subnotificação: o número que nenhuma fonte oficial pode ter, porque o
            que não foi registrado na polícia não está no banco da polícia. */}
        {sub?.percentual != null && (
          <div className="card mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 p-7">
            <div>
              <p className="text-sm font-semibold">Quem não fez boletim</p>
              <p className="mt-2 text-4xl font-bold leading-none tabular-nums text-accent">{sub.percentual}%</p>
            </div>
            <p className="min-w-[260px] flex-1 text-sm leading-relaxed text-ink-muted">
              das vítimas que relataram nos últimos {estat?.janela_dias ?? days} dias{(bairro || !allOn || activeSubtype) && `, em todos os tipos, no ${CITY.label} todo,`} <span className="text-ink">não fizeram boletim de ocorrência</span>.
              Testemunha não entra na conta: quem só viu não precisa registrar. É o tipo de crime que não aparece em nenhuma
              estatística oficial, porque o que não foi registrado não está no banco da polícia.
              <span className="mt-1 block text-xs">
                Base: pelo menos {sub.base} vítimas que souberam responder, com relato enviado até ontem. Quem respondeu &quot;não sei&quot; fica de
                fora da conta. O número é arredondado e só aparece com pelo menos 30 respostas, para nenhum relato poder ser
                identificado por ele.
              </span>
            </p>
          </div>
        )}
        {/* Últimos relatos: cada um leva ao ponto no mapa, com a ficha aberta. */}
        {ultimos.length > 0 && (
          <div className="card mt-4 p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-lg font-semibold">Últimos relatos</h3>
              <span className="rotulo">toque para ver no mapa</span>
            </div>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ultimos.map((f, i) => {
                const c = CATEGORIES[f.properties.category as CategoryId]?.color ?? '#C9D1D9';
                return (
                  <li key={f.properties.id ?? i}>
                    <button
                      type="button"
                      onClick={() => verNoMapa(f)}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-white/8 bg-white/[.03] px-4 py-3 text-left transition-colors hover:border-white/15 hover:bg-white/[.06]"
                    >
                      <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: c }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{f.properties.subtype}</span>
                        <span className="block truncate text-xs text-ink-muted">
                          {f.properties.neighborhood}, {haQuanto(f.properties.occurred_on ?? '')}
                        </span>
                      </span>
                      <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14m-5-5 5 5-5 5" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Todos os relatos do recorte, em lista: os pontos do mapa só abrem com o mouse ou o dedo; quem usa
            teclado ou leitor de tela chega a qualquer relato por aqui. Caso sensível aparece só com o mês. */}
        {(shown?.features.length ?? 0) > 0 && (
          <details {...(poucos ? { open: true } : {})} className="card mt-4 p-7">
            <summary className="cursor-pointer text-sm font-semibold">Ver todos os relatos deste filtro em lista ({shown!.features.length > 300 ? 'os 300 mais recentes' : shown!.features.length})</summary>
            <ul className="mt-4 divide-y divide-white/8">
              {[...shown!.features].sort((a, b) => (b.properties.occurred_on ?? '').localeCompare(a.properties.occurred_on ?? '')).slice(0, 300).map((f, i) => (
                <li key={f.properties.id ?? i}>
                  <button type="button" onClick={() => verNoMapa(f)} className="flex w-full items-baseline justify-between gap-3 py-2 text-left text-sm hover:text-accent">
                    <span className="min-w-0 truncate">{f.properties.subtype} <span className="text-ink-muted">· {f.properties.neighborhood}</span></span>
                    <span className="shrink-0 text-xs text-ink-muted">{f.properties.period ? haQuanto(f.properties.occurred_on ?? '') : `em ${new Date((f.properties.occurred_on ?? '') + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {!poucos && <>
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Tipos mais relatados</h3>
            {shown ? <Bars key={`t|${loadedKey}`} vis={numerosVis} max={maxSub} rows={perSub.slice(0, 8).map(([s, n]) => { const c = categoryOf(s); return { key: s, label: s, color: c ? CATEGORIES[c].color : '#C9D1D9', n }; })} /> : semDados('h-36')}
          </div>
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Por categoria</h3>
            {shown ? <Bars key={`c|${loadedKey}`} vis={numerosVis} max={maxCat} rows={ranked.map(([id, n]) => ({ key: id, label: CATEGORIES[id].label, color: CATEGORIES[id].color, n }))} /> : semDados('h-36')}
          </div>
          </>}
          <div className="card card-hover p-7">
            <h3 className="text-lg font-semibold">Como ler este mapa</h3>
            <ul className="mt-6 space-y-3 text-sm leading-relaxed text-ink-muted">
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Cada ponto é um relato da comunidade, não uma ocorrência policial confirmada.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Agrupamentos mostram quantos relatos há na área; o calor mostra volume, nunca gravidade.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />A localização é generalizada (~100 m). Casos sensíveis aparecem por zona (~1 km; poucos no bairro, só nos números e na lista), sem o texto e só com o mês, então entram em qualquer recorte que toque aquele mês.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Mais relatos em um bairro pode significar mais participação, não mais crime. E sem relato não quer dizer sem crime.</li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
