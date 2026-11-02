'use client';

import { useMemo, useState } from 'react';
import MapaServico, { useVer } from './MapaDinamico';
import IconeArea from '../IconeArea';
import { Barras, CabecalhoArea, EscadaReclamacao, Estado, Numero, PaginaArea, Secao, Vazio, contar } from './pecas';
import { diasDesde, haQuanto, useRelatos, type Relato } from './useRelatos';

// Uma obra pode ter vários relatos (cada vizinho relata a sua vez). Agrupa os que estão a
// ~100 m um do outro e são do mesmo tipo de obra. "Parada há pelo menos": o mínimo da
// resposta "há quanto tempo está assim" mais os dias desde aquele relato, o maior entre os
// relatos ainda abertos do grupo (obra resolvida não conta tempo).
const MINIMO_PARADA: Record<string, number> = { 'Menos de um mês': 0, '1 a 6 meses': 30, '6 meses a 1 ano': 182, 'Mais de um ano': 365 };
type Obra = { r: Relato; n: number; parada: number | null; abertos: number };
function agruparObras(relatos: Relato[]): Obra[] {
  const m = new Map<string, Relato[]>();
  for (const r of relatos) {
    const k = `${Math.round(r.lat / 0.001)}:${Math.round(r.lng / 0.001)}:${r.detalhes.obra ?? ''}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.values()].map((g) => {
    const tempos = g.filter((r) => !r.resolvido_em && r.detalhes.parada in MINIMO_PARADA).map((r) => MINIMO_PARADA[r.detalhes.parada] + diasDesde(r.occurred_on));
    return { r: g.find((r) => r.fotos.length) ?? g[0], n: g.length, parada: tempos.length ? Math.max(...tempos) : null, abertos: g.filter((r) => !r.resolvido_em).length };
  }).sort((a, b) => Number(b.abertos > 0) - Number(a.abertos > 0) || (b.parada ?? -1) - (a.parada ?? -1) || b.n - a.n);
}
const ESTADO_OBRA: Record<string, string> = { 'Obra parada': 'Parada', 'Obra atrasada': 'Atrasada', 'Obra abandonada': 'Abandonada' };
const tempo = (dias: number) => (dias < 60 ? `${dias} dias` : dias < 730 ? `${Math.floor(dias / 30)} meses` : `${Math.floor(dias / 365)} anos`);

// Uma obra relatada em cartão grande: foto (ou o desenho), o que é, há quanto tempo, se tem placa.
function CartaoObra({ o, aoVer, aoPedir }: { o: Obra; aoVer: (r: Relato) => void; aoPedir: (r: Relato) => void }) {
  const { r, n, parada } = o;
  const d = r.detalhes;
  return (
    <article className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/8 bg-white/[.03] text-left transition-[border-color] duration-300 hover:border-white/15">
      <span className="relative block aspect-[16/9] overflow-hidden bg-[repeating-linear-gradient(135deg,rgba(217,119,6,.14)_0_14px,color-mix(in_srgb,var(--color-night)_70%,transparent)_14px_28px)]">
        {r.fotos[0] ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor
          <img src={`/api/fotos/${r.fotos[0]}`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="grid size-full place-items-center text-(--area-tinta)"><IconeArea area="obras" className="size-12 opacity-80" /></span>
        )}
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="chip chip-area !bg-night/80">{r.subtype}</span>
          {d.placa === 'Não' && <span className="chip !bg-night/80 !text-accent">sem placa</span>}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-1 p-4">
        <span className="flex items-start justify-between gap-2"><span className="text-base font-semibold">{d.obra ?? 'Obra pública'}</span><Estado r={r} /></span>
        <span className="text-xs text-ink-muted">{r.neighborhood} · {n > 1 ? `${n} relatos, o último ${haQuanto(r.occurred_on)}` : `relatada ${haQuanto(r.occurred_on)}`}</span>
        {parada !== null && <span className="mt-2 text-sm font-semibold text-(--area-tinta)">{ESTADO_OBRA[r.subtype] ?? 'Assim'} há pelo menos {tempo(parada)}</span>}
        <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-3 text-xs text-ink-muted">
          {d.trabalhadores && <span>trabalhadores: {d.trabalhadores.toLowerCase()}</span>}
        </span>
        <span className="flex gap-4 pt-3 text-xs font-semibold">
          <button type="button" onClick={() => aoVer(r)} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Ver no mapa</button>
          <button type="button" onClick={() => aoPedir(r)} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Pedir os dados desta obra</button>
        </span>
      </span>
    </article>
  );
}

// Pedido de informação pela Lei de Acesso à Informação, pronto para copiar e mandar à Ouvidoria.
function PedidoLai({ r }: { r: Relato | null }) {
  const [copiado, setCopiado] = useState(false);
  // "a obra de prédio público", não "a prédio público"; o ponto do mapa ajuda a achar a obra certa
  const tipo = r?.detalhes.obra && r.detalhes.obra !== 'Outra' ? `obra de ${r.detalhes.obra.toLowerCase()}` : 'obra pública';
  const obra = r ? `${tipo} no bairro ${r.neighborhood} (ponto ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)} no mapa)` : 'obra pública [descreva a obra e o bairro]';
  const texto = `Com base na Lei de Acesso à Informação (Lei 12.527/2011), solicito as seguintes informações sobre a ${obra}, no Crato: valor do contrato e quanto já foi pago, empresa contratada, data de início, prazo de entrega previsto e situação atual da obra.`;
  return (
    <div className="card p-6">
      <p className="text-sm leading-relaxed">{texto}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={() => navigator.clipboard?.writeText(texto).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2400); }).catch(() => {})} className="btn-area">
          {copiado ? 'Copiado' : 'Copiar o pedido'}
        </button>
        <a href="https://ouvidoria.crato.ce.gov.br/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Abrir a Ouvidoria do Crato<span className="sr-only"> (abre em outra aba)</span></a>
      </div>
      <p role="status" className="sr-only">{copiado ? 'Pedido copiado' : ''}</p>
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">O órgão tem até 20 dias para responder, prorrogáveis por mais 10 com justificativa. Guarde o número do pedido.</p>
    </div>
  );
}

export default function PaginaObras() {
  const { relatos, erro } = useRelatos('obras', 365);
  const [foco, ver] = useVer();
  const [alvo, setAlvo] = useState<Relato | null>(null);
  const pedir = (r: Relato) => { setAlvo(r); document.getElementById('pedido-lai')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const rs = relatos ?? [];
  const obras = useMemo(() => agruparObras(relatos ?? []), [relatos]);
  const comPlaca = rs.filter((r) => r.detalhes.placa);
  const semPlaca = comPlaca.filter((r) => r.detalhes.placa === 'Não').length;
  const longas = rs.filter((r) => ['6 meses a 1 ano', 'Mais de um ano'].includes(r.detalhes.parada ?? '')).length;

  return (
    <PaginaArea area="obras">
      <CabecalhoArea
        area="obras"
        erro={erro}
        titulo="Obra parada também é dinheiro público."
        texto="Escola que não fica pronta, praça abandonada, calçamento pela metade. Toda obra pública precisa de placa com valor, empresa e prazo. Fotografe a placa: ela é a prova."
        aoVivo={relatos ? `${obras.filter((o) => o.abertos).length} obras com problema em aberto` : 'carregando…'}
      />

      <Secao rotulo="Em números" titulo="O que os relatos mostram">
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Obras relatadas" valor={obras.length} nota={`${rs.length} relatos`} />
          <Numero rotulo="Sem placa" valor={comPlaca.length ? `${Math.round((semPlaca / comPlaca.length) * 100)}%` : '—'} nota="entre quem respondeu" />
          <Numero rotulo="Assim há 6 meses ou mais" valor={longas} />
          <Numero rotulo="Já resolvidas" valor={rs.filter((r) => r.resolvido_em).length} />
        </dl>
      </Secao>

      <Secao rotulo="Obras" titulo="Cada obra, do jeito que está">
        {relatos && (obras.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {obras.slice(0, 12).map((o) => <li key={o.r.id} className="min-w-0"><CartaoObra o={o} aoVer={ver} aoPedir={pedir} /></li>)}
          </ul>
        ) : <Vazio area="obras" texto="Nenhuma obra relatada. Conhece uma obra parada ou sem placa? Uma foto já ajuda." />)}
      </Secao>

      <Secao rotulo="Retrato" titulo="Que obras, e há quanto tempo assim">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Tipo de obra</h3><Barras linhas={contar(rs, (r) => r.detalhes.obra)} /></div>
          <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Há quanto tempo está assim</h3><Barras linhas={contar(rs, (r) => r.detalhes.parada)} /></div>
        </div>
      </Secao>

      <Secao id="pedido-lai" rotulo="Lei de Acesso à Informação" titulo="Peça os dados da obra" texto="Valor, empresa e prazo de uma obra pública são informação pública. O pedido abaixo já sai pronto; escolha uma obra acima para preenchê-lo.">
        <PedidoLai r={alvo} />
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
