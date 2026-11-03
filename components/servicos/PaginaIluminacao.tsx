'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AREAS, ORGAOS, type Pergunta } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { Carregando, CabecalhoArea, Estado, EuTambem, NoSeuBairro, OpcoesBairro, PaginaArea, PertoDeVoce, PontosQueVoltam, QuemResolve, Secao, TempoDeResposta, Vazio, VotoSituacao, metros } from './pecas';
import { aberto, diasDesde, haQuanto, hojeIso, useMeuBairro, useRelatos, type Relato } from './useRelatos';

// Mesmo poste, de novo: relatos com o mesmo número de plaqueta (só os dígitos contam, "Nº 10.432"
// e "10432" são o mesmo poste). É mais preciso que a distância: dois postes vizinhos não se misturam.
function MesmoPoste({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const m = new Map<string, Relato[]>();
  for (const r of relatos) {
    const n = r.detalhes.plaqueta?.replace(/\D/g, '');
    // mesmo número em bairros diferentes é engano de digitação, não o mesmo poste
    if (n && n.length >= 3) { const k = `${n}|${r.neighborhood}`, g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  }
  // conta as vezes que APAGOU: um relato novo só abre outra vez depois que o anterior foi
  // resolvido (a mesma regra do "conserto que não durou"). Vizinhos relatando a mesma lâmpada
  // ainda apagada, em dias seguidos, são uma vez só.
  const noites = (rs: Relato[]) => {
    let vezes = 0, fim: string | null = null;
    for (const r of [...rs].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
      if (!vezes || (fim && r.occurred_on >= fim)) { vezes++; fim = null; }
      if (r.resolvido_em && (!fim || r.resolvido_em > fim)) fim = r.resolvido_em;
    }
    return vezes;
  };
  const postes = [...m.entries()].filter(([, rs]) => noites(rs) > 1).sort((a, b) => noites(b[1]) - noites(a[1])).slice(0, 6);
  if (!postes.length) return null;
  return (
    <ul className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {postes.map(([chave, rs]) => {
        const n = chave.split('|')[0];
        const ordem = [...rs].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
        return (
          <li key={chave} className="min-w-0">
            <button type="button" onClick={() => aoVer(ordem[0])} className="noite-cartao flex w-full items-center gap-4 rounded-3xl border border-white/8 p-4 text-left">
              <span className="text-center">
                <span className="block text-3xl font-extrabold leading-none tabular-nums text-(--area-tinta)">{noites(rs)}</span>
                <span className="mt-1 block text-[11px] font-semibold text-ink-muted">vezes</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold tabular-nums">Plaqueta {n}</span>
                <span className="block truncate text-xs text-ink-muted">{ordem[0].neighborhood} · o primeiro {haQuanto(ordem.at(-1)!.occurred_on)}, o último {haQuanto(ordem[0].occurred_on)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Já relataram este poste? Pelo número da plaqueta (só os dígitos, como em "Mesmo poste"). Se o
// poste já está no mapa, quem passa diz se continua apagado (soma ao relato, em vez de repetir);
// se não está, o relato abre com a plaqueta preenchida.
const PLAQUETA = (AREAS.iluminacao.perguntas as readonly Pergunta[]).find((p) => p.id === 'plaqueta')?.formato?.padrao;
const ACESA = 'Lâmpada acesa de dia';
// o mesmo poste: pela plaqueta no bairro (como em MesmoPoste); sem plaqueta, pelo ponto público do mapa
const ponto = (r: Relato) => {
  const n = r.detalhes.plaqueta?.replace(/\D/g, '');
  return n && n.length >= 3 ? `${n}|${r.neighborhood}` : `${r.lat},${r.lng}`;
};
// o relato abre com a plaqueta como foi digitada, se o servidor aceita; senão, só os números; senão, sem
const RELATAR_POSTE = (digitado: string, numeros: string) => {
  const plaqueta = [digitado, numeros].find((v) => PLAQUETA?.test(v));
  return `/relatar?${new URLSearchParams({ area: 'iluminacao', tipo: 'Lâmpada apagada à noite', ...(plaqueta ? { plaqueta } : {}) })}`;
};
function BuscaPoste({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [texto, setTexto] = useState('');
  const n = texto.replace(/\D/g, '');
  const achados = n.length >= 3 ? relatos.filter((r) => r.detalhes.plaqueta?.replace(/\D/g, '') === n).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)) : [];
  // o mesmo número em bairros diferentes é engano de digitação (ver MesmoPoste): aí quem decide
  // qual é o poste é a pessoa, abrindo no mapa; o voto direto fica só quando é um bairro só
  const bairros = new Set(achados.map((r) => r.neighborhood)).size;
  // "acesa de dia" não é poste apagado: o voto "já acendeu" empurraria para resolvido um problema que segue
  const apagado = bairros === 1 ? achados.find((r) => aberto(r) && r.subtype !== ACESA) : undefined;
  const acesa = bairros === 1 && !apagado && achados.some((r) => aberto(r) && r.subtype === ACESA);
  const status = n.length < 3 ? 'Digite pelo menos 3 números.'
    : !achados.length ? `Ninguém relatou o poste ${n} nos últimos 6 meses.`
    : bairros > 1 ? `O número ${n} aparece em ${bairros} bairros. Abra no mapa o do seu para dizer se continua apagado.`
    : apagado ? `O poste ${n} já está no mapa e segue apagado.`
    : acesa ? `O poste ${n} está no mapa como aceso de dia.`
    : `O poste ${n} foi relatado e já voltou a acender.`;
  return (
    <div className="card p-5 md:p-6">
      <label htmlFor="busca-plaqueta" className="text-sm font-semibold">Número da plaqueta</label>
      <input id="busca-plaqueta" value={texto} onChange={(e) => setTexto(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={15} placeholder="Ex.: 10432" className="field max-w-xs tabular-nums" />
      <p role="status" className={`mt-4 text-sm ${achados.length ? 'font-semibold' : 'text-ink-muted'}`}>{status}</p>
      {achados.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {achados.slice(0, 4).map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => aoVer(r)} className="noite-cartao flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 px-4 py-3 text-left">
                <span className="min-w-0"><span className="block truncate text-sm font-semibold">{r.subtype}</span><span className="block truncate text-xs text-ink-muted">{r.neighborhood} · {haQuanto(r.occurred_on)}</span></span>
                <Estado r={r} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {apagado && <VotoSituacao key={apagado.id} id={apagado.id} continua="Continua apagado" resolveu="Já acendeu" className="mt-4 max-w-sm" />}
      {n.length >= 3 && !apagado && <Link href={RELATAR_POSTE(texto.trim(), n)} className="btn-area mt-4">{bairros > 1 ? 'Não é nenhum desses: relatar' : achados.length ? 'Apagou de novo: relatar' : 'Relatar este poste'}</Link>}
    </div>
  );
}

// Trechos no escuro: vários pontos apagados perto um do outro (até 300 m), ou um relato que diz que a rua
// toda apagou. Um poste queimado é incômodo; um trecho inteiro é onde a rua fica perigosa à noite.
// Conta PONTOS distintos do mapa (o ponto público é arredondado): dois vizinhos relatando o mesmo poste
// são um ponto só. A ordem é de tempo (o relato mais recente primeiro), nunca ranking de bairro.
const peso = (r: Relato) => (r.subtype === 'Rua sem iluminação' || r.detalhes.postes === 'A rua toda' ? 3 : r.detalhes.postes === '2 a 5' ? 2 : 1);
function TrechosNoEscuro({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const grupos: Relato[][] = [];
  for (const r of [...relatos].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))) {
    const g = grupos.find((g) => metros(g[0], r) <= 300);
    if (g) g.push(r); else grupos.push([r]);
  }
  const trechos = grupos.map((g) => ({ g, pontos: new Set(g.map((r) => `${r.lat},${r.lng}`)).size, ruaToda: g.some((r) => peso(r) === 3) }))
    .filter((t) => t.pontos >= 2 || t.g.some((r) => peso(r) >= 2)).slice(0, 6);
  if (!trechos.length) return <p className="text-sm text-ink-muted">Nenhum trecho com vários pontos apagados em aberto agora.</p>;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {trechos.map(({ g, pontos, ruaToda }) => {
        const bairros = [...new Set(g.map((r) => r.neighborhood))];
        const luzes = Math.min(8, Math.max(pontos, ...g.map(peso)));
        return (
          <li key={g[0].id} className="min-w-0">
            <button type="button" onClick={() => aoVer(g[0])} className="noite-cartao flex h-full w-full flex-col gap-2 rounded-3xl border border-white/8 p-4 text-left">
              {/* as luzes da rua apagando uma depois da outra */}
              <span className="flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: luzes }, (_, i) => <span key={i} className="luz-apaga size-2.5 rounded-full" style={{ animationDelay: `${300 + i * 260}ms` }} />)}
              </span>
              <span className="text-sm font-semibold">{bairros.slice(0, 2).join(' e ')}{bairros.length > 2 ? ` e mais ${bairros.length - 2}` : ''}</span>
              <span className="text-xs text-ink-muted">
                {ruaToda ? 'Quem relatou disse que a rua toda está apagada' : `${pontos} ${pontos === 1 ? 'ponto apagado' : 'pontos apagados'} a menos de 300 m um do outro`}, o último {haQuanto(g[0].occurred_on)}. Ver no mapa
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// A energia caiu aí? No seu bairro: se alguém relatou queda hoje, um toque soma ("aqui também caiu");
// o contato da Enel à mão (é ela que religa); e a hora em que a energia costuma cair ali, pelo padrão.
// Carregando ou com a carga falhada, não diz "ninguém relatou": não sabe.
const ENERGIA = new Set(['Falta de energia', 'Energia oscilando']);
function EnergiaCaiu({ relatos, erro, aoVer }: { relatos: Relato[] | null; erro: boolean; aoVer: (r: Relato) => void }) {
  const [meu, escolher] = useMeuBairro();
  const enel = ORGAOS.enel;
  const quedas = (relatos ?? []).filter((r) => ENERGIA.has(r.subtype) && r.neighborhood === meu);
  const deHoje = quedas.filter((r) => r.occurred_on === hojeIso()).sort((a, b) => b.confirmacoes - a.confirmacoes);
  const pessoas = deHoje.reduce((s, r) => s + 1 + r.confirmacoes, 0);
  const dias = new Set(quedas.filter((r) => diasDesde(r.occurred_on) < 28).map((r) => r.occurred_on)).size;
  // os padrões varrem todos os relatos: só quando os relatos ou o bairro mudam
  const hora = useMemo(() => (meu && relatos ? padroesDaArea('iluminacao', relatos).find((p) => p.chave === meu && p.tipo === 'hora') : undefined), [relatos, meu]);
  return (
    <div className="card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label htmlFor="bairro-energia" className="text-sm font-semibold">Seu bairro</label>
        <select id="bairro-energia" value={meu} onChange={(e) => escolher(e.target.value)} className="field !mt-0 !w-auto max-w-full min-w-0 !py-1.5 text-sm">
          <option value="">Escolha</option>
          <OpcoesBairro relatos={relatos ?? []} atual={meu} />
        </select>
      </div>
      {/* montado desde o início e fora do bloco do bairro: uma região de aviso que nasce junto com o
          texto não é anunciada pelo leitor de tela */}
      <p role="status" className={meu ? 'mt-5 text-lg font-bold' : 'sr-only'}>
        {meu && (!relatos ? 'Carregando…' : erro ? 'Não deu para carregar os relatos agora.' : deHoje.length ? `Hoje a energia caiu aqui, ${pessoas === 1 ? 'diz 1 pessoa' : `dizem ${pessoas} pessoas`}` : 'Ninguém relatou queda de energia aqui hoje')}
      </p>
      {meu && (
        <div key={meu}>
          {relatos && !erro && (
            <p className="mt-1 text-sm text-ink-muted">
              {dias ? `Nas últimas 4 semanas, a energia caiu ou oscilou aqui em ${dias} ${dias === 1 ? 'dia' : 'dias'}${hora ? `, quase sempre ${hora.quando}` : ''}.` : 'Nenhuma queda relatada aqui nas últimas 4 semanas.'}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            {/* quem religa é a Enel: o relato aqui não chega a ela, a ligação sim */}
            <a href={enel.href} className="btn-area">Ligar para a Enel · {enel.contato}</a>
            {enel.extra && <a href={enel.extra.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">{enel.extra.rotulo}<span className="sr-only"> (abre em outra aba)</span></a>}
            {relatos && !erro && (deHoje.length
              ? <><EuTambem r={deHoje[0]} rotulo="Aqui também caiu" /><button type="button" onClick={() => aoVer(deHoje[0])} className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Ver no mapa</button></>
              : <Link href={`/relatar?${new URLSearchParams({ area: 'iluminacao', bairro: meu, tipo: 'Falta de energia' })}`} className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Relatar a queda</Link>)}
          </div>
        </div>
      )}
    </div>
  );
}

const RESPONSAVEL: Record<string, string> = { iluminacao_publica: 'Lâmpada e poste (Prefeitura)', iluminacao_energia: 'Energia (Enel)' };

// Iluminação: a página é noite. Os pontos brilham como lâmpadas e a lista conta noites no escuro.
export default function PaginaIluminacao() {
  const { relatos, erro } = useRelatos('iluminacao');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // um poste com três relatos de vizinhos é um ponto no escuro, não três: fica o relato mais antigo
  // (é dele que as noites contam)
  const vistos = new Set<string>();
  const escuro = rs.filter((r) => r.category === 'iluminacao_publica' && r.subtype !== ACESA && aberto(r))
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
    .filter((r) => !vistos.has(ponto(r)) && !!vistos.add(ponto(r))).slice(0, 9);

  const pontosAbertos = new Set(rs.filter((r) => r.category === 'iluminacao_publica' && aberto(r)).map(ponto)).size;

  return (
    <PaginaArea area="iluminacao" className="noite">
      <div aria-hidden="true" className="estrelas pointer-events-none absolute inset-x-0 top-0 -z-10 h-[700px]" />
      <CabecalhoArea
        area="iluminacao"
        erro={erro}
        titulo={<>A rua <span className="lampada">apagou</span>?</>}
        texto="Lâmpada de poste queimada, rua inteira no escuro, luz acesa de dia, fio caído. No Crato, a lâmpada do poste é com a Prefeitura; a falta de luz em casa, com a Enel."
        aoVivo={relatos ? (pontosAbertos ? `${pontosAbertos} ${pontosAbertos === 1 ? 'ponto' : 'pontos'} de iluminação em aberto` : 'nenhum ponto de iluminação em aberto') : 'carregando…'}
      />

      <Secao id="mapa-area" rotulo="Mapa da noite" titulo="Onde a cidade apagou">
        <MapaServico relatos={relatos} area="iluminacao" foco={foco} variante="noite" />
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#FDE68A]"><span className="sr-only">Amarelo</span></dt>
            <dd><span className="font-semibold">Iluminação da rua.</span> <span className="text-ink-muted">Lâmpada, luminária, poste: Prefeitura (Seinfra).</span></dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#F59E0B]"><span className="sr-only">Laranja</span></dt>
            <dd><span className="font-semibold">Energia elétrica.</span> <span className="text-ink-muted">Falta de luz, fio caído: Enel.</span></dd>
          </div>
        </dl>
      </Secao>

      <Secao rotulo="No escuro há mais tempo" titulo="Noites sem luz, contadas" texto="Desde o dia do relato, enquanto ninguém disser que voltou.">
        {relatos && (escuro.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {escuro.map((r, i) => {
              // relatado hoje já é uma noite no escuro (a de hoje); de ontem, duas (a de ontem e a de hoje)
              const n = diasDesde(r.occurred_on) + 1;
              return (
                <li key={r.id} className="rise min-w-0" style={{ animationDelay: `${i * 50}ms` }}>
                  <button type="button" onClick={() => ver(r)} className="noite-cartao flex w-full items-center gap-4 rounded-3xl border border-white/8 p-4 text-left">
                    <span className="text-center">
                      <span className="block text-3xl font-extrabold leading-none tabular-nums text-(--area-tinta)">{n}</span>
                      <span className="mt-1 block text-[11px] font-semibold text-ink-muted">noite{n === 1 ? '' : 's'}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="truncate text-sm font-semibold">{r.neighborhood}</span><Estado r={r} /></span>
                      <span className="block truncate text-xs text-ink-muted">{r.subtype}{r.detalhes.postes ? ` · ${r.detalhes.postes === '1' ? '1 poste' : r.detalhes.postes === '2 a 5' ? '2 a 5 postes' : r.detalhes.postes.toLowerCase()}` : ''}</span>
                      {r.detalhes.plaqueta && <span className="mt-1 block text-[11px] tabular-nums text-ink-muted">Plaqueta {r.detalhes.plaqueta}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Vazio area="iluminacao" texto="Nenhuma rua apagada em aberto. Se a sua está no escuro, relate: com o número da plaqueta do poste, a equipe acha mais rápido." />)}
      </Secao>

      <Secao rotulo="Energia agora" titulo="A energia caiu aí?" texto="Falta de luz em casa é com a Enel, que religa. Aqui você vê se os vizinhos também ficaram sem energia hoje, e em que hora ela costuma cair no seu bairro.">
        <EnergiaCaiu relatos={relatos} erro={erro} aoVer={ver} />
      </Secao>

      <Secao rotulo="Trechos" titulo="Trechos no escuro" texto="Vários pontos apagados perto um do outro, ou uma rua inteira sem luz. É onde andar à noite fica perigoso, e o que mais pesa num pedido de conserto à Seinfra.">
        {relatos ? <TrechosNoEscuro relatos={rs.filter((r) => r.category === 'iluminacao_publica' && r.subtype !== 'Lâmpada acesa de dia' && aberto(r))} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="No escuro, perto de você" texto="Poste apagado, rua sem luz, fio caído: o que está em aberto a até 1 km de onde você está agora. Para escolher o caminho de volta para casa.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Lâmpada acesa de dia')} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Este poste" titulo="Já relataram este poste?" texto="Digite o número da plaqueta. Se o poste já está no mapa, diga que continua apagado em vez de relatar de novo: um relato com mais gente pesa mais.">
        {relatos ? <BuscaPoste relatos={rs.filter((r) => r.category === 'iluminacao_publica')} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Seu bairro" titulo="Apagou no seu bairro?">
        {relatos ? <NoSeuBairro erro={erro} relatos={rs} aoVer={ver} vazio="Nenhum ponto de iluminação ou energia em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Postes que voltam" titulo="Postes que apagam de novo" texto="Primeiro, o mesmo poste relatado mais de uma vez (pelo número da plaqueta); depois, lugares com mais de um relato a menos de 200 metros. Lâmpada trocada que volta a queimar costuma ser problema na fiação ou no reator, não na lâmpada.">
        {relatos && <MesmoPoste relatos={rs.filter((r) => r.category === 'iluminacao_publica')} aoVer={ver} />}
        {relatos ? <PontosQueVoltam relatos={rs.filter((r) => r.category === 'iluminacao_publica')} aoVer={ver} vazio="Nenhum lugar com relatos repetidos a menos de 200 metros." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Energia" titulo="Quedas de energia que se repetem" texto="Bairros em que a energia cai ou oscila por volta da mesma hora em pelo menos 3 dos últimos 30 dias. Energia nas casas é com a Enel; esse histórico ajuda a reclamar na ARCE.">
        {relatos ? <PadroesDaArea area="iluminacao" relatos={rs} vazio="Nenhum padrão de queda de energia ainda." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quem volta a acender mais rápido" texto="Do relato até a luz voltar, entre os casos já resolvidos. Lâmpada do poste é da Prefeitura; energia nas casas, da Enel.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => RESPONSAVEL[r.category]} ordem={Object.values(RESPONSAVEL)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao rotulo="Plaqueta" titulo="Ache a plaqueta do poste" texto="É o número que a equipe usa para chegar ao poste certo. Com ele no relato, o conserto não depende de alguém procurar rua por rua.">
        <div className="card flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center">
          <svg viewBox="0 0 120 160" className="h-40 w-auto shrink-0 text-ink-muted" aria-hidden="true">
            <path d="M52 156V40a14 14 0 0 1 14-14h34v8H66a6 6 0 0 0-6 6v116Z" fill="currentColor" opacity=".55" />
            <path d="M88 34h28l-6 14H94Z" fill="#FDE68A" />
            <rect x="44" y="96" width="24" height="16" rx="2" fill="#FDE68A" />
            <path d="M48 101h16M48 106h10" stroke="#0B0E12" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M36 150h40" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity=".55" />
          </svg>
          <ol className="space-y-2 text-sm leading-relaxed">
            <li><span className="font-semibold">1.</span> Procure a placa pequena com números presa ao poste.</li>
            <li><span className="font-semibold">2.</span> Anote o que estiver escrito nela. Uma foto da placa também serve.</li>
            <li><span className="font-semibold">3.</span> No relato, escreva o número no campo da plaqueta.</li>
          </ol>
        </div>
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Lâmpada ou energia?">
        <QuemResolve
          pergunta="O que aconteceu?"
          opcoes={[
            { rotulo: 'Lâmpada do poste', orgaos: ['seinfra', 'ouvidoria'], nota: 'A iluminação pública do Crato é da Prefeitura, paga pela contribuição de iluminação que vem na conta de luz. Anote o número da plaqueta do poste.' },
            { rotulo: 'Falta de luz em casa', orgaos: ['enel', 'arce'], nota: 'Energia nas casas é com a Enel. Se não resolver, a ARCE regula a distribuidora.' },
            { rotulo: 'Fio caído', orgaos: ['bombeiros', 'enel'], nota: 'Não chegue perto: fio caído pode estar energizado. Ligue primeiro, relate depois.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
