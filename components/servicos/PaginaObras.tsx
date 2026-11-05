'use client';

import { abrirFotos } from './fotos';
import { useEffect, useMemo, useState } from 'react';
import MapaServico, { useVer } from './MapaDinamico';
import { comportamento } from '@/lib/movimento';
import { AREAS } from '@/lib/areas';
import { BAIRROS, acharBairro } from '@/lib/bairros';
import { AlertaRisco, Carregando, Barras, CabecalhoArea, Compartilhar, Copiar, EscadaReclamacao, Estado, LinkCobrar, NoSeuBairro, Numero, PaginaArea, PerguntasRapidas, PertoDeVoce, Secao, TempoDeResposta, contar, VotoSituacao } from './pecas';
import { haQuanto, hojeIso, useRelatos, type Relato } from './useRelatos';
import { agruparObras, prazosLai, semConfirmar, ultimoDoAndamento, viramGente, type Obra } from './obras';

const ESTADO_OBRA: Record<string, string> = { 'Obra parada': 'Parada', 'Obra atrasada': 'Atrasada', 'Obra abandonada': 'Abandonada', 'Obra sem placa': 'Sem placa', 'Obra sem sinalização ou cercamento': 'Sem sinalização', 'Defeito logo depois de entregue': 'Com defeito' };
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
            className={`size-2.5 rounded-full border-2 border-(--area) ${v.sim ? 'bg-(--area)' : ''}`} />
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
          <span className="mt-1 block tabular-nums text-ink-muted">{i ? 'Última foto' : 'Primeira foto'}: {br(r.occurred_on)}</span>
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
  const naoConfirmada = semConfirmar(o);
  // o tempo e o voto falam do andamento da obra: "Obra sem sinalização" é só o relato mais novo
  const estado = ESTADO_OBRA[(andamento ?? r).subtype];
  const naLista = o.abertos > 0 && [...o.relatos].reverse().find((x) => x.detalhes.na_lista && x.detalhes.na_lista !== 'Não procurei')?.detalhes.na_lista === 'Não';
  const viuGente = viramGente(o);
  const selos = <>
    <span className="chip chip-area !bg-night/80">{r.subtype}</span>
    {o.abertos > 0 && o.placa === 'Não' && r.subtype !== 'Obra sem placa' && <span className="chip !bg-night/80 !text-accent">sem placa</span>}
    {naLista && <span className="chip !bg-night/80">quem relatou não achou na lista da Prefeitura</span>}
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
        {parada ? <span className="mt-2 text-sm font-semibold text-(--area-tinta)">{viuGente ? `Relatada como ${(estado ?? 'parada').toLowerCase()}` : naoConfirmada ? `${estado ?? 'Assim'} no último relato, ${haQuanto(ultimoDoAndamento(o))}; ninguém confirmou depois` : `${estado ?? 'Assim'} há pelo menos ${tempo(parada)}`}</span> : null}
        {o.abertos > 0 ? <Visitas visitas={o.visitas} /> : <span className="mt-auto" />}
        {/* quem passa em frente todo dia responde em um toque; "voltou a andar" fecha a vez dela, sem relato novo */}
        {andamento && <VotoSituacao id={andamento.id} continua={`Continua ${(estado ?? 'parada').toLowerCase()}`} resolveu={andamento.subtype === 'Obra atrasada' ? 'Já entregaram' : 'Voltou a andar'} sobre={nome} className="pt-3" />}
        {/* sem isto, a obra sem placa ou sem cerca só fechava pelo mapa, e nunca sai do "em aberto" sozinha */}
        {!andamento && o.abertos > 0 && <VotoSituacao id={r.id} continua="Continua assim" resolveu={r.subtype === 'Obra sem placa' ? 'Puseram a placa' : r.subtype === 'Obra sem sinalização ou cercamento' ? 'Cercaram' : 'Consertaram'} sobre={nome} className="pt-3" />}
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
        <span className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-xs font-semibold">
          <button type="button" onClick={() => aoVer(r)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {nome}</span></button>
          <button type="button" onClick={() => aoPedir(o)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Pedir os dados desta obra<span className="sr-only">: {nome}</span></button>
          {o.abertos > 0 && <LinkCobrar area="obras" bairro={r.neighborhood} className="text-xs" />}
        </span>
        {/* quem passa todo dia pela obra parada é quem mais cobra: o texto já sai com o tempo e o lugar */}
        <span className="pt-2 text-xs"><Compartilhar caminho={`/obras?ver=${r.id}`} rotulo="Compartilhar" sobre={nome} texto={`${o.tipo ? `Obra de ${o.tipo.toLowerCase()}` : 'Obra pública'} ${acharBairro(r.neighborhood) ? 'no bairro' : 'em'} ${r.neighborhood}: ${o.abertos ? `${(estado ?? r.subtype).toLowerCase()}${parada && !naoConfirmada && !viuGente ? ` há pelo menos ${tempo(parada)}` : ''}${o.placa === 'Não' && r.subtype !== 'Obra sem placa' ? ', sem placa' : ''}` : 'resolvida, segundo a comunidade'}. Relatado no Alerta Cariri:`} /></span>
      </span>
    </article>
  );
}

// Pedido de informação pela Lei de Acesso à Informação, pronto para copiar e mandar à Ouvidoria.
// o campo de data do Chrome aceita ano com 5 dígitos ("20266-11-02"): sem esta conferência a conta da
// data dava "Invalid time value" e derrubava a página inteira
// e enquanto digita o ano o campo manda "0002-11-02": só vale desde a lei (16/05/2012) e até hoje
const dataDoPedido = (d: string, hoje: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= '2012-05-16' && (!hoje || d <= hoje);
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
    // só guarda data que vale: o "0002-11-02" do meio da digitação apagava a guardada
    try { if (!v) localStorage.removeItem(CHAVE_LAI); else if (dataDoPedido(v, hoje)) localStorage.setItem(CHAVE_LAI, v); } catch { /* só nesta visita */ }
  };
  const valido = dataDoPedido(dia, hoje);
  const { prazo, prorrogado, recurso } = valido ? prazosLai(dia) : { prazo: '', prorrogado: '', recurso: '' };
  const vencido = valido && hoje > prazo;
  const reclamar = `Recurso ao pedido de acesso à informação nº [número do protocolo], feito em ${br(dia)}. ${hoje > prorrogado ? `O prazo de resposta, com a prorrogação, acabou em ${br(prorrogado)}` : `O prazo de resposta acabou em ${br(prazo)}, sem aviso de prorrogação,`} e não recebi resposta. Com base no art. 13, § 1º, IV, do Decreto municipal 1503001/2018, peço à Controladoria e Ouvidoria Geral do Município a resposta completa ao pedido.`;
  return (
    <div className="mt-5 border-t border-white/8 pt-5">
      <label htmlFor="dia-lai" className="text-sm font-semibold">Já mandou? Quando?</label>
      <input id="dia-lai" type="date" max={hoje || undefined} value={dia} onChange={(e) => escolher(e.target.value)} className="field !w-auto" />
      {/* a região de aviso fica montada desde o início: montada junto com a 1ª mensagem, o leitor de tela não a lê */}
      <p role="status" className="mt-3 text-sm leading-relaxed">
        {dia && !valido && 'Confira a data: precisa ser de hoje para trás.'}
        {valido && (hoje <= prazo
            ? <>Resposta até <span className="font-semibold">{br(prazo)}</span>. Se o órgão justificar a prorrogação, até <span className="font-semibold">{br(prorrogado)}</span>.</>
            : hoje <= prorrogado
              ? <>Os 20 dias acabaram em {br(prazo)}. Só vale esperar até <span className="font-semibold">{br(prorrogado)}</span> se o órgão avisou, com justificativa, que precisava de mais 10. Sem esse aviso, você já pode recorrer à Controladoria e Ouvidoria.</>
              : hoje <= recurso
                ? <>O prazo acabou em {br(prorrogado)}, mesmo com prorrogação. Você tem até <span className="font-semibold">{br(recurso)}</span> para recorrer à Controladoria e Ouvidoria, citando o número do pedido.</>
                : <>O prazo acabou em {br(prorrogado)}, e o de recorrer em {br(recurso)}. Você pode fazer um pedido novo, que é de graça, ou levar o caso ao Ministério Público.</>)}
      </p>
      {vencido && hoje <= recurso && <p className="mt-3"><Copiar texto={reclamar} rotulo="Copiar o recurso" feito="Recurso copiado" className="inline-block py-1 text-sm font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5" /></p>}
      {valido && <p className="mt-2 text-xs text-ink-muted">Conta em dias corridos, do primeiro dia útil depois do pedido; último dia em fim de semana ou feriado passa para o dia útil seguinte, como na regra geral de prazos (Lei 9.784/1999, art. 66, § 1º). Vale o início que o e-SIC informou no protocolo. Se vier uma recusa ou resposta incompleta, o recurso é em até 10 dias depois de recebê-la.</p>}
    </div>
  );
}

function PedidoLai({ o }: { o: Obra | null }) {
  const r = o?.r;
  // "a obra de prédio público", não "a prédio público". O ponto público é arredondado (~100 m): vai com
  // 3 casas e "aproximadamente", sem fingir precisão de metro
  const tipo = o?.tipo && o.tipo !== 'Outra' ? `obra de ${o.tipo.toLowerCase()}` : 'obra pública';
  const onde = r && (BAIRROS.some((b) => b.name === r.neighborhood) ? `no bairro ${r.neighborhood}` : `em ${r.neighborhood}`);
  const obra = r ? `${tipo} ${onde} (aproximadamente nas coordenadas ${r.lat.toFixed(3)}, ${r.lng.toFixed(3)})` : 'obra pública [descreva a obra e o bairro]';
  const texto = `Com base na Lei de Acesso à Informação (Lei 12.527/2011), solicito as seguintes informações sobre a ${obra}, no Crato: valor do contrato e quanto já foi pago, empresa contratada, data de início, prazo de entrega previsto e situação atual da obra. Peço também os aditivos de prazo e os registros do fiscal do contrato. Se estiver parada, o motivo, o responsável, a data prevista para voltar e, se o contrato for pela Lei 14.133/2021, onde está o aviso público de obra paralisada (art. 115, § 6º).`;
  return (
    <div className="card p-6">
      <p className="text-sm leading-relaxed">{texto}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Copiar texto={texto} rotulo={r ? 'Copiar o pedido' : 'Copiar (complete os colchetes)'} feito="Pedido copiado" className="btn-area" />
        <a href="https://ouvidoria.crato.ce.gov.br/" target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline decoration-white/25 underline-offset-4">Abrir o e-SIC (botão Solicitar Informação)<span className="sr-only"> (abre em outra aba)</span></a>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">O e-SIC pede uma conta, com nome, CPF, e-mail e senha. Sem internet, faça o pedido na Ouvidoria: Largo Júlio Saraiva, s/n, Centro, de segunda a sexta, das 8h às 17h. O pedido exige a sua identificação, mas você não precisa dizer o motivo (art. 10). Guarde o número do pedido: o órgão tem até 20 dias para responder; se explicar o motivo, pode pedir mais 10.</p>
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
  // a obra que ninguém confirma há meses vai depois das confirmadas: abria a lista com "ninguém confirmou"
  const nosCartoes = useMemo(() => [...obras].sort((a, b) => Number(semConfirmar(a)) - Number(semConfirmar(b))), [obras]);
  // no mapa, o que vale: obra entregue não fica com alfinetes abertos ao lado do anel verde. O relato que fala
  // pelo cartão vai sempre: é ele que "ver no mapa" abre
  const noMapa = useMemo(() => relatos && obras.flatMap((o) => [...new Set([...o.vivos, ...o.relatos.filter((x) => x.resolvido_em), o.r])]), [relatos, obras]);
  // por obra: cinco vizinhos falando da mesma obra sem placa são uma obra sem placa
  // a placa vale enquanto a obra dura: a entregue não entra na conta
  const comPlaca = obras.filter((o) => o.abertos && o.placa);
  const semPlaca = comPlaca.filter((o) => o.placa === 'Não').length;
  // por obra (não por relato), contando o tempo que passou desde cada relato
  const longas = obras.filter((o) => (o.parada ?? 0) >= 182 && !semConfirmar(o) && !viramGente(o)).length;
  const tipos = contar(obras, (o) => o.tipo);
  const tempos = contar(obras.filter((o) => o.abertos && !semConfirmar(o) && !viramGente(o)), (o) => o.parada === null ? undefined : o.parada < 30 ? 'Menos de um mês' : o.parada < 182 ? '1 a 6 meses' : o.parada < 365 ? '6 meses a 1 ano' : 'Mais de um ano');
  const comProblema = obras.filter((o) => o.abertos).length;
  // até 4 obras, os cartões e o mapa: "sem placa 100%" com uma obra só não diz nada. Conta obra, não relato
  const poucos = (!!relatos && obras.length < 5) || (erro && !relatos);

  const secaoObras = (
      <Secao rotulo="Obras" titulo="Cada obra, como foi relatada">
        {relatos && obras.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* a chave é o primeiro relato da obra: a do relato que fala pelo cartão mudava e fechava a linha do tempo */}
            {(todas ? nosCartoes : nosCartoes.slice(0, 12)).map((o) => <li key={o.relatos[0].id} className="min-w-0"><CartaoObra o={o} aoVer={ver} aoPedir={pedir} /></li>)}
          </ul>
        )}
        {obras.length > 12 && <button type="button" onClick={() => setTodas((t) => !t)} className="mt-4 text-xs font-semibold text-amber underline underline-offset-4">{todas ? 'Mostrar menos' : `Ver todas as ${obras.length}`}</button>}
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
        atalho={<a href="#pedido-lai" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Pedir os dados da obra</a>}
        titulo={<>Obra <span className="t-parada" data-obra={obras.some((o) => o.vivos.some((x) => x.category === 'obras_andamento')) || undefined}>parada</span> também é dinheiro público.</>}
        texto="Escola que não fica pronta, praça abandonada, calçamento pela metade. Obra precisa de placa com o nome dos responsáveis (Lei 5.194/1966, art. 16), e valor, empresa e prazo são públicos (Lei 12.527/2011, art. 8º)."
        aoVivo={relatos && !obras.length ? 'Ainda sem relatos aqui. O pedido e os telefones abaixo já valem.' : relatos && !comProblema ? 'Ninguém relatou obra com problema em aberto.' : relatos ? `${comProblema} ${comProblema === 1 ? 'obra' : 'obras'} com problema em aberto` : 'carregando…'}
      />
      <AlertaRisco itens={[{ texto: 'Buraco sem cerca ou muro caindo?', numero: '153', quem: 'a Defesa Civil' }, { texto: 'Alguém se feriu?', numero: '192', quem: 'o SAMU' }]} />
      <PerguntasRapidas itens={[
        { pergunta: 'A Prefeitura diz que tem obra parada?', resposta: 'Em 13/05/2026, a Prefeitura publicou que não tem obra parada. Viu uma parada? Relate e peça o motivo.', fonte: 'Prefeitura do Crato, lista de obras, item 10.4.', href: 'https://crato.ce.gov.br/obras.php' },
        { pergunta: 'Obra parada precisa avisar?', resposta: 'Parada há mais de um mês, em contrato pela lei de licitações nova: precisa de aviso na obra e na internet com o motivo, o responsável e a data de volta.', fonte: 'Lei 14.133/2021, art. 115, § 6º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm' },
        { pergunta: 'Onde vejo o contrato da obra?', resposta: <>Na <a href="https://crato.ce.gov.br/obras.php" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">lista de obras</a> (valor, medição, empresa e prazo) e nos <a href="https://crato.ce.gov.br/contratos.php" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">contratos da Prefeitura</a>. Pela lei de licitações nova, ela tem 25 dias úteis depois de assinar para publicar quantidades e preços, e 45 dias úteis depois de concluir para publicar o que foi feito. Contrato mais novo também aparece no <a href="https://pncp.gov.br/app/contratos?q=07587975000107%20engenharia&status=todos&pagina=1" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">PNCP</a>, com a lei que vale, em “Amparo Legal”.</>, fonte: 'Lei 14.133/2021, art. 94, § 3º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm' },
        { pergunta: 'Preciso dizer por que quero saber? Paga?', resposta: 'Não e não. O pedido é de graça, e ninguém pode exigir o motivo. Só cópia em papel ou mídia pode ter custo, e quem não pode pagar é isento.', fonte: 'Lei 12.527/2011, arts. 10, § 3º, e 12, § 2º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm' },
        { pergunta: 'Obra nova com defeito. E agora?', resposta: 'Em contrato pela lei de licitações nova, a empresa responde por pelo menos 5 anos e tem de consertar. Em contrato mais antigo, responde 5 anos pela solidez e segurança, e são 180 dias, desde que o defeito aparece, para entrar com a ação: avise a Prefeitura logo.', fonte: 'Lei 14.133/2021, art. 140, § 6º; Código Civil, art. 618.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm' },
        { pergunta: 'Posso fotografar a placa da obra?', resposta: 'Pode, para guardar. Só não envie aqui: a placa traz nomes de pessoas, e a foto é recusada neste site. Anote o prazo, o valor e a empresa, e envie a foto da obra.', fonte: 'Regra deste site. A placa é exigida pela Lei 5.194/1966, art. 16.' },
        { pergunta: 'Alguém se machucou na obra. Quem responde?', resposta: 'A empresa responde pelo dano a quem não tem nada com a obra, e o órgão público responde pelos agentes dele. Guarde fotos, o papel do atendimento e o nome de quem viu. A Defensoria orienta de graça: 129.', fonte: 'Lei 14.133/2021, art. 120; Constituição, art. 37, § 6º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm' },
      ]} />

      {poucos ? (obras.length ? <>{secaoObras}{secaoMapa}</> : null) : <>
      {secaoMapa}

      <Secao rotulo="Seu bairro" titulo="Obras com problema no seu bairro">
        {relatos ? <NoSeuBairro relatos={obras.map((o) => o.repr)} aoVer={ver} vazio="Ninguém relatou obra com problema em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      {secaoObras}

      <Secao rotulo="Perto de você" titulo="Obras perto de você" texto="Obra com problema a até 1 km de onde você está. Se passar por uma, relate de novo e diga se viu trabalhadores: é o que mostra se a obra andou.">
        {relatos ? <PertoDeVoce relatos={obras.map((o) => o.repr)} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>
      </>}

      <Secao id="pedido-lai" rotulo="Lei de Acesso à Informação" titulo="Peça os dados da obra" texto={<>A Prefeitura publica uma <a href="https://crato.ce.gov.br/obras.php" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4">lista de obras</a>, com valor, medição, início, previsão e situação, e nem sempre a empresa: comece por ela. Veja as <a href="https://crato.ce.gov.br/obras.php?situacao=1" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4">em andamento</a>; se a data prevista passou e ainda diz andamento, pergunte, porque um aditivo pode ter mudado o prazo. Não achou, ou a lista não bate com o que você vê? O pedido abaixo já sai pronto{obras.length ? '; escolha uma obra acima para preenchê-lo' : ''}.</>}>
        <PedidoLai o={alvo} />
      </Secao>


      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem cobrar">
        <EscadaReclamacao area="obras" passos={[
          { orgao: 'seinfra', quando: 'Obra da Prefeitura: a secretaria que contratou, que aparece na lista de obras. Em geral, a Infraestrutura.' },
          { orgao: 'ouvidoria', quando: 'Peça informação sobre prazo e valor. A Lei de Acesso à Informação garante a resposta.' },
          { orgao: 'tce', quando: 'Dinheiro público mal usado: Tribunal de Contas. Diga os prováveis responsáveis, o período e os indícios; se faltar algo, ele dá 30 dias para completar.' },
          { orgao: 'mpce', quando: 'Obra abandonada ou com indício de irregularidade: Ministério Público.' },
        ]} />
        <p className="mt-6 text-sm leading-relaxed text-ink-muted">Obra do Estado: Ceará Transparente, 155. Obra do Governo Federal, ou da Prefeitura com convênio federal (a lista de obras diz): Fala.BR. Obra sem placa ou sem responsável técnico: CREA-CE, (85) 3453-5800, que aceita denúncia pela internet.</p>
      </Secao>

      {!poucos && <>
      <Secao rotulo="Em números" titulo="O que os relatos mostram">
        {relatos ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Obras relatadas" valor={obras.length} nota={`${rs.length} ${rs.length === 1 ? 'relato' : 'relatos'}`} />
          {comPlaca.length >= 5 && <Numero rotulo="Sem placa" valor={`${Math.round((semPlaca / comPlaca.length) * 100)}%`} nota="entre as obras com resposta" />}
          <Numero rotulo="Com problema há 6 meses ou mais" valor={longas} />
          <Numero rotulo="Já resolvidas" valor={obras.filter((o) => !o.abertos).length} />
        </div> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {(!relatos || tipos.length > 0 || tempos.length > 0) && <Secao rotulo="Retrato" titulo="Que obras, e há quanto tempo assim">
        {relatos ? <div className="grid gap-4 md:grid-cols-2">
          {tipos.length > 0 && <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Tipo de obra</h3><Barras linhas={tipos} /></div>}
          {tempos.length > 0 && <div className="card p-6"><h3 className="mb-5 text-base font-semibold">Há quanto tempo está assim</h3><Barras linhas={tempos} /></div>}
        </div> : <Carregando erro={erro} className="h-48" />}
      </Secao>}

      {(!relatos || obras.some((o) => o.prazos.some((x) => x.resolvido_em))) && <Secao rotulo="Prazo" titulo="Quanto tempo uma obra fica parada" texto="Do relato até alguém dizer que a obra voltou a andar ou foi entregue, entre os casos já resolvidos, por tipo de obra.">
        {/* por vez que a obra parou (do primeiro relato até a entrega), não por relato: cinco vizinhos não são cinco obras */}
        {relatos ? <TempoDeResposta relatos={obras.filter((o) => !semConfirmar(o)).flatMap((o) => o.prazos)} grupo={(r) => r.detalhes.obra && r.detalhes.obra !== 'Outra' ? r.detalhes.obra : 'Outras obras'} ordem={[...(AREAS.obras.perguntas.find((p) => p.id === 'obra')?.opcoes ?? []).filter((o) => o !== 'Outra'), 'Outras obras']} vazio="Ainda não há obras resolvidas para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>}
      </>}
    </PaginaArea>
  );
}
