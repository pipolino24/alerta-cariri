'use client';

import { Fragment, useMemo } from 'react';
import Link from 'next/link';
import { acharBairro } from '@/lib/bairros';
import { AREAS, ORGAOS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { consertosQueVoltaram } from '@/lib/padroes';
import { dataBr } from './ficha';
import { Carregando, CabecalhoArea, CartaoRelato, Categorias, Compartilhar, Estado, ListaRelatos, MuralFotos, NoSeuBairro, PaginaArea, PertoDeVoce, QuemResolve, Secao, TempoDeResposta } from './pecas';
import { aberto, diasAcumulados, diasDesde, useRelatos, type Relato } from './useRelatos';

// Há quantos dias está aberto: desde o relato ou, se quem relatou disse que já vinha de antes
// ("mais de um mês"), desde então, no mínimo.
const idade = (r: Relato) => diasAcumulados(r) ?? diasDesde(r.occurred_on);

// Conserto que não durou: buraco ou calçamento relatado de novo perto (até 160 m) de um ponto já
// consertado. A linha vai do conserto ao novo relato; quanto mais curta, menos durou o serviço.
function ConsertoQueNaoDurou({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const pares = useMemo(() => consertosQueVoltaram(relatos.filter((r) => r.category === 'ruas_pavimento'), undefined, (r) => idade(r) - diasDesde(r.occurred_on)).slice(0, 6), [relatos]);
  if (!pares.length) return <p className="text-sm text-ink-muted">Ninguém relatou buraco de volta perto de um conserto nos últimos 6 meses. Quando consertarem, diga no mapa: é assim que esta conta aparece.</p>;
  return (
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {pares.map(({ novo, antes, dias, m }, i) => (
        <li key={antes.id}>
          <button type="button" onClick={() => aoVer(novo)} className="grid w-full gap-2 py-3.5 text-left">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-semibold">{novo.subtype} <span className="font-normal text-ink-muted">· {novo.neighborhood}</span></span>
              {/* a 150 m pode ser outro buraco: "durou" só no mesmo ponto */}
              <span className="shrink-0 text-sm font-bold tabular-nums">{m < 60 ? 'durou' : 'perto, depois de'} {dias} {dias === 1 ? 'dia' : 'dias'}</span>
            </span>
            {/* do conserto (verde) ao buraco de novo (cor da área), na escala de 6 meses */}
            <span aria-hidden="true" className="relative block h-2 rounded-full bg-white/[.06]">
              <span className="bar absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-ok to-(--area)" style={{ width: `${Math.max(3, Math.min(100, (dias / 180) * 100))}%`, animationDelay: `${i * 60}ms` }} />
            </span>
            {/* o ponto público é arredondado (~110 m): a distância só diz "o mesmo ponto" ou "ao lado" */}
            <span className="text-xs text-ink-muted">Consertado em {dataBr(antes.resolvido_em!)}; relatado de novo em {dataBr(novo.occurred_on)}, {m < 60 ? 'no mesmo ponto' : 'a uns 100 a 150 m do conserto'}.</span>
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
  // o que está na rua há mais tempo sem conserto (ônibus que não passou é do dia, fica de fora)
  const antigos = rs.filter((r) => aberto(r) && r.subtype !== 'Ônibus ou topic não passou').sort((a, b) => idade(b) - idade(a)).slice(0, 6);
  const abertos = rs.filter((r) => aberto(r)).length;
  const acidentes = rs.filter((r) => r.detalhes.acidente === 'Sim' && aberto(r)).length;
  // Com poucos relatos, um buraco aparecia em até seis seções e o resto dizia "nenhum": sem relato nenhum, isso soava como
  // afirmação sobre a cidade. Até 4 relatos, uma lista e o mapa; as contas voltam quando há o que contar.
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);

  return (
    <PaginaArea area="ruas">
      <CabecalhoArea
        area="ruas"
        erro={erro}
        titulo={<><span className="t-buraco" data-cede={abertos > 0 || undefined}><span className="sr-only select-none">Buraco</span><span aria-hidden="true">{[...'Buraco'].map((c, i) => (
          // o buraco abre embaixo do "a" (i = 3); o "r" e o "c" tombam para ele
          <Fragment key={i}>
            {i === 3 && <span className="cova-ancora"><span className="cova" /></span>}
            <span data-cai={i === 3 || undefined} data-tomba={i === 2 ? 'dir' : i === 4 ? 'esq' : undefined}>{c}</span>
          </Fragment>
        ))}</span></span> não é paisagem.</>}
        texto="Buraco, calçamento solto, calçada quebrada, placa caída ou irregular, semáforo apagado. Com foto e lugar, fica difícil dizer que ninguém avisou."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones lá embaixo já valem.' : relatos && !abertos ? 'Ninguém relatou problema em aberto agora.' : relatos ? `${abertos} ${abertos === 1 ? 'problema' : 'problemas'} em aberto${acidentes ? ` · ${acidentes} ${acidentes === 1 ? 'já causou' : 'já causaram'} acidente ou queda` : ''}` : 'carregando…'}
      />

      {poucos ? (rs.length ? (
        <>
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs} aoVer={ver} /></Secao>
          <Secao id="mapa-area" rotulo="Mapa" titulo="Rua por rua"><MapaServico relatos={relatos} erro={erro} area="ruas" foco={foco} /></Secao>
        </>
      ) : null) : <>
      <Secao rotulo="Seu bairro" titulo="O que está aberto no seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou problema de rua em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Perto de você" titulo="No caminho, perto de você" texto="Buraco, calçada quebrada, semáforo apagado: o que está em aberto a até 1 km de onde você está agora. Bom para escolher por onde ir a pé, de moto ou de bicicleta.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Ônibus ou topic não passou')} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Fotos" titulo="O que os moradores fotografaram" texto="Toda foto passa pela moderação antes de aparecer. Rosto e placa de carro não são publicados.">
        {relatos ? <MuralFotos relatos={rs} vazio="Ainda sem fotos aprovadas. Ao relatar um buraco, mande até 4 fotos: elas valem mais que qualquer descrição." /> : <Carregando erro={erro} className="h-40" />}
      </Secao>

      <Secao rotulo="Por tipo" titulo="O que mais aparece" texto="Todos os relatos dos últimos 6 meses, inclusive os já consertados.">
        {/* carregando, as categorias diriam "0" */}
        {relatos ? <Categorias area="ruas" relatos={rs} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Rua por rua">
        <MapaServico relatos={relatos} erro={erro} area="ruas" foco={foco} />
      </Secao>

      <Secao rotulo="Há mais tempo" titulo="Abertos há mais tempo" texto="Dias desde o relato (ou desde antes, quando quem relatou disse que já vinha de semanas), enquanto ninguém disser que consertaram. Se já resolveram, diga no mapa: o contador para.">
        {!relatos ? <Carregando erro={erro} className="h-32" /> : (antigos.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {antigos.map((r, i) => {
              const n = idade(r);
              const minimo = diasAcumulados(r) !== null;
              return (
                <li key={r.id} className="rise min-w-0" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="rounded-3xl border border-white/8 bg-white/[.03] transition-colors hover:bg-white/[.06]">
                  <button type="button" onClick={() => ver(r)} className="flex w-full items-center gap-4 p-4 pb-2 text-left">
                    {/* placa de advertência: preto sobre amarelo, com o filete das placas de trânsito */}
                    <span className="placa-dias">
                      <span className="block text-2xl font-extrabold leading-none tabular-nums">{minimo && <span aria-hidden="true" className="text-base">+</span>}{n}</span>
                      <span className="mt-0.5 block text-[0.6875rem] font-bold">{n === 1 ? 'dia' : 'dias'}{minimo && <span className="sr-only"> ou mais</span>}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="line-clamp-2 text-sm font-semibold">{r.subtype}</span><Estado r={r} /></span>
                      <span className="block truncate text-xs text-ink-muted">{r.neighborhood}{r.detalhes.tamanho ? ` · ${r.detalhes.tamanho.toLowerCase()}` : ''}</span>
                      {r.detalhes.acidente === 'Sim' && <span className="mt-1 block text-[0.6875rem] font-semibold text-(--area-tinta)">Já causou acidente ou queda</span>}
                    </span>
                  </button>
                  {/* quem passa todo dia ali é quem mais cobra: o texto já sai com o tempo e o bairro */}
                  <span className="block px-4 pb-3 text-xs"><Compartilhar caminho="/ruas" rotulo="Compartilhar" sobre={`${r.subtype}, ${r.neighborhood}`} texto={`${r.subtype} em ${r.neighborhood}: aberto há ${minimo ? 'pelo menos ' : ''}${n} ${n === 1 ? 'dia' : 'dias'}, segundo moradores. Alerta Cariri:`} /></span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-ink-muted">Ninguém relatou buraco, calçada ou placa em aberto. Viu um? Uma foto e o lugar bastam.</p>)}
      </Secao>

      <Secao rotulo="Conserto" titulo="Conserto que não durou" texto="Buraco ou calçamento relatado de novo a até uns 150 metros de um ponto que já tinha sido consertado. Conserto que precisa ser refeito em poucas semanas é dinheiro público gasto duas vezes: leve à Secretaria de Serviços Públicos ou à Seinfra (Secretaria de Infraestrutura) e à Ouvidoria.">
        {relatos ? <ConsertoQueNaoDurou relatos={rs} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Mais sentidos" titulo="O que mais gente enfrenta" texto="Problemas em aberto com mais pessoas dizendo “eu também passo por isso” ou “continua assim”.">
        {!relatos ? <Carregando erro={erro} className="h-32" /> : (sentidos.length ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sentidos.map((r) => (
              <li key={r.id} className="min-w-0">
                <CartaoRelato r={r} aoVer={ver} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">{[r.confirmacoes && `${r.confirmacoes} também ${r.confirmacoes === 1 ? 'passa' : 'passam'} por isso`, r.votos_aberto && `${r.votos_aberto} ${r.votos_aberto === 1 ? 'diz' : 'dizem'} que continua`].filter(Boolean).join(' · ')}</span>} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-muted">Ainda não há problema em aberto com duas ou mais pessoas dizendo que enfrentam. No mapa, abra um relato e toque em “Eu também passo por isso”.</p>)}
      </Secao>

      <Secao rotulo="Transporte" titulo="Ônibus e topic que falham no mesmo horário" texto="Linhas (ou bairros) em que o transporte não passou por volta da mesma hora em pelo menos 3 dias.">
        {relatos ? <PadroesDaArea area="ruas" relatos={rs} vazio="Ninguém relatou a mesma linha falhando no mesmo horário em 3 dias ou mais." acao={(p) => (
          // de quem espera no ponto: o dia de hoje entra na conta em dois toques, com a linha ou o bairro já preenchidos
          <Link href={`/relatar?${new URLSearchParams({ area: 'ruas', tipo: 'Ônibus ou topic não passou', ...(acharBairro(p.chave) ? { bairro: p.chave } : { linha: p.chave }) })}`} className="underline decoration-white/25 underline-offset-4 hover:decoration-current">Não passou hoje</Link>
        )} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Acessibilidade" titulo="Calçada e acessibilidade" texto="Calçada quebrada ou tomada, falta de rampa, faixa de pedestre apagada: o que impede quem anda a pé, empurra carrinho de bebê ou usa cadeira de rodas. Calçada e travessia acessíveis são exigência de lei (Lei 10.098/2000 e Lei Brasileira de Inclusão).">
        {relatos ? <ListaRelatos relatos={rs.filter((r) => (r.category === 'ruas_calcada' || r.subtype === 'Faixa de pedestre apagada') && aberto(r))} aoVer={ver} max={6} vazio="Ninguém relatou problema de calçada ou travessia em aberto." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Risco" titulo="Já causaram acidente ou queda" texto="Quem relatou disse que alguém já caiu ou bateu ali. É o que mais pesa num pedido de conserto urgente.">
        {relatos ? <ListaRelatos relatos={rs.filter((r) => r.detalhes.acidente === 'Sim' && aberto(r))} aoVer={ver} max={6} vazio="Ninguém relatou acidente em problema que segue aberto." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto tempo leva o conserto" texto="Do relato até o conserto, entre os casos já resolvidos. Buraco e calçamento são da Prefeitura; placa, semáforo e ônibus, do Demutran (o trânsito da Prefeitura).">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.ruas.categorias[r.category as keyof typeof AREAS.ruas.categorias]?.label} ordem={Object.values(AREAS.ruas.categorias).map((c) => c.label)} vazio="Ainda não há consertos registrados para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Depende de onde fica">
        <QuemResolve
          pergunta="Onde é o problema?"
          opcoes={[
            { rotulo: 'Rua ou calçada da cidade', orgaos: ['servicos', 'seinfra', 'ouvidoria'], nota: 'Conservação de rua e calçamento é da Prefeitura. Calçada em frente a imóvel costuma ser do dono, mas a fiscalização é municipal.' },
            { rotulo: 'Placa, faixa ou semáforo', orgaos: ['demutran', 'ouvidoria'], nota: 'Sinalização de trânsito dentro da cidade é do Demutran. Placa irregular (posta sem autorização, que confunde ou esconde outra) também é com ele.' },
            { rotulo: 'Ônibus ou topic', orgaos: ['demutran', 'arce'], nota: 'Linha dentro do Crato: Demutran. Linha entre cidades, como Crato–Juazeiro, é do Estado, e a ouvidoria da ARCE recebe a reclamação.' },
            { rotulo: 'Rodovia CE', orgaos: ['sop', 'ceara155'], nota: 'Estrada com placa CE (como a CE-292) é do Governo do Ceará.' },
            { rotulo: 'Rodovia BR', orgaos: ['dnit'], nota: 'Estrada com placa BR é do Governo Federal (DNIT).' },
          ]}
        />
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="card p-6">
            <h3 className="text-lg font-semibold">Caiu ou bateu por causa do buraco?</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">O órgão responsável pela via responde por dano causado por falha na manutenção e pela falta de sinalização. Você pode pedir reparação: guarde fotos, notas e o boletim, se houver. A Defensoria orienta de graça ({ORGAOS.defensoria.contato}), e o Juizado da Fazenda Pública julga causas de até 60 salários mínimos.</p>
            <a href="https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Código de Trânsito, art. 1º, § 3º, e art. 90, § 1º</a>
          </div>
          <div className="card p-6">
            <h3 className="text-lg font-semibold">Direitos de quem pega ônibus</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">Os pontos devem informar de graça itinerário, horário e tarifa (Lei 12.587/2012, art. 14). Quem tem 65 anos ou mais não paga no transporte coletivo urbano e semiurbano (Estatuto da Pessoa Idosa, art. 39). Na linha entre cidades, confirme na ARCE.</p>
            <a href="https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12587.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Lei da mobilidade urbana</a>
          </div>
        </div>
      </Secao>
    </PaginaArea>
  );
}
