'use client';

import { useMemo } from 'react';
import { acharBairro, bairroOuDistrito } from '@/lib/bairros';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { Carregando, AlertaRisco, CabecalhoArea, EscadaReclamacao, ListaRelatos, NoSeuBairro, Numero, PaginaArea, PerguntasRapidas, PertoDeVoce, PontosQueVoltam, Prazo72Horas, QuemResolve, Secao, TempoDeResposta, metros, pontosQueVoltam, tinta, TarifaSocial } from './pecas';
import { aberto, diasDesde, haQuanto, soUmaCasa, ultimosMeses, useRelatos, type Relato } from './useRelatos';
import { RAIO_MESMO_LUGAR, inicios } from '@/lib/padroes';
import { CANAL_DE_OUTRO, ORGAOS, perguntasDe } from '@/lib/areas';

// Porcentagem de "Sim" entre quem respondeu Sim ou Não (quem não respondeu ou não sabe fica fora).
function pct(rs: Relato[], campo: string) {
  const base = rs.filter((r) => r.detalhes[campo] === 'Sim' || r.detalhes[campo] === 'Não');
  // a partir de 5 respostas: "entra nas casas 100%" com uma só não diz nada
  return base.length >= 5 ? `${Math.round((base.filter((r) => r.detalhes[campo] === 'Sim').length / base.length) * 100)}%` : '—';
}
const respondeu = (rs: Relato[], campo: string) => rs.filter((r) => r.detalhes[campo] === 'Sim' || r.detalhes[campo] === 'Não').length;
const quemRespondeu = (rs: Relato[], campo: string) => {
  const n = respondeu(rs, campo);
  return n === 0 ? 'ninguém respondeu ainda' : n < 5 ? 'aparece com 5 respostas' : `entre ${n} que responderam`;
};
// relatos antigos guardam respostas de perguntas que o tipo já não faz: ficam fora da conta
const comPergunta = (rs: Relato[], campo: string) => rs.filter((r) => perguntasDe('esgoto', r.subtype).some((q) => q.id === campo));

// Mês a mês: o que só aparece com chuva e o que corre sempre (rede de esgoto).
function ChuvaOuSempre({ relatos }: { relatos: Relato[] }) {
  const meses = ultimosMeses(6);
  const dados = meses.map((m) => {
    const rs = relatos.filter((r) => r.occurred_on.startsWith(m));
    // quem não respondeu (ou não sabe) não vira "sempre": fica numa faixa própria. Bueiro entupido sem
    // relação com a chuva também não: é da Prefeitura, e "corre sempre" aqui quer dizer rede de esgoto
    return { m, chuva: rs.filter((r) => r.detalhes.chuva === 'Sim').length, sempre: rs.filter((r) => r.detalhes.chuva === 'Não' && r.category === 'esgoto_esgoto').length, semResposta: comPergunta(rs, 'chuva').filter((r) => r.detalhes.chuva !== 'Sim' && r.detalhes.chuva !== 'Não').length };
  });
  // o teto da escala é de 4 relatos: um relato só não vira coluna cheia
  const max = Math.max(4, ...dados.map((d) => d.chuva + d.sempre + d.semResposta));
  const nome = (m: string) => new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return (
    <div className="card p-5">
      <div role="img" aria-label={`Relatos por mês: ${dados.map((d) => `${nome(d.m)}, ${d.sempre} todo dia, ${d.chuva} só com chuva, ${d.semResposta} sem resposta`).join('; ')}.`} className="flex h-44 items-end gap-3 border-b border-white/10">
        {dados.map((d, i) => (
          <div key={d.m} className="flex h-full flex-1 flex-col justify-end">
            <div className="coluna rounded-t-md bg-white/15" style={{ height: `${(d.semResposta / max) * 100}%`, animationDelay: `${i * 70}ms` }} />
            <div className="coluna" style={{ background: tinta('#5EEAD4'), height: `${(d.chuva / max) * 100}%`, animationDelay: `${i * 70 + 30}ms` }} />
            <div className="coluna" style={{ background: tinta('#B08968'), height: `${(d.sempre / max) * 100}%`, animationDelay: `${i * 70 + 60}ms` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3">{dados.map((d) => <span key={d.m} className="flex-1 text-center text-xs capitalize text-ink-muted">{nome(d.m)}</span>)}</div>
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: tinta('#B08968') }} />corre sempre (rede de esgoto)</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: tinta('#5EEAD4') }} />só quando chove</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-white/15" />não respondeu</span>
      </p>
      <p className="mt-2 text-xs text-ink-muted">Bueiro sem relação com a chuva e rua sem rede ficam fora, por isso o total pode ser menor que o de relatos.</p>
    </div>
  );
}

// Dias com alagamento: dias em que a drenagem falhou em vários pontos ao mesmo tempo.
// Cada linha é um temporal; os bairros mostram até onde a água chegou.
// Só alagamento: "só acontece quando chove? Sim" num bueiro diz que o problema volta com a chuva, não que choveu naquele dia.
// Conta LUGARES: duas pessoas relatando o mesmo ponto (a menos de 200 m) são um ponto só.
// Casa por dentro e sítio vêm numa grade de ~1 km: casas a 1 km pareciam "a menos de 200 metros".
const pontoLargo = (r: Relato) => r.detalhes.dentro === 'Sim' || soUmaCasa(r) || !acharBairro(r.neighborhood);
// Só drenagem: esgoto que transborda quando chove é a rede da Ambiental, não alagamento.
export const deChuva = (r: Relato) => r.category === 'esgoto_drenagem' && r.subtype === 'Alagamento' && r.detalhes.chuva !== 'Não';
// o alagamento que entrou em casa era o mais grave e ficava fora da conta: ponto largo conta um por bairro, se o bairro não tem ponto exato
export function pontos(rs: Relato[]) {
  const ancoras: Relato[] = [];
  for (const r of rs) if (!pontoLargo(r) && !ancoras.some((a) => metros(a, r) <= 200)) ancoras.push(r);
  const largos = new Set(rs.filter(pontoLargo).map((r) => r.neighborhood));
  for (const a of ancoras) largos.delete(a.neighborhood);
  return ancoras.length + largos.size;
}
function diasDeTemporal(relatos: Relato[]) {
  const m = new Map<string, Relato[]>();
  for (const r of relatos) {
    if (deChuva(r)) { const g = m.get(r.occurred_on); if (g) g.push(r); else m.set(r.occurred_on, [r]); }
  }
  return [...m.entries()].map(([d, rs]) => [d, rs, pontos(rs)] as const).filter(([, , n]) => n >= 2)
    .sort((a, b) => b[2] - a[2] || b[0].localeCompare(a[0])).slice(0, 5);
}
function DiasDeAlagamento({ dias }: { dias: ReturnType<typeof diasDeTemporal> }) {
  const max = dias[0][2];
  return (
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {dias.map(([d, rs, n]) => {
        // num sítio, o nome e a data apontam a casa
        const bairros = [...new Set(rs.map((r) => r.neighborhood).filter(bairroOuDistrito))];
        return (
          <li key={d} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 py-3.5">
            <span className="text-sm font-bold tabular-nums">{d.split('-').reverse().slice(0, 2).join('/')}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-3">
                <span aria-hidden="true" className="h-2 rounded-full" style={{ background: tinta('#5EEAD4'), width: `${(n / max) * 100}%`, maxWidth: '12rem', minWidth: '1rem' }} />
                <span className="shrink-0 text-sm font-semibold">{n} pontos</span>
              </span>
              <span className="mt-1 block truncate text-xs text-ink-muted">{bairros.slice(0, 4).join(', ')}{bairros.length > 4 ? ` e mais ${bairros.length - 4}` : ''}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// Onde alaga a cada chuva: o mesmo ponto (até 160 m, ver RAIO_MESMO_LUGAR) relatado alagado em dias de
// chuva diferentes. Uma gota por temporal. É o trecho a evitar quando o céu fecha, e o que se cobra
// da Prefeitura (drenagem) antes da quadra chuvosa.
const GOTA = 'M12 2.5c-.4 0-.7.2-.9.5C8.6 6.6 5 11.3 5 15a7 7 0 0 0 14 0c0-3.7-3.6-8.4-6.1-12-.2-.3-.5-.5-.9-.5Z';
export function lugaresQueAlagam(relatos: Relato[]) {
  const chuva = relatos.filter((r) => deChuva(r) && !pontoLargo(r));
  const grupos: Relato[][] = [];
  for (const r of chuva) { const g = grupos.find((g) => metros(g[0], r) <= RAIO_MESMO_LUGAR); if (g) g.push(r); else grupos.push([r]); }
  return grupos.map((g) => {
    // o alagamento de dois dias seguidos é um só
    const dias = inicios(g.map((r) => r.occurred_on));
    return { r: g.reduce((a, b) => (b.occurred_on > a.occurred_on ? b : a)), dias };
  // a chuva mais recente primeiro (ordem de tempo, não ranking de bairro)
  }).filter((l) => l.dias.length >= 2).sort((a, b) => b.dias.at(-1)!.localeCompare(a.dias.at(-1)!)).slice(0, 6);
}
function AlagaSempre({ lugares, aoVer }: { lugares: ReturnType<typeof lugaresQueAlagam>; aoVer: (r: Relato) => void }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {lugares.map(({ r, dias }) => (
        <li key={r.id} className="min-w-0">
          <button type="button" onClick={() => aoVer(r)} className="flex h-full w-full flex-col gap-2 rounded-3xl border border-white/8 bg-white/[.03] p-4 text-left transition-colors hover:bg-white/[.06]">
            <span className="flex items-center gap-1" aria-hidden="true">
              {dias.slice(-8).map((d, i) => (
                <svg key={d} viewBox="0 0 24 24" className="gota size-4" style={{ color: tinta('#5EEAD4'), animationDelay: `${i * 90}ms` }} fill="currentColor"><title>{d.split('-').reverse().join('/')}</title><path d={GOTA} /></svg>
              ))}
              {dias.length > 8 && <span className="ml-1 text-xs font-semibold text-ink-muted">+{dias.length - 8}</span>}
            </span>
            <span className="text-sm font-semibold">{r.neighborhood}</span>
            <span className="text-xs text-ink-muted">Alagou {dias.length} vezes, em dias separados, a última {haQuanto(r.occurred_on)}. Ver no mapa</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const RESPONSAVEL: Record<string, string> = { esgoto_esgoto: 'Rede de esgoto (Ambiental)', esgoto_drenagem: 'Bueiro e água da chuva (Prefeitura)' };

// Já avisaram? O que está em aberto, por responsável: quantos casos já foram comunicados a ele, há quanto
// tempo o mais antigo espera e o que ouviram de volta. É o que a ARCE e a Ouvidoria pedem primeiro: mostra
// que o problema não é falta de aviso.
const vezes = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
function JaAvisaram({ relatos }: { relatos: Relato[] }) {
  const abertos = relatos.filter(aberto);
  const grupos = Object.entries(RESPONSAVEL).map(([cat, nome]) => {
    const rs = abertos.filter((r) => r.category === cat);
    const avisados = rs.filter((r) => r.comunicado === 'sim' && !CANAL_DE_OUTRO[cat].includes(r.detalhes.canal));
    const com = (...respostas: string[]) => avisados.filter((r) => respostas.includes(r.detalhes.resposta)).length;
    return { nome, n: rs.length, avisados: avisados.length, mais: Math.max(0, ...avisados.map((r) => diasDesde(r.occurred_on))), semResposta: com('Ainda não'), semSolucao: com('Sim, mas não resolveu'), prazo: com('Sim, deram prazo'), disseram: com('Resolveram') };
  }).filter((g) => g.n);
  if (!grupos.length) return <p className="text-sm text-ink-muted">Ninguém relatou problema de esgoto ou drenagem em aberto.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {grupos.map((g) => (
        <li key={g.nome} className="card p-5">
          <h3 className="text-sm font-semibold">{g.nome}</h3>
          <p className="mt-3 flex items-baseline gap-2"><span className="text-3xl font-extrabold leading-none tabular-nums">{g.avisados}</span><span className="text-sm text-ink-muted">de {vezes(g.n, 'caso em aberto', 'casos em aberto')} {g.avisados === 1 || g.n === 1 ? 'já foi avisado' : 'já foram avisados'}</span></p>
          {g.avisados > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {g.mais > 0 && <li>O mais antigo espera há <span className="font-semibold">{vezes(g.mais, 'dia', 'dias')}</span></li>}
              {g.semResposta > 0 && <li>{g.semResposta} sem resposta</li>}
              {g.semSolucao > 0 && <li>{g.semSolucao} {g.semSolucao === 1 ? 'teve resposta' : 'tiveram resposta'}, mas não {g.semSolucao === 1 ? 'foi resolvido' : 'foram resolvidos'}</li>}
              {g.prazo > 0 && <li>{g.prazo} com prazo prometido</li>}
              {g.disseram > 0 && <li>{g.disseram} em que disseram que resolveram, mas continua</li>}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

// até 2040 só com estudo que mostre inviabilidade e aval da agência (art. 11-B, § 9º)
const PRAZO_LEI = 'A lei manda os contratos chegarem a 90% da população com coleta e tratamento de esgoto até 31 de dezembro de 2033. Se os estudos mostrarem que não é viável, com aval da agência reguladora, o prazo pode ir até 2040.';

export default function PaginaEsgoto() {
  // 190 dias: o gráfico de 6 meses começa no dia 1º do mês mais antigo (até 184 dias atrás)
  const { relatos, erro } = useRelatos('esgoto', 190);
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // contas "dos últimos 6 meses": a lista também traz o que segue aberto de antes. O mesmo começo do gráfico
  // mês a mês (dia 1º do mês mais antigo): com 180 dias, o fim de maio entrava nas caixas e não nas barras
  const desde = ultimosMeses(6)[0] + '-01';
  const seis = rs.filter((r) => r.occurred_on >= desde);
  const abertos = rs.filter((r) => aberto(r)).length;
  // só na casa de alguém: entra nas contas, não nas listas, como na água
  const publicos = rs.filter((r) => !soUmaCasa(r));
  // até 4 relatos: o perigo, uma lista e o mapa. O mesmo relato aparecia em até seis seções, e "0 problemas" soava como boa notícia
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  const perigo = rs.filter((r) => (r.subtype === 'Bueiro sem tampa' || r.subtype === 'Cratera ou erosão depois da chuva' || r.detalhes.risco === 'Sim') && aberto(r));
  const dentro = publicos.filter((r) => r.detalhes.dentro === 'Sim' && aberto(r));
  const dias = diasDeTemporal(seis);
  const lugares = lugaresQueAlagam(seis);
  const temPadrao = useMemo(() => padroesDaArea('esgoto', relatos ?? []).length > 0, [relatos]);
  const voltam = useMemo(() => (relatos ?? []).filter((r) => r.category === 'esgoto_esgoto' && r.subtype !== 'Rua sem rede de esgoto' && !pontoLargo(r)), [relatos]);
  const temVolta = useMemo(() => pontosQueVoltam(voltam).length > 0, [voltam]);
  const ruasSemRede = rs.filter((r) => r.subtype === 'Rua sem rede de esgoto' && aberto(r));
  const semRede = (
    <>
      <ul className="mt-5 max-w-2xl list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
        <li>Sem rede na rua, valem as soluções individuais, como a fossa, seguindo as normas de saúde e de meio ambiente.</li>
        <li>Quando a rede chega, há prazo de até 1 ano para ligar a casa, e pode haver cobrança de um valor mínimo mesmo sem ligar.</li>
        <li>Para família de baixa renda, a ligação pode ser gratuita, conforme regra do município.</li>
      </ul>
      <a href="https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/lei/l11445.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Lei federal 11.445/2007, art. 11-B e art. 45</a>
    </>
  );

  return (
    <PaginaArea area="esgoto">
      <CabecalhoArea
        area="esgoto"
        erro={erro}
        titulo={<><span className="t-esgoto" data-texto="Esgoto" data-sobe={rs.some((r) => r.category === 'esgoto_esgoto' && r.subtype !== 'Rua sem rede de esgoto' && aberto(r)) || undefined}>Esgoto<span aria-hidden="true"><i className="bolha" /><i className="bolha" /><i className="bolha" /></span></span> na rua não é normal.</>}
        texto="Esgoto a céu aberto e rede que transborda são da Ambiental, a empresa que a Prefeitura contratou. Bueiro entupido e alagamento são da própria Prefeitura. Você pode cobrar das duas."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones e a orientação logo abaixo já valem.' : relatos ? (abertos ? `${abertos} ${abertos === 1 ? 'problema relatado' : 'problemas relatados'} ainda sem solução` : 'Ninguém relatou problema sem solução agora') : 'carregando…'}
        atalho={<a href={ORGAOS.ambiental.href} className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Ligar para a Ambiental, {ORGAOS.ambiental.contato}</a>}
      />
      <AlertaRisco itens={[
        { texto: 'Alagamento com risco ou água entrando em casa?', numero: '153', quem: 'a Defesa Civil' },
        { texto: 'Alguém caiu num bueiro ou cratera?', numero: '193', quem: 'os Bombeiros' },
        { texto: 'Esgoto voltando para dentro de casa?', numero: '0800', tel: '08001950300', quem: 'a Ambiental, 0800 195 0300, 24 horas' },
      ]} />
      <PerguntasRapidas itens={[
        { pergunta: 'O esgoto entrou em casa. E agora?', resposta: 'Evite contato com a água e a lama, e mantenha as crianças longe. Para limpar, use botas e luvas de borracha e 2 xícaras de chá (400 mL) de hipoclorito 2,5% em 20 litros de água; deixe agir 15 minutos. Febre e dor muscular, principalmente na panturrilha, até 30 dias depois: procure um posto, conte que teve contato com essa água e não se automedique, porque pode ser leptospirose.', fonte: 'Ministério da Saúde, leptospirose.', href: 'https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/l/leptospirose' },
        { pergunta: 'Quem desentope?', resposta: <>Na rede ou na ligação da casa, o prazo que a ARCE usa para medir a Ambiental é de 72 horas para desentupir. Entupiu dentro da casa, o conserto é por conta do morador; se os vizinhos também têm o problema, pode ser a rede. Bueiro de água da chuva é da Prefeitura: <a href={ORGAOS.servicos.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.servicos.contato}</a>. <a href="#prazo" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Ver em que dia o prazo vence</a>.</>, fonte: 'Res. ARCE 16/2025; Res. ARIS-CE 13/2022, art. 20.' },
        { pergunta: 'A fossa encheu. Quem esgota?', resposta: <>Cliente da SAAEC em dia pode pedir, com documento com foto e o endereço: R$ 35 por m³ na cidade e R$ 40 na zona rural, cobrados na conta seguinte, em até 3 dias úteis. <a href={ORGAOS.saaec.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.saaec.contato}</a>.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=110' },
        { pergunta: 'A Ambiental abriu a rua e não fechou?', resposta: 'Nos indicadores da concessão, a repavimentação de asfalto, calçada ou calçamento de bloco ou paralelepípedo tem prazo de 7 dias. Peça à Ambiental, anote o protocolo e, se passar, reclame à ARCE.', fonte: 'Res. ARCE 16/2025, Quadro 11.' },
        { pergunta: 'O esgoto estragou minha casa. Quem paga?', resposta: <>Quem presta o serviço responde pelo dano causado por defeito nele, mesmo sem culpa. Guarde fotos, notas e protocolo. Sem acordo: Decon Juazeiro, <a href="tel:+5588988613672" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">(88) 98861-3672</a>, ou Defensoria, <a href="tel:129" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">129</a>.</>, fonte: 'Código de Defesa do Consumidor, arts. 14 e 22.' },
        { pergunta: 'Como receber aviso de chuva forte?', resposta: 'Mande o CEP da sua rua por SMS para 40199, ou use o WhatsApp (61) 2034-4611. É de graça.', fonte: 'Defesa Civil nacional.', href: 'https://www.gov.br/pt-br/servicos/solicitar-cadastro-para-recebimento-de-avisos-e-alertas-de-desastres' },
        { pergunta: 'Família de baixa renda paga menos?', resposta: <>Tarifa social: 50% de desconto nos primeiros 15 m³. <a href="#tarifa-social" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">O que levar à SAAEC</a>.</>, fonte: 'Lei 14.898/2024.' },
      ]} />

      {poucos ? (
        <>
          {perigo.length > 0 && <Secao rotulo="Risco de queda" titulo="Onde alguém pode cair" texto="Com risco para alguém agora, ligue 153."><ListaRelatos relatos={perigo} aoVer={ver} /></Secao>}
          {publicos.some((r) => !perigo.includes(r)) && <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={publicos.filter((r) => !perigo.includes(r))} aoVer={ver} semFoto /></Secao>}
          {rs.length > 0 && <Secao id="mapa-area" rotulo="Mapa" titulo="Onde corre esgoto"><MapaServico relatos={relatos} erro={erro} area="esgoto" foco={foco} /></Secao>}
          <Secao rotulo="Sem rede" titulo="Rua sem rede de esgoto" texto={PRAZO_LEI}>{semRede}</Secao>
        </>
      ) : <>
      <Secao rotulo="Seu bairro" titulo="No seu bairro">
        {relatos ? <NoSeuBairro relatos={publicos} aoVer={ver} vazio="Ninguém relatou problema de esgoto ou drenagem em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="Perto de você" texto="Esgoto a céu aberto, bueiro sem tampa, cratera depois da chuva: o que está em aberto a até 1 km de onde você está. Com criança na rua, é o que vale olhar primeiro.">
        {relatos ? <PertoDeVoce relatos={publicos} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde corre esgoto">
        <MapaServico relatos={relatos} erro={erro} area="esgoto" foco={foco} />
      </Secao>

      {/* seção vazia sai: com 5 relatos, a página tinha seis "ninguém relatou" seguidos */}
      {(!relatos || dentro.length > 0) && <Secao rotulo="Urgente" titulo="Esgoto ou água de chuva entrando em casa" texto="Problemas em aberto em que quem relatou disse que chega dentro das casas. É o que mais pesa num pedido à Ambiental, à Prefeitura e à ARCE.">
        {relatos ? <ListaRelatos relatos={dentro} aoVer={ver} max={6} semFoto /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || perigo.length > 0) && <Secao rotulo="Risco de queda" titulo="Onde alguém pode cair" texto="Bueiro sem tampa, cratera e outros buracos em rua ou calçada, ainda sem solução. Com risco para alguém agora, ligue 153.">
        {relatos ? <ListaRelatos relatos={perigo} aoVer={ver} max={6} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Em números" titulo="Como é o problema">
        {/* carregando, "0 relatos" pareceria resposta: as caixas só aparecem com os relatos na mão */}
        {!relatos ? <Carregando erro={erro} className="h-24" /> : <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Relatos em 6 meses" valor={seis.length} />
          <Numero rotulo="Só quando chove" valor={pct(comPergunta(seis, 'chuva'), 'chuva')} nota={quemRespondeu(comPergunta(seis, 'chuva'), 'chuva')} />
          <Numero rotulo="Entra nas casas" valor={pct(comPergunta(seis, 'dentro'), 'dentro')} nota={quemRespondeu(comPergunta(seis, 'dentro'), 'dentro')} />
          <Numero rotulo="Risco de queda" valor={pct(comPergunta(seis, 'risco'), 'risco')} nota={quemRespondeu(comPergunta(seis, 'risco'), 'risco')} />
        </div>}
      </Secao>

      <Secao rotulo="Chuva ou sempre" titulo="Só com chuva ou todo dia?" texto="Só com chuva: pode ser bueiro ou galeria da Prefeitura, ou água de chuva ligada à rede de esgoto, o que é irregular. Todo dia: é a rede de esgoto, da Ambiental.">
        {relatos ? <ChuvaOuSempre relatos={rs} /> : <Carregando erro={erro} className="h-56" />}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto leva para resolver" texto="Do relato até alguém dizer que resolveu, entre os casos já resolvidos: a rede de esgoto é da Ambiental; bueiro e água da chuva, da Prefeitura. É o número para levar à ARCE e à Ouvidoria.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => RESPONSAVEL[r.category]} ordem={Object.values(RESPONSAVEL)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao rotulo="Já avisaram" titulo="Já avisaram quem resolve?" texto="Casos em aberto que quem relatou já comunicou ao responsável, e o que ouviu de volta. É o que a ARCE e a Ouvidoria pedem primeiro.">
        {relatos ? <JaAvisaram relatos={rs} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      {(!relatos || temPadrao) && <Secao rotulo="Padrões" titulo="O cheiro que volta na mesma hora" texto="Bairros com mau cheiro perto da mesma hora, em pelo menos 3 dias diferentes. Conta dias, não relatos. Pode apontar para a bomba ou a saída de excesso da rede, não para um vazamento solto.">
        {relatos ? <PadroesDaArea area="esgoto" relatos={rs} vazio="" /> : <Carregando erro={erro} className="h-24" />}
      </Secao>}

      {(!relatos || dias.length > 0) && <Secao rotulo="Alagamentos" titulo="Dias com alagamento em vários pontos" texto="Dias em que a água não escoou em vários pontos ao mesmo tempo, segundo os relatos. A lista mostra onde a cidade não aguenta uma chuva forte.">
        {relatos ? <DiasDeAlagamento dias={dias} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || lugares.length > 0) && <Secao rotulo="Alaga sempre" titulo="Onde alaga de novo" texto="O mesmo ponto, até uns 150 metros, relatado alagado em dias separados: dias seguidos contam uma vez só. Cada gota é uma vez. Evite esses trechos quando o céu fechar e cobre da Prefeitura o escoamento deles antes da próxima quadra chuvosa.">
        {relatos ? <AlagaSempre lugares={lugares} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Sem rede" titulo="Rua sem rede de esgoto" texto={PRAZO_LEI}>
        {relatos ? ruasSemRede.length > 0 && <ListaRelatos relatos={ruasSemRede} aoVer={ver} max={6} /> : <Carregando erro={erro} className="h-24" />}
        {semRede}
      </Secao>

      {(!relatos || temVolta) && <Secao rotulo="Pontos que voltam" titulo="O mesmo lugar, de novo" texto="Relatos a menos de 200 metros um do outro. Esgoto que volta sempre no mesmo ponto pode ser cano pequeno demais.">
        {relatos ? <PontosQueVoltam relatos={voltam} aoVer={ver} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos ? <ListaRelatos relatos={publicos} aoVer={ver} semFoto vazio="Ninguém relatou esgoto ou drenagem no período." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Esgoto ou água da chuva?">
        <QuemResolve
          pergunta="O que é?"
          opcoes={[
            { rotulo: 'Esgoto', orgaos: ['ambiental', 'arce'], nota: 'A Ambiental Crato é a empresa privada que cuida da rede de esgoto, por concessão, na sede e nos distritos de Dom Quintino e Ponta da Serra. Ela responde à agência reguladora (ARCE). Em outros lugares, pergunte à Ouvidoria da Prefeitura.' },
            { rotulo: 'Conta de esgoto', orgaos: ['saaec', 'arce'], nota: 'Pela Lei municipal 4.217/2024, a conta de água e esgoto, a cobrança e o relógio da água (hidrômetro) são da SAAEC. A rede continua com a Ambiental Crato.' },
            { rotulo: 'Bueiro e chuva', orgaos: ['servicos', 'defesaCivil'], nota: 'Galeria de água de chuva e bueiro são da Prefeitura. Alagamento com risco: Defesa Civil, 153.' },
          ]}
        />
        <div className="mt-8">
          {/* com "Bueiro e chuva" escolhido acima, "primeiro a Ambiental" mandava ligar para a empresa errada */}
          <p className="mb-3 text-sm font-semibold">Se for esgoto, a quem reclamar em ordem</p>
          <EscadaReclamacao area="esgoto" passos={[
            { orgao: 'ambiental', quando: <>Primeiro: a Ambiental, 24 horas. Anote o protocolo. Em pessoa: Rua André Cartaxo, 195, Centro, de segunda a sexta, das 8h às 17h. Ela também tem <a href="https://www.ambientalcrato.com.br/contato" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">ouvidoria própria</a>.</> },
            { orgao: 'arce', quando: 'Cano entupido, na rua ou na ligação da casa: o prazo que a ARCE usa para medir a empresa é de 72 horas (Resolução ARCE 16/2025). Passou disso, ligue para a ARCE, que fiscaliza.' },
            { orgao: 'ouvidoria', quando: 'A Prefeitura é a dona do contrato e também responde.' },
            { orgao: 'mpce', quando: 'Esgoto que atinge muita gente e segue sem solução: Ministério Público.' },
          ]} />
        </div>
        <Prazo72Horas chave="ac-aviso-esgoto" rotulo="Pediu à Ambiental para desentupir? Em que dia?" venceu={<>Com o protocolo, reclame à ARCE: <a href={ORGAOS.arce.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.arce.contato}</a>.</>} />
        <div className="mt-8 max-w-xl"><TarifaSocial /></div>
      </Secao>
    </PaginaArea>
  );
}
