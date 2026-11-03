'use client';

import { useEffect, useMemo, useState } from 'react';
import MapaServico, { useVer } from './MapaDinamico';
import IconeArea from '../IconeArea';
import { comportamento } from '@/lib/movimento';
import { AREAS } from '@/lib/areas';
import { BAIRROS, acharBairro } from '@/lib/bairros';
import { RAIO_MESMO_LUGAR } from '@/lib/padroes';
import { Carregando, Barras, CabecalhoArea, Compartilhar, EscadaReclamacao, Estado, NoSeuBairro, Numero, PaginaArea, PertoDeVoce, Secao, TempoDeResposta, Vazio, contar, metros } from './pecas';
import { aberto, diasDesde, haQuanto, hojeIso, useRelatos, type Relato } from './useRelatos';

// Uma obra pode ter vários relatos (cada vizinho relata a sua vez). Agrupa por distância de
// verdade (até 160 m do primeiro relato do grupo, ver RAIO_MESMO_LUGAR) e pelo tipo de obra, quando os dois dizem o
// tipo (quem não respondeu "Que obra é?" entra na obra que estiver ali). "Parada há pelo menos": o mínimo da
// resposta "há quanto tempo está assim" mais os dias desde aquele relato, o maior entre os
// relatos ainda abertos do grupo (obra resolvida não conta tempo).
const MINIMO_PARADA: Record<string, number> = { 'Menos de um mês': 0, '1 a 6 meses': 30, '6 meses a 1 ano': 182, 'Mais de um ano': 365 };
// visitas: quem relatou disse se viu trabalhadores (do mais antigo ao mais recente). É a prova de obra
// parada que não depende da palavra de uma pessoa só: várias visitas seguidas sem ninguém trabalhando.
// tipo, placa e faixa valem para a obra (a resposta mais recente de qualquer relato do grupo), não só
// para o relato que representa o cartão: quem relatou por último pode ter pulado a pergunta.
// repr: a obra como um relato só (a data do primeiro relato, resolvida se nada seguiu aberto depois do
// último conserto): é o que vai para o prazo, "perto de você" e "seu bairro", contando obras e não relatos.
type Obra = { r: Relato; repr: Relato; ultimo: string; foto?: string; n: number; parada: number | null; abertos: number; visitas: { dia: string; sim: boolean }[]; tipo?: string; placa?: string; andamento: boolean; relatos: Relato[] };
function agruparObras(relatos: Relato[]): Obra[] {
  const grupos: Relato[][] = [];
  for (const r of [...relatos].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
    const tipo = (g: Relato[]) => g.find((x) => x.detalhes.obra)?.detalhes.obra;
    // a obra mais perto entre as que servem (não a primeira achada): relato sem tipo ao lado da obra C,
    // mas a 150 m da A, fica na C
    const g = grupos.filter((g) => metros(g[0], r) <= RAIO_MESMO_LUGAR && (!r.detalhes.obra || !tipo(g) || tipo(g) === r.detalhes.obra))
      .sort((a, b) => metros(a[0], r) - metros(b[0], r))[0];
    if (g) g.push(r);
    else grupos.push([r]);
  }
  return grupos.map((g) => {
    // a obra entregue (ou retomada) fecha os relatos de antes do conserto: vizinho que relatou antes e não
    // voltou para dizer "resolveu" não deixa a obra aberta para sempre. Cada problema fecha só o seu: pôr
    // os cones (sinalização resolvida) não entrega a escola parada ao lado. Parada, atrasada e abandonada
    // são o mesmo problema (a obra não anda).
    const problema = (x: Relato) => (x.category === 'obras_andamento' ? x.category : x.subtype);
    const fins = new Map<string, string>();
    for (const x of g) if (x.resolvido_em && x.resolvido_em > (fins.get(problema(x)) ?? '')) fins.set(problema(x), x.resolvido_em);
    const fim = [...fins.values()].sort().at(-1) ?? null;
    const vivo = (x: Relato) => { const f = fins.get(problema(x)); return aberto(x) && (!f || x.occurred_on > f); };
    const tempos = g.filter((r) => vivo(r) && r.detalhes.parada in MINIMO_PARADA).map((r) => MINIMO_PARADA[r.detalhes.parada] + diasDesde(r.occurred_on));
    // o cartão fala pelo relato aberto mais recente (ou pelo resolvido mais recente); a foto vem de qualquer um
    const recentes = [...g].reverse();
    const r = recentes.find(vivo) ?? recentes.find((x) => x.resolvido_em) ?? recentes[0];
    const abertos = g.filter(vivo).length;
    // obra retomada e parada de novo: as visitas de antes da entrega são de outra vez
    const entregue = abertos ? fins.get('obras_andamento') : undefined;
    const visitas = g.filter((x) => (x.detalhes.trabalhadores === 'Sim' || x.detalhes.trabalhadores === 'Não') && (!entregue || x.occurred_on > entregue)).map((x) => ({ dia: x.occurred_on, sim: x.detalhes.trabalhadores === 'Sim' }));
    // a resposta mais recente que diz algo ("não sei" não apaga um "sim" ou "não" de antes)
    const resposta = (id: string) => recentes.find((x) => x.detalhes[id] && x.detalhes[id] !== 'Não sei')?.detalhes[id];
    const tipoObra = resposta('obra');
    return { r, ultimo: recentes[0].occurred_on, foto: recentes.find((x) => x.fotos.length)?.fotos[0], n: g.length, parada: tempos.length ? Math.max(...tempos) : null, abertos, visitas,
      // aberta: a idade conta do relato aberto mais antigo (a vez de antes da entrega não soma); o tipo é o da obra
      repr: { ...r, occurred_on: (abertos ? g.find(vivo)! : g[0]).occurred_on, resolvido_em: abertos ? null : fim ?? r.resolvido_em, detalhes: { ...r.detalhes, obra: tipoObra ?? '' } },
      andamento: g.some((x) => x.category === 'obras_andamento'),
      relatos: g,
      tipo: tipoObra === 'Outra' ? undefined : tipoObra,
      // quem relatou "Obra sem placa" e pulou a pergunta da placa também conta como sem placa
      placa: resposta('placa') ?? (g.some((x) => x.subtype === 'Obra sem placa') ? 'Não' : undefined) };
  }).sort((a, b) => Number(b.abertos > 0) - Number(a.abertos > 0) || (b.parada ?? -1) - (a.parada ?? -1) || b.n - a.n);
}
const ESTADO_OBRA: Record<string, string> = { 'Obra parada': 'Parada', 'Obra atrasada': 'Atrasada', 'Obra abandonada': 'Abandonada' };
const br = (iso: string) => iso.split('-').reverse().join('/');
const tempo = (dias: number) => (dias < 2 ? '1 dia' : dias < 60 ? `${dias} dias` : dias < 730 ? `${Math.floor(dias / 30)} meses` : `${Math.floor(dias / 365)} anos`);

// Quem passou viu trabalhadores? Uma marca por visita relatada (cheia = sim, vazada = não), as
// últimas 10, e a frase que resume a sequência mais recente.
function Visitas({ visitas }: { visitas: Obra['visitas'] }) {
  if (!visitas.length) return <span className="mt-auto" />;
  const ultimas = visitas.slice(-10);
  let seguidas = 0;
  for (let i = visitas.length - 1; i >= 0 && !visitas[i].sim; i--) seguidas++;
  const frase = seguidas >= 2 ? `Nas últimas ${seguidas} visitas relatadas, ninguém viu trabalhadores`
    : visitas.at(-1)!.sim ? 'Na última visita relatada, havia trabalhadores'
    : 'Na última visita relatada, ninguém trabalhando';
  return (
    <span className="mt-auto block pt-3">
      <span className="flex items-center gap-1" aria-hidden="true">
        {ultimas.map((v, i) => (
          <span key={i} title={`${v.dia.split('-').reverse().join('/')}: ${v.sim ? 'havia trabalhadores' : 'ninguém trabalhando'}`}
            className={`visita size-2.5 rounded-full border-2 border-(--area) ${v.sim ? 'bg-(--area)' : ''}`} style={{ animationDelay: `${i * 70}ms` }} />
        ))}
      </span>
      <span className="mt-1.5 block text-xs text-ink-muted">{frase}.</span>
    </span>
  );
}

// Uma obra relatada em cartão grande: foto (ou o desenho), o que é, há quanto tempo, se tem placa.
function CartaoObra({ o, aoVer, aoPedir }: { o: Obra; aoVer: (r: Relato) => void; aoPedir: (o: Obra) => void }) {
  const { r, n, parada, foto } = o;
  const nome = `${o.tipo ?? 'Obra pública'}, ${r.neighborhood}`;
  return (
    <article className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/8 bg-white/[.03] text-left transition-[border-color] duration-300 hover:border-white/15">
      <span className="relative block aspect-[16/9] overflow-hidden bg-[repeating-linear-gradient(135deg,rgba(217,119,6,.14)_0_14px,color-mix(in_srgb,var(--color-night)_70%,transparent)_14px_28px)]">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor
          <img src={`/api/fotos/${foto}`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="grid size-full place-items-center text-(--area-tinta)"><IconeArea area="obras" className="size-12 opacity-80" /></span>
        )}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="chip chip-area !bg-night/80">{r.subtype}</span>
          {o.placa === 'Não' && r.subtype !== 'Obra sem placa' && <span className="chip !bg-night/80 !text-accent">sem placa</span>}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-1 p-4">
        <span className="flex items-start justify-between gap-2"><span className="text-base font-semibold">{o.tipo ?? 'Obra pública'}</span><Estado r={r} /></span>
        <span className="text-xs text-ink-muted">{r.neighborhood} · {n > 1 ? `${n} relatos, o último ${haQuanto(o.ultimo)}` : `relatada ${haQuanto(o.ultimo)}`}</span>
        {parada ? <span className="mt-2 text-sm font-semibold text-(--area-tinta)">{ESTADO_OBRA[r.subtype] ?? 'Assim'} há pelo menos {tempo(parada)}</span> : null}
        <Visitas visitas={o.visitas} />
        {/* a obra contada pelos vizinhos, do relato mais novo ao mais antigo: parou, voltou, parou de novo */}
        {n > 1 && (
          <details className="pt-3 text-xs">
            <summary className="cursor-pointer font-semibold">Linha do tempo · {n} relatos</summary>
            <ol className="mt-2 space-y-1.5 border-l border-white/12 pl-3">
              {o.relatos.slice(-8).reverse().map((x) => (
                <li key={x.id}>
                  <span className="tabular-nums text-ink-muted">{br(x.occurred_on)}</span> {x.subtype}
                  {x.detalhes.trabalhadores === 'Sim' ? ', havia trabalhadores' : x.detalhes.trabalhadores === 'Não' ? ', ninguém trabalhando' : ''}
                  {x.resolvido_em && <span className="text-ink-muted">. Resolvido em {br(x.resolvido_em)}</span>}
                </li>
              ))}
              {n > 8 && <li className="text-ink-muted">e mais {n - 8} {n - 8 === 1 ? 'relato' : 'relatos'} antes</li>}
            </ol>
          </details>
        )}
        <span className="flex gap-4 pt-3 text-xs font-semibold">
          <button type="button" onClick={() => aoVer(r)} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Ver no mapa<span className="sr-only">: {nome}</span></button>
          <button type="button" onClick={() => aoPedir(o)} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Pedir os dados desta obra<span className="sr-only">: {nome}</span></button>
        </span>
        {/* quem passa todo dia pela obra parada é quem mais cobra: o texto já sai com o tempo e o lugar */}
        <span className="pt-2 text-xs"><Compartilhar caminho="/obras" rotulo="Compartilhar" sobre={nome} texto={`${o.tipo ?? 'Obra pública'} ${acharBairro(r.neighborhood) ? 'no bairro' : 'em'} ${r.neighborhood}: ${o.abertos ? `${(ESTADO_OBRA[r.subtype] ?? r.subtype).toLowerCase()}${parada ? ` há pelo menos ${tempo(parada)}` : ''}${o.placa === 'Não' && r.subtype !== 'Obra sem placa' ? ', sem placa' : ''}` : 'resolvida, segundo a comunidade'}. Relatado no Alerta Cariri:`} /></span>
      </span>
    </article>
  );
}

// Pedido de informação pela Lei de Acesso à Informação, pronto para copiar e mandar à Ouvidoria.
// Até quando o órgão tem para responder: 20 dias a partir do pedido, mais 10 se ele justificar
// a prorrogação (Lei 12.527/2011, art. 11). Negado ou sem resposta: recurso em 10 dias (art. 15).
const somaDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
function PrazoLai() {
  const [dia, setDia] = useState('');
  const [hoje, setHoje] = useState('');
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data do aparelho, lida depois da montagem (o servidor está em UTC)
  useEffect(() => setHoje(hojeIso()), []);
  // o campo de data do Chrome aceita ano com 5 dígitos ("20266-11-02"): sem esta conferência a conta da
  // data dava "Invalid time value" e derrubava a página inteira
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(Date.parse(dia));
  const prazo = valido ? somaDias(dia, 20) : '';
  const prorrogado = valido ? somaDias(dia, 30) : '';
  return (
    <div className="mt-5 border-t border-white/8 pt-5">
      <label htmlFor="dia-lai" className="text-sm font-semibold">Já mandou? Quando?</label>
      <input id="dia-lai" type="date" max={hoje || undefined} value={dia} onChange={(e) => setDia(e.target.value)} className="field !w-auto" />
      {/* a região de aviso fica montada desde o início: montada junto com a 1ª mensagem, o leitor de tela não a lê */}
      <p role="status" className="mt-3 text-sm leading-relaxed">
        {valido && (hoje <= prazo
            ? <>Resposta até <span className="font-semibold">{br(prazo)}</span>. Se o órgão justificar a prorrogação, até <span className="font-semibold">{br(prorrogado)}</span>.</>
            : hoje <= prorrogado
              ? <>Os 20 dias acabaram em {br(prazo)}. Só vale esperar até <span className="font-semibold">{br(prorrogado)}</span> se o órgão avisou, com justificativa, que precisava de mais 10.</>
              : <>O prazo acabou em {br(prorrogado)}, mesmo com prorrogação. Sem resposta, faça uma reclamação pela Ouvidoria, citando o número do pedido; se continuar sem resposta, o Ministério Público pode cobrar. Se vier uma recusa, o recurso é em até 10 dias depois de recebê-la (art. 15).</>)}
      </p>
      {valido && <p className="mt-2 text-xs text-ink-muted">Prazo contado em dias corridos. Se o último dia cair em fim de semana ou feriado, costuma valer o dia útil seguinte.</p>}
    </div>
  );
}

function PedidoLai({ o }: { o: Obra | null }) {
  const [copiado, setCopiado] = useState(false);
  const r = o?.r;
  // "a obra de prédio público", não "a prédio público". O ponto público é arredondado (~100 m): vai com
  // 3 casas e "aproximadamente", sem fingir precisão de metro
  const tipo = o?.tipo && o.tipo !== 'Outra' ? `obra de ${o.tipo.toLowerCase()}` : 'obra pública';
  const onde = r && (BAIRROS.some((b) => b.name === r.neighborhood) ? `no bairro ${r.neighborhood}` : `em ${r.neighborhood}`);
  const obra = r ? `${tipo} ${onde} (aproximadamente nas coordenadas ${r.lat.toFixed(3)}, ${r.lng.toFixed(3)})` : 'obra pública [descreva a obra e o bairro]';
  async function copiar() {
    const ok = await navigator.clipboard?.writeText(texto).then(() => true, () => false);
    if (ok) { setCopiado(true); setTimeout(() => setCopiado(false), 2400); }
    else prompt('Copie o pedido abaixo:', texto); // navegador de aplicativo sem área de transferência
  }
  const texto = `Com base na Lei de Acesso à Informação (Lei 12.527/2011), solicito as seguintes informações sobre a ${obra}, no Crato: valor do contrato e quanto já foi pago, empresa contratada, data de início, prazo de entrega previsto e situação atual da obra.`;
  return (
    <div className="card p-6">
      <p className="text-sm leading-relaxed">{texto}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={copiar} className="btn-area">
          {copiado ? 'Copiado' : 'Copiar o pedido'}
        </button>
        <a href="https://ouvidoria.crato.ce.gov.br/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Abrir a Ouvidoria do Crato<span className="sr-only"> (abre em outra aba)</span></a>
      </div>
      <p role="status" className="sr-only">{copiado ? 'Pedido copiado' : ''}</p>
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">O órgão tem até 20 dias para responder, prorrogáveis por mais 10 com justificativa. Guarde o número do pedido.</p>
      <PrazoLai />
    </div>
  );
}

export default function PaginaObras() {
  const { relatos, erro } = useRelatos('obras', 365);
  const [foco, ver] = useVer();
  const [alvo, setAlvo] = useState<Obra | null>(null);
  // leva até o pedido e põe o foco nele: quem usa teclado ou leitor de tela segue do cartão para o texto
  const pedir = (o: Obra) => {
    setAlvo(o);
    const s = document.getElementById('pedido-lai');
    s?.setAttribute('tabindex', '-1');
    s?.focus({ preventScroll: true });
    s?.scrollIntoView({ behavior: comportamento(), block: 'start' });
  };
  const rs = relatos ?? [];
  const obras = useMemo(() => agruparObras(relatos ?? []), [relatos]);
  // por obra: cinco vizinhos falando da mesma obra sem placa são uma obra sem placa
  const comPlaca = obras.filter((o) => o.placa);
  const semPlaca = comPlaca.filter((o) => o.placa === 'Não').length;
  // por obra (não por relato), contando o tempo que passou desde cada relato
  const longas = obras.filter((o) => (o.parada ?? 0) >= 182).length;
  const comProblema = obras.filter((o) => o.abertos).length;

  return (
    <PaginaArea area="obras">
      <CabecalhoArea
        area="obras"
        erro={erro}
        titulo={<>Obra <span className="t-parada">parada</span> também é dinheiro público.</>}
        texto="Escola que não fica pronta, praça abandonada, calçamento pela metade. Toda obra pública precisa de placa com valor, empresa e prazo. Fotografe a placa: ela é a prova."
        aoVivo={relatos ? `${comProblema} ${comProblema === 1 ? 'obra' : 'obras'} com problema em aberto` : 'carregando…'}
      />

      <Secao rotulo="Seu bairro" titulo="Obras com problema no seu bairro">
        {relatos ? <NoSeuBairro erro={erro} relatos={obras.map((o) => o.repr)} aoVer={ver} vazio="Nenhuma obra com problema em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="Obras perto de você" texto="Obra parada, atrasada ou sem placa a até 1 km de onde você está. Se passar por uma, diga se viu trabalhadores: é o que mostra se a obra andou.">
        {relatos ? <PertoDeVoce relatos={obras.map((o) => o.repr)} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Em números" titulo="O que os relatos mostram">
        {relatos ? <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Obras relatadas" valor={obras.length} nota={`${rs.length} ${rs.length === 1 ? 'relato' : 'relatos'}`} />
          <Numero rotulo="Sem placa" valor={comPlaca.length ? `${Math.round((semPlaca / comPlaca.length) * 100)}%` : '—'} nota="entre as obras com resposta" />
          <Numero rotulo="Assim há 6 meses ou mais" valor={longas} />
          <Numero rotulo="Já resolvidas" valor={obras.filter((o) => !o.abertos).length} />
        </dl> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao rotulo="Obras" titulo="Cada obra, do jeito que está">
        {relatos && (obras.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {obras.slice(0, 12).map((o) => <li key={o.r.id} className="min-w-0"><CartaoObra o={o} aoVer={ver} aoPedir={pedir} /></li>)}
          </ul>
        ) : <Vazio area="obras" texto="Nenhuma obra relatada. Conhece uma obra parada ou sem placa? Uma foto já ajuda." />)}
        {!relatos && <Carregando erro={erro} className="h-64" />}
      </Secao>

      <Secao rotulo="Retrato" titulo="Que obras, e há quanto tempo assim">
        {relatos ? <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Tipo de obra</h3><Barras linhas={contar(obras, (o) => o.tipo)} /></div>
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Há quanto tempo está assim</h3><Barras linhas={contar(obras.filter((o) => o.abertos), (o) => o.parada === null ? undefined : o.parada < 30 ? 'Menos de um mês' : o.parada < 182 ? '1 a 6 meses' : o.parada < 365 ? '6 meses a 1 ano' : 'Mais de um ano')} /></div>
        </div> : <Carregando erro={erro} className="h-48" />}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto tempo uma obra fica parada" texto="Do relato até alguém dizer que a obra voltou a andar ou foi entregue, entre os casos já resolvidos, por tipo de obra.">
        {/* por obra (do primeiro relato até a entrega), não por relato: cinco vizinhos não são cinco obras */}
        {relatos ? <TempoDeResposta relatos={obras.filter((o) => o.andamento).map((o) => o.repr)} grupo={(r) => r.detalhes.obra && r.detalhes.obra !== 'Outra' ? r.detalhes.obra : 'Outras obras'} ordem={[...(AREAS.obras.perguntas.find((p) => p.id === 'obra')?.opcoes ?? []).filter((o) => o !== 'Outra'), 'Outras obras']} vazio="Ainda não há obras resolvidas para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao id="pedido-lai" rotulo="Lei de Acesso à Informação" titulo="Peça os dados da obra" texto="Valor, empresa e prazo de uma obra pública são informação pública. O pedido abaixo já sai pronto; escolha uma obra acima para preenchê-lo.">
        <PedidoLai o={alvo} />
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde estão">
        <MapaServico relatos={relatos} area="obras" foco={foco} />
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem cobrar">
        <EscadaReclamacao passos={[
          { orgao: 'seinfra', quando: 'Obra da Prefeitura: Secretaria de Infraestrutura, que fiscaliza o contrato.' },
          { orgao: 'ouvidoria', quando: 'Peça informação sobre prazo e valor. A Lei de Acesso à Informação garante a resposta.' },
          { orgao: 'mpce', quando: 'Obra abandonada ou com indício de irregularidade: Ministério Público.' },
        ]} />
      </Secao>
    </PaginaArea>
  );
}
