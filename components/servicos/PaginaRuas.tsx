'use client';

import { Fragment, useMemo } from 'react';
import Link from 'next/link';
import { acharBairro } from '@/lib/bairros';
import { AREAS, ORGAOS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { consertosQueVoltaram } from '@/lib/padroes';
import { dataBr } from './ficha';
import { AlertaRisco, Carregando, CabecalhoArea, CartaoRelato, Categorias, Compartilhar, Estado, ListaRelatos, MuralFotos, NoSeuBairro, PaginaArea, PerguntasRapidas, PertoDeVoce, QuemResolve, Secao, TempoDeResposta } from './pecas';
import { aberto, diasAcumulados, diasDesde, useRelatos, type Relato } from './useRelatos';

// Há quantos dias está aberto: desde o relato ou, se quem relatou disse que já vinha de antes
// ("mais de um mês"), desde então, no mínimo.
const idade = (r: Relato) => diasAcumulados(r) ?? diasDesde(r.occurred_on);

// Depois de 3 meses, um buraco a 150 m do conserto já não diz que o serviço foi mal feito ("175 dias depois" era acusação sem prova).
const LIMITE_DO_CONSERTO = 90;
// a opção do formulário: o relato de "Não passou hoje" já chega como linha entre cidades
const ENTRE_CIDADES = 'Entre cidades (Juazeiro, Barbalha…)';
// Conserto que não durou: buraco ou calçamento relatado de novo perto (até 160 m) de um ponto já
// consertado. A linha vai do conserto ao novo relato; quanto mais curta, menos durou o serviço.
function ConsertoQueNaoDurou({ pares, aoVer }: { pares: ReturnType<typeof consertosQueVoltaram<Relato>>; aoVer: (r: Relato) => void }) {
  return (
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {pares.map(({ novo, antes, dias }, i) => (
        <li key={antes.id}>
          <button type="button" onClick={() => aoVer(novo)} className="grid w-full gap-2 py-3.5 text-left">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-semibold">{novo.subtype} <span className="font-normal text-ink-muted">· {novo.neighborhood}</span></span>
              {/* o ponto público é arredondado (~110 m): dois buracos a 100 m davam "no mesmo ponto", e o mesmo buraco em células vizinhas, "perto" */}
              <span className="shrink-0 text-sm font-bold tabular-nums">{dias} {dias === 1 ? 'dia' : 'dias'} depois</span>
            </span>
            {/* do conserto (verde) ao buraco de novo (cor da área), na escala de 3 meses */}
            <span aria-hidden="true" className="relative block h-2 rounded-full bg-white/[.06]">
              <span className="bar absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-ok to-(--area)" style={{ width: `${Math.max(3, Math.min(100, (dias / LIMITE_DO_CONSERTO) * 100))}%`, animationDelay: `${i * 60}ms` }} />
            </span>
            <span className="text-xs text-ink-muted">Dado como consertado em {dataBr(antes.resolvido_em!)}; relatado de novo perto dali em {dataBr(novo.occurred_on)}.</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function PaginaRuas() {
  const { relatos, erro } = useRelatos('ruas');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // o que mais gente diz que também enfrenta, entre os que seguem abertos
  const sentidos = rs.filter((r) => aberto(r) && r.confirmacoes + r.votos_aberto > 1).sort((a, b) => b.confirmacoes + b.votos_aberto - (a.confirmacoes + a.votos_aberto)).slice(0, 6);
  // o que está na rua há mais tempo sem conserto (ônibus que não passou é do dia, fica de fora); com menos de uma semana, "há mais tempo" era uma placa de 2 dias
  const antigos = rs.filter((r) => aberto(r) && r.subtype !== 'Ônibus ou topic não passou' && idade(r) >= 7).sort((a, b) => idade(b) - idade(a)).slice(0, 6);
  // o ônibus que não passou é do dia: somado, "26 problemas em aberto" eram 19 ônibus
  const abertos = rs.filter((r) => aberto(r) && r.subtype !== 'Ônibus ou topic não passou').length;
  const acidentes = rs.filter((r) => r.detalhes.acidente === 'Sim' && aberto(r)).length;
  // Com poucos relatos, um buraco aparecia em até seis seções e o resto dizia "nenhum": sem relato nenhum, isso soava como
  // afirmação sobre a cidade. Até 4 relatos, uma lista e o mapa; as contas voltam quando há o que contar.
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  // seção sem nada a mostrar fica de fora: seis "ninguém relatou" seguidos empurravam a página para baixo
  const pares = useMemo(() => consertosQueVoltaram((relatos ?? []).filter((r) => r.category === 'ruas_pavimento'), undefined, (r) => idade(r) - diasDesde(r.occurred_on), (a, b) => a.subtype === b.subtype).filter((p) => p.dias <= LIMITE_DO_CONSERTO).slice(0, 6), [relatos]);
  const padroes = useMemo(() => padroesDaArea('ruas', relatos ?? []), [relatos]);
  const calcadas = rs.filter((r) => (r.category === 'ruas_calcada' || r.subtype === 'Faixa de pedestre apagada') && aberto(r));
  const comAcidente = rs.filter((r) => r.detalhes.acidente === 'Sim' && aberto(r));

  return (
    <PaginaArea area="ruas">
      <CabecalhoArea
        area="ruas"
        erro={erro}
        titulo={<><span className="t-buraco" data-cede={rs.some((r) => r.category === 'ruas_pavimento' && aberto(r)) || undefined}><span className="sr-only select-none">Buraco</span><span aria-hidden="true">{[...'Buraco'].map((c, i) => (
          // o buraco abre embaixo do "a" (i = 3); o "r" e o "c" tombam para ele
          <Fragment key={i}>
            {i === 3 && <span className="cova-ancora"><span className="cova" /></span>}
            <span data-cai={i === 3 || undefined} data-tomba={i === 2 ? 'dir' : i === 4 ? 'esq' : undefined}>{c}</span>
          </Fragment>
        ))}</span></span> não é paisagem.</>}
        texto="Buraco, calçamento solto, calçada quebrada, placa caída ou irregular, semáforo apagado. Com foto e lugar, fica difícil dizer que ninguém avisou."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones lá embaixo já valem.' : relatos && !abertos ? 'Ninguém relatou problema em aberto agora.' : relatos ? `${abertos} ${abertos === 1 ? 'problema' : 'problemas'} em aberto${acidentes ? ` · ${acidentes} ${acidentes === 1 ? 'já causou' : 'já causaram'} acidente ou queda, segundo quem relatou` : ''}` : 'carregando…'}
      />
      <AlertaRisco itens={[
        { texto: 'Alguém se feriu?', numero: '192', quem: 'o SAMU' },
        { texto: 'Cratera ou risco para quem passa agora?', numero: '153', quem: 'a Defesa Civil' },
      ]} />
      <PerguntasRapidas itens={[
        { pergunta: 'Caí ou bati por causa do buraco. E agora?', resposta: <>
          <span className="mb-1 block">1. Alguém se feriu: SAMU, 192.</span>
          <span className="mb-1 block">2. Guarde fotos do lugar, notas e o papel do atendimento médico.</span>
          <span className="mb-1 block">3. Numa BR, quem atende o acidente é a Polícia Rodoviária Federal. De veículo, dentro do Crato: o dono ou o condutor tira o <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/156" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">boletim de acidente</a> de graça, em uns 20 minutos, na Av. Perimetral Dom Francisco, 220. A pé, esse boletim não se aplica: guarde também o nome de quem viu.</span>
          <span className="mb-1 block">4. <Link href={`/relatar?${new URLSearchParams({ area: 'ruas', tipo: 'Buraco' })}`} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Relate o buraco</Link> e diga que houve acidente.</span>
          <span className="mb-1 block">5. Quem cuida da rua paga o estrago quando falta conserto ou placa. Em regra, você tem até 5 anos para cobrar, a partir do acidente. A Defensoria orienta de graça ({ORGAOS.defensoria.contato}), e o Juizado da Fazenda Pública julga causas de até 60 salários mínimos. Numa BR, a causa contra o DNIT vai ao Juizado Federal.</span>
        </>, fonte: 'Código de Trânsito, arts. 1º, § 3º, 20, V, e 90, § 1º; Decreto 20.910/1932, art. 1º; Lei 12.153/2009, art. 2º; Lei 10.259/2001, art. 3º.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' },
        { pergunta: 'De quem é o conserto da calçada?', resposta: <>No Crato, consertar a calçada é obrigação do dono do imóvel. Se a Prefeitura mandar e ele não fizer no prazo, ela conserta e cobra o custo com multa de 30%. Banca só pode ficar na calçada se o projeto dela reservou o espaço. Calçada quebrada ou tomada, terreno baldio sem calçada, banca na passagem: <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/230" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Controle Urbano</a>, <a href="mailto:controleurbano@crato.ce.gov.br" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">controleurbano@crato.ce.gov.br</a>.</>, fonte: 'Lei municipal 2.280/2005, art. 93.', href: 'https://crato.ce.gov.br/leis.php?id=132' },
        { pergunta: 'Cartão do idoso ou de cadeirante: como peço?', resposta: 'No Demutran, Av. Perimetral Dom Francisco, 220, São Miguel, ou pela internet, pelo link da Carta de Serviços. Idoso: 60 anos ou mais, morar no Crato, documento com foto e comprovante de endereço no seu nome, de até 3 meses. Cadeirante ou mobilidade reduzida: os mesmos documentos e laudo médico com o CID.', fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/154' },
        { pergunta: 'Carro em cima da calçada: pode?', resposta: 'Não. É infração grave, com remoção do veículo. Chame o Demutran ou, na urgência, o 153.', fonte: 'Código de Trânsito, art. 181, VIII.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' },
        { pergunta: 'Posso pedir placa ou faixa na minha rua?', resposta: 'Pode. Qualquer pessoa pode pedir por escrito ao Demutran placa, faixa ou fiscalização, e ele tem de responder por escrito.', fonte: 'Código de Trânsito, arts. 72 e 73.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' },
        { pergunta: 'O que o ponto de ônibus deve informar?', resposta: 'De graça: o caminho do ônibus, o horário e o preço.', fonte: 'Lei 12.587/2012, art. 14.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12587.htm' },
        { pergunta: 'Tenho deficiência. Pago ônibus ou topic?', resposta: 'Com a Carteira do Passe Livre, não paga nas linhas urbanas fiscalizadas pela Prefeitura. Vale também para autismo, sem exigência de renda nem de comprovante de residência; criança com deficiência leva acompanhante de graça. O pedido é na Secretaria de Assistência Social, não precisa ir em pessoa para dar entrada e tem avaliação médica; aprovado, a carteira sai em 30 dias. Cada viagem garante até 10% dos lugares: acabou a cota, você tem prioridade no veículo seguinte. Recusaram? Denuncie ao Demutran ou à Ouvidoria e peça o protocolo.', fonte: 'Decreto municipal 128/2026, arts. 1º, 3º a 6º, 8º, 13 e 17.', href: 'https://www.crato.ce.gov.br/decretos.php?id=3618' },
        { pergunta: 'Tenho 65 anos ou mais. Pago ônibus?', resposta: 'Não paga no ônibus dentro da cidade nem no que liga a cidade às vizinhas perto dela: basta um documento que prove a idade. Serviço seletivo ou especial fica de fora. 10% dos assentos são reservados. Na linha entre cidades, confirme na ARCE.', fonte: 'Estatuto da Pessoa Idosa, art. 39.', href: 'https://www.planalto.gov.br/ccivil_03/leis/2003/l10.741.htm' },
        { pergunta: 'Quanto tempo têm para ver o buraco?', resposta: 'A Seinfra informa visita em até 5 dias úteis; com risco iminente, o serviço começa de imediato. Peça pela Ouvidoria, que aceita anônimo e foto, ou na Rua Dom Pedro II, 203, Centro. Buraco que não dá para tapar logo deve ser sinalizado na hora, e quem faz a obra sinaliza.', fonte: 'Carta de Serviços; Código de Trânsito, arts. 94 e 95, § 1º.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/77' },
        { pergunta: 'Semáforo apagado: quem passa primeiro?', resposta: 'Sem sinalização, a preferência é de quem vem pela direita. Em rotatória, de quem já está nela; num cruzamento com rodovia, de quem está na rodovia. Relate o semáforo: quem cuida é o Demutran. Cruzamento perigoso ou acidente: 153, a patrulha de trânsito da Guarda Municipal.', fonte: 'Código de Trânsito, art. 29, III; Carta de Serviços.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' },
      ]} />

      {poucos ? (rs.length ? (
        <>
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs} aoVer={ver} /></Secao>
          <Secao id="mapa-area" rotulo="Mapa" titulo="Rua por rua"><MapaServico relatos={relatos} erro={erro} area="ruas" foco={foco} /></Secao>
        </>
      ) : null) : <>
      <Secao id="mapa-area" rotulo="Mapa" titulo="Rua por rua">
        <MapaServico relatos={relatos} erro={erro} area="ruas" foco={foco} />
      </Secao>

      <Secao rotulo="Seu bairro" titulo="O que está aberto no seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou problema de rua em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="No caminho, perto de você" texto="Buraco, calçada quebrada, semáforo apagado: o que está em aberto a até 1 km de onde você está agora. Bom para escolher por onde ir a pé, de moto ou de bicicleta.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Ônibus ou topic não passou')} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      {(!relatos || comAcidente.length > 0) && <Secao rotulo="Risco" titulo="Já causaram acidente ou queda" texto="Quem relatou disse que alguém já caiu ou bateu ali. É o que mais pesa num pedido de conserto urgente.">
        {relatos ? <ListaRelatos relatos={comAcidente} aoVer={ver} max={6} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || antigos.length > 0) && <Secao rotulo="Há mais tempo" titulo="Sem conserto há mais tempo" texto="Dias desde o relato (ou desde antes, quando quem relatou disse que já vinha de semanas), enquanto ninguém disser que consertaram. Se já resolveram, diga no mapa: o contador para.">
        {!relatos ? <Carregando erro={erro} className="h-32" /> : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {antigos.map((r) => {
              const n = idade(r);
              const minimo = diasAcumulados(r) !== null;
              return (
                <li key={r.id} className="min-w-0">
                  <div className="rounded-3xl border border-white/8 bg-white/[.03] transition-colors hover:bg-white/[.06]">
                  <button type="button" onClick={() => ver(r)} className="flex w-full items-center gap-4 p-4 pb-2 text-left">
                    {/* placa de advertência: preto sobre amarelo, com o filete das placas de trânsito */}
                    <span className="placa-dias">
                      <span className="block text-2xl font-extrabold leading-none tabular-nums">{minimo && <span aria-hidden="true" className="text-base">+</span>}{n}</span>
                      <span className="mt-0.5 block text-[0.6875rem] font-bold">{n === 1 ? 'dia' : 'dias'}{minimo && <span className="sr-only"> ou mais</span>}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1"><span className="line-clamp-2 text-sm font-semibold">{r.subtype}</span><Estado r={r} /></span>
                      <span className="block truncate text-xs text-ink-muted">{r.neighborhood}{r.detalhes.tamanho ? ` · ${r.detalhes.tamanho.toLowerCase()}` : ''}</span>
                      {r.detalhes.acidente === 'Sim' && <span className="mt-1 block text-[0.6875rem] font-semibold text-(--area-tinta)">Já causou acidente ou queda</span>}
                    </span>
                  </button>
                  {/* quem passa todo dia ali é quem mais cobra: o texto já sai com o tempo e o bairro */}
                  <span className="block px-4 pb-3 text-xs"><Compartilhar caminho={`/ruas?ver=${r.id}`} rotulo="Compartilhar" sobre={`${r.subtype}, ${r.neighborhood}`} texto={`${r.subtype} em ${r.neighborhood}: aberto há ${minimo ? 'pelo menos ' : ''}${n} ${n === 1 ? 'dia' : 'dias'}, segundo moradores. Alerta Cariri:`} /></span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>}

      {(!relatos || sentidos.length > 0) && <Secao rotulo="Mais sentidos" titulo="O que mais gente enfrenta" texto="Problemas em aberto com mais pessoas dizendo “eu também passo por isso” ou “continua assim”.">
        {!relatos ? <Carregando erro={erro} className="h-32" /> : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sentidos.map((r) => (
              <li key={r.id} className="min-w-0">
                <CartaoRelato r={r} aoVer={ver} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">{[r.confirmacoes && `${r.confirmacoes} também ${r.confirmacoes === 1 ? 'passa' : 'passam'} por isso`, r.votos_aberto && `${r.votos_aberto} ${r.votos_aberto === 1 ? 'diz' : 'dizem'} que continua`].filter(Boolean).join(' · ')}</span>} />
              </li>
            ))}
          </ul>
        )}
      </Secao>}

      {(!relatos || rs.some((r) => r.fotos.length > 0)) && <Secao rotulo="Fotos" titulo="O que os moradores fotografaram" texto="Toda foto passa pela moderação antes de aparecer. Rosto e placa de carro não são publicados.">
        {relatos ? <MuralFotos relatos={rs} vazio="" /> : <Carregando erro={erro} className="h-40" />}
      </Secao>}

      <Secao rotulo="Por tipo" titulo="O que mais aparece" texto="Todos os relatos dos últimos 6 meses, inclusive os já consertados.">
        {/* carregando, as categorias diriam "0" */}
        {relatos ? <Categorias area="ruas" relatos={rs.filter((r) => diasDesde(r.occurred_on) < 180)} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {(!relatos || pares.length > 0) && <Secao rotulo="Conserto" titulo="Conserto que não durou" texto="Buraco ou calçamento relatado de novo, em até 3 meses, a até uns 150 metros de um ponto que já tinha sido consertado. Pode ser outro buraco; se for o mesmo, é dinheiro público gasto duas vezes: leve à Seinfra (Secretaria de Infraestrutura) e à Ouvidoria.">
        {relatos ? <ConsertoQueNaoDurou pares={pares} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || padroes.length > 0) && <Secao rotulo="Transporte" titulo="Ônibus e topic que falham no mesmo horário" texto="Linhas (ou bairros) em que o transporte não passou por volta da mesma hora em pelo menos 3 dias.">
        {relatos ? <PadroesDaArea area="ruas" relatos={rs} vazio="" acao={(p) => (
          <>
            {/* de quem espera no ponto: o dia de hoje entra na conta em dois toques, com a linha ou o bairro já preenchidos */}
            <Link href={`/relatar?${new URLSearchParams({ area: 'ruas', tipo: 'Ônibus ou topic não passou', ...(acharBairro(p.chave) ? { bairro: p.chave } : { linha: p.chave }), ...(/ x /i.test(p.chave) ? { abrangencia: ENTRE_CIDADES } : {}) })}`} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Não passou hoje</Link>
            {/* a folha é por bairro: a linha que falha não chegava a documento nenhum */}
            <span className="ml-3 inline-block"><Compartilhar caminho="/ruas" rotulo="Copiar o pedido" texto={`Peço providência ${/ x /i.test(p.chave) ? 'à ARCE (linha entre cidades)' : 'ao Demutran'}: ${p.chave}, o ônibus ou a topic não passou ${p.quando} em ${p.vezes} dos últimos ${p.de} dias, segundo relatos de moradores no Alerta Cariri.`} /></span>
          </>
        )} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || calcadas.length > 0) && <Secao rotulo="Acessibilidade" titulo="Calçada e acessibilidade" texto="Calçada quebrada ou tomada, falta de rampa, faixa de pedestre apagada: o que impede quem anda a pé, empurra carrinho de bebê ou usa cadeira de rodas. Calçada e travessia acessíveis são exigência de lei (Lei 10.098/2000 e Lei Brasileira de Inclusão).">
        {relatos ? <ListaRelatos relatos={calcadas} aoVer={ver} max={6} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Prazo" titulo="Quanto tempo leva o conserto" texto="Do relato até o conserto, entre os casos já resolvidos.">
        {relatos ? <TempoDeResposta relatos={rs.filter((r) => r.subtype !== 'Ônibus ou topic não passou')} grupo={(r) => AREAS.ruas.categorias[r.category as keyof typeof AREAS.ruas.categorias]?.label} ordem={Object.values(AREAS.ruas.categorias).map((c) => c.label)} vazio="Ainda não há consertos registrados para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Depende de onde fica">
        <QuemResolve
          pergunta="Onde é o problema?"
          opcoes={[
            { rotulo: 'Calçada', orgaos: ['controleUrbano', 'ouvidoria'], nota: 'No Crato, consertar a calçada é obrigação do dono do imóvel. O Controle Urbano fiscaliza e manda fazer.' },
            { rotulo: 'Rua da cidade', orgaos: ['seinfra', 'servicos', 'ouvidoria'], nota: 'Buraco e conserto de rua, na cidade e na zona rural: a Carta de Serviços põe na Seinfra, e a Secretaria de Serviços Públicos também cuida de conservação. Pela Prefeitura, dá para mandar foto no app Crato Conectado, em “Resolve aí”. Consertar a calçada é obrigação do dono do imóvel, e a Prefeitura fiscaliza.' },
            { rotulo: 'Placa, faixa ou semáforo', orgaos: ['demutran', 'ouvidoria'], nota: 'Sinalização de trânsito dentro da cidade é do Demutran, o trânsito da Prefeitura. Placa irregular (posta sem autorização, que confunde ou esconde outra) também é com ele.' },
            { rotulo: 'Ônibus ou topic', orgaos: ['demutran', 'arce'], nota: 'Linha dentro do Crato: Demutran. Linha entre cidades, como Crato–Juazeiro, é do Estado, e a ouvidoria da ARCE recebe a reclamação.' },
            { rotulo: 'Rodovia CE', orgaos: ['sop', 'ceara155'], nota: 'Estrada com placa CE (como a CE-292) é do Governo do Ceará.' },
            { rotulo: 'Rodovia BR', orgaos: ['dnit', 'falabr'], nota: 'Estrada com placa BR é do Governo Federal (DNIT). Acidente numa BR é com a Polícia Rodoviária Federal.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
