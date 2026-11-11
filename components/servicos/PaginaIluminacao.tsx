'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AREAS, ORGAOS, type Pergunta } from '@/lib/areas';
import { horaNoCrato } from '@/lib/cities';
import { NO_ESCURO, consertosQueVoltaram, gradeDePontos, numeroPoste } from '@/lib/padroes';
import { acharBairro } from '@/lib/bairros';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { AlertaRisco, Carregando, CabecalhoArea, CartaoRelato, Compartilhar, Estado, EuTambem, ListaRelatos, NoSeuBairro, OpcoesBairro, PaginaArea, PerguntasRapidas, PertoDeVoce, QuemResolve, Secao, TempoDeResposta, Vazio, VotoSituacao, metros } from './pecas';
import { aberto, diasDesde, haQuanto, hojeIso, soUmaCasa, useMeuBairro, useRelatos, type Relato } from './useRelatos';

// Mesmo poste, de novo: relatos com o mesmo número de plaqueta. É mais preciso que a distância: dois
// postes vizinhos não se misturam.
// AB-1043 e CD-1043 são postes diferentes: as letras entram na conta
const poste = (t?: string) => { const n = numeroPoste(t); return n.length >= 3 ? `${t!.replace(/[^A-Za-z]/g, '').toUpperCase()}${n}` : ''; };
// quantas vezes APAGOU: um relato novo só abre outra vez depois que o anterior foi resolvido (a mesma regra do
// "conserto que não durou"). Vizinhos relatando a mesma lâmpada ainda apagada, em dias seguidos, são uma vez só.
const noites = (rs: Relato[]) => {
  let vezes = 0, fim: string | null = null;
  for (const r of [...rs].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
    if (!vezes || (fim && r.occurred_on > fim)) { vezes++; fim = null; }
    if (r.resolvido_em && (!fim || r.resolvido_em > fim)) fim = r.resolvido_em;
  }
  return vezes;
};
function postesQueVoltam(relatos: Relato[]) {
  const m = new Map<string, Relato[]>();
  // a mesma conta do resto da página: "10432" é "CE-10432", se no bairro só houver uma. Mesmo número em bairros diferentes é engano de digitação
  const chave = chaveDoPoste(relatos);
  for (const r of relatos) {
    if (poste(r.detalhes.plaqueta)) { const k = chave(r), g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  }
  // o que voltou a apagar mais recentemente primeiro: por número de vezes, a lista virava ranking de lugares
  const ultimo = (rs: Relato[]) => rs.reduce((u, r) => (r.occurred_on > u ? r.occurred_on : u), '');
  return [...m.entries()].filter(([, rs]) => noites(rs) > 1).sort((a, b) => ultimo(b[1]).localeCompare(ultimo(a[1]))).slice(0, 6);
}
function MesmoPoste({ postes, aoVer }: { postes: [string, Relato[]][]; aoVer: (r: Relato) => void }) {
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
                <span className="mt-1 block text-[0.6875rem] font-semibold text-ink-muted">vezes</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold tabular-nums">Plaqueta {n}</span>
                <span className="block break-words text-xs text-ink-muted">{ordem[0].neighborhood} · o primeiro {haQuanto(ordem.at(-1)!.occurred_on)}, o último {haQuanto(ordem[0].occurred_on)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Sem plaqueta: relatado perto de um ponto que já tinha sido consertado. Dois vizinhos relatando a mesma lâmpada,
// que nunca acendeu, em dias diferentes não são "apagou de novo" (a mesma regra de MesmoPoste).
function ApagouDeNovo({ pares, aoVer }: { pares: ReturnType<typeof consertosQueVoltaram<Relato>>; aoVer: (r: Relato) => void }) {
  if (!pares.length) return null;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {pares.map(({ novo, dias }) => (
        <li key={novo.id} className="min-w-0">
          <CartaoRelato r={novo} aoVer={aoVer} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">Apagou {dias} {dias === 1 ? 'dia' : 'dias'} depois de voltar a acender perto dali</span>} />
        </li>
      ))}
    </ul>
  );
}

// Já relataram este poste? Pelo número da plaqueta (só os dígitos, como em "Mesmo poste"). Se o
// poste já está no mapa, quem passa diz se continua apagado (soma ao relato, em vez de repetir);
// se não está, o relato abre com a plaqueta preenchida.
const PLAQUETA = (AREAS.iluminacao.perguntas as readonly Pergunta[]).find((p) => p.id === 'plaqueta')?.formato?.padrao;
const ACESA = 'Lâmpada acesa de dia';
// Um jeito só de contar postes, no topo, nas noites e nos trechos (eram duas contas, e a página dizia 5, 3 e 2).
// A mesma plaqueta no bairro é um poste; "10432" é "CE-10432", se no bairro só houver uma com esse número;
// sem plaqueta, quem está no ponto do mapa de uma plaqueta é esse poste; sem nenhuma, o ponto do mapa.
const chaveDoPoste = (rs: Relato[]) => {
  const comLetra = new Map<string, Set<string>>();
  for (const r of rs) { const p = poste(r.detalhes.plaqueta), n = numeroPoste(r.detalhes.plaqueta); if (p && p !== n) { const k = `${n}|${r.neighborhood}`; comLetra.set(k, (comLetra.get(k) ?? new Set()).add(p)); } }
  const nome = (r: Relato) => { const p = poste(r.detalhes.plaqueta), n = numeroPoste(r.detalhes.plaqueta), l = comLetra.get(`${n}|${r.neighborhood}`); return p && p === n && l?.size === 1 ? [...l][0] : p; };
  const daCelula = new Map<string, string>();
  for (const r of rs) { const p = nome(r), c = `${r.lat},${r.lng}`; if (p && !daCelula.has(c)) daCelula.set(c, `${p}|${r.neighborhood}`); }
  return (r: Relato) => { const p = nome(r); return p ? `${p}|${r.neighborhood}` : daCelula.get(`${r.lat},${r.lng}`) ?? `${r.lat},${r.lng}`; };
};
const porPoste = (rs: Relato[]) => {
  const chave = chaveDoPoste(rs);
  const m = new Map<string, Relato[]>();
  for (const r of rs) { const k = chave(r), g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  return [...m.values()];
};
// Mais de 30 dias sem ninguém confirmar, nem em outro relato do mesmo poste: pode já ter voltado. Fica nas noites, com o aviso, e fora do que diz "agora"
const confirmado = (g: Relato[]) => g.some((r) => diasDesde(r.occurred_on) <= 30 || r.votos_aberto > 0 || r.confirmacoes > 0);
// A Prefeitura pede isto para abrir o chamado (Carta de Serviços): a conversa já abre com os campos. O que a pessoa escreve não passa por este site
const chamadoDaLampada = (plaqueta = '') => `${ORGAOS.iluminacaoPublica.href}?text=${encodeURIComponent(`Quero abrir um chamado de iluminação pública.\nRua: \nNúmero mais perto: \nPonto de referência: \nPlaqueta do poste: ${plaqueta}\nRG: \nCPF: \nTelefone: `)}`;
// o relato abre com a plaqueta como foi digitada, se o servidor aceita; senão, só os números; senão, sem
const RELATAR_POSTE = (digitado: string, numeros: string) => {
  const plaqueta = [digitado, numeros].find((v) => PLAQUETA?.test(v));
  return `/relatar?${new URLSearchParams({ area: 'iluminacao', tipo: 'Lâmpada apagada à noite', ...(plaqueta ? { plaqueta } : {}) })}`;
};
function BuscaPoste({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [texto, setTexto] = useState('');
  const n = numeroPoste(texto);
  const achados = n.length >= 3 ? relatos.filter((r) => numeroPoste(r.detalhes.plaqueta) === n).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)) : [];
  // o mesmo número em bairros diferentes é engano de digitação (ver MesmoPoste), e AB-1043 e CD-1043 são dois postes: aí quem
  // decide qual é o poste é a pessoa, abrindo no mapa; o voto direto fica só quando é um poste só
  const postes = porPoste(achados).length;
  // "acesa de dia" e poste danificado não são poste apagado: o voto "já acendeu" fecharia um problema que segue
  const apagado = postes === 1 ? achados.find((r) => aberto(r) && NO_ESCURO.has(r.subtype)) : undefined;
  const danificado = postes === 1 && !apagado ? achados.find((r) => aberto(r) && r.subtype !== ACESA) : undefined;
  const acesa = postes === 1 && !apagado && !danificado ? achados.find((r) => aberto(r) && r.subtype === ACESA) : undefined;
  const status = n.length < 3 ? 'Digite pelo menos 3 números.'
    : !achados.length ? `Ninguém relatou o poste ${n} nos últimos 6 meses.`
    : postes > 1 ? `O número ${n} aparece em ${postes} postes. Abra no mapa o seu para dizer se continua apagado.`
    : apagado ? `O poste ${n} já está no mapa como apagado.`
    : danificado ? `O poste ${n} está no mapa como danificado.`
    : acesa ? `O poste ${n} foi relatado como aceso de dia. O mapa da noite não mostra esse tipo.`
    : achados.some((r) => NO_ESCURO.has(r.subtype)) ? `O poste ${n} foi relatado e já voltou a acender.` : `O poste ${n} foi relatado e o problema já se resolveu.`;
  return (
    <div className="card p-5 md:p-6">
      <label htmlFor="busca-plaqueta" className="text-sm font-semibold">Número da plaqueta</label>
      <input id="busca-plaqueta" value={texto} onChange={(e) => setTexto(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={15} placeholder="Ex.: 10432" className="field max-w-xs tabular-nums" />
      <p role="status" className={`mt-4 text-sm ${achados.length ? 'font-semibold' : 'text-ink-muted'}`}>{status}</p>
      {achados.length > 0 && (
        <ul className="mt-3 grid grid-cols-1 gap-2">
          {achados.slice(0, 4).map((r) => (
            <li key={r.id} className="min-w-0">
              <button type="button" onClick={() => aoVer(r)} className="noite-cartao flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 px-4 py-3 text-left">
                <span className="min-w-0"><span className="block truncate text-sm font-semibold">{r.subtype}</span><span className="block truncate text-xs text-ink-muted">{r.neighborhood}{r.detalhes.plaqueta ? ` · plaqueta ${r.detalhes.plaqueta}` : ''} · {haQuanto(r.occurred_on)}</span></span>
                <Estado r={r} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {apagado && <VotoSituacao key={apagado.id} id={apagado.id} continua="Continua apagado" resolveu="Já acendeu" className="mt-4 max-w-sm" />}
      {danificado && <VotoSituacao key={danificado.id} id={danificado.id} continua="Continua assim" resolveu="Já consertaram" className="mt-4 max-w-sm" />}
      {acesa && <VotoSituacao key={acesa.id} id={acesa.id} continua="Continua aceso de dia" resolveu="Já apaga de dia" className="mt-4 max-w-sm" />}
      {n.length >= 3 && <a href={chamadoDaLampada(postes > 1 || /[a-z]/i.test(texto) ? texto.trim() : achados[0]?.detalhes.plaqueta ?? texto.trim())} target="_blank" rel="noopener noreferrer" className="mt-4 mr-5 inline-block py-1 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Abrir chamado deste poste</a>}
      {n.length >= 3 && !apagado && !acesa && <Link href={RELATAR_POSTE(texto.trim(), n)} className="btn-area mt-4">{postes > 1 ? 'Não é nenhum desses: relatar' : achados.some((r) => NO_ESCURO.has(r.subtype)) && !danificado ? 'Apagou de novo: relatar' : 'Relatar este poste'}</Link>}
    </div>
  );
}

// Trechos no escuro: vários pontos apagados perto um do outro (até 300 m), ou um relato que diz que a rua
// toda apagou. Um poste queimado é incômodo; um trecho inteiro é onde a rua fica perigosa à noite.
// Conta PONTOS distintos do mapa (o ponto público é arredondado): dois vizinhos relatando o mesmo poste
// são um ponto só. A ordem é de tempo (o relato mais recente primeiro), nunca ranking de bairro.
// "Rua sem iluminação" com "1 poste" respondido é um poste: o que a pessoa disse vale mais que o tipo
const peso = (r: Relato) => (r.detalhes.postes === 'A rua toda' || (r.subtype === 'Rua sem iluminação' && !r.detalhes.postes) ? 3 : r.detalhes.postes === '2 a 5' ? 2 : 1);
function trechosDe(relatos: Relato[]) {
  const grupos: Relato[][] = [];
  const grade = gradeDePontos<{ i: number; g: Relato[] }>();
  for (const r of [...relatos].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))) {
    const g = grade.perto(r).filter((x) => metros(x.g[0], r) <= 300).sort((a, b) => a.i - b.i)[0]?.g;
    if (g) g.push(r);
    else { const novo = [r]; grade.guarda(r, { i: grupos.length, g: novo }); grupos.push(novo); }
  }
  return grupos.map((g) => ({ g, pontos: porPoste(g).length, ruaToda: g.some((r) => peso(r) === 3) }))
    .filter((t) => t.pontos >= 2 || t.g.some((r) => peso(r) >= 2));
}
function TrechosNoEscuro({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const trechos = trechosDe(relatos);
  if (!trechos.length) return null;
  return (
    <>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {trechos.slice(0, 6).map(({ g, pontos, ruaToda }, i) => {
        const bairros = [...new Set(g.map((r) => r.neighborhood))];
        const luzes = Math.min(8, Math.max(pontos, ...g.map(peso)));
        return (
          // ponytail: chave pela posição: com a do relato, fechar o mais novo do trecho remontava o cartão e as luzes
          // apagavam de novo logo depois de "já acendeu". Trecho que some muda a ordem: aí replay é o menor problema
          <li key={i} className="min-w-0">
            <button type="button" onClick={() => aoVer(g[0])} className="noite-cartao flex h-full w-full flex-col gap-2 rounded-3xl border border-white/8 p-4 text-left">
              {/* as luzes da rua apagando uma depois da outra */}
              <span className="flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: luzes }, (_, k) => <span key={k} className="luz-apaga size-2.5 rounded-full" style={{ animationDelay: `${300 + k * 260}ms` }} />)}
              </span>
              <span className="text-sm font-semibold">{bairros.length > 2 ? `${bairros.slice(0, 2).join(', ')} e mais ${bairros.length - 2}` : bairros.join(' e ')}</span>
              <span className="text-xs text-ink-muted">
                {ruaToda ? 'Quem relatou disse que a rua toda está apagada' : pontos === 1 ? 'Quem relatou disse que de 2 a 5 postes estão apagados' : `${pontos} pontos apagados perto um do outro`}, o último {haQuanto(g[0].occurred_on)}. Ver no mapa
              </span>
            </button>
          </li>
        );
      })}
    </ul>
    {trechos.length > 6 && <p className="mt-3 text-sm text-ink-muted">Os 6 mais recentes, de {trechos.length} trechos. Os outros estão no mapa.</p>}
    </>
  );
}

// A energia caiu aí? No seu bairro: se alguém relatou queda hoje, um toque soma ("aqui também caiu");
// o contato da Enel à mão (é ela que religa); e a hora em que a energia costuma cair ali, pelo padrão.
// Carregando ou com a carga falhada, não diz "ninguém relatou": não sabe.
const ENERGIA = new Set(['Falta de energia', 'Energia oscilando']);
function EnergiaCaiu({ relatos, erro, aoVer }: { relatos: Relato[] | null; erro: boolean; aoVer: (r: Relato) => void }) {
  const [meu, escolher] = useMeuBairro();
  const enel = ORGAOS.enel;
  // o disjuntor de uma casa não é "a energia caiu aqui": outra pessoa votaria que voltou
  const quedas = (relatos ?? []).filter((r) => ENERGIA.has(r.subtype) && r.neighborhood === meu && !soUmaCasa(r));
  const hoje = quedas.filter((r) => r.occurred_on === hojeIso());
  // a queda das 23h30 não some à meia-noite: de manhã, a de ontem à noite ainda é a de agora. E a que os vizinhos dizem
  // que continua não some ao meio-dia: "Continua sem energia" sumia com a pessoa ainda no escuro
  // o voto não tem data: um "continua" de dias atrás deixava "há 6 dias, a energia caiu aqui". Até anteontem, como na água
  const daNoite = quedas.filter((r) => { const d = diasDesde(r.occurred_on); return (d === 1 && r.period === 'noite' && horaNoCrato() < '12:00') || (d >= 1 && d <= 2 && r.votos_aberto > r.votos_resolvido); });
  const agora = [...hoje, ...daNoite].filter(aberto).sort((a, b) => b.confirmacoes - a.confirmacoes);
  const pessoas = agora.reduce((s, r) => s + 1 + r.confirmacoes, 0);
  const verbo = agora.every((r) => r.subtype === 'Energia oscilando') ? 'oscilou' : 'caiu';
  const maisDias = Math.max(0, ...agora.map((r) => diasDesde(r.occurred_on)));
  const quando = agora.some((r) => r.occurred_on === hojeIso()) ? 'Hoje a energia' : maisDias > 2 ? `Há ${maisDias} dias, a energia` : maisDias === 2 ? 'Desde anteontem, a energia' : agora.some((r) => r.period !== 'noite') ? 'Desde ontem, a energia' : 'Desde ontem à noite, a energia';
  const dias = new Set(quedas.filter((r) => diasDesde(r.occurred_on) < 28).map((r) => r.occurred_on)).size;
  // os padrões varrem todos os relatos: só quando os relatos ou o bairro mudam
  const hora = useMemo(() => (meu && relatos ? padroesDaArea('iluminacao', relatos).find((p) => p.chave === meu && p.tipo === 'hora') : undefined), [relatos, meu]);
  // "quase sempre" só quando é verdade: 3 de 14 dias perto das 10h não é, nem 2 de 3 com o terceiro fora destas 4 semanas
  const naHora = hora ? hora.dias.filter((d) => diasDesde(d) < 28).length : 0;
  const costume = naHora >= 3 && dias ? (naHora / dias >= 0.8 ? 'quase sempre' : naHora / dias >= 0.6 ? 'na maioria das vezes' : '') : '';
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
        {meu && (erro ? 'Não deu para carregar os relatos agora.' : !relatos ? 'Carregando…' : agora.length ? `${quando} ${verbo} aqui, ${pessoas === 1 ? 'diz 1 pessoa' : `dizem ${pessoas} pessoas`}` : hoje.length ? `Hoje a energia ${hoje.every((r) => r.subtype === 'Energia oscilando') ? 'oscilou aqui e já parou' : 'caiu aqui e já voltou'}, ${hoje.length === 1 ? 'diz quem relatou' : 'dizem os vizinhos'}` : 'Ninguém relatou queda de energia aqui hoje')}
      </p>
      {meu && (
        <div key={meu}>
          {relatos && dias > 0 && (
            <p className="mt-1 text-sm text-ink-muted">
              Nas últimas 4 semanas, relataram queda ou oscilação aqui em {dias} {dias === 1 ? 'dia' : 'dias'}{costume ? `, ${costume} ${hora!.quando}` : ''}.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            {/* quem religa é a Enel: o relato aqui não chega a ela, a ligação sim */}
            <a href={enel.href} className="btn-area">Ligar para a Enel · {enel.contato}</a>
            {enel.extra && <a href={enel.extra.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">{enel.extra.rotulo}<span className="sr-only"> (abre em outra aba)</span></a>}
            {relatos && (agora.length
              ? <><EuTambem r={agora[0]} rotulo={`Aqui também ${verbo}`} /><button type="button" onClick={() => aoVer(agora[0])} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button></>
              : <Link href={`/relatar?${new URLSearchParams({ area: 'iluminacao', bairro: meu, tipo: 'Falta de energia' })}`} className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Relatar a queda</Link>)}
          </div>
          {/* quase toda queda passava em 7 dias sem ninguém fechar: com o voto, o prazo da Enel sai de dado de verdade */}
          {agora[0] && <VotoSituacao key={agora[0].id} id={agora[0].id} continua={verbo === 'oscilou' ? 'Continua oscilando' : 'Continua sem energia'} resolveu={verbo === 'oscilou' ? 'Parou de oscilar' : 'A energia voltou'} className="mt-4 max-w-sm" />}
        </div>
      )}
      {/* na primeira visita, sem bairro escolhido, "ligue para a Enel" vinha sem o número */}
      {!meu && <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3"><a href={enel.href} className="btn-area">Ligar para a Enel · {enel.contato}</a>{enel.extra && <a href={enel.extra.href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">{enel.extra.rotulo}<span className="sr-only"> (abre em outra aba)</span></a>}</div>}
      {/* Antes de relatar um bairro sem luz: um disjuntor ou um corte não é queda do bairro (REN 1.000/2021, art. 362) */}
      <div className="mt-5 rounded-2xl border border-white/8 p-4 text-sm leading-relaxed">
        <p className="font-semibold">Só na sua casa?</p>
        <p className="mt-1 text-ink-muted">Olhe o disjuntor, pergunte a um vizinho e veja se a Enel avisou de <a href="https://www.eneldistribuicao.com.br/ce/DesligamentoProgramado.aspx" target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline decoration-white/25 underline-offset-4 hover:decoration-current">desligamento programado</a>, que ela tem de publicar com 72 horas. Se for só a sua, ligue para a Enel. Cortaram sem você dever: a luz volta em até 4 horas, sem cobrar a religação, e vem um crédito na conta. Pagou conta atrasada: avise a Enel que pagou. São até 24 horas na cidade e 48 no sítio, contadas do aviso, se for em dia útil, das 8h às 18h; fora disso, das 8h do dia útil seguinte.</p>
        <a href="https://www2.aneel.gov.br/cedoc/ren20211000.html" target="_blank" rel="noopener noreferrer" className="mt-1 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">ANEEL, REN 1.000/2021, arts. 362, 365, 436 e 441</a>
      </div>
    </div>
  );
}

const RESPONSAVEL: Record<string, string> = { iluminacao_publica: 'Lâmpada e luminária (Prefeitura)', iluminacao_energia: 'Energia (Enel)' };

// Iluminação: a página é noite. Os pontos brilham como lâmpadas e a lista conta noites no escuro.
export default function PaginaIluminacao() {
  const { relatos, erro } = useRelatos('iluminacao');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // as luzes do trecho apagam quando a seção aparece, uma vez
  const trechosRef = useRef<HTMLDivElement>(null);
  // Até 4 relatos, uma lista e o mapa, e o que é desta página (as luzes do trecho, a energia) só se houver o que mostrar.
  // Sem relato nenhum, "nenhum poste apagado" soaria como notícia sobre a cidade.
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  const postesNoEscuro = porPoste(rs.filter((r) => NO_ESCURO.has(r.subtype) && aberto(r)));
  // o trecho é "onde andar à noite fica perigoso": o de 111 dias, sem ninguém confirmar, não pode dizer isso
  const noEscuroAgora = postesNoEscuro.filter(confirmado).flat();
  const temTrecho = trechosDe(noEscuroAgora).length > 0;
  const [trechosVistos, setTrechosVistos] = useState(false);
  useEffect(() => {
    const el = trechosRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setTrechosVistos(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
    // o nó dos trechos troca quando a página sai de "poucos": preso ao antigo, as luzes nunca apagariam
  }, [poucos, temTrecho]);
  // fio no chão é o que mais importa nesta página, e não é "ponto de iluminação": fica à vista, em cima
  // poste batido também cai e dá choque: estava no aviso do topo e fora daqui
  const fios = rs.filter((r) => (r.subtype === 'Fio caído ou baixo' || r.subtype === 'Poste batido ou torto') && aberto(r));
  // cinco vizinhos, o mesmo fio: um cartão só
  const fiosPorPonto = [...new Map(fios.map((r) => [`${r.lat},${r.lng}`, r])).values()];
  // um poste com três relatos de vizinhos é um ponto no escuro, não três: fica o relato mais antigo
  // (é dele que as noites contam)
  const escuro = postesNoEscuro.map((g) => ({ r: g.reduce((a, b) => (b.occurred_on < a.occurred_on ? b : a)), vivo: confirmado(g) }))
    // o que alguém confirmou vem antes: 8 dos 9 cartões diziam "ninguém confirmou", e o topo dizia outra coisa
    .sort((a, b) => Number(b.vivo) - Number(a.vivo) || a.r.occurred_on.localeCompare(b.r.occurred_on));
  const semConfirmar = new Set(postesNoEscuro.filter((g) => !confirmado(g)).flat().map((r) => r.id));

  const legendaNoite = (
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#FDE68A]"><span className="sr-only">Amarelo</span></dt>
            <dd><span className="font-semibold">Iluminação da rua.</span> <span className="text-ink-muted">Lâmpada e luminária: Prefeitura (Seinfra).</span></dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#F59E0B]"><span className="sr-only">Laranja</span></dt>
            <dd><span className="font-semibold">Energia elétrica.</span> <span className="text-ink-muted">Falta de luz, fio caído, poste batido: Enel.</span></dd>
          </div>
        </dl>
  );
  const secaoEnergia = (
      <Secao id="energia" rotulo="Energia agora" titulo="A energia caiu aí?" texto="Falta de luz em casa é com a Enel, que religa. Aqui você vê se os vizinhos também ficaram sem energia hoje e, quando há padrão, em que hora ela costuma cair no seu bairro.">
        <EnergiaCaiu relatos={relatos} erro={erro} aoVer={ver} />
      </Secao>
  );
  const secaoTrechos = (
      <Secao rotulo="Trechos" titulo="Trechos no escuro" texto="Vários pontos apagados perto um do outro, ou uma rua inteira sem luz. É onde andar à noite fica perigoso.">
        <div ref={trechosRef} data-visto={trechosVistos || undefined}>
          {relatos ? <TrechosNoEscuro relatos={noEscuroAgora} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
        </div>
      </Secao>
  );
  const pontosAbertos = porPoste(rs.filter((r) => r.category === 'iluminacao_publica' && aberto(r))).filter(confirmado).length;
  const postesDeNovo = useMemo(() => postesQueVoltam((relatos ?? []).filter((r) => NO_ESCURO.has(r.subtype))), [relatos]);
  // o poste com plaqueta já está em "Mesmo poste", não aparece duas vezes. Sem plaqueta, só até 30 dias: os 160 m cobrem uns 10 postes, e depois de meses
  // o mais provável é outra lâmpada, não o mesmo conserto ("175 dias depois" era acusação sem prova)
  const paresDeNovo = useMemo(() => consertosQueVoltaram((relatos ?? []).filter((r) => NO_ESCURO.has(r.subtype) && numeroPoste(r.detalhes.plaqueta).length < 3 && acharBairro(r.neighborhood))).filter((p) => p.dias <= 30).slice(0, 6), [relatos]);
  const padroes = useMemo(() => padroesDaArea('iluminacao', relatos ?? []), [relatos]);
  const secaoPlaqueta = (
      <Secao rotulo="Plaqueta" titulo="Ache a plaqueta do poste" texto={<>Se o poste tiver uma plaqueta, anote o número. Para abrir o chamado, a Prefeitura pede RG, CPF e telefone, além da rua, do número mais perto e de um ponto de referência. <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/76" target="_blank" rel="noopener noreferrer" className="text-xs underline decoration-white/25 underline-offset-4 hover:decoration-current">Carta de Serviços.</a></>}>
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
            <li><span className="font-semibold">2.</span> Anote o que estiver escrito nela. Se for o poste da sua porta, pode deixar em branco: o número fica público.</li>
            <li><span className="font-semibold">3.</span> No relato, escreva o número no campo da plaqueta.</li>
          </ol>
        </div>
      </Secao>
  );

  return (
    <PaginaArea area="iluminacao" className="noite">
      <div aria-hidden="true" className="estrelas pointer-events-none absolute inset-x-0 top-0 -z-10 h-[700px]" />
      {/* fio no chão vem antes de tudo: abaixo do cabeçalho, ficava fora da primeira tela do celular */}
      <div className="pt-4">
        <AlertaRisco itens={[
          { texto: 'Fio caído ou poste batido?', numero: '0800', tel: '08002850196', quem: 'a Enel, 0800 285 0196: emergência é a primeira opção do menu' },
          { texto: 'Alguém levou choque ou há fogo?', numero: '193', quem: 'os Bombeiros' },
        ]} />
      </div>
      <CabecalhoArea
        area="iluminacao"
        erro={erro}
        atalho={<>
          <a href={chamadoDaLampada()} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Abrir chamado da lâmpada</a>
          <a href="#energia" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Faltou luz em casa</a>
        </>}
        titulo={<>A rua <span className="lampada" data-apagou={noEscuroAgora.length > 0 || undefined}>apagou</span>?</>}
        texto="No Crato, a lâmpada do poste é com a Prefeitura; a falta de luz em casa, com a Enel. O conserto só sai com o chamado: este site não avisa ninguém."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones lá embaixo já valem.' : relatos ? (pontosAbertos ? `${pontosAbertos} ${pontosAbertos === 1 ? 'lugar' : 'lugares'} com a luz da rua apagada, acesa de dia ou danificada` : escuro.length ? `Relatos antigos em ${escuro.length} ${escuro.length === 1 ? 'lugar' : 'lugares'}; ninguém confirmou no último mês` : 'Ninguém relatou problema na luz da rua agora.') : 'carregando…'}
      />

      <PerguntasRapidas itens={[
        { pergunta: 'Quem troca a lâmpada do poste?', resposta: 'A Prefeitura, não a Enel. O município cuida da iluminação e cobra a contribuição que vem na conta de luz.', fonte: 'ARCE, perguntas frequentes.', href: 'https://www.arce.ce.gov.br/coordenadorias/energia/perguntas-frequentes/' },
        { pergunta: 'Faltou muita energia. Tenho direito a algo?', resposta: 'A conta mostra o tempo sem energia (DIC), quantas vezes faltou (FIC) e a maior falta seguida (DMIC). Passou do limite, vem um crédito na conta seguinte. Também pode pedir à Enel os seus indicadores deste ano e do anterior e as datas e horas das quedas na sua casa no último período de apuração: ela tem até 30 dias para entregar, e isso ajuda a reclamar.', fonte: 'ARCE, perguntas frequentes; REN 1.000/2021, art. 435.', href: 'https://www.in.gov.br/en/web/dou/-/resolucao-normativa-aneel-n-1.000-de-7-de-dezembro-de-2021-368359651' },
        { pergunta: 'Luz fraca o tempo todo. E agora?', resposta: 'Reclame à Enel e diga em que dias e horas acontece. Ela tem 15 dias para ir medir, e 30 dias para medir por uma semana e entregar o resultado. Disse que está normal? Em até 5 dias você pode pedir a medição de uma semana, que é cobrada se der normal. Confirmado o problema, a Enel compensa você até resolver.', fonte: 'ANEEL, REN 1.000/2021, art. 438.', href: 'https://www.enel.com.br/content/dam/enel-br/megamenu/para-voc%C3%AA/prazos-e-taxas/Anexo-IV-REN-1000-21.pdf' },
        { pergunta: 'Queimou aparelho na queda de energia?', resposta: 'Você tem até 5 anos para pedir o ressarcimento à Enel, que não pode recusar o pedido, exigir prova de que o aparelho é seu nem descontar pela idade dele. Pedindo em até 90 dias, ela não pode exigir nota fiscal, e a resposta vem em 15 dias; depois disso, em 30. Ela vem olhar o aparelho em 1 dia útil, se ele guarda alimento perecível ou remédio, como a geladeira, e em 10 dias nos outros. Aprovado, o pagamento sai em 20 dias. Já consertou? Guarde dois orçamentos, o laudo, a nota do conserto e as peças trocadas.', fonte: 'ANEEL, REN 1.000/2021, arts. 602, 605, 611, 613, 617 e 618.', href: 'https://www2.aneel.gov.br/cedoc/ren20211000.html' },
        { pergunta: 'A Enel pode cortar a luz por conta atrasada?', resposta: 'Na sexta, no sábado, no domingo, em feriado e na véspera de feriado, não, e nos outros dias só das 8h às 18h. Passados 90 dias do vencimento, não pode mais cortar por aquela conta. Na tarifa social, só 30 dias depois do vencimento. Mostrar o comprovante de pagamento à equipe impede o corte. Corte fora dessas regras é indevido: a luz volta em até 4 horas, sem cobrar a religação.', fonte: 'ANEEL, REN 1.000/2021, arts. 356 a 359, 361, 362 e 365.', href: 'https://www2.aneel.gov.br/cedoc/ren20211000.html' },
        { pergunta: 'Alguém em casa depende de aparelho para viver?', resposta: 'Com comprovação médica, a Enel deve cadastrar a casa na hora; ela chama esse cadastro de Cliente Vital. Com o cadastro, ela tem de avisar com 5 dias úteis antes de desligamento programado, e mandar aviso escrito antes de cortar por conta atrasada.', fonte: 'ANEEL, REN 1.000/2021, arts. 6º, 360 e 436.', href: 'https://www2.aneel.gov.br/cedoc/ren20211000.html' },
        { pergunta: 'Família de baixa renda paga menos?', resposta: 'Pela Tarifa Social, a tarifa de energia dos primeiros 80 kWh do mês sai de graça (impostos, como o ICMS, e a contribuição de iluminação continuam na conta) para a família no CadÚnico com renda de até meio salário mínimo por pessoa, ou que tem alguém recebendo o BPC. A Enel deve incluir sem você pedir, mas exige que o beneficiário seja o titular da conta e que o CadÚnico esteja atualizado, no mesmo município da conta: sem atualizar por mais de dois anos, o desconto pode cair. Não aparece na conta? Peça, com o CPF, o código familiar do CadÚnico ou o número do benefício. Renda de até 3 salários no total e alguém que depende de aparelho elétrico para o tratamento também dá direito. No CadÚnico, com renda de meio a um salário por pessoa: desde janeiro de 2026, parte da conta (as quotas da CDE) não é cobrada até 120 kWh por mês, em uma casa; a conta não zera.', fonte: 'Lei 15.235/2025, arts. 1º e 3º; REN 1.000/2021, arts. 177, 200 e 201.', href: 'https://www.gov.br/mme/pt-br/acesso-a-informacao/legislacao/leis/lei-n-15-235-2025.pdf' },
      ]} />

      {fios.length > 0 && (
        <Secao rotulo="Perigo" titulo="Fio caído ou poste batido, em aberto" texto="Não chegue perto nem toque: pode estar energizado, mesmo parado. Passe longe e ligue para a Enel, 0800 285 0196. Alguém levou choque ou há fogo: 193.">
          <ListaRelatos relatos={fiosPorPonto} aoVer={ver} max={6} />
        </Secao>
      )}

      {poucos ? (
        <>
          {rs.length > 0 && <>
          {rs.some((r) => !fios.includes(r) && !soUmaCasa(r)) && <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs.filter((r) => !fios.includes(r) && !soUmaCasa(r))} aoVer={ver} /></Secao>}
          <Secao id="mapa-area" rotulo="Mapa da noite" titulo="Onde a cidade apagou">
            <MapaServico relatos={relatos} erro={erro} area="iluminacao" foco={foco} variante="noite" />
            {legendaNoite}
          </Secao>
          {temTrecho && secaoTrechos}
          </>}
          {secaoPlaqueta}
          {/* a escolha do bairro, o telefone da Enel e o "só na sua casa?" valem mesmo sem relato nenhum */}
          {secaoEnergia}
        </>
      ) : <>
      <Secao id="mapa-area" rotulo="Mapa da noite" titulo="Onde a cidade apagou">
        <MapaServico relatos={relatos} erro={erro} area="iluminacao" foco={foco} variante="noite" />
        {legendaNoite}
      </Secao>

      {(!relatos || temTrecho) && secaoTrechos}

      <Secao rotulo="No escuro há mais tempo" titulo="Noites sem luz, contadas" texto="Desde o dia do relato, enquanto ninguém disser que voltou. O chamado na Prefeitura tem prazo de até 5 dias úteis; rua inteira no escuro tem urgência. Passou do prazo: leve o número do chamado à Seinfra, Rua Dom Pedro II, 203, Centro.">
        {!relatos ? <Carregando erro={erro} className="h-32" /> : (escuro.length ? (
          <>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {escuro.slice(0, 9).map(({ r, vivo }) => {
              // noites que já aconteceram: relatado ontem e lido de manhã, uma; hoje à noite, duas. Pelo menos a de hoje.
              const n = Math.max(1, diasDesde(r.occurred_on) + (horaNoCrato() >= '18:00' ? 1 : 0));
              return (
                <li key={r.id} className="noite-cartao min-w-0 rounded-3xl border border-white/8">
                  <button type="button" onClick={() => ver(r)} className="flex w-full items-center gap-4 p-4 pb-2 text-left">
                    <span className="text-center">
                      <span className="block text-3xl font-extrabold leading-none tabular-nums text-(--area-tinta)">{n}</span>
                      <span className="mt-1 block text-[0.6875rem] font-semibold text-ink-muted">noite{n === 1 ? '' : 's'}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1"><span className="text-sm font-semibold">{r.neighborhood}</span><Estado r={r} /></span>
                      <span className="block text-xs text-ink-muted">{r.subtype}{r.detalhes.postes ? ` · ${r.detalhes.postes === '1' ? '1 poste' : r.detalhes.postes === '2 a 5' ? '2 a 5 postes' : r.detalhes.postes.toLowerCase()}` : ''}</span>
                      {r.detalhes.plaqueta && <span className="mt-1 block text-[0.6875rem] tabular-nums text-ink-muted">Plaqueta {r.detalhes.plaqueta}</span>}
                      {/* a conta segue até alguém dizer que acendeu: 400 noites sem ninguém confirmar não é 400 noites provadas */}
                      {!vivo && <span className="mt-1 block text-[0.6875rem] text-ink-muted">Ninguém confirmou desde o relato</span>}
                    </span>
                  </button>
                  {/* o vizinho é quem sabe se continua. Sem ninguém confirmar há mais de um mês, a conta não vira mensagem */}
                  {vivo && <span className="block px-4 pb-3 text-xs"><Compartilhar caminho={`/iluminacao?ver=${r.id}`} rotulo="Compartilhar" sobre={`${r.subtype}, ${r.neighborhood}`} texto={`${r.subtype} em ${r.neighborhood}: há ${n} ${n === 1 ? 'noite' : 'noites'}, segundo moradores. Continua assim aí? Diga no Alerta Cariri:`} /></span>}
                </li>
              );
            })}
          </ul>
          {escuro.length > 9 && <p className="mt-3 text-sm text-ink-muted">Os 9 primeiros, de {escuro.length} lugares. Os outros estão no mapa.</p>}
          </>
        ) : <Vazio area="iluminacao" tipo="Lâmpada apagada à noite" rotulo="Relatar a sua rua" texto="Ninguém relatou rua apagada em aberto. A sua está no escuro? Quem conserta é a Prefeitura: abra o chamado pelo WhatsApp (85) 4042-1754 e relate aqui, para ficar à vista." />)}
      </Secao>

      {secaoEnergia}

      <Secao rotulo="Perto de você" titulo="No escuro, perto de você" texto="Poste apagado, rua sem luz, fio caído: o que está em aberto a até 1 km de onde você está agora.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Lâmpada acesa de dia' && !soUmaCasa(r) && !semConfirmar.has(r.id))} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Este poste" titulo="Já relataram este poste?" texto="Digite o número da plaqueta. Se o poste já está no mapa, diga que continua apagado em vez de relatar de novo: um relato com mais gente pesa mais.">
        {relatos ? <BuscaPoste relatos={rs.filter((r) => r.category === 'iluminacao_publica')} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      {secaoPlaqueta}

      <Secao rotulo="Seu bairro" titulo="Apagou no seu bairro?">
        {relatos ? <NoSeuBairro relatos={rs.filter((r) => !soUmaCasa(r) && !semConfirmar.has(r.id))} aoVer={ver} vazio="Ninguém confirmou iluminação ou energia em aberto no seu bairro no último mês." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      {(!relatos || postesDeNovo.length > 0 || paresDeNovo.length > 0) && <Secao rotulo="Postes que voltam" titulo="Postes que apagam de novo" texto="Primeiro, o mesmo poste que voltou a apagar (pelo número da plaqueta); depois, pontos relatados até 30 dias depois de voltar a acender perto dali, que podem ser outro poste. Lâmpada trocada que volta a queimar pode ser problema na fiação ou na luminária, não só na lâmpada.">
        {relatos && <MesmoPoste postes={postesDeNovo} aoVer={ver} />}
        {relatos ? <ApagouDeNovo pares={paresDeNovo} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || padroes.length > 0) && <Secao rotulo="Energia" titulo="Quedas de energia que se repetem" texto="Bairros em que a energia cai ou oscila por volta da mesma hora em pelo menos 3 dos últimos 30 dias. Energia nas casas é com a Enel; esse histórico ajuda a reclamar na Ouvidoria da Enel e na ARCE.">
        {relatos ? <PadroesDaArea area="iluminacao" relatos={rs} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Prazo" titulo="Quanto tempo leva para voltar" texto="Do relato até alguém dizer que voltou ou que consertaram, entre os casos já resolvidos.">
        {relatos ? <TempoDeResposta relatos={rs.filter((r) => !semConfirmar.has(r.id) && !soUmaCasa(r))} grupo={(r) => RESPONSAVEL[r.category]} ordem={Object.values(RESPONSAVEL)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Lâmpada ou energia?">
        <QuemResolve
          pergunta="O que aconteceu?"
          opcoes={[
            { rotulo: 'Lâmpada do poste', orgaos: ['iluminacaoPublica', 'seinfra'], nota: 'A iluminação pública do Crato é da Prefeitura, paga pela contribuição de iluminação que vem na conta de luz. Só o chamado gera o conserto: este site não avisa ninguém.' },
            { rotulo: 'Falta de luz em casa', orgaos: ['enel', 'enelOuvidoria', 'arce', 'arceEnergia'], nota: 'Energia nas casas é com a Enel. Anote o protocolo: ela tem 5 dias úteis para resolver a reclamação, ou 10 se precisar de visita. Sem resposta, a Ouvidoria da Enel, que responde em até 10 dias úteis, e depois a ARCE.' },
            { rotulo: 'Fio caído ou poste batido', orgaos: ['enel', 'bombeiros'], nota: 'Não chegue perto: pode estar energizado. Ligue para a Enel: a emergência é a primeira opção do menu e passa à frente na fila (REN 1.000/2021, art. 392). Com alguém ferido ou fogo, 193. Relate depois.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
