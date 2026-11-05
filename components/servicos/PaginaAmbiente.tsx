'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AREAS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { Carregando, AlertaRisco, Barras, CabecalhoArea, Categorias, Estado, LinkCobrar, ListaRelatos, NoSeuBairro, PaginaArea, PerguntasRapidas, PertoDeVoce, QuemResolve, Secao, TempoDeResposta, VotoSituacao, contar, tinta } from './pecas';
import { aberto, diasDesde, haQuanto, hojeIso, ultimosMeses, useRelatos, type Relato } from './useRelatos';

// Queimada e fumaça mês a mês, num ano: no Cariri a seca (segundo semestre) aparece aqui.
// O teto da escala é de 4 relatos: uma queimada só não vira coluna cheia.
function FogoNoAno({ relatos }: { relatos: Relato[] }) {
  const meses = ultimosMeses(12);
  const fogo = relatos.filter((r) => r.subtype === 'Queimada' || r.subtype === 'Fumaça ou cheiro forte');
  const n = meses.map((m) => fogo.filter((r) => r.occurred_on.startsWith(m)).length);
  const total = n.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const max = Math.max(4, ...n);
  const nome = (m: string, month: 'narrow' | 'long') => new Date(m + '-15').toLocaleDateString('pt-BR', { month });
  const alto = Math.max(...n);
  const pico = alto > 1 && n.filter((v) => v === alto).length === 1 ? meses[n.indexOf(alto)] : null;
  return (
    <div className="card p-5">
      <p className="mb-4 text-sm"><span className="font-semibold tabular-nums">{total} {total === 1 ? 'relato' : 'relatos'}</span> em 12 meses{pico && <>, mais em {nome(pico, 'long')}</>}. O último mês vai só até hoje.</p>
      <div role="img" aria-label={`Por mês: ${meses.map((m, i) => `${nome(m, 'long')}, ${n[i]}`).join('; ')}.`} className="flex h-36 items-end gap-1.5 border-b border-white/10">
        {n.map((v, i) => <div key={meses[i]} className="coluna flex-1 rounded-t-md" style={{ background: tinta('#FB923C'), height: v ? `${Math.max(6, (v / max) * 100)}%` : '2px', animationDelay: `${i * 40}ms` }} title={`${v}`} />)}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-1.5">{meses.map((m) => <span key={m} className="flex-1 text-center text-xs text-ink-muted first-letter:uppercase">{nome(m, 'narrow')}</span>)}</div>
    </div>
  );
}

// Árvores que podem cair, cada uma com o voto de quem passa: a árvore relatada em outubro e já cortada não
// pode seguir na lista quando a chuva chega (de janeiro a abril no Cariri, quando elas mais caem).
function Arvores({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [todas, setTodas] = useState(false);
  const mes = Number(hojeIso().slice(5, 7));
  const chuva = mes <= 4;
  if (!relatos.length) return null;
  return (
    <>
      {chuva && <p className="mb-4 text-sm"><span className="font-semibold">É época de chuva</span>, quando as árvores mais caem: o voto de quem passa mantém a lista em dia.</p>}
      {mes >= 11 && <p className="mb-4 text-sm">Cada árvore abaixo tem o documento para levar a quem cuida dela.</p>}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(todas ? relatos : relatos.slice(0, 6)).map((r) => (
          <li key={r.id} className="card flex min-w-0 flex-col gap-1 p-5">
            <span className="flex items-start justify-between gap-2"><span className="text-sm font-semibold">{r.subtype}</span><Estado r={r} /></span>
            <span className="text-xs text-ink-muted">{r.neighborhood} · relatada {haQuanto(r.occurred_on)}</span>
            {r.detalhes.risco === 'Sim' && <span className="text-xs font-semibold text-(--area-tinta)">Ameaça casa, fiação ou gente</span>}
            <VotoSituacao id={r.id} continua="Continua lá" resolveu="Já resolveram" sobre={`${r.subtype}, ${r.neighborhood}`} className="mt-auto pt-3" />
            <span className="flex flex-wrap gap-x-4">
              <button type="button" onClick={() => aoVer(r)} className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {r.subtype}, {r.neighborhood}</span></button>
              <LinkCobrar area="ambiente" bairro={r.neighborhood} className="text-xs" />
            </span>
          </li>
        ))}
      </ul>
      {/* a lista começa pelas de risco e pelas mais antigas: a relatada esta semana pode ficar depois do corte */}
      {relatos.length > 6 && <button type="button" aria-expanded={todas} onClick={() => setTodas((t) => !t)} className="mt-4 inline-block py-1 text-xs font-semibold text-amber underline underline-offset-4">{todas ? 'Mostrar menos' : `Ver todas as ${relatos.length} árvores`}</button>}
    </>
  );
}

export default function PaginaAmbiente() {
  const { relatos, erro } = useRelatos('ambiente', 365);
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  // contas do ano: a lista também traz o que segue aberto de antes (useRelatos)
  const ano = rs.filter((r) => diasDesde(r.occurred_on) < 365);
  // o relato diz "acontecendo agora", mas de ontem à noite já não é agora: o rótulo diz "hoje ou ontem"
  // até 4 relatos, uma lista e o mapa: "nenhuma queimada nos últimos 12 meses" soaria como fato sobre a cidade
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  const agora = rs.filter((r) => r.detalhes.agora === 'Sim' && diasDesde(r.occurred_on) <= 1 && aberto(r));
  // árvore que pode cair: em aberto, as com risco declarado primeiro, depois as mais antigas
  const arvores = rs.filter((r) => ['Árvore com risco de cair', 'Poda perto da fiação'].includes(r.subtype) && aberto(r))
    .sort((a, b) => Number(b.detalhes.risco === 'Sim') - Number(a.detalhes.risco === 'Sim') || a.occurred_on.localeCompare(b.occurred_on));
  const padroes = useMemo(() => padroesDaArea('ambiente', relatos ?? []), [relatos]);
  // os mesmos 12 meses de calendário do gráfico: a queimada de 360 dias atrás abria a seção com o gráfico vazio
  const dozeMeses = ultimosMeses(12);
  const temFogo = rs.some((r) => (r.subtype === 'Queimada' || r.subtype === 'Fumaça ou cheiro forte') && dozeMeses.some((m) => r.occurred_on.startsWith(m)));
  // a partir de 5 respostas: com uma só, "quando o som alto incomoda" é a noite de uma casa
  const quandoSom = contar(ano, (r) => r.detalhes.quando_som);
  const linhasSom = quandoSom.reduce((t, l) => t + l.n, 0) >= 5 ? quandoSom : [];

  return (
    <PaginaArea area="ambiente">
      <CabecalhoArea
        area="ambiente"
        erro={erro}
        atalho={<>
          <a href="tel:193" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Fogo ou árvore caindo: 193</a>
          <Link href={`/relatar?${new URLSearchParams({ area: 'ambiente', tipo: 'Árvore com risco de cair' })}`} className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Relatar árvore com risco</Link>
        </>}
        titulo={<>O <span className="t-verde" data-vento={arvores.length > 0 || undefined}>verde</span> do Crato também se relata.</>}
        texto="Árvore com risco, queimada, lixo no riacho, som alto, escorpião, animal abandonado."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones lá embaixo já valem.' : relatos ? (agora.length ? `${agora.length} em andamento, ${agora.length === 1 ? 'relatado' : 'relatados'} hoje ou ontem` : 'Ninguém relatou nada em andamento hoje ou ontem.') : 'carregando…'}
      />
      <AlertaRisco itens={[
        { texto: 'Fogo agora, perto de casas ou da mata?', numero: '193', quem: 'os Bombeiros' },
        { texto: 'Árvore caindo, ou caída na fiação ou na rua?', numero: '193', quem: 'os Bombeiros, sem chegar perto' },
        { texto: 'Cobra perto de casa?', numero: '193', quem: 'os Bombeiros, sem mexer nela' },
        { texto: 'Som alto agora?', numero: '190', quem: 'a polícia' },
      ]} />
      <PerguntasRapidas itens={[
        { pergunta: 'Árvore com risco: quem chamo?', resposta: 'Caindo agora, ou sobre a fiação: 193. Sem urgência, peça a vistoria ao Meio Ambiente, de graça: RG ou CNH, CPF e o endereço, na Rua Coronel Secundo Chaves, 255, ou por protocolo.meioambiente@crato.ce.gov.br. Leva até 15 dias úteis; com risco, diga isso, porque a prioridade depende da urgência. Em área pública, só a Prefeitura pode podar ou cortar, e a remoção a pedido pode ser cobrada, com o replantio. Autorização de poda leva de 5 a 90 dias e pede escritura, planta ou croqui.', fonte: 'Carta de Serviços, fiscalização ambiental; Lei municipal 2.280/2005, arts. 241 e 246.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=190' },
        { pergunta: 'Escorpião picou. O que fazer?', resposta: 'Ligue 192 e procure atendimento. Não corte, não amarre, não sugue nem ponha nada no local. Deixe o membro em repouso, tire anéis, pulseiras e calçado apertado e lave só com água e sabão. Se puder, tire foto do animal. Escorpião ou cobra perto de casa, sem picada: escorpião, agentes de endemias; cobra, Bombeiros.', fonte: 'Secretaria da Saúde do Ceará, 2025 e 2026.', href: 'https://www.ce.gov.br/saude/2026/02/05/hrc-atendimento-especializado-acidentes-animais-peconhentos/' },
        { pergunta: 'Som alto tem hora permitida?', resposta: 'Não existe “pode até as 22h” na lei federal: perturbar o sossego com barulho é proibido a qualquer hora, e a lei do Crato também proíbe. No momento, é com a polícia, 190.', fonte: 'Decreto-Lei 3.688/1941, art. 42; Lei municipal 2.280/2005, art. 212.', href: 'https://crato.ce.gov.br/leis.php?id=132' },
        { pergunta: 'Carro com som alto na rua pode?', resposta: 'Não. Carro com som ouvido do lado de fora, na rua, é proibido no Ceará: multa e apreensão do aparelho. Propaganda eleitoral e evento religioso, popular ou do calendário turístico e cultural do Ceará ficam de fora.', fonte: 'Lei estadual 13.711/2005, arts. 1º e 2º.', href: 'https://belt.al.ce.gov.br/index.php/legislacao-do-ceara/organizacao-tematica/meio-ambiente-e-desenvolvimento-do-semiarido/item/download/5170_b48de11f85246edd263f688711bc3877' },
        { pergunta: 'Som que se repete: como pedir medição?', resposta: 'Há dois caminhos no Meio Ambiente, de graça. A aferição sonora pede RG ou CNH, CPF e o endereço. A denúncia pode ser anônima, conforme o tipo, mas precisa do local e do que acontece.', fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=198' },
        { pergunta: 'Festa na rua precisa de licença?', resposta: 'Festa ou evento em rua, praça ou lugar aberto ao público precisa de licença da Prefeitura. Reunião em casa, não.', fonte: 'Lei municipal 2.280/2005, art. 217.', href: 'https://crato.ce.gov.br/leis.php?id=132' },
        { pergunta: 'Obra ou serviço barulhento: até que horas?', resposta: 'Perto de casa, escola ou hospital: só das 7h às 19h.', fonte: 'Lei municipal 2.280/2005, art. 216.', href: 'https://crato.ce.gov.br/leis.php?id=132' },
        { pergunta: 'Lixo ou esgoto no riacho: quem chamo?', resposta: 'O Meio Ambiente faz a vistoria, de graça: protocolo.meioambiente@crato.ce.gov.br ou Rua Coronel Secundo Chaves, 255. A denúncia pode ser anônima, conforme o tipo, mas precisa do lugar. Jogar lixo em rio ou riacho é proibido.', fonte: 'Carta de Serviços; Lei municipal 2.280/2005, art. 180.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=47' },
        { pergunta: 'Bater em cachorro ou gato dá cadeia?', resposta: <>Pode dar de 2 a 5 anos, multa e proibição de ter o animal. Em outro animal, como jumento ou cavalo, de 3 meses a 1 ano. No flagrante, 190. Depois, a Causa Animal recebe denúncia, até anônima, com o que aconteceu e o endereço. <Link href={`/relatar?${new URLSearchParams({ area: 'seguranca', tipo: 'Maus-tratos a animais' })}`} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Relatar maus-tratos</Link>.</>, fonte: 'Lei 9.605/1998, art. 32; Carta de Serviços.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9605.htm' },
        { pergunta: 'Animal ferido, e não tenho como pagar?', resposta: 'A UPAA Lessa atende de graça animal com risco de morte ou muito machucado, de tutor do Crato com baixa renda. Fica na Rua Cel. Francisco José de Brito, Palmeiral. Leve comprovante de residência, documento e o NIS ou a conta de energia.', fonte: 'Carta de Serviços, UPAA Lessa.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=210' },
      ]} />

      {/* em janeiro a árvore já está caindo: o pedido se faz antes, com ou sem relato aqui */}
      {Number(hojeIso().slice(5, 7)) >= 11 && <p className="mx-auto mt-6 max-w-6xl px-5 text-sm"><span className="font-semibold">A chuva costuma chegar entre dezembro e janeiro.</span> Árvore com risco na sua rua? É agora que se pede a vistoria ao Meio Ambiente.</p>}

      {poucos ? (rs.length ? (
        <>
          {arvores.length > 0 && <Secao rotulo="Árvores" titulo="Árvores que podem cair"><Arvores relatos={arvores} aoVer={ver} /></Secao>}
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs} aoVer={ver} /></Secao>
          <Secao id="mapa-area" rotulo="Mapa" titulo="Onde"><MapaServico relatos={relatos} erro={erro} area="ambiente" foco={foco} /></Secao>
        </>
      ) : null) : <>
      {agora.length > 0 && (
        <Secao rotulo="Em andamento" titulo="Em andamento" texto="Quem relatou disse que estava acontecendo. Só relatos de hoje e de ontem.">
          <ListaRelatos relatos={agora} aoVer={ver} />
        </Secao>
      )}

      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} erro={erro} area="ambiente" foco={foco} />
      </Secao>

      {(!relatos || arvores.length > 0) && <Secao rotulo="Árvores" titulo="Árvores que podem cair" texto="Em aberto, primeiro as que quem relatou disse que ameaçam casa, fiação ou gente. Passou por uma? Diga se continua lá. A Enel poda quando há risco para a rede elétrica; nos outros casos, peça a vistoria ao Meio Ambiente.">
        {relatos ? <Arvores relatos={arvores} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Seu bairro" titulo="No seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou árvore, queimada ou animal em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="Perigo perto de você" texto="Árvore que pode cair, fio na poda, foco de mosquito, escorpião, animal solto na via: o que está em aberto a até 1 km de onde você está. Foco de mosquito perto de casa é o que mais pesa na época da dengue.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => ['Árvore com risco de cair', 'Árvore caída', 'Poda perto da fiação', 'Foco de mosquito', 'Escorpião ou animal peçonhento', 'Animal solto na via', 'Queimada'].includes(r.subtype))} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Por tipo" titulo="Árvores, poluição e animais" texto="No último ano.">
        {relatos ? <Categorias area="ambiente" relatos={ano} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {(!relatos || temFogo) && <Secao rotulo="Fogo" titulo="Queimada, fumaça e cheiro forte ao longo do ano" texto="Os últimos 12 meses. Fogo em terreno e na mata se concentra na seca; ver o padrão ajuda a cobrar fiscalização antes do pico.">
        {relatos ? <FogoNoAno relatos={rs} /> : <Carregando erro={erro} className="h-48" />}
      </Secao>}

      {(!relatos || linhasSom.length > 0) && <Secao rotulo="Som alto" titulo="Quando o som alto incomoda" texto="No último ano.">
        {relatos ? (
          <div className="card max-w-xl p-6"><Barras linhas={linhasSom} /></div>
        ) : <Carregando erro={erro} className="h-40" />}
      </Secao>}

      {(!relatos || padroes.length > 0) && <Secao rotulo="Padrões" titulo="O que se repete" texto="Bairros com som alto no mesmo dia da semana, e queimada ou fumaça na mesma hora, em dias diferentes. Conta dias, não relatos. É o histórico que pesa num pedido de fiscalização.">
        {relatos ? <PadroesDaArea area="ambiente" relatos={rs} vazio="" acao={(p) => <LinkCobrar area="ambiente" bairro={p.chave} className="text-xs" />} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos ? <ListaRelatos relatos={rs} aoVer={ver} vazio="Nenhum relato ambiental no período." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      {(!relatos || rs.some((r) => r.resolvido_em)) && <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até alguém dizer que resolveu, entre os casos já resolvidos: árvore retirada, foco de lixo limpo, animal recolhido.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.ambiente.categorias[r.category as keyof typeof AREAS.ambiente.categorias]?.label} ordem={Object.values(AREAS.ambiente.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>}
      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Cada problema, um caminho">
        <QuemResolve
          pergunta="Do que se trata?"
          opcoes={[
            { rotulo: 'Árvore ou queimada', orgaos: ['meioAmbiente', 'servicos', 'enel', 'bombeiros'], nota: 'Vistoria de árvore é com o Meio Ambiente, em até 15 dias úteis; arborização de rua, com Serviços Públicos. A Enel poda quando há risco para a rede elétrica. Corte de árvore sem autorização é infração ambiental.' },
            { rotulo: 'Mata, Chapada ou Flona', orgaos: ['icmbio', 'linhaVerde', 'semace', 'mpce'], nota: 'Fogo agora: 193. Flagrante de desmatamento ou caça: 190, que aciona a Polícia Militar Ambiental. Dentro da Flona ou da APA do Araripe, a denúncia é com o ICMBio; fora delas, com o Ibama ou a Semace. O Ministério Público do Crato também recebe.' },
            { rotulo: 'Som alto ou poluição', orgaos: ['meioAmbiente', 'ouvidoria'], nota: 'Som alto também pode ser perturbação do sossego, a qualquer hora: aí é caso de polícia (190).' },
            { rotulo: 'Escorpião ou mosquito', orgaos: ['endemias', 'zoonoses'], nota: 'O Núcleo de Endemias é da Secretaria Municipal de Saúde. Picada de escorpião é caso de saúde, e crianças correm mais risco: ligue 192, porque nem todo hospital tem o soro. O Hospital Regional do Cariri, em Juazeiro do Norte, tem o soro contra veneno de escorpião. Uma lista da Secretaria da Saúde, de 2020, cita também no Crato o Hospital São Francisco, (88) 3312-4000, e o São Raimundo, (88) 3523-2600: ligue antes. Escorpião achado em casa: leve ao Núcleo de Endemias, que procura outros.' },
            { rotulo: 'Animal solto ou abandonado', orgaos: ['causaAnimal', 'zoonoses'], nota: 'Animal abandonado ou solto na via é com a Causa Animal. Maltratar animal é crime, com pena maior para cão e gato (Lei 14.064/2020): no flagrante, 190; depois, boletim pela internet. Suspeita de raiva: Zoonoses. Acidente com animal na pista: 153.' },
          ]}
        />
      </Secao>
    </PaginaArea>
  );
}
