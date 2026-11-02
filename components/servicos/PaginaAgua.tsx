'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { BAIRROS } from '@/lib/bairros';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { CabecalhoArea, EscadaReclamacao, ListaRelatos, PaginaArea, Secao, Vazio, VotoSituacao, tinta, Compartilhar } from './pecas';
import { diasDesde, haQuanto, hojeIso, useMeuBairro, useRelatos, type Relato } from './useRelatos';

const FALTA = new Set(['Falta d’água', 'Água fraca', 'Rodízio sem aviso']);
const ALCANCE = ['Só a minha casa', 'A rua', 'O bairro todo'];
type Bairro = { nome: string; ultimo: Relato; n: number; pior: string; alcance: string; status: 'seca' | 'fraca' | 'voltou' };

const STATUS = {
  seca: { rotulo: 'Sem água', nivel: 8, cor: '#38BDF8' },
  fraca: { rotulo: 'Água fraca', nivel: 38, cor: '#7DD3FC' },
  voltou: { rotulo: 'Voltou', nivel: 86, cor: '#7BD389' },
};

// Situação de um bairro na última semana, a partir dos relatos de falta.
function situacao(nome: string, rs: Relato[]): Bairro {
  const ultimo = rs.reduce((a, b) => (b.occurred_on > a.occurred_on || (b.occurred_on === a.occurred_on && (b.detalhes.hora ?? '') > (a.detalhes.hora ?? '')) ? b : a));
  const voltou = rs.every((r) => r.resolvido_em || r.ainda_acontece === 'nao');
  const seca = rs.some((r) => r.subtype === 'Falta d’água' && !r.resolvido_em);
  const alcance = ALCANCE.filter((a) => rs.some((r) => r.detalhes.alcance === a)).at(-1) ?? '';
  return { nome, ultimo, n: rs.length, pior: seca ? 'Falta d’água' : ultimo.subtype, alcance, status: voltou ? 'voltou' : seca ? 'seca' : 'fraca' };
}

// Quadro "tem água?": cada bairro com falta relatada na última semana, do relato mais
// recente para o mais antigo (ordem de tempo, nunca ranking de bairro).
function quadro(relatos: Relato[]): Bairro[] {
  const m = new Map<string, Relato[]>();
  for (const r of relatos) if (FALTA.has(r.subtype) && diasDesde(r.occurred_on) <= 7) m.set(r.neighborhood, [...(m.get(r.neighborhood) ?? []), r]);
  return [...m.entries()].map(([nome, rs]) => situacao(nome, rs))
    .sort((a, b) => (b.ultimo.occurred_on + (b.ultimo.detalhes.hora ?? '')).localeCompare(a.ultimo.occurred_on + (a.ultimo.detalhes.hora ?? '')));
}

const DIAS_30 = () => Array.from({ length: 30 }, (_, i) => new Date(Date.parse(hojeIso()) - (29 - i) * 86400_000).toISOString().slice(0, 10));
const LETRA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const diaDaSemana = (iso: string) => new Date(iso + 'T12:00:00').getDay();

function Tanque({ b, aoVer }: { b: Bairro; aoVer: (r: Relato) => void }) {
  const s = STATUS[b.status];
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[.03] p-4" style={{ '--nivel': `${s.nivel}%`, '--cor': s.cor } as React.CSSProperties}>
      <span aria-hidden="true" className="tanque-agua" />
      <div className="relative">
        <p className="text-xs font-bold" style={{ color: tinta(s.cor) }}>{s.rotulo}</p>
        <p className="mt-1 text-base font-bold leading-tight">{b.nome}</p>
        <p className="mt-1 text-xs leading-snug text-ink-muted">
          {b.pior}{b.alcance && `, ${b.alcance.toLowerCase()}`}
          <span className="block first-letter:uppercase">
            {haQuanto(b.ultimo.occurred_on)}{b.ultimo.detalhes.hora ? `, às ${b.ultimo.detalhes.hora}` : ''}{b.n > 1 ? `. ${b.n} relatos` : ''}
          </span>
        </p>
      </div>
      <div className="relative mt-auto pt-4">
        {b.status !== 'voltou' && <VotoSituacao id={b.ultimo.id} continua="Continua" resolveu="Voltou" />}
        <button type="button" onClick={() => aoVer(b.ultimo)} className="text-xs font-semibold text-ink-muted underline decoration-white/20 underline-offset-4 hover:text-ink">Ver no mapa</button>
      </div>
    </div>
  );
}

// 30 dias de um bairro, em fita: aceso = alguém relatou falta naquele dia.
function Fita({ dias, cheios, marcarHoje = true }: { dias: string[]; cheios: Set<string>; marcarHoje?: boolean }) {
  const hoje = hojeIso();
  return (
    <>
      {dias.map((d, i) => (
        <td key={d} className="p-0">
          <span
            title={`${d.split('-').reverse().join('/')}: ${cheios.has(d) ? 'falta relatada' : 'nenhum relato'}`}
            className={`celula block h-5 rounded-[4px] ${cheios.has(d) ? 'bg-[#38BDF8]' : 'bg-white/[.06]'} ${marcarHoje && d === hoje ? 'outline outline-1 outline-offset-1 outline-ink/50' : ''}`}
            style={{ animationDelay: `${i * 12}ms` }}
          />
        </td>
      ))}
    </>
  );
}

// 30 dias × bairros: rodízio e falta que se repetem aparecem como linha cheia.
function Calendario({ relatos }: { relatos: Relato[] }) {
  const dias = DIAS_30();
  const m = new Map<string, Set<string>>();
  for (const r of relatos) if (FALTA.has(r.subtype) && diasDesde(r.occurred_on) < 30) m.set(r.neighborhood, (m.get(r.neighborhood) ?? new Set()).add(r.occurred_on));
  const linhas = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  if (!linhas.length) return <p className="text-sm text-ink-muted">Nenhuma falta d’água relatada nos últimos 30 dias.</p>;
  return (
    <div className="card overflow-x-auto p-5">
      <table className="w-full min-w-[600px] border-separate border-spacing-[3px]">
        <caption className="sr-only">Dias com falta d’água relatada, por bairro, nos últimos 30 dias</caption>
        <thead>
          <tr>
            <td />
            {dias.map((d) => (
              <th key={d} scope="col" className="text-[10px] font-normal leading-tight text-ink-muted">
                <span aria-hidden="true">{LETRA[diaDaSemana(d)]}</span>
                <span className="block font-semibold text-ink/70">{d.slice(8)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map(([bairro, set]) => (
            <tr key={bairro}>
              <th scope="row" className="w-32 truncate pr-2 text-left text-xs font-medium">{bairro}</th>
              <Fita dias={dias} cheios={set} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-ink-muted">Cada quadrado é um dia; aceso, alguém relatou falta naquele dia. O contornado é hoje.</p>
    </div>
  );
}

// Que horas a água some: relatos de falta e água fraca pela hora informada. Pressão que cai
// sempre no mesmo horário costuma ser rede subdimensionada ou manobra de rodízio.
function HorasDaFalta({ relatos }: { relatos: Relato[] }) {
  const horas = new Array<number>(24).fill(0);
  for (const r of relatos) {
    const h = Number(r.detalhes.hora?.slice(0, 2));
    if (FALTA.has(r.subtype) && Number.isInteger(h) && h >= 0 && h < 24) horas[h]++;
  }
  const total = horas.reduce((a, b) => a + b, 0);
  if (total < 3) return <p className="text-sm text-ink-muted">Ainda há poucos relatos com hora para mostrar um padrão.</p>;
  const max = Math.max(...horas);
  // empate no topo: todas as horas empatadas, não só a primeira
  const picos = horas.flatMap((n, h) => (n === max ? [h] : []));
  const lista = picos.map((h) => `${h}h`).join(', ').replace(/, ([^,]*)$/, ' e $1');
  return (
    <div className="card p-5">
      <div role="img" aria-label={`Relatos de falta por hora do dia; mais relatos às ${lista} (${max} cada).`} className="flex h-32 items-end gap-[3px] border-b border-white/10">
        {horas.map((n, h) => (
          <div key={h} title={`${String(h).padStart(2, '0')}h: ${n} relato${n === 1 ? '' : 's'}`} className={`coluna flex-1 rounded-t-[3px] ${n === max ? 'bg-[#38BDF8]' : 'bg-[#38BDF8]/40'}`} style={{ height: n ? `${Math.max(5, (n / max) * 100)}%` : '2px', animationDelay: `${h * 18}ms` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-ink-muted"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>
      <p className="mt-3 text-sm">Mais relatos por volta {picos.length > 1 ? 'de' : 'das'} <span className="font-semibold">{lista}</span>, num total de {total} com hora informada.</p>
    </div>
  );
}

// Meu bairro: escolhido uma vez, fica guardado neste aparelho (ver useMeuBairro).
function MeuBairro({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [bairro, escolher] = useMeuBairro();
  const dias = DIAS_30();
  const meus = relatos.filter((r) => r.neighborhood === bairro && FALTA.has(r.subtype));
  const semana = meus.filter((r) => diasDesde(r.occurred_on) <= 7);
  const agora = semana.length ? situacao(bairro, semana) : null;
  const cheios = new Set(meus.filter((r) => diasDesde(r.occurred_on) < 30).map((r) => r.occurred_on));
  return (
    <div className="card p-5 md:p-6">
      <label htmlFor="meu-bairro" className="text-sm font-semibold">Seu bairro</label>
      <select id="meu-bairro" value={bairro} onChange={(e) => escolher(e.target.value)} className="field">
        <option value="">Escolha para acompanhar</option>
        {BAIRROS.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
      </select>
      {bairro && (
        <div key={bairro} className="entrada-cabecalho mt-5">
          <p className="text-lg font-bold">
            {agora ? (agora.status === 'voltou' ? 'A água voltou' : agora.status === 'seca' ? 'Falta d’água relatada' : 'Água fraca relatada') : 'Nenhuma falta relatada na última semana'}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {cheios.size ? `${cheios.size} ${cheios.size === 1 ? 'dia' : 'dias'} com falta nos últimos 30.` : 'Nenhum dia com falta nos últimos 30.'}
            {meus[0] && ` Último relato ${haQuanto(meus[0].occurred_on)}.`}
          </p>
          <table className="mt-4 w-full border-separate border-spacing-[3px]"><caption className="sr-only">Últimos 30 dias em {bairro}</caption><tbody><tr><Fita dias={dias} cheios={cheios} /></tr></tbody></table>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/relatar?area=agua" className="btn-area">Faltou água aqui</Link>
            <Compartilhar caminho="/agua" texto={`${bairro}: ${agora ? (agora.status === 'voltou' ? 'a água voltou' : agora.status === 'seca' ? 'falta d’água relatada' : 'água fraca relatada') : 'nenhuma falta relatada na última semana'}. ${cheios.size} ${cheios.size === 1 ? 'dia' : 'dias'} com falta nos últimos 30. Alerta Cariri:`} />
            {agora && agora.status !== 'voltou' && <button type="button" onClick={() => aoVer(agora.ultimo)} className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Ver no mapa</button>}
          </div>
          {agora && agora.status !== 'voltou' && <VotoSituacao id={agora.ultimo.id} continua="Continua sem água" resolveu="A água voltou" className="mt-4 max-w-sm" />}
        </div>
      )}
    </div>
  );
}

// Manda a situação do bairro (grupo do WhatsApp, por exemplo). No celular abre o menu de
// compartilhar do sistema; no computador copia o texto com o link.
export default function PaginaAgua() {
  const { relatos, erro } = useRelatos('agua');
  const [foco, ver] = useVer();
  const bairros = useMemo(() => quadro(relatos ?? []), [relatos]);
  const semAgua = bairros.filter((b) => b.status !== 'voltou').length;
  const outros = (relatos ?? []).filter((r) => !FALTA.has(r.subtype));

  return (
    <PaginaArea area="agua">
      <CabecalhoArea
        area="agua"
        erro={erro}
        titulo="Tem água na sua rua?"
        texto="Quem mora aqui avisa quando a água falta, chega fraca ou vem suja. Abaixo, bairro a bairro, onde faltou na última semana e onde já voltou."
        aoVivo={relatos ? (semAgua ? `${semAgua} ${semAgua === 1 ? 'bairro segue' : 'bairros seguem'} sem água ou com água fraca, pelos relatos da última semana.` : 'Nenhum bairro sem água pelos relatos da última semana.') : 'Carregando…'}
      />

      <Secao rotulo="Seu bairro" titulo="Acompanhe o seu bairro">
        {relatos ? <MeuBairro relatos={relatos} aoVer={ver} /> : <div className="shimmer h-40 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Agora" titulo="Quadro da semana" texto="Do relato mais recente para o mais antigo. O nível de cada caixa d’água mostra a situação: vazia é falta, pela metade é água fraca, cheia é que voltou. Passou por lá? Diga se continua.">
        {erro ? <p className="text-sm text-ink-muted">Não deu para carregar agora. Tente de novo em instantes.</p>
          : relatos === null ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="shimmer h-48 rounded-2xl" />)}</div>
          : bairros.length ? <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-4">{bairros.map((b) => <li key={b.nome} className="min-w-0"><Tanque b={b} aoVer={ver} /></li>)}</ul>
          : <Vazio area="agua" texto="Nenhum bairro com falta d’água relatada na última semana. Ficou sem água? Avise: um relato ajuda a mostrar se é só na sua casa ou no bairro todo." />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde a comunidade relatou">
        <MapaServico relatos={relatos} area="agua" foco={foco} />
      </Secao>

      <Secao rotulo="Últimos 30 dias" titulo="Dias sem água, bairro por bairro" texto="Rodízio e falta que se repetem viram linha cheia. Leve isso à SAAEC ou à Ouvidoria: não é um dia, é um padrão.">
        {relatos ? <Calendario relatos={relatos} /> : <div className="shimmer h-40 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Horário" titulo="Que horas a água some" texto="Pela hora que quem relatou informou. Se a falta se concentra num horário, é isso que vale levar à SAAEC.">
        {relatos ? <HorasDaFalta relatos={relatos} /> : <div className="shimmer h-44 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Padrões" titulo="O que se repete" texto="Bairros que ficam sem água no mesmo horário, ou no mesmo dia da semana, em dias diferentes. Conta dias, não relatos: dez pessoas no mesmo dia contam como um.">
        {relatos ? <PadroesDaArea area="agua" relatos={relatos} vazio="Nenhum padrão ainda: é preciso falta relatada no mesmo horário ou dia da semana em pelo menos 3 dias." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Vazamento e qualidade" titulo="Água suja, vazamento e carro-pipa">
        <p className="mb-5 max-w-2xl rounded-2xl border border-white/10 bg-white/[.03] p-4 text-sm leading-relaxed">
          <span className="font-semibold">Água com cor, cheiro ou gosto estranho:</span> não beba nem use para cozinhar sem ferver ou filtrar, e avise
          a SAAEC no mesmo dia. Se mais casas da rua estiverem assim, diga isso no relato.
        </p>
        {relatos && <ListaRelatos relatos={outros} aoVer={ver} vazio="Nenhum vazamento ou problema de qualidade relatado no período." />}
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem reclamar, em ordem" texto="A SAAEC é o serviço de água do próprio município. Se ela não resolver, suba um degrau.">
        <EscadaReclamacao passos={[
          { orgao: 'saaec', quando: 'Primeiro: avise a SAAEC e anote o protocolo.' },
          { orgao: 'ouvidoria', quando: 'Sem resposta em alguns dias: Ouvidoria da Prefeitura, com o protocolo.' },
          { orgao: 'arce', quando: 'Se nada mudar: a ARCE, agência reguladora do Ceará, recebe reclamação de saneamento.' },
          { orgao: 'mpce', quando: 'Falta que atinge muita gente e ninguém resolve: Ministério Público.' },
        ]} />
      </Secao>
    </PaginaArea>
  );
}
