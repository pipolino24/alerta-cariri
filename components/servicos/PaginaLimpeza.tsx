'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { AREAS, ORGAOS } from '@/lib/areas';
import { horaNoCrato } from '@/lib/cities';
import { ehFeriado } from '@/lib/feriados';
import { LINK_COLETA, rotasDe, rotasDoDia, rotasEmTexto, falhaDeColeta, proximaColeta, LUGARES_DA_COLETA } from '@/lib/coleta';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { Carregando, CabecalhoArea, CartaoRelato, Compartilhar, EscadaReclamacao, EuTambem, ListaRelatos, PertoDeVoce, MuralFotos, NoSeuBairro, OpcoesBairro, PaginaArea, PontosQueVoltam, Secao, TempoDeResposta, Vazio, VotoSituacao } from './pecas';
import { aberto, diasAcumulados, diasDesde, hojeIso, useMeuBairro, useRelatos, type Relato } from './useRelatos';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Semana da coleta: em que dia da semana o caminhão falha, bairro a bairro. Últimas 8 semanas
// (cada dia da semana aparece 8 vezes, a comparação é justa) e DIAS, não relatos: cinco vizinhos
// relatando a mesma segunda contam uma vez.
// O seu bairro (guardado no aparelho) vem primeiro; depois, os que mais falham.
function SemanaColeta({ relatos }: { relatos: Relato[] }) {
  const [meu, escolher] = useMeuBairro();
  const linhas = useMemo(() => {
    const dias = new Map<string, Set<string>[]>();
    for (const r of relatos) {
      if (diasDesde(r.occurred_on) >= 56 || !falhaDeColeta(r)) continue;
      const l = dias.get(r.neighborhood) ?? Array.from({ length: 7 }, () => new Set<string>());
      l[new Date(r.occurred_on + 'T12:00:00').getDay()].add(r.occurred_on);
      dias.set(r.neighborhood, l);
    }
    const m = new Map([...dias.entries()].map(([b, l]) => [b, l.map((s) => s.size)] as const));
    // o seu bairro primeiro, depois em ordem alfabética: nunca "os que mais falham" (sem ranking de bairro)
    return [...m.entries()].sort((a, b) => Number(b[0] === meu) - Number(a[0] === meu) || a[0].localeCompare(b[0], 'pt-BR'));
  }, [relatos, meu]);
  const seletor = (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor="bairro-coleta" className="text-sm font-semibold">Seu bairro</label>
      <select id="bairro-coleta" value={meu} onChange={(e) => escolher(e.target.value)} className="field !mt-0 !w-auto max-w-full min-w-0 !py-1.5 text-sm">
        <option value="">Escolha</option>
        <OpcoesBairro relatos={relatos} atual={meu} />
      </select>
      {meu && !linhas.some(([b]) => b === meu) && <p className="text-sm text-ink-muted">Ninguém relatou coleta perdida aí nas últimas 8 semanas.</p>}
    </div>
  );
  if (!linhas.length) return <>{seletor}<Vazio area="limpeza" texto="Ninguém relatou coleta perdida nas últimas 8 semanas. O caminhão não passou? Relate o dia: o padrão aparece aqui." /></>;
  return (
    <div className="card relative overflow-x-auto p-4 sm:p-5">
      {seletor}
      <table className="w-full min-w-[270px] border-separate border-spacing-[3px]">
        <caption className="sr-only">Dias em que a coleta não passou, por bairro e dia da semana, nas últimas 8 semanas</caption>
        <thead><tr><td />{SEMANA.map((d) => <th key={d} scope="col" className="pb-1 text-[0.6875rem] font-medium text-ink-muted">{d}</th>)}</tr></thead>
        <tbody>
          {linhas.map(([b, l]) => (
            <tr key={b} aria-current={b === meu || undefined}>
              <th scope="row" className={`pr-2 text-left text-xs ${b === meu ? 'font-bold text-(--area-tinta)' : 'font-medium'}`}><span className="block max-w-24 truncate sm:max-w-36" title={b}>{b}</span>{b === meu && <span className="sr-only"> (seu bairro)</span>}</th>
              {l.map((n, d) => (
                <td key={d} className="p-0">
                  {/* só a sua linha passa, dia a dia: na escolha do bairro, as outras mudam de lugar e não têm por que piscar */}
                  <span key={b === meu ? 'meu' : 'outro'} title={`${b}, ${SEMANA[d]}: coleta não passou em ${n} de 8`} className={`${b === meu ? 'semana-passa ' : ''}grid h-9 place-items-center rounded-lg text-xs font-bold tabular-nums`} style={{ background: n ? `color-mix(in srgb, var(--area) ${25 + Math.min(n, 4) * 18}%, transparent)` : 'color-mix(in srgb, var(--color-white) 3.5%, transparent)', color: n >= 2 ? '#0B0E12' : undefined, '--d': d } as React.CSSProperties}>
                    {n || (rotasDe(b).length && !rotasDe(b).some((r) => r.dias.includes(d)) ? <span className="font-normal text-ink-muted" title="Sem rota nesse dia, na programação da Prefeitura">–</span> : '')}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-ink-muted">O número é em quantas das últimas 8 semanas a coleta não passou naquele dia (vários relatos do mesmo dia contam uma vez). Traço: dia sem rota nesse bairro, na programação da Prefeitura.</p>
    </div>
  );
}

// A coleta passou hoje? No seu bairro: se alguém já disse que não, um toque soma ("aqui também");
// se ninguém disse, o link abre o relato já com o tipo e o bairro. Embaixo, o histórico do bairro.
const SEMANA_LONGA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const NO_DIA = ['no domingo', 'na segunda', 'na terça', 'na quarta', 'na quinta', 'na sexta', 'no sábado'];
function ColetaHoje({ relatos, erro, aoVer }: { relatos: Relato[] | null; erro: boolean; aoVer: (r: Relato) => void }) {
  const [meu, escolher] = useMeuBairro();
  const hoje = hojeIso();
  // a programação da Prefeitura: fora do dia, ou antes de o horário acabar, "não passou" ainda não é falha
  const rotas = rotasDe(meu);
  const rotasHoje = rotasDoDia(meu, hoje);
  // feriado: a programação não diz se passa. "A coleta não passou aqui" como botão principal diria que é falha
  const feriado = ehFeriado(hoje);
  const foraDoDia = rotas.length > 0 && (!rotasHoje.length || feriado);
  const ateHoje = rotasHoje.length ? Math.max(...rotasHoje.map((r) => r.ate)) : 0;
  const aindaVai = rotasHoje.length > 0 && !feriado && Number(horaNoCrato().slice(0, 2)) < ateHoje;
  const perdidas = (relatos ?? []).filter((r) => r.subtype === 'Coleta não passou' && r.neighborhood === meu);
  const relatadosHoje = perdidas.filter((r) => r.occurred_on === hoje);
  // o caminhão pode passar à tarde: com a votação fechando o relato, hoje deixa de dizer "não passou"
  const deHoje = relatadosHoje.filter(aberto).sort((a, b) => b.confirmacoes - a.confirmacoes);
  const passouDepois = relatadosHoje.length > 0 && !deHoje.length && !foraDoDia;
  const pessoas = deHoje.reduce((s, r) => s + 1 + r.confirmacoes, 0);
  const proxima = proximaColeta(meu, hoje);
  // histórico: dias distintos com falha nas últimas 8 semanas e o dia da semana que mais aparece
  // dia sem rota não conta como falha: "falhou mais às terças" ao lado de "segunda, quarta e sexta"
  const dias = [...new Set(perdidas.filter((r) => diasDesde(r.occurred_on) < 56 && falhaDeColeta(r)).map((r) => r.occurred_on))];
  const porDia = Array.from({ length: 7 }, (_, d) => dias.filter((x) => new Date(x + 'T12:00:00Z').getUTCDay() === d).length);
  const max = Math.max(...porDia);
  // "às segundas", "aos sábados"; empate vira lista: "às segundas, às quartas e aos sábados"
  // 2 dias não são tendência: os padrões da página pedem 3
  const piores = max >= 3 ? porDia.flatMap((n, d) => (n === max ? [`${d === 0 || d === 6 ? 'aos' : 'às'} ${SEMANA_LONGA[d]}`] : [])) : [];
  return (
    <div className="card p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label htmlFor="bairro-hoje" className="text-sm font-semibold">Seu bairro</label>
        <select id="bairro-hoje" value={meu} onChange={(e) => escolher(e.target.value)} className="field !mt-0 !w-auto max-w-full min-w-0 !py-1.5 text-sm">
          <option value="">Escolha</option>
          <OpcoesBairro relatos={relatos ?? []} atual={meu} extras={LUGARES_DA_COLETA} />
        </select>
      </div>
      {/* a região de aviso fica montada (ver EnergiaCaiu); o texto troca dentro dela */}
      <p role="status" className={meu ? 'mt-5 text-lg font-bold' : 'sr-only'}>
        {/* o caminhão só atravessa quando há o que dizer: a coleta atrasou e passou */}
        {meu && <span key={`${meu}${passouDepois}`} className={passouDepois ? 'coleta-resposta' : 'block'}>{erro ? 'Não deu para carregar os relatos agora.' : !relatos ? 'Carregando…' : deHoje.length && foraDoDia ? `Hoje ${feriado ? 'é feriado' : 'não é dia de coleta aqui'}, mas ${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`} que não passou` : deHoje.length && aindaVai ? `${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`} que ainda não passou. O horário de hoje vai até as ${ateHoje}h` : deHoje.length ? `Hoje a coleta não passou, ${pessoas === 1 ? 'diz 1 pessoa' : `dizem ${pessoas} pessoas`}` : passouDepois ? 'Hoje a coleta atrasou, mas já passou, diz quem relatou' : 'Ninguém relatou coleta perdida hoje'}</span>}
      </p>
      {meu && (
        <div key={meu}>
          <p className="mt-1 text-sm">
            {rotas.length
              ? <>Programação da Prefeitura: <span className="font-semibold">{rotasEmTexto(rotas)}</span>.{foraDoDia ? (deHoje.length ? '' : feriado ? ' Hoje é feriado, e a programação não diz se a coleta passa.' : ' Hoje não é dia de coleta aqui.') : aindaVai ? ` O horário de hoje vai até as ${ateHoje}h.` : ''}{proxima && !aindaVai ? ` A próxima é ${proxima.dias === 1 ? 'amanhã' : NO_DIA[proxima.diaDaSemana]}, das ${proxima.rota.de}h às ${proxima.rota.ate}h.` : ''} As avenidas (Padre Cícero, Duque de Caxias, Thomaz Osterne, Perimetral e outras) têm rota própria: veja a programação.</>
              : <>Este bairro não aparece na programação publicada. Pergunte em <a href={ORGAOS.servicos.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.servicos.contato}</a>.</>}
          </p>
          {relatos && <p className="mt-1 text-sm text-ink-muted">
            {dias.length ? `Nas últimas 8 semanas, relataram coleta perdida aqui em ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}${piores.length ? `, mais ${new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(piores)}` : ''}.` : 'Ninguém relatou coleta perdida aqui nas últimas 8 semanas.'}
          </p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            {!relatos ? null : deHoje.length && (foraDoDia || aindaVai)
              // dia sem rota, ou antes de o horário acabar: "aqui também não passou" e o aviso aos vizinhos diriam que houve falha
              ? <button type="button" onClick={() => aoVer(deHoje[0])} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>
              : deHoje.length
              ? <><EuTambem r={deHoje[0]} rotulo="Aqui também não passou" /><button type="button" onClick={() => aoVer(deHoje[0])} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>
                {/* o vizinho que ainda não pôs o lixo para fora fica sabendo antes */}
                <Compartilhar caminho="/limpeza" texto={`${meu}: a coleta de lixo não passou hoje (${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`}). Se a sua também não passou, diga no Alerta Cariri:`} /></>
              : !passouDepois && <Link href={`/relatar?${new URLSearchParams({ area: 'limpeza', bairro: meu, tipo: 'Coleta não passou' })}`} className={foraDoDia || aindaVai ? 'inline-block py-1 text-sm font-semibold underline decoration-white/25 underline-offset-4' : 'btn-area'}>{foraDoDia || aindaVai ? 'Relatar mesmo assim' : 'A coleta não passou aqui'}</Link>}
            <a href={LINK_COLETA} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold text-ink-muted underline decoration-white/25 underline-offset-4">Programação de 2024, a que a Prefeitura publica</a>
          </div>
          {deHoje[0] && !foraDoDia && <VotoSituacao key={deHoje[0].id} id={deHoje[0].id} continua="Ainda não passou" resolveu="Já passou" className="mt-4 max-w-sm" />}
        </div>
      )}
    </div>
  );
}

const acumulando = (r: Relato) => diasAcumulados(r) ?? 0;
function Acumulado({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const lista = relatos.filter((r) => aberto(r) && diasAcumulados(r) !== null)
    .sort((a, b) => acumulando(b) - acumulando(a)).slice(0, 6);
  if (!lista.length) return <p className="text-sm text-ink-muted">Ninguém informou há quanto tempo um problema segue em aberto.</p>;
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map((r) => (
        <li key={r.id} className="min-w-0">
          <CartaoRelato r={r} aoVer={aoVer} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">{/* entulho não some sozinho, mas meses sem ninguém confirmar não são meses provados */}{diasDesde(r.occurred_on) > 30 && !r.votos_aberto ? `Relatado há ${diasDesde(r.occurred_on)} dias; ninguém confirmou desde` : `Há pelo menos ${acumulando(r)} ${acumulando(r) === 1 ? 'dia' : 'dias'}`}</span>} />
        </li>
      ))}
    </ul>
  );
}

export default function PaginaLimpeza() {
  const { relatos, erro } = useRelatos('limpeza');
  const [foco, ver] = useVer();
  const rs = relatos ?? [];
  const descarte = rs.filter((r) => r.category === 'limpeza_descarte');
  const perdidas = new Set(rs.filter((r) => diasDesde(r.occurred_on) < 7 && falhaDeColeta(r)).map((r) => `${r.neighborhood}|${r.occurred_on}`)).size;
  // pneu jogado junta água da chuva: é criadouro do mosquito da dengue, não só lixo
  const pneus = descarte.filter((r) => r.detalhes.material === 'Pneus' && aberto(r));
  // até 4 relatos, uma lista e o mapa: a coleta de hoje e a programação ficam no topo porque valem mesmo sem relato nenhum
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);

  const secaoPneus = pneus.length > 0 && (
        <Secao rotulo="Pneus" titulo={`${pneus.length} ${pneus.length === 1 ? 'ponto' : 'pontos'} com pneus jogados`} texto={`Pneu largado junta água da chuva e vira criadouro do mosquito da dengue. Além da limpeza, vale avisar o Núcleo de Controle de Endemias, ${ORGAOS.endemias.contato}.`}>
          <ListaRelatos relatos={pneus} aoVer={ver} max={6} />
        </Secao>
  );

  return (
    <PaginaArea area="limpeza">
      <CabecalhoArea
        area="limpeza"
        erro={erro}
        titulo={<>O lixo <span className="t-passou" data-perdida={perdidas > 0 || undefined}>passou<span aria-hidden="true" className="lixo"><i /><i /><i /></span></span> na sua rua?</>}
        texto="Coleta que não veio, entulho na calçada, terreno virando lixão, mato tomando a praça. Coleta, varrição e capina são serviços da Prefeitura."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. A programação da coleta e os telefones abaixo já valem.' : relatos ? (perdidas ? `${perdidas} ${perdidas === 1 ? 'coleta perdida relatada' : 'coletas perdidas relatadas'} nos últimos 7 dias` : 'Ninguém relatou coleta perdida nos últimos 7 dias.') : 'carregando…'}
      />

      <Secao rotulo="Hoje" titulo="A coleta passou hoje?" texto="Se o caminhão não veio, diga. Vários vizinhos no mesmo dia mostram que não foi uma casa esquecida, foi a rua.">
        {/* a programação é da Prefeitura: "que dia passa?" não depende de os relatos carregarem */}
        <ColetaHoje relatos={relatos} erro={!!erro} aoVer={ver} />
      </Secao>

      {poucos ? (rs.length ? (
        <>
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs} aoVer={ver} /></Secao>
          <Secao id="mapa-area" rotulo="Mapa" titulo="Lixo, entulho e mato"><MapaServico relatos={relatos} erro={erro} area="limpeza" foco={foco} /></Secao>
          {secaoPneus}
        </>
      ) : null) : <>
      <Secao rotulo="Perto de você" titulo="Lixo perto de você" texto="Entulho, lixo jogado, terreno sujo, mato alto: o que está em aberto a até 1 km de onde você está. Para quem organiza mutirão ou quer cobrar a limpeza de um ponto.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Coleta não passou')} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Seu bairro" titulo="O que está aberto no seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou lixo, entulho ou mato em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Semana da coleta" titulo="Em que dia o caminhão falha" texto="Cada linha é um bairro; cada coluna, um dia da semana. Número alto no mesmo dia da semana é rota com problema, não azar.">
        {relatos ? <SemanaColeta relatos={rs} /> : <Carregando erro={erro} className="h-48" />}
      </Secao>

      <Secao rotulo="Padrões" titulo="Onde a coleta falhou no mesmo dia da semana" texto="Bairros em que a coleta não passou no mesmo dia da semana em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="limpeza" relatos={rs} vazio="Nada se repetiu ainda." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Acumulado" titulo="Lixo parado há mais tempo" texto="Problemas em aberto, do que está acumulando há mais tempo para o mais recente: o tempo que quem relatou informou, mais os dias desde o relato.">
        {relatos ? <Acumulado relatos={rs} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao id="mapa-area" rotulo="Mapa" titulo="Lixo, entulho e mato">
        <MapaServico relatos={relatos} erro={erro} area="limpeza" foco={foco} />
      </Secao>

      {secaoPneus}

      <Secao rotulo="Descarte irregular" titulo="Onde o lixo volta a aparecer" texto="Lugar relatado em dias diferentes. Descarte irregular é infração ambiental.">
        {relatos ? <PontosQueVoltam relatos={descarte} aoVer={ver} vazio="Ninguém relatou o mesmo ponto de descarte em dias diferentes." /> : <Carregando erro={erro} className="h-32" />}
        {relatos && <div className="mt-6"><MuralFotos relatos={descarte} vazio="Sem fotos aprovadas de descarte irregular ainda." /></div>}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto tempo o lixo fica" texto="Do relato até alguém dizer que limparam, entre os casos já resolvidos. Coleta perdida que passou no dia seguinte não entra: só o que foi marcado como resolvido.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.limpeza.categorias[r.category as keyof typeof AREAS.limpeza.categorias]?.label} ordem={Object.values(AREAS.limpeza.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem reclamar, em ordem">
        <EscadaReclamacao area="limpeza" passos={[
          { orgao: 'servicos', quando: 'Coleta, varrição e capina: Secretaria de Serviços Públicos.' },
          { orgao: 'meioAmbiente', quando: 'Descarte irregular e terreno sujo: fiscalização ambiental.' },
          { orgao: 'ouvidoria', quando: 'Sem resposta: Ouvidoria da Prefeitura, que tem 30 dias.' },
        ]} />
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">Mato alto e lixo acumulado também vão pelo aplicativo Crato Conectado, no canal Resolve aí, com foto ou vídeo: <a href="https://conectado.crato.ce.gov.br/app" target="_blank" rel="noopener noreferrer" className="font-semibold">conectado.crato.ce.gov.br/app</a>.</p>
        <div className="mt-8 card p-6">
          <h3 className="text-lg font-semibold">O que fazer com o sofá, a geladeira e o pneu</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">Móvel velho, eletrodoméstico fora de uso, pneu e outros volumes grandes: o caminhão Cata Treco, da Prefeitura, recolhe. Ponha na frente de casa só no dia marcado para a sua localidade; a rota sai nas notícias da Prefeitura, ou pergunte em <a href={ORGAOS.servicos.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.servicos.contato}</a>. Pneu, pilha, bateria, lâmpada fluorescente e eletrônico também podem voltar a quem vende, que deve receber.</p>
          <a href="https://crato.ce.gov.br/informa.php?id=5349" target="_blank" rel="noopener noreferrer" className="mt-3 mr-4 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Cata Treco, notícia de fevereiro de 2026</a>
          <a href="https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2010/lei/l12305.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Lei 12.305/2010, art. 33</a>
        </div>
      </Secao>
    </PaginaArea>
  );
}
