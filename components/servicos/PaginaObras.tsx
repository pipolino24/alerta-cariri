'use client';

import { abrirFotos } from './fotos';
import { useEffect, useMemo, useState } from 'react';
import MapaServico, { useVer } from './MapaDinamico';
import { comportamento } from '@/lib/movimento';
import { AREAS } from '@/lib/areas';
import { BAIRROS, acharBairro } from '@/lib/bairros';
import { Carregando, Barras, CabecalhoArea, Compartilhar, EscadaReclamacao, Estado, NoSeuBairro, Numero, PaginaArea, PertoDeVoce, Secao, TempoDeResposta, Vazio, contar, VotoSituacao } from './pecas';
import { haQuanto, hojeIso, useRelatos, type Relato } from './useRelatos';
import { agruparObras, type Obra } from './obras';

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

// A primeira e a última foto, com as datas: o que uma obra parada mostra melhor é que nada mudou.
function AntesEAgora({ relatos }: { relatos: Relato[] }) {
  const comFoto = relatos.filter((r) => r.fotos.length);
  if (comFoto.length < 2) return null;
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {[comFoto[0], comFoto.at(-1)!].map((r, i) => (
        <button key={r.id} type="button" onClick={() => abrirFotos(r.fotos, 0)} className="min-w-0 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor */}
          <img src={`/api/fotos/${r.fotos[0]}`} alt={`Foto de ${br(r.occurred_on)}`} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-xl object-cover" />
          <span className="mt-1 block tabular-nums text-ink-muted">{i ? 'Agora' : 'Antes'}: {br(r.occurred_on)}</span>
        </button>
      ))}
    </div>
  );
}

// Uma obra relatada em cartão grande: foto (ou o desenho), o que é, há quanto tempo, se tem placa.
function CartaoObra({ o, aoVer, aoPedir }: { o: Obra; aoVer: (r: Relato) => void; aoPedir: (o: Obra) => void }) {
  const { r, n, parada, foto } = o;
  const nome = `${o.tipo ?? 'Obra pública'}, ${r.neighborhood}`;
  const andamento = o.vivos.filter((x) => x.category === 'obras_andamento').at(-1);
  const selos = <>
    <span className="chip chip-area !bg-night/80">{r.subtype}</span>
    {o.placa === 'Não' && r.subtype !== 'Obra sem placa' && <span className="chip !bg-night/80 !text-accent">sem placa</span>}
    {r.detalhes.na_lista === 'Não' && <span className="chip !bg-night/80">não achada na lista da Prefeitura</span>}
  </>;
  return (
    <article className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/8 bg-white/[.03] text-left transition-[border-color] duration-300 hover:border-white/15">
      {/* sem foto, a faixa fina de obra: uma caixa de 200 px com o mesmo cone em cada cartão deixava a página imensa no celular */}
      {foto ? (
        <span className="relative block aspect-[16/9] overflow-hidden bg-night/40">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor */}
          <img src={`/api/fotos/${foto}`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
          <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">{selos}</span>
        </span>
      ) : (
        <>
          <span aria-hidden="true" className="block h-1.5 bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--area)_70%,transparent)_0_10px,transparent_10px_20px)]" />
          <span className="flex flex-wrap gap-1.5 px-4 pt-3.5">{selos}</span>
        </>
      )}
      <span className="flex flex-1 flex-col gap-1 p-4">
        <span className="flex items-start justify-between gap-2"><span className="text-base font-semibold">{o.tipo ?? 'Obra pública'}</span><Estado r={r} /></span>
        <span className="text-xs text-ink-muted">{r.neighborhood} · {n > 1 ? `${n} relatos, o último ${haQuanto(o.ultimo)}` : `relatada ${haQuanto(o.ultimo)}`}</span>
        {parada ? <span className="mt-2 text-sm font-semibold text-(--area-tinta)">{ESTADO_OBRA[r.subtype] ?? 'Assim'} há pelo menos {tempo(parada)}</span> : null}
        {o.abertos > 0 ? <Visitas visitas={o.visitas} /> : <span className="mt-auto" />}
        {/* quem passa em frente todo dia responde em um toque; "voltou a andar" fecha a vez dela, sem relato novo */}
        {andamento && <VotoSituacao id={andamento.id} continua="Continua parada" resolveu="Voltou a andar" sobre={nome} className="pt-3" />}
        {/* a obra contada pelos vizinhos, do relato mais novo ao mais antigo: parou, voltou, parou de novo */}
        {n > 1 && (
          <details className="pt-3 text-xs">
            <summary className="cursor-pointer font-semibold">Linha do tempo · {n} relatos</summary>
            <AntesEAgora relatos={o.relatos} />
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
          <button type="button" onClick={() => aoVer(r)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {nome}</span></button>
          <button type="button" onClick={() => aoPedir(o)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Pedir os dados desta obra<span className="sr-only">: {nome}</span></button>
        </span>
        {/* quem passa todo dia pela obra parada é quem mais cobra: o texto já sai com o tempo e o lugar */}
        <span className="pt-2 text-xs"><Compartilhar caminho="/obras" rotulo="Compartilhar" sobre={nome} texto={`${o.tipo ? `Obra de ${o.tipo.toLowerCase()}` : 'Obra pública'} ${acharBairro(r.neighborhood) ? 'no bairro' : 'em'} ${r.neighborhood}: ${o.abertos ? `${(ESTADO_OBRA[r.subtype] ?? r.subtype).toLowerCase()}${parada ? ` há pelo menos ${tempo(parada)}` : ''}${o.placa === 'Não' && r.subtype !== 'Obra sem placa' ? ', sem placa' : ''}` : 'resolvida, segundo a comunidade'}. Relatado no Alerta Cariri:`} /></span>
      </span>
    </article>
  );
}

const somaDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
// Pedido de informação pela Lei de Acesso à Informação, pronto para copiar e mandar à Ouvidoria.
// Até quando o órgão tem para responder: 20 dias, mais 10 se ele justificar a prorrogação (Lei 12.527/2011, art. 11),
// contados do primeiro dia útil depois do pedido (Decreto municipal 1503001/2018, art. 9º). Negado ou sem resposta:
// recurso à Controladoria e Ouvidoria (arts. 13 e 14).
// ponytail: feriado não entra na conta do dia útil; quem pediu na véspera de um feriado tem um dia a mais que o aviso.
const primeiroUtil = (iso: string) => { let d = somaDias(iso, 1); while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = somaDias(d, 1); return d; };
// A data do pedido fica guardada neste aparelho: o prazo só importa dali a 20 dias, quando a pessoa volta sem lembrar o dia.
const CHAVE_LAI = 'ac-pedido-lai';
function PrazoLai() {
  const [dia, setDia] = useState('');
  const [hoje, setHoje] = useState('');
  /* eslint-disable react-hooks/set-state-in-effect -- data do aparelho, lida depois da montagem (o servidor está em UTC) */
  useEffect(() => {
    setHoje(hojeIso());
    try { setDia(localStorage.getItem(CHAVE_LAI) ?? ''); } catch { /* sem armazenamento */ }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const escolher = (v: string) => {
    setDia(v);
    try { if (v) localStorage.setItem(CHAVE_LAI, v); else localStorage.removeItem(CHAVE_LAI); } catch { /* só nesta visita */ }
  };
  // o campo de data do Chrome aceita ano com 5 dígitos ("20266-11-02"): sem esta conferência a conta da
  // data dava "Invalid time value" e derrubava a página inteira
  // e enquanto digita o ano o campo manda "0002-11-02": só vale desde a lei (16/05/2012) e até hoje
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(dia) && !Number.isNaN(Date.parse(dia)) && dia >= '2012-05-16' && (!hoje || dia <= hoje);
  const prazo = valido ? somaDias(primeiroUtil(dia), 19) : '';
  const prorrogado = valido ? somaDias(primeiroUtil(dia), 29) : '';
  return (
    <div className="mt-5 border-t border-white/8 pt-5">
      <label htmlFor="dia-lai" className="text-sm font-semibold">Já mandou? Quando?</label>
      <input id="dia-lai" type="date" max={hoje || undefined} value={dia} onChange={(e) => escolher(e.target.value)} className="field !w-auto" />
      {/* a região de aviso fica montada desde o início: montada junto com a 1ª mensagem, o leitor de tela não a lê */}
      <p role="status" className="mt-3 text-sm leading-relaxed">
        {valido && (hoje <= prazo
            ? <>Resposta até <span className="font-semibold">{br(prazo)}</span>. Se o órgão justificar a prorrogação, até <span className="font-semibold">{br(prorrogado)}</span>.</>
            : hoje <= prorrogado
              ? <>Os 20 dias acabaram em {br(prazo)}. Só vale esperar até <span className="font-semibold">{br(prorrogado)}</span> se o órgão avisou, com justificativa, que precisava de mais 10.</>
              : <>O prazo acabou em {br(prorrogado)}, mesmo com prorrogação. Sem resposta, você pode recorrer à Controladoria e Ouvidoria do Município, citando o número do pedido; se continuar sem resposta, o Ministério Público pode cobrar. Se vier uma recusa, o recurso é em até 10 dias depois de recebê-la.</>)}
      </p>
      {valido && <p className="mt-2 text-xs text-ink-muted">Prazo contado em dias corridos, a partir do primeiro dia útil depois do pedido. Se o último dia cair em fim de semana ou feriado, costuma valer o dia útil seguinte.</p>}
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
  const texto = `Com base na Lei de Acesso à Informação (Lei 12.527/2011), solicito as seguintes informações sobre a ${obra}, no Crato: valor do contrato e quanto já foi pago, empresa contratada, data de início, prazo de entrega previsto e situação atual da obra. Se estiver parada, o motivo, o responsável e a data prevista para voltar.`;
  return (
    <div className="card p-6">
      <p className="text-sm leading-relaxed">{texto}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={copiar} className="btn-area">
          {copiado ? 'Copiado' : 'Copiar o pedido'}
        </button>
        <a href="https://ouvidoria.crato.ce.gov.br/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Abrir o e-SIC (botão Solicitar Informação)<span className="sr-only"> (abre em outra aba)</span></a>
      </div>
      <p role="status" className="sr-only">{copiado ? 'Pedido copiado' : ''}</p>
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">O órgão tem até 20 dias para responder, prorrogáveis por mais 10 com justificativa. Guarde o número do pedido. O pedido exige a sua identificação, mas você não precisa dizer o motivo (art. 10).</p>
      <PrazoLai />
    </div>
  );
}

export default function PaginaObras() {
  const { relatos, erro } = useRelatos('obras', 365);
  const [foco, ver] = useVer();
  const [alvo, setAlvo] = useState<Obra | null>(null);
  const [todas, setTodas] = useState(false);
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
  // no mapa, o que vale: obra entregue não fica com alfinetes abertos ao lado do anel verde. O relato que fala
  // pelo cartão vai sempre: é ele que "ver no mapa" abre
  const noMapa = useMemo(() => relatos && obras.flatMap((o) => [...new Set([...o.vivos, ...o.relatos.filter((x) => x.resolvido_em), o.r])]), [relatos, obras]);
  // por obra: cinco vizinhos falando da mesma obra sem placa são uma obra sem placa
  const comPlaca = obras.filter((o) => o.placa);
  const semPlaca = comPlaca.filter((o) => o.placa === 'Não').length;
  // por obra (não por relato), contando o tempo que passou desde cada relato
  const longas = obras.filter((o) => (o.parada ?? 0) >= 182).length;
  const comProblema = obras.filter((o) => o.abertos).length;
  // até 4 obras, os cartões e o mapa: "sem placa 100%" com uma obra só não diz nada. Conta obra, não relato
  const poucos = (!!relatos && obras.length < 5) || (erro && !relatos);

  const secaoObras = (
      <Secao rotulo="Obras" titulo="Cada obra, do jeito que está">
        {relatos && (obras.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* a chave é o primeiro relato da obra: a do relato que fala pelo cartão mudava e fechava a linha do tempo */}
            {(todas ? obras : obras.slice(0, 12)).map((o) => <li key={o.relatos[0].id} className="min-w-0"><CartaoObra o={o} aoVer={ver} aoPedir={pedir} /></li>)}
          </ul>
        ) : <Vazio area="obras" texto="Nenhuma obra relatada. Conhece uma obra parada ou sem placa? Uma foto já ajuda." />)}
        {obras.length > 12 && <button type="button" onClick={() => setTodas((t) => !t)} className="mt-4 text-xs font-semibold text-amber hover:underline">{todas ? 'Mostrar menos' : `Ver todas as ${obras.length}`}</button>}
        {!relatos && <Carregando erro={erro} className="h-64" />}
      </Secao>
  );
  const secaoMapa = (
      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde estão">
        <MapaServico relatos={noMapa} erro={erro} area="obras" foco={foco} />
      </Secao>
  );

  return (
    <PaginaArea area="obras">
      <CabecalhoArea
        area="obras"
        erro={erro}
        titulo={<>Obra <span className="t-parada">parada</span> também é dinheiro público.</>}
        texto="Escola que não fica pronta, praça abandonada, calçamento pela metade. Obra precisa de placa com o nome dos responsáveis, e valor, empresa e prazo são públicos. Fotografe a obra; da placa, anote o prazo."
        aoVivo={relatos && !obras.length ? 'Ainda sem relatos aqui. O pedido e os telefones abaixo já valem.' : relatos && !comProblema ? 'Ninguém relatou obra com problema em aberto.' : relatos ? `${comProblema} ${comProblema === 1 ? 'obra' : 'obras'} com problema em aberto` : 'carregando…'}
      />

      {poucos ? (obras.length ? <>{secaoObras}{secaoMapa}</> : null) : <>
      <Secao rotulo="Seu bairro" titulo="Obras com problema no seu bairro">
        {relatos ? <NoSeuBairro relatos={obras.map((o) => o.repr)} aoVer={ver} vazio="Ninguém relatou obra com problema em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="Obras perto de você" texto="Obra parada, atrasada ou sem placa a até 1 km de onde você está. Se passar por uma, relate de novo e diga se viu trabalhadores: é o que mostra se a obra andou.">
        {relatos ? <PertoDeVoce relatos={obras.map((o) => o.repr)} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Em números" titulo="O que os relatos mostram">
        {relatos ? <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Obras relatadas" valor={obras.length} nota={`${rs.length} ${rs.length === 1 ? 'relato' : 'relatos'}`} />
          <Numero rotulo="Sem placa" valor={comPlaca.length >= 5 ? `${Math.round((semPlaca / comPlaca.length) * 100)}%` : '—'} nota={comPlaca.length >= 5 ? 'entre as obras com resposta' : 'aparece com 5 respostas'} />
          <Numero rotulo="Assim há 6 meses ou mais" valor={longas} />
          <Numero rotulo="Já resolvidas" valor={obras.filter((o) => !o.abertos).length} />
        </dl> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {secaoObras}

      <Secao rotulo="Retrato" titulo="Que obras, e há quanto tempo assim">
        {relatos ? <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Tipo de obra</h3><Barras linhas={contar(obras, (o) => o.tipo)} /></div>
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Há quanto tempo está assim</h3><Barras linhas={contar(obras.filter((o) => o.abertos), (o) => o.parada === null ? undefined : o.parada < 30 ? 'Menos de um mês' : o.parada < 182 ? '1 a 6 meses' : o.parada < 365 ? '6 meses a 1 ano' : 'Mais de um ano')} /></div>
        </div> : <Carregando erro={erro} className="h-48" />}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto tempo uma obra fica parada" texto="Do relato até alguém dizer que a obra voltou a andar ou foi entregue, entre os casos já resolvidos, por tipo de obra.">
        {/* por vez que a obra parou (do primeiro relato até a entrega), não por relato: cinco vizinhos não são cinco obras */}
        {relatos ? <TempoDeResposta relatos={obras.flatMap((o) => o.prazos)} grupo={(r) => r.detalhes.obra && r.detalhes.obra !== 'Outra' ? r.detalhes.obra : 'Outras obras'} ordem={[...(AREAS.obras.perguntas.find((p) => p.id === 'obra')?.opcoes ?? []).filter((o) => o !== 'Outra'), 'Outras obras']} vazio="Ainda não há obras resolvidas para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {secaoMapa}
      </>}

      <Secao id="pedido-lai" rotulo="Lei de Acesso à Informação" titulo="Peça os dados da obra" texto={<>A Prefeitura publica uma <a href="https://crato.ce.gov.br/obras.php" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4">lista de obras</a>, com valor, empresa, início, previsão e situação: comece por ela. Não achou, ou a lista não bate com o que você vê? O pedido abaixo já sai pronto{obras.length ? '; escolha uma obra acima para preenchê-lo' : ''}. Obra parada há mais de um mês, em contrato pela lei de licitações nova, precisa de aviso na obra e na internet com o motivo, o responsável e a data de volta (Lei 14.133/2021, art. 115).</>}>
        <PedidoLai o={alvo} />
      </Secao>


      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem cobrar">
        <EscadaReclamacao passos={[
          { orgao: 'seinfra', quando: 'Obra da Prefeitura: a secretaria que contratou, que aparece na lista de obras. Em geral, a Infraestrutura.' },
          { orgao: 'ouvidoria', quando: 'Peça informação sobre prazo e valor. A Lei de Acesso à Informação garante a resposta.' },
          { orgao: 'tce', quando: 'Dinheiro público mal usado: Tribunal de Contas.' },
          { orgao: 'mpce', quando: 'Obra abandonada ou com indício de irregularidade: Ministério Público.' },
        ]} />
        <p className="mt-6 text-sm leading-relaxed text-ink-muted">Obra do Estado: Ceará Transparente, 155. Obra do Governo Federal: Fala.BR.</p>
      </Secao>
    </PaginaArea>
  );
}
