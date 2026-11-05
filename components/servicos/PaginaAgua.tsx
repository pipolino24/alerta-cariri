'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { FALTA_DAGUA as FALTA, ORGAOS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { aHora, porVolta } from '@/lib/padroes';
import { Carregando, CabecalhoArea, Compartilhar, EscadaReclamacao, LinkCobrar, ListaRelatos, OpcoesBairro, PerguntasRapidas, PertoDeVoce, PaginaArea, PontosQueVoltam, Prazo72Horas, Secao, TarifaSocial, TempoDeResposta, Vazio, VotoSituacao, tinta } from './pecas';
import { aberto, diasDesde, entraNaFolha, haQuanto, hojeIso, segueAcontecendo, soUmaCasa, useChegadaDoBairro, useMeuBairro, useRelatos, type Relato } from './useRelatos';
import { acharBairro, bairroOuDistrito } from '@/lib/bairros';
import { horaNoCrato } from '@/lib/cities';

const ALCANCE: (string | undefined)[] = ['A rua', 'O bairro todo'];
type Bairro = { nome: string; ultimo: Relato; mostrado: Relato; alvo?: Relato; faltando: Relato[]; n: number; pior: string; alcance: string; status: 'seca' | 'fraca' | 'voltou' };

const STATUS = {
  seca: { rotulo: 'Sem água', nivel: 8, cor: '#38BDF8' },
  fraca: { rotulo: 'Água fraca', nivel: 38, cor: '#7DD3FC' },
  voltou: { rotulo: 'Voltou', nivel: 70, cor: '#7BD389' },
};

// Situação de um bairro na última semana, a partir dos relatos de falta.
export function situacao(nome: string, rs: Relato[]): Bairro {
  const ultimo = rs.reduce((a, b) => (b.occurred_on > a.occurred_on || (b.occurred_on === a.occurred_on && (b.detalhes.hora ?? '') > (a.detalhes.hora ?? '')) ? b : a));
  // a mesma regra de "aberto" do resto do site (resolvido, "já se resolveu", votos)
  const voltou = rs.every((r) => !aberto(r));
  // rodízio sem aviso também é ficar sem água
  const seca = rs.some((r) => (r.subtype === 'Falta d’água' || r.subtype === 'Rodízio sem aviso') && aberto(r));
  // o voto vai para o relato ABERTO mais recente (o mais recente pode já estar resolvido)
  const alvo = rs.filter(aberto).reduce<Relato | undefined>((a, b) => (!a || b.occurred_on > a.occurred_on || (b.occurred_on === a.occurred_on && (b.detalhes.hora ?? '') > (a.detalhes.hora ?? '')) ? b : a), undefined);
  // o tipo que foi relatado: "rodízio sem aviso" não vira "falta d'água" na caixa
  const faltando = rs.filter((r) => (r.subtype === 'Falta d’água' || r.subtype === 'Rodízio sem aviso') && aberto(r));
  // o tipo e a data do mesmo relato: "falta d’água, hoje" juntava a falta de 3 dias atrás com a água fraca de hoje
  const mostrado = faltando.find((r) => r === alvo) ?? faltando[0] ?? alvo ?? ultimo;
  // o alcance do relato mostrado: "falta d'água, o bairro todo" juntava a falta da rua com o bairro todo de outro relato
  const alcance = ALCANCE.includes(mostrado.detalhes.alcance) ? mostrado.detalhes.alcance : '';
  // o voto vai para o que a caixa mostra: "faltou há 3 dias" mandava o "voltou" para a água fraca de hoje
  return { nome, ultimo, mostrado, alvo: aberto(mostrado) ? mostrado : alvo, faltando, n: rs.length, pior: mostrado.subtype, alcance, status: voltou ? 'voltou' : seca ? 'seca' : 'fraca' };
}

// "sem água" é de hoje: o rodízio de ontem, sem ninguém dizer que continua, é "faltou água". Vale a falta, não o último relato:
// água fraca hoje e falta há 5 dias não é "sem água"; falta às 23h40 de ontem, com "sim, continua", às 6h ainda é
export const semAguaAgora = (b: Bairro) => b.status === 'seca' && b.faltando.some((r) => r.occurred_on === hojeIso() || segueAcontecendo(r));

// Quadro "tem água?": cada bairro com falta relatada na última semana, do relato mais
// recente para o mais antigo (ordem de tempo, nunca ranking de bairro).
function quadro(relatos: Relato[]): Bairro[] {
  const m = new Map<string, Relato[]>();
  // o que tem voto de "continua" segue no quadro: a folha dizia "em aberto há 20 dias" e a caixa, "ninguém relatou"
  // só bairro ou distrito: num sítio, "Sem água" com o nome e a hora aponta a família, como no calendário
  for (const r of relatos) if (FALTA.has(r.subtype) && (diasDesde(r.occurred_on) < 7 || aberto(r)) && !soUmaCasa(r) && bairroOuDistrito(r.neighborhood)) { const g = m.get(r.neighborhood); if (g) g.push(r); else m.set(r.neighborhood, [r]); }
  return [...m.entries()].map(([nome, rs]) => situacao(nome, rs))
    .sort((a, b) => (b.mostrado.occurred_on + (b.mostrado.detalhes.hora ?? '')).localeCompare(a.mostrado.occurred_on + (a.mostrado.detalhes.hora ?? '')));
}

const DIAS_30 = () => Array.from({ length: 30 }, (_, i) => new Date(Date.parse(hojeIso()) - (29 - i) * 86400_000).toISOString().slice(0, 10));
const LETRA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const diaDaSemana = (iso: string) => new Date(iso + 'T12:00:00').getDay();

function Tanque({ b, aoVer }: { b: Bairro; aoVer: (r: Relato) => void }) {
  const s = STATUS[b.status];
  // a caixa enche quando aparece: a dez telas do topo, o nível subia antes de alguém chegar
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.visto = '1'; io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[.03] p-4" style={{ '--nivel': `${s.nivel}%`, '--cor': s.cor } as React.CSSProperties}>
      <span aria-hidden="true" className="tanque-agua" data-seca={b.status === 'seca' || undefined} />
      <div className="relative">
        <p className="text-xs font-bold" style={{ color: tinta(s.cor) }}>{b.status === 'seca' && !semAguaAgora(b) ? 'Faltou água' : s.rotulo}</p>
        <p className="mt-1 text-base font-bold leading-tight">{b.nome}</p>
        <p className="mt-1 text-xs leading-snug text-ink-muted">
          {b.pior}{b.alcance && `, ${b.alcance.toLowerCase()}`}
          <span className="block first-letter:uppercase">
            {haQuanto(b.mostrado.occurred_on)}{b.mostrado.detalhes.hora ? `, ${aHora(b.mostrado.detalhes.hora)}` : ''}. {b.n} {b.n === 1 ? 'relato' : 'relatos'}
          </span>
        </p>
      </div>
      <div className="relative mt-auto pt-4">
        {b.status !== 'voltou' && b.alvo && <VotoSituacao key={b.nome} id={b.alvo.id} continua="Continua" resolveu={b.status === 'fraca' ? 'Normalizou' : 'Voltou'} />}
        <button type="button" onClick={() => aoVer(b.alvo ?? b.ultimo)} className="inline-block text-xs font-semibold text-ink underline decoration-white/20 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>
      </div>
    </div>
  );
}

// Com falta em 30 bairros, o quadro dava 12 telas de celular antes do mapa.
function Quadro({ bairros, aoVer }: { bairros: Bairro[]; aoVer: (r: Relato) => void }) {
  const [todos, setTodos] = useState(false);
  return (
    <>
      <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-4">{(todos ? bairros : bairros.slice(0, 8)).map((b) => <li key={b.nome} className="min-w-0"><Tanque b={b} aoVer={aoVer} /></li>)}</ul>
      {!todos && bairros.length > 8 && <button type="button" onClick={() => setTodos(true)} className="btn-secondary mt-4">{bairros.length === 9 ? 'Ver o outro bairro' : `Ver os outros ${bairros.length - 8} bairros`}</button>}
    </>
  );
}

// 30 dias de um bairro, em fita: aceso = alguém relatou falta naquele dia.
function Fita({ dias, cheios, marcarHoje = true }: { dias: string[]; cheios: Set<string>; marcarHoje?: boolean }) {
  const hoje = hojeIso();
  return (
    <>
      {dias.map((d) => (
        <td key={d} className="p-0">
          <span className="sr-only">{d.split('-').reverse().slice(0, 2).join('/')}: {cheios.has(d) ? 'falta ou água fraca relatada' : 'nenhum relato'}</span>
          <span
            aria-hidden="true"
            title={`${d.split('-').reverse().join('/')}: ${cheios.has(d) ? 'falta ou água fraca relatada' : 'nenhum relato'}`}
            // cor escurecida no tema claro (tinta): azul-claro sobre papel quase não se via
            className={`block h-5 rounded-[4px] ${cheios.has(d) ? '' : 'bg-white/[.10]'} ${marcarHoje && d === hoje ? 'outline outline-1 outline-offset-1 outline-ink/50' : ''}`}
            style={{ background: cheios.has(d) ? tinta('#38BDF8') : undefined }}
          />
        </td>
      ))}
    </>
  );
}

// 30 dias × bairros: rodízio e falta que se repetem aparecem como linha cheia.
// O seu bairro vem primeiro; depois, o de falta mais recente (ordem de tempo, nunca ranking de bairro).
function Calendario({ relatos }: { relatos: Relato[] }) {
  const [meu] = useMeuBairro();
  const dias = DIAS_30();
  const m = new Map<string, Set<string>>();
  // só bairro ou distrito: num sítio, os dias sem água em fila são a rotina de uma família
  for (const r of relatos) if (FALTA.has(r.subtype) && diasDesde(r.occurred_on) < 30 && !soUmaCasa(r) && bairroOuDistrito(r.neighborhood)) m.set(r.neighborhood, (m.get(r.neighborhood) ?? new Set()).add(r.occurred_on));
  const ultimo = new Map([...m].map(([b, s]) => [b, [...s].sort().at(-1) ?? '']));
  const linhas = [...m.entries()].sort((a, b) => Number(b[0] === meu) - Number(a[0] === meu) || ultimo.get(b[0])!.localeCompare(ultimo.get(a[0])!) || a[0].localeCompare(b[0], 'pt-BR'));
  // abre no dia de hoje: no celular, a tabela começava 30 dias atrás, e o que importa ficava fora da tela
  const rolo = useRef<HTMLDivElement>(null);
  useEffect(() => { if (rolo.current) rolo.current.scrollLeft = rolo.current.scrollWidth; }, [relatos]);
  if (!linhas.length) return <p className="text-sm text-ink-muted">Nenhuma falta ou água fraca relatada nos últimos 30 dias.</p>;
  return (
    <div className="card p-5">
      {/* a tabela rola sozinha: com a margem e a legenda dentro do rolo, no celular a legenda sumia à esquerda e dois dias apareciam antes do nome do bairro */}
      <div ref={rolo} className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Dias com falta ou água fraca, role para o lado">
      <table className="w-full min-w-[600px] border-separate border-spacing-[3px]">
        <caption className="sr-only">Dias com falta d’água ou água fraca relatada, por bairro, nos últimos 30 dias</caption>
        <thead>
          <tr>
            <td className="sticky left-0 z-10 bg-[color-mix(in_srgb,var(--color-white)_4%,var(--color-night))]" />
            {dias.map((d) => (
              <th key={d} scope="col" className="text-[0.625rem] font-normal leading-tight text-ink-muted">
                <span aria-hidden="true">{LETRA[diaDaSemana(d)]}</span>
                <span className="block font-semibold text-ink/70">{d.slice(8)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map(([bairro, set]) => (
            <tr key={bairro} aria-current={bairro === meu || undefined}>
              <th scope="row" className={`sticky left-0 z-10 w-32 truncate bg-[color-mix(in_srgb,var(--color-white)_4%,var(--color-night))] pr-2 text-left text-xs ${bairro === meu ? 'font-bold text-(--area-tinta)' : 'font-medium'}`}>{bairro}{bairro === meu && <span className="sr-only"> (seu bairro)</span>}</th>
              <Fita dias={dias} cheios={set} />
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <p className="mt-3 text-xs text-ink-muted">Cada quadrado é um dia; aceso, alguém relatou falta ou água fraca naquele dia. O contornado é hoje.</p>
    </div>
  );
}

// A que horas notam a falta: o relato diz quando a pessoa notou, que nem sempre é quando a água sumiu.
function HorasDaFalta({ relatos }: { relatos: Relato[] }) {
  const horas = new Array<number>(24).fill(0);
  // dia e hora distintos: três vizinhos na mesma falta não são uma concentração
  const vistos = new Set<string>();
  for (const r of relatos) {
    const h = Number(r.detalhes.hora?.slice(0, 2));
    const k = `${r.occurred_on}|${h}`;
    if (FALTA.has(r.subtype) && !soUmaCasa(r) && r.detalhes.hora && Number.isInteger(h) && h >= 0 && h < 24 && !vistos.has(k)) { vistos.add(k); horas[h]++; }
  }
  const total = horas.reduce((a, b) => a + b, 0);
  const max = Math.max(...horas);
  if (total < 5 || max < 2) return <p className="text-sm text-ink-muted">Ainda há poucos relatos com hora para mostrar um padrão.</p>;
  // empate no topo: todas as horas empatadas, não só a primeira
  const picos = horas.flatMap((n, h) => (n === max ? [h] : []));
  const lista = picos.map((h) => `${h}h`).join(', ').replace(/, ([^,]*)$/, ' e $1');
  return (
    <div className="card p-5">
      <div role="img" aria-label={`Falta ou água fraca notada por hora do dia; mais vezes ${picos.length === 1 && picos[0] <= 1 ? 'à' : 'às'} ${lista} (${max}${picos.length > 1 ? ' cada' : ''}).`} className="flex h-32 items-end gap-[3px] border-b border-white/10">
        {horas.map((n, h) => (
          <div key={h} title={`${String(h).padStart(2, '0')}h: ${n} ${n === 1 ? 'vez' : 'vezes'}`} className="coluna flex-1 rounded-t-[3px]" style={{ background: n === max ? tinta('#38BDF8') : `color-mix(in srgb, ${tinta('#38BDF8')} 55%, transparent)`, height: n ? `${Math.max(5, (n / max) * 100)}%` : '2px', animationDelay: `${h * 18}ms` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-ink-muted"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
      <p className="mt-3 text-sm">Notada mais vezes por volta {picos.length > 1 ? 'de' : picos[0] <= 1 ? 'da' : 'das'} <span className="font-semibold">{lista}</span>, em {total} dias e horas diferentes.</p>
    </div>
  );
}

// Hoje deve faltar? Pelos padrões do bairro (o mesmo dia da semana, a mesma hora): um aviso para
// encher a caixa antes. Só aparece quando há padrão de verdade (3 dias ou mais, ver lib/padroes.ts).
function Previsao({ relatos, bairro }: { relatos: Relato[]; bairro: string }) {
  const diaDe = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
  const hoje = diaDe(hojeIso());
  const ps = useMemo(() => padroesDaArea('agua', relatos).filter((p) => p.chave === bairro), [relatos, bairro]);
  // a última vez há mais de 4 semanas: "hoje pode faltar" já não se sustenta
  const deHoje = ps.find((p) => p.tipo === 'semana' && diaDe(p.dias[0]) === hoje && diasDesde(p.ultimo) < 28);
  // "encha a caixa antes" com a água já faltando, ou depois da hora de costume, chega tarde
  const doBairro = relatos.filter((r) => r.neighborhood === bairro && FALTA.has(r.subtype) && !soUmaCasa(r) && aberto(r));
  const faltando = doBairro.some((r) => r.occurred_on === hojeIso() || segueAcontecendo(r));
  const passou = !!deHoje?.hora && (() => { const [h, m = 0] = deHoje.hora.split('h').map(Number); return horaNoCrato() > `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; })();
  const semana = deHoje && !faltando && !passou ? deHoje : undefined;
  // a caixa se enche na véspera: quem sabe hoje que amanhã costuma faltar ainda tem água para isso
  const amanha = semana || faltando ? undefined : ps.find((p) => p.tipo === 'semana' && diaDe(p.dias[0]) === (hoje + 1) % 7 && diasDesde(p.ultimo) < 28);
  const hora = faltando ? undefined : ps.find((p) => p.tipo === 'hora');
  if (!semana && !amanha && !hora) return null;
  // num aviso de dia da semana, a hora é a daquele dia (a de 30 dias pode ser outra)
  const vem = semana ?? amanha;
  // sem hora certa naquele dia (6h, 13h e 20h), não sai a de outros dias
  const quando = vem?.hora ? porVolta(vem.hora) : '';
  return (
    <p className="mt-4 rounded-2xl border border-(--area)/35 bg-(--area)/10 p-3 text-sm leading-relaxed">
      {vem
        ? <><span className="font-semibold">{semana ? 'Hoje' : 'Amanhã'} {vem.vezes / vem.de >= 0.5 ? 'costuma' : 'pode'} faltar aqui.</span> Faltou água, ou veio fraca, {vem.quando} em {vem.vezes} das últimas {vem.de} semanas{quando ? `, notada quase sempre ${quando}` : ''}. {semana ? 'Encha a caixa antes.' : 'Encha a caixa hoje.'}</>
        : <><span className="font-semibold">Quando falta aqui, costumam notar {hora!.quando}</span> ({hora!.vezes} dos últimos {hora!.de} dias). É a hora em que perceberam, que pode ser depois de a água sumir.</>}
    </p>
  );
}

// Meu bairro: escolhido uma vez, fica guardado neste aparelho (ver useMeuBairro).
function MeuBairro({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [bairro, escolher] = useMeuBairro();
  const caixa = useChegadaDoBairro();
  const dias = DIAS_30();
  const publico = bairroOuDistrito(bairro);
  const meus = publico ? relatos.filter((r) => r.neighborhood === bairro && FALTA.has(r.subtype) && !soUmaCasa(r)) : [];
  const semana = meus.filter((r) => diasDesde(r.occurred_on) < 7 || aberto(r));
  const agora = semana.length ? situacao(bairro, semana) : null;
  const cheios = new Set(meus.filter((r) => diasDesde(r.occurred_on) < 30).map((r) => r.occurred_on));
  return (
    <div ref={caixa} className="card p-5 md:p-6">
      <label htmlFor="meu-bairro" className="text-sm font-semibold">Seu bairro</label>
      <select id="meu-bairro" value={bairro} onChange={(e) => escolher(e.target.value)} className="field">
        <option value="">Escolha para acompanhar</option>
        <OpcoesBairro relatos={relatos} atual={bairro} />
      </select>
      {bairro && !publico && <p className="mt-4 text-sm leading-relaxed text-ink-muted">Num sítio ou localidade pequena, este quadro não mostra dias nem horas: apontaria a família. O que foi relatado aqui aparece no mapa, em ponto aproximado.</p>}
      {bairro && publico && (
        <div className="mt-5">
          <p className="text-lg font-bold">
            {agora ? (agora.status === 'voltou' ? 'A água voltou' : agora.status === 'seca' ? 'Falta d’água relatada' : 'Água fraca relatada') : 'Nenhuma falta ou água fraca de rua ou bairro relatada aqui na última semana'}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {cheios.size ? `${cheios.size} ${cheios.size === 1 ? 'dia' : 'dias'} com falta ou água fraca nos últimos 30.` : 'Nenhuma falta ou água fraca de rua ou bairro nos últimos 30 dias.'}
            {meus[0] && ` Último relato ${haQuanto(meus[0].occurred_on)}.`}
          </p>
          <Previsao relatos={relatos} bairro={bairro} />
          <table className="mt-4 w-full border-separate border-spacing-[3px]"><caption className="sr-only">Últimos 30 dias em {bairro}</caption><tbody><tr><Fita dias={dias} cheios={cheios} /></tr></tbody></table>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href={`/relatar?${new URLSearchParams({ area: 'agua', bairro, tipo: 'Falta d’água', agora: '1' })}`} className="btn-area">Faltou água aqui</Link>
            <a href={ORGAOS.saaec.href} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ligar para a SAAEC</a>
            {/* só com falta relatada, e em bairro da lista: num sítio, o nome e a falta apontam a família */}
            {agora && <Compartilhar caminho={`/agua?${new URLSearchParams({ bairro })}`} texto={`${bairro}: ${agora.status === 'voltou' ? 'a água voltou' : agora.status === 'seca' ? 'falta d’água relatada' : 'água fraca relatada'}. ${cheios.size} ${cheios.size === 1 ? 'dia' : 'dias'} com falta ou água fraca nos últimos 30. Alerta Cariri:`} />}
            {agora && agora.status !== 'voltou' && <button type="button" onClick={() => aoVer(agora.alvo ?? agora.ultimo)} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>}
            {relatos.some((r) => r.neighborhood === bairro && aberto(r) && entraNaFolha(r)) && <LinkCobrar area="agua" bairro={bairro} />}
          </div>
          {agora && agora.status !== 'voltou' && agora.alvo && <VotoSituacao key={bairro} id={agora.alvo.id} continua={agora.status === 'fraca' ? 'Continua fraca' : 'Continua sem água'} resolveu={agora.status === 'fraca' ? 'Voltou ao normal' : 'A água voltou'} className="mt-4 max-w-sm" />}
        </div>
      )}
    </div>
  );
}

// Quantas gotas para a vasilha que a pessoa tem em casa. A conta é a do Ministério da Saúde: 2 gotas por litro.
function GotasDeHipoclorito() {
  const id = useId();
  const [litros, setLitros] = useState('');
  const n = Number(litros.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); // "1.000" são mil litros, não 1
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor={id} className="font-semibold">Quantos litros tem a vasilha?</label>
      <input id={id} inputMode="decimal" value={litros} onChange={(e) => setLitros(e.target.value)} className="field !mt-0 !w-20 !py-1.5" />
      <span role="status">{n > 0 && n <= 1000 ? <><span className="font-semibold">{doseDeHipoclorito(n)}</span> de hipoclorito 2,5%</> : ''}</span>
    </p>
  );
}

// Tabela do folheto do Ministério da Saúde: 2 gotas por litro, 1 colher de chá para 20 litros, 1 de sopa para 200, 2 copinhos de café para 1.000. Ninguém conta 400 gotas.
export function doseDeHipoclorito(litros: number) {
  const vezes = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  if (litros < 20) return vezes(Math.ceil(litros * 2), 'gota', 'gotas');
  if (litros < 200) return vezes(Math.ceil(litros / 20), 'colher de chá', 'colheres de chá');
  if (litros < 1000) return vezes(Math.ceil(litros / 200), 'colher de sopa', 'colheres de sopa');
  return '2 copinhos de café';
}

const ARIS = 'Res. ARIS-CE 13/2022, alterada pela 34/2023';
const LEGENDA = 'O nível de cada caixa d’água mostra a situação: quase vazia é falta, pela metade é água fraca, alta é que voltou. Passou por lá? Diga se continua.';
const DANO = <>Quem presta o serviço responde pelo dano causado por defeito nele, mesmo sem culpa. Guarde fotos, notas e protocolo. Sem acordo: Decon Juazeiro, <a href="tel:+5588988613672" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">(88) 98861-3672</a>, ou Defensoria, <a href="tel:129" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">129</a>.</>;

export default function PaginaAgua() {
  const { relatos, erro } = useRelatos('agua');
  const [foco, ver] = useVer();
  const bairros = useMemo(() => quadro(relatos ?? []), [relatos]);
  const semAgua = bairros.filter((b) => b.status !== 'voltou').length;
  // falta que ninguém disse que acabou fica no quadro: "na última semana" não vale para a de 20 dias atrás
  const faltaAntiga = bairros.some((b) => b.status !== 'voltou' && diasDesde(b.mostrado.occurred_on) >= 7);
  const outros = (relatos ?? []).filter((r) => !FALTA.has(r.subtype));
  // até 4 relatos, o quadro, uma lista e o mapa: "nenhum bairro sem água" soaria como notícia sobre a cidade
  const poucos = (!!relatos && relatos.length < 5) || (erro && !relatos);
  const noQuadro = new Set(bairros.flatMap((b) => [b.ultimo.id, b.alvo?.id]));
  // uma casa só (o relógio, a água suja) e a falta de um sítio ficam fora: o quadro as deixa de fora, e a lista dos poucos relatos as mostrava com bairro e data
  const foraDoQuadro = (relatos ?? []).filter((r) => !noQuadro.has(r.id) && !soUmaCasa(r) && !(FALTA.has(r.subtype) && (diasDesde(r.occurred_on) < 7 || !bairroOuDistrito(r.neighborhood))));
  // o calendário só diz alguma coisa com dois dias de falta no mesmo bairro
  const diasPorBairro = new Map<string, Set<string>>();
  for (const r of relatos ?? []) if (FALTA.has(r.subtype) && diasDesde(r.occurred_on) < 30 && !soUmaCasa(r) && bairroOuDistrito(r.neighborhood)) diasPorBairro.set(r.neighborhood, (diasPorBairro.get(r.neighborhood) ?? new Set()).add(r.occurred_on));
  const temCalendario = [...diasPorBairro.values()].some((d) => d.size >= 2);
  const padroes = useMemo(() => padroesDaArea('agua', relatos ?? []), [relatos]);
  const temHora = (relatos ?? []).some((r) => FALTA.has(r.subtype) && !soUmaCasa(r) && r.detalhes.hora);
  // só bairro da lista: sítio vem numa grade de ~1 km, e dois vazamentos longe pareciam "a menos de 200 metros"
  const vazamentos = (relatos ?? []).filter((r) => r.subtype === 'Vazamento na rua' && acharBairro(r.neighborhood));
  const orientacao = (
    <div id="agua-suja" className="mb-5 max-w-2xl rounded-2xl border border-white/10 bg-white/[.03] p-4 text-sm leading-relaxed">
      <p>
        <span className="font-semibold">Água com cor, cheiro ou gosto estranho:</span> não beba nem cozinhe com ela sem tratar. Só filtrar não basta.
        O Ministério da Saúde orienta filtrar ou coar, pingar 2 gotas de hipoclorito de sódio 2,5% em cada litro, misturar, esperar 30 minutos e beber em até 24 horas.
        Serve água sanitária com 2,0% a 2,5% de cloro, sem perfume, alvejante ou outro aditivo. Sem hipoclorito, ferver por 5 minutos depois que começar a ferver. Avise a SAAEC no mesmo dia e peça a vistoria de qualidade: é de graça, e o técnico pode colher amostra para exame. Se mais casas da rua estiverem assim, diga isso no relato e avise também
        a Secretaria de Saúde, <a href={ORGAOS.saudeMunicipal.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.saudeMunicipal.contato}</a>.{' '}
        <a href="https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/e/enchentes/cuidados-com-a-agua" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Ver a orientação</a>
      </p>
      <GotasDeHipoclorito />
      {/* "cheiro estranho" mandava pingar mais hipoclorito em água que já vem com cloro */}
      <p className="mt-3">Cheiro leve de cloro é esperado: a rede deve manter um mínimo de cloro até a torneira (Portaria GM/MS 888/2021, art. 32). <Link href={`/relatar?${new URLSearchParams({ area: 'agua', tipo: 'Água suja ou barrenta' })}`} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Relatar água suja</Link></p>
    </div>
  );

  return (
    <PaginaArea area="agua">
      <CabecalhoArea
        area="agua"
        erro={erro}
        titulo={<>Tem <span className="t-agua" data-texto="água" data-seca={bairros.some(semAguaAgora) || undefined}>água</span> na sua rua?</>}
        texto="Quem mora aqui avisa quando a água falta, chega fraca ou vem suja. Bairro a bairro, veja onde faltou e onde já voltou."
        aoVivo={relatos && !relatos.length ? 'Ainda sem relatos aqui. Os telefones e a orientação logo abaixo já valem.' : relatos ? (semAgua ? (faltaAntiga ? `Falta ou água fraca em aberto em ${semAgua} ${semAgua === 1 ? 'bairro' : 'bairros'}.` : `Falta ou água fraca relatada em ${semAgua} ${semAgua === 1 ? 'bairro' : 'bairros'} na última semana.`) : bairros.length ? 'Nos bairros relatados na última semana, a água já voltou.' : 'Nenhuma rua ou bairro com falta d’água relatada na última semana.') : 'carregando…'}
        // às 6h sem água, o que resolve é a ligação: este site não avisa a SAAEC
        atalho={<>
          <a href={ORGAOS.saaec.href} className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Ligar para a SAAEC, {ORGAOS.saaec.contato}</a>
          {ORGAOS.saaec.extra && <a href={ORGAOS.saaec.extra.href} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">{ORGAOS.saaec.extra.rotulo}</a>}
        </>}
      />
      {!poucos && <Secao rotulo="Seu bairro" titulo="Acompanhe o seu bairro">
        {relatos ? <MeuBairro relatos={relatos} aoVer={ver} /> : <Carregando erro={erro} className="h-40" />}
      </Secao>}
      <PerguntasRapidas itens={[
        { pergunta: 'Quando a água volta?', resposta: <>Ao interromper a água, a SAAEC deve informar a previsão de volta. Peça a previsão e o protocolo. O prazo do serviço é de 72 horas para falta d’água e 24 horas para vazamento na rede. Passou de 18 horas: ela deve levar água de emergência a quem presta serviço essencial. <a href="#prazo" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Ver em que dia o prazo vence</a>.</>, fonte: `${ARIS}, arts. 232 e 233 e Anexo IV.` },
        { pergunta: 'A água vem em dias alternados. Pode?', resposta: 'A SAAEC deve garantir água ao menos a cada 48 horas, ou a cada 72 em área crítica, e informar no site dela quais são esses pontos. Rodízio é ficar mais de 36 horas sem água, e racionamento, mais de 72: em escassez, a SAAEC e a ARIS combinam o período e as condições, e a SAAEC tem de divulgar. Passou disso: relate e peça o protocolo.', fonte: `${ARIS}, arts. 175-A e 231.` },
        { pergunta: 'A água chega fraca. Existe um mínimo?', resposta: 'Sim: a rede da rua deve ter pelo menos 10 metros de coluna de água. A SAAEC só fica dispensada se provar pico de até 2 horas, no máximo 2 vezes por dia, vazamento identificado, falta de energia que não seja dela, obra avisada 48 horas antes ou ato de outra pessoa.', fonte: `${ARIS}, art. 229.` },
        { pergunta: 'A água veio suja. Posso beber?', resposta: <>Sem tratar, não, e só filtrar não basta. <a href="#agua-suja" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Veja como tratar</a>. Peça à SAAEC a vistoria de qualidade: é de graça, e o técnico pode colher amostra para exame. Tenha em mãos RG e CPF ou habilitação; quem aluga, também o contrato de aluguel.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=116' },
        { pergunta: 'Fiquei sem água. Tenho de pagar a conta?', resposta: 'A conta pode continuar vindo. Com mais de 15 dias seguidos ou 20 alternados sem água, e consumo de até metade do mínimo, ela pode ser cancelada. Peça à SAAEC: vale desde o dia do pedido, com laudo dela.', fonte: `${ARIS}, art. 158.` },
        { pergunta: 'A conta veio alta. E agora?', resposta: 'Peça à SAAEC a revisão da conta. Vazamento escondido, constatado por ela: desconto de até 70% do volume acima da média, em até duas contas. Já pagou: são 3 meses desde o vencimento para pedir a devolução. E você pode pedir a conferência do relógio uma vez a cada 3 anos; se ele estiver errado contra você, a conta é corrigida. A norma fala em até 3 meses para trás (art. 106) e, em outro ponto, a partir do dia do pedido (art. 157): cite o art. 106.', fonte: `${ARIS}, arts. 106, 144 e 157.` },
        { pergunta: 'Só a minha casa está sem água. Pode ser corte?', resposta: 'Corte por falta de pagamento exige aviso 30 dias antes, dizendo o dia do corte, e só em horário comercial. Não pode começar em sexta, sábado, domingo, feriado ou véspera de feriado. Sem esse aviso, não cabe taxa de religação. Com tarifa social, o corte tem de preservar o mínimo para a saúde da família. Sem dívida, avise a SAAEC: pode ser problema na ligação da casa. Com dívida, você ainda pode reclamar de falta d’água e pedir conserto de vazamento. Religação: até 48 horas, ou 24 na urgência.', fonte: `Lei 11.445/2007, art. 40; Lei 13.460/2017, arts. 5º e 6º; ${ARIS}, art. 137, § 3º, e Anexo IV.` },
        { pergunta: 'A companhia abriu buraco e não fechou?', resposta: 'Quem abriu tem de refazer o muro, a calçada ou a rua, com material de qualidade parecida. O prazo do serviço é de 7 dias para calçamento ou asfalto e 10 dias para calçada. Peça à SAAEC e anote o protocolo.', fonte: `${ARIS}, art. 262 e Anexo IV.` },
        { pergunta: 'A água voltou suja. E a caixa d’água?', resposta: 'Com botas e luvas: feche o registro, esvazie, esfregue sem sabão, encha, ponha 1 litro de água sanitária para cada 1.000 litros, espere 2 horas, esvazie sem beber e tampe.', fonte: 'Ministério da Saúde.', href: 'https://bvsms.saude.gov.br/bvs/folder/procedimentos_desinfeccao_caixa_dagua_2014.pdf' },
        { pergunta: 'O vazamento estragou minha casa. Quem paga?', resposta: DANO, fonte: 'Código de Defesa do Consumidor, arts. 14 e 22.' },
        { pergunta: 'Faltou luz e a água sumiu também?', resposta: <>Pode ser: queda de energia nas unidades da SAAEC também afeta a água. <Link href="/iluminacao" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Veja se a energia caiu no seu bairro</Link>.</>, fonte: 'SAAEC, notícia de 11/05/2026.', href: 'https://www.saaeccrato.com.br/informa/108/saaec-fortalece-dialogo-com-a-enel-em-busca-de-mel' },
        { pergunta: 'Posso pedir carro-pipa?', resposta: <>A Operação Carro-Pipa federal é pedida pela Defesa Civil do município, <a href={ORGAOS.defesaCivil.href} className="font-semibold text-ink underline decoration-white/25 underline-offset-4">{ORGAOS.defesaCivil.contato}</a>, e executada com o Exército. Reclamação sobre ela vai pelo Fala.BR. A SAAEC também pode fornecer ou vender carro-pipa, com prazo de 48 horas: pergunte o preço antes. Na zona rural sem água encanada, a Secretaria de Desenvolvimento Rural leva de graça, em até 1 mês: Rua Rui Barbosa, 259, Centro, das 8h às 17h, ou <a href="mailto:desenvolvimento.agrario@crato.ce.gov.br" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">desenvolvimento.agrario@crato.ce.gov.br</a>.</>, fonte: `Operação Carro-Pipa; ${ARIS}, art. 261 e Anexo IV; Carta de Serviços.` },
        { pergunta: 'Família de baixa renda paga menos?', resposta: <>Tarifa social: 50% de desconto nos primeiros 15 m³. <a href="#tarifa-social" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">O que levar à SAAEC</a>.</>, fonte: 'Lei 14.898/2024.' },
      ]} />

      {poucos ? (
        <>
          {bairros.length > 0 && <Secao rotulo="Agora" titulo="Quadro dos bairros" texto={LEGENDA}><Quadro bairros={bairros} aoVer={ver} /></Secao>}
          {foraDoQuadro.length > 0 && <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={foraDoQuadro} aoVer={ver} /></Secao>}
          {!!relatos?.length && <Secao id="mapa-area" rotulo="Mapa" titulo="Onde a comunidade relatou"><MapaServico relatos={relatos} erro={erro} area="agua" foco={foco} /></Secao>}
          {temCalendario && relatos && <Secao rotulo="Últimos 30 dias" titulo="Dias com falta, bairro por bairro" texto="Falta d’água ou água fraca."><Calendario relatos={relatos} /></Secao>}
          <Secao rotulo="Água suja" titulo="Se a água vier suja">{orientacao}</Secao>
        </>
      ) : <>
      <Secao rotulo="Agora" titulo="Quadro dos bairros" texto={`Do relato mais recente para o mais antigo. ${LEGENDA}`}>
        {erro ? <p className="text-sm text-ink-muted">Não deu para carregar agora. Tente de novo em instantes.</p>
          : relatos === null ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="shimmer h-48 rounded-2xl" />)}</div>
          : bairros.length ? <Quadro bairros={bairros} aoVer={ver} />
          : <Vazio area="agua" texto="Nenhuma rua ou bairro com falta d’água relatada na última semana. Ficou sem água? Avise: um relato ajuda a mostrar se é só na sua casa ou no bairro todo." />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde a comunidade relatou">
        <MapaServico relatos={relatos} erro={erro} area="agua" foco={foco} />
      </Secao>

      {(!relatos || temCalendario) && <Secao rotulo="Últimos 30 dias" titulo="Dias com falta, bairro por bairro" texto="Falta d’água ou água fraca. Rodízio e falta que se repetem viram linha cheia. Vale levar isso à SAAEC ou à Ouvidoria.">
        {relatos ? <Calendario relatos={relatos} /> : <Carregando erro={erro} className="h-40" />}
      </Secao>}

      <Secao rotulo="Volta" titulo="Quanto tempo a água demora a voltar" texto="Entre as faltas que já se resolveram (por quem relatou, pela comunidade ou pela moderação), quanto tempo passou do relato até a água voltar.">
        {relatos ? <TempoDeResposta relatos={relatos.filter((r) => FALTA.has(r.subtype) && !soUmaCasa(r) && bairroOuDistrito(r.neighborhood))} grupo={(r) => r.neighborhood} vazio="Ainda não há faltas resolvidas para medir. Quando a água voltar, diga no mapa: é assim que este prazo aparece." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      {(!relatos || temHora) && <Secao rotulo="Horário" titulo="A que horas notam a falta" texto="Pela hora em que quem relatou notou, que pode ser depois de a água sumir. Se os avisos se concentram num horário, vale levar isso à SAAEC.">
        {relatos ? <HorasDaFalta relatos={relatos} /> : <Carregando erro={erro} className="h-44" />}
      </Secao>}

      {(!relatos || padroes.length > 0) && <Secao rotulo="Padrões" titulo="O que se repete" texto="Bairros onde a falta, ou a água fraca, volta no mesmo dia da semana ou é notada no mesmo horário, em dias diferentes. Conta dias, não relatos: dez pessoas no mesmo dia contam como um.">
        {relatos ? <PadroesDaArea area="agua" relatos={relatos} vazio="Nada se repetiu ainda: é preciso falta relatada no mesmo horário ou dia da semana em pelo menos 3 dias." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Vazamento e qualidade" titulo="Água suja e vazamento">
        {orientacao}
        {relatos ? <ListaRelatos relatos={outros.filter((r) => !soUmaCasa(r))} aoVer={ver} vazio="Ninguém relatou vazamento ou água suja no período." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="Vazamento perto de você" texto="Cano vazando na rua, buraco deixado pela companhia, água suja: o que está em aberto a até 1 km de onde você está. Passou e continua? Diga no mapa: é assim que entra no documento para cobrar.">
        {relatos ? <PertoDeVoce relatos={outros.filter((r) => !soUmaCasa(r))} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      {(!relatos || vazamentos.length >= 2) && <Secao rotulo="Vazamentos" titulo="Vazamentos que voltam" texto="Vazamento relatado mais de uma vez a menos de 200 metros. Cano consertado que volta a vazar no mesmo lugar é água tratada perdida, e quem paga é a conta de todos.">
        {relatos ? <PontosQueVoltam relatos={vazamentos} aoVer={ver} vazio="Ninguém relatou vazamento repetido no mesmo lugar." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem reclamar, em ordem" texto="A SAAEC é o serviço de água do próprio município. Não resolveu? Passe para o número seguinte.">
        <EscadaReclamacao area="agua" passos={[
          { orgao: 'saaec', quando: <>Primeiro: avise a SAAEC e anote o protocolo. Ela também tem <a href="https://www.saaeccrato.com.br/ouvidoria" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">ouvidoria própria</a>.</> },
          { orgao: 'ouvidoria', quando: 'Passou de 72 horas (falta) ou 24 horas (vazamento na rede): Ouvidoria, com o protocolo.' },
          { orgao: 'arce', quando: 'Se nada mudar: a ARCE, agência reguladora do Ceará, recebe reclamação de saneamento.' },
          { orgao: 'mpce', quando: 'Falta que atinge muita gente e ninguém resolve: Ministério Público.' },
        ]} />
        <Prazo72Horas chave="ac-aviso-agua" rotulo="Pediu à SAAEC? Em que dia?" nota="Esta é a conta da falta d’água. Vazamento na rede são 24 horas: vence no dia seguinte ao pedido." venceu={<>Com o protocolo, reclame à Ouvidoria: <a href={ORGAOS.ouvidoria.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.ouvidoria.contato}</a>.</>} />
      </Secao>

      <Secao rotulo="Na conta" titulo="O que vem na conta, e o que você pode pedir">
        <div className="grid gap-4 md:grid-cols-2">
          <TarifaSocial />
          <div className="card p-6">
            <h3 className="text-lg font-semibold">Aviso e qualidade da água</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">Corte planejado precisa ser avisado 72 horas antes (Res. ARIS-CE 13/2022, alterada pela 34/2023, art. 232). Faltou sem aviso? Marque isso no relato.</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">A conta deve trazer todo mês um resumo das análises da água, e até 15 de março de cada ano sai o relatório anual (Decreto 5.440/2005). No site da SAAEC, a última análise publicada é de outubro de 2024 (conferido em 05/11/2026).</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">Os reservatórios devem ser limpos ao menos a cada 12 meses, com o cronograma divulgado no site, nas redes e em quadro de avisos (Res. ARIS-CE 13/2022, art. 234). No site da SAAEC, a lista de limpezas aparece sem registros (conferido em 05/11/2026).</p>
            <p className="mt-3 flex flex-wrap gap-x-5">
              <a href="https://www.saaeccrato.com.br/publicacoes?cat=98" target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Análises da água no site da SAAEC</a>
              <a href="https://www.saaeccrato.com.br/publicacoes?cat=99" target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Limpeza dos reservatórios no site da SAAEC</a>
              <a href="http://crato.agv.portalcwcsistemas.com.br/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Segunda via da conta</a>
            </p>
          </div>
        </div>
      </Secao>
    </PaginaArea>
  );
}
