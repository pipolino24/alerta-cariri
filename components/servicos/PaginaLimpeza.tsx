'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { AREAS, ORGAOS } from '@/lib/areas';
import { horaNoCrato } from '@/lib/cities';
import { ehFeriado } from '@/lib/feriados';
import { LINK_COLETA, LINK_SELETIVA, rotasDe, rotasDoDia, rotasEmTexto, falhaDeColeta, proximaColeta, seletivaDe, LUGARES_DA_COLETA } from '@/lib/coleta';
import { acharBairro, bairroOuDistrito } from '@/lib/bairros';
import MapaServico, { useVer } from './MapaDinamico';
import { Carregando, CabecalhoArea, CartaoRelato, Compartilhar, EscadaReclamacao, EuTambem, ListaRelatos, PertoDeVoce, MuralFotos, NoSeuBairro, OpcoesBairro, PaginaArea, PerguntasRapidas, PontosQueVoltam, Secao, TempoDeResposta, VotoSituacao, pontosQueVoltam } from './pecas';
import { aberto, diasAcumulados, diasDesde, hojeIso, useChegadaDoBairro, useMeuBairro, useRelatos, type Relato } from './useRelatos';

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
      // num sítio, o dia da semana é a rotina de uma família (a mesma regra dos padrões); o seu lugar, você escolheu ver
      if (!bairroOuDistrito(r.neighborhood) && r.neighborhood !== meu) continue;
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
  return (
    <div className="card relative overflow-x-auto p-4 sm:p-5">
      {seletor}
      <table className="w-full border-separate border-spacing-[2px] sm:border-spacing-[3px]">
        <caption className="sr-only">Dias em que a coleta não passou, por bairro e dia da semana, nas últimas 8 semanas</caption>
        <thead><tr><td />{SEMANA.map((d) => <th key={d} scope="col" className="pb-1 text-[0.6875rem] font-medium text-ink-muted">{d}</th>)}</tr></thead>
        <tbody>
          {linhas.map(([b, l]) => (
            <tr key={b} aria-current={b === meu || undefined}>
              <th scope="row" className={`pr-2 text-left text-xs ${b === meu ? 'font-bold text-(--area-tinta)' : 'font-medium'}`}><span className="block max-w-20 [overflow-wrap:anywhere] sm:max-w-36">{b}</span>{b === meu && <span className="sr-only"> (seu bairro)</span>}</th>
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
const quandoDia = (x: { dias: number; diaDaSemana: number }) => (x.dias === 1 ? 'amanhã' : `${NO_DIA[x.diaDaSemana]}${x.dias >= 7 ? ' da semana que vem' : ''}`);
const maiuscula = (t: string) => t[0].toUpperCase() + t.slice(1);
function ColetaHoje({ relatos, erro, aoVer }: { relatos: Relato[] | null; erro: boolean; aoVer: (r: Relato) => void }) {
  const [meu, escolher] = useMeuBairro();
  const caixa = useChegadaDoBairro();
  const hoje = hojeIso();
  // a programação da Prefeitura: fora do dia, ou antes de o horário acabar, "não passou" ainda não é falha
  const rotas = rotasDe(meu);
  const rotasHoje = rotasDoDia(meu, hoje);
  // feriado: a programação não diz se passa. "A coleta não passou aqui" como botão principal diria que é falha
  const feriado = ehFeriado(hoje);
  // fora da programação não se sabe a rota, mas domingo e feriado também não são falha (ver falhaDeColeta)
  const domingoSemRota = !rotas.length && new Date(`${hoje}T12:00:00Z`).getUTCDay() === 0;
  const foraDoDia = feriado || domingoSemRota || (rotas.length > 0 && !rotasHoje.length);
  // duas rotas no dia (Centro): cada rua tem a sua, e "até as 22h" valia para quem é da manhã. Conta o fim da primeira, como em falhaDeColeta
  const ateHoje = rotasHoje.length ? Math.min(...rotasHoje.map((r) => r.ate)) : 0;
  const janelas = rotasHoje.length > 1 ? new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format([...rotasHoje].sort((a, b) => a.de - b.de).map((r) => `das ${r.de}h às ${r.ate}h`)) : '';
  const aindaVai = rotasHoje.length > 0 && !feriado && Number(horaNoCrato().slice(0, 2)) < ateHoje;
  const perdidas = (relatos ?? []).filter((r) => r.subtype === 'Coleta não passou' && r.neighborhood === meu);
  const relatadosHoje = perdidas.filter((r) => r.occurred_on === hoje);
  // o caminhão pode passar à tarde: com a votação fechando o relato, hoje deixa de dizer "não passou"
  const deHoje = relatadosHoje.filter(aberto).sort((a, b) => b.confirmacoes - a.confirmacoes);
  const passouDepois = relatadosHoje.length > 0 && !deHoje.length && !foraDoDia;
  // relato da manhã numa rota que vai até as 15h, lido às 16h: "não passou" é mais do que alguém disse, e o topo da página não conta como falha
  const falhou = deHoje.some(falhaDeColeta);
  // a falha da última coleta: de manhã, a caixa dizia "ninguém disse hoje", e quem também ficou sem coleta não tinha como somar
  const anterior = deHoje.length ? undefined : perdidas.filter((r) => r.occurred_on < hoje && diasDesde(r.occurred_on) <= 3 && aberto(r) && falhaDeColeta(r)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))[0];
  const seletiva = seletivaDe(meu);
  const horaAgora = Number(horaNoCrato().slice(0, 2));
  // duas rotas no dia: às 13h, as ruas da noite ainda não perderam nada
  const soPrimeiraRota = falhou && rotasHoje.length > 1 && horaAgora < Math.max(...rotasHoje.map((r) => r.ate));
  const foraDoExpediente = feriado || [0, 6].includes(new Date(`${hoje}T12:00:00Z`).getUTCDay()) || horaAgora < 8 || horaAgora >= 17;
  const pessoas = deHoje.reduce((s, r) => s + 1 + r.confirmacoes, 0);
  const proxima = proximaColeta(meu, hoje);
  // histórico: dias distintos com falha nas últimas 8 semanas e o dia da semana que mais aparece
  // dia sem rota não conta como falha: "falhou mais às terças" ao lado de "segunda, quarta e sexta"
  const dias = [...new Set(perdidas.filter((r) => diasDesde(r.occurred_on) < 56 && falhaDeColeta(r)).map((r) => r.occurred_on))];
  const porDia = Array.from({ length: 7 }, (_, d) => dias.filter((x) => new Date(x + 'T12:00:00Z').getUTCDay() === d).length);
  const max = Math.max(...porDia);
  // "às segundas", "aos sábados"; empate vira lista: "às segundas, às quartas e aos sábados"
  // 2 dias não são tendência: os padrões da página pedem 3
  // todos os dias com falha empatados (rota de segunda, quarta e sexta, 3 em cada) não é "mais" em dia nenhum
  const comFalha = porDia.filter((n) => n > 0).length;
  const piores = max >= 3 && porDia.filter((n) => n === max).length < comFalha ? porDia.flatMap((n, d) => (n === max ? [`${d === 0 || d === 6 ? 'aos' : 'às'} ${SEMANA_LONGA[d]}`] : [])) : [];
  return (
    <div ref={caixa} className="card p-5 md:p-6">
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
        {meu && <span key={`${meu}${passouDepois}`} className={passouDepois ? 'coleta-resposta' : 'block'}>{erro ? 'Não deu para carregar os relatos agora.' : !relatos ? 'Carregando…' : deHoje.length && foraDoDia ? `Hoje ${feriado ? 'é feriado' : domingoSemRota ? 'é domingo' : 'não é dia de coleta aqui'}, mas ${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`} que não passou` : deHoje.length && aindaVai ? `${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`} que ainda não passou. O horário de hoje vai até as ${ateHoje}h` : deHoje.length && !falhou ? `Antes de o horário acabar, ${pessoas === 1 ? '1 pessoa disse' : `${pessoas} pessoas disseram`} que não tinha passado` : deHoje.length ? `Hoje a coleta não passou${soPrimeiraRota ? ' nas ruas do primeiro horário' : ''}, ${pessoas === 1 ? 'diz 1 pessoa' : `dizem ${pessoas} pessoas`}` : passouDepois ? 'Hoje a coleta atrasou, mas já passou, diz quem relatou' : 'Ninguém disse hoje que o caminhão não passou'}</span>}
      </p>
      {meu && (
        <div key={meu}>
          <p className="mt-1 text-sm">
            {rotas.length
              ? <>Programação da Prefeitura: <span className="font-semibold">{rotasEmTexto(rotas)}</span>.{foraDoDia ? (deHoje.length ? '' : feriado ? ' Hoje é feriado, e a programação não diz se a coleta passa.' : ' Hoje não é dia de coleta aqui.') : janelas ? ` Hoje, ${janelas}, conforme a rua.` : aindaVai && !deHoje.length ? ` O horário de hoje vai até as ${ateHoje}h.` : ''}{proxima && !aindaVai ? `${proxima.feriado ? ` ${maiuscula(quandoDia(proxima.feriado))} é feriado, e a programação não diz se a coleta passa. A seguinte é` : ' A próxima é'} ${quandoDia(proxima)}, das ${proxima.rota.de}h às ${proxima.rota.ate}h.` : ''} Mora em avenida? A rota é outra: veja a programação.</>
              : <>Este bairro não aparece na programação publicada. Pergunte em <a href={ORGAOS.servicos.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.servicos.contato}</a>.</>}
          </p>
          {seletiva && <p className="mt-1 text-sm text-ink-muted">Coleta seletiva, em algumas ruas daqui: {seletiva}. <a href={LINK_SELETIVA} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4">Ver as ruas</a></p>}
          {relatos && dias.length > 0 && <p className="mt-1 text-sm text-ink-muted">
            Nas últimas 8 semanas, disseram que o caminhão não passou aqui em {dias.length} {dias.length === 1 ? 'dia' : 'dias'}{piores.length ? `, mais ${new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(piores)}` : ''}.
          </p>}
          {anterior && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><p className="text-sm">Disseram que o caminhão não passou aqui {NO_DIA[new Date(`${anterior.occurred_on}T12:00:00Z`).getUTCDay()]}.</p><EuTambem r={anterior} rotulo="Aqui também não passou" /></div>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            {!relatos ? null : deHoje.length && (foraDoDia || aindaVai)
              // dia sem rota, ou antes de o horário acabar: "aqui também não passou" e o aviso aos vizinhos diriam que houve falha
              ? <button type="button" onClick={() => aoVer(deHoje[0])} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>
              : deHoje.length
              ? <><EuTambem r={deHoje[0]} rotulo="Aqui também não passou" /><button type="button" onClick={() => aoVer(deHoje[0])} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa</button>
                {/* o vizinho que ainda não pôs o lixo para fora fica sabendo antes */}
                {falhou && !soPrimeiraRota && <Compartilhar caminho={`/limpeza${acharBairro(meu) ? `?${new URLSearchParams({ bairro: meu })}` : ''}`} texto={`${meu}: a coleta de lixo não passou hoje (${pessoas === 1 ? '1 pessoa relatou' : `${pessoas} pessoas relataram`}). Se a sua também não passou, diga no Alerta Cariri:`} />}</>
              : !passouDepois && <Link href={`/relatar?${new URLSearchParams({ area: 'limpeza', bairro: meu, tipo: 'Coleta não passou' })}`} className={foraDoDia || aindaVai ? 'inline-block py-1 text-sm font-semibold underline decoration-white/25 underline-offset-4' : 'btn-area'}>{foraDoDia || aindaVai ? 'Relatar mesmo assim' : 'A coleta não passou aqui'}</Link>}
            {/* relatar aqui não chama o caminhão: quem resolve é a Secretaria */}
            <a href={ORGAOS.servicos.href} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ligar para a Secretaria, {ORGAOS.servicos.contato}</a>
            {/* a rota vai até as 22h e também passa no sábado: a Secretaria atende de segunda a sexta, das 8h às 17h */}
            {foraDoExpediente && <a href={ORGAOS.ouvidoria.extra!.href} target="_blank" rel="noopener noreferrer" className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Secretaria fechada agora: Ouvidoria pela internet</a>}
            <a href={LINK_COLETA} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold text-ink-muted underline decoration-white/25 underline-offset-4">Programação de 2024, a que a Prefeitura publica</a>
          </div>
          {deHoje[0] && !foraDoDia && <VotoSituacao key={deHoje[0].id} id={deHoje[0].id} continua="Ainda não passou" resolveu="Já passou" className="mt-4 max-w-sm" />}
        </div>
      )}
      {/* na primeira visita, "os telefones abaixo já valem" apontava para uma caixa sem nenhum */}
      {!meu && <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><a href={ORGAOS.servicos.href} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ligar para a Secretaria, {ORGAOS.servicos.contato}</a><a href={LINK_COLETA} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold text-ink-muted underline decoration-white/25 underline-offset-4">Programação de 2024, a que a Prefeitura publica</a></div>}
    </div>
  );
}

const acumulando = (r: Relato) => diasAcumulados(r) ?? 0;
// só o que fica parado: "coleta não passou" e "mato alto" não são lixo parado. O que alguém confirmou vem antes: 5 dos 6 cartões diziam "ninguém confirmou"
const parado = (r: Relato) => r.category === 'limpeza_descarte' && aberto(r) && diasAcumulados(r) !== null;
const confirmado = (r: Relato) => diasDesde(r.occurred_on) <= 30 || r.votos_aberto > 0 || r.confirmacoes > 0;
function Acumulado({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const lista = relatos.filter(parado)
    .sort((a, b) => Number(confirmado(b)) - Number(confirmado(a)) || acumulando(b) - acumulando(a)).slice(0, 6);
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map((r) => (
        <li key={r.id} className="min-w-0">
          <CartaoRelato r={r} aoVer={aoVer} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">{/* entulho não some sozinho, mas meses sem ninguém confirmar não são meses provados */}Há pelo menos {acumulando(r)} {acumulando(r) === 1 ? 'dia' : 'dias'}{diasDesde(r.occurred_on) > 30 && !r.votos_aberto && !r.confirmacoes ? '; ninguém confirmou desde o relato' : ''}</span>} />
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
  // o de hoje que já passou é atraso, como diz a caixa "A coleta passou hoje?"
  const perdidas = new Set(rs.filter((r) => diasDesde(r.occurred_on) < 7 && falhaDeColeta(r) && (r.occurred_on !== hojeIso() || aberto(r))).map((r) => `${r.neighborhood}|${r.occurred_on}`)).size;
  const temSemana = rs.some((r) => diasDesde(r.occurred_on) < 56 && falhaDeColeta(r) && bairroOuDistrito(r.neighborhood));
  // num sítio, "lixo jogado, 5 relatos" aponta a família e o ponto vem a ~1 km: 200 metros não dizem nada
  const descarteNaCidade = useMemo(() => (relatos ?? []).filter((r) => r.category === 'limpeza_descarte' && bairroOuDistrito(r.neighborhood)), [relatos]);
  const temVolta = useMemo(() => pontosQueVoltam(descarteNaCidade).length > 0, [descarteNaCidade]);
  // pneu jogado junta água da chuva: é criadouro do mosquito da dengue, não só lixo
  // um cartão por ponto: "1 ponto" em cima de dois cartões
  const pneus = [...new Map(descarte.filter((r) => r.detalhes.material === 'Pneus' && aberto(r)).map((r) => [`${r.lat},${r.lng}`, r])).values()];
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
        texto="Coleta que não veio, entulho na calçada, terreno virando lixão, mato tomando a praça. Recolher o lixo, varrer a rua e cortar o mato são serviços da Prefeitura."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. A programação da coleta e os telefones abaixo já valem.' : relatos ? (perdidas ? `Na última semana, disseram ${perdidas === 1 ? '1 vez' : `${perdidas} vezes`} que o caminhão não passou` : 'Na última semana, nenhuma coleta perdida confirmada.') : 'carregando…'}
      />
      <Secao rotulo="Hoje" titulo="A coleta passou hoje?" texto="Se o caminhão não veio, diga. Vários vizinhos no mesmo dia mostram que não foi uma casa esquecida, foi a rua.">
        {/* a programação é da Prefeitura: "que dia passa?" não depende de os relatos carregarem */}
        <ColetaHoje relatos={relatos} erro={!!erro} aoVer={ver} />
      </Secao>

      <PerguntasRapidas itens={[
        { pergunta: 'O caminhão não passou. E o meu lixo?', resposta: 'Recolha o saco e guarde até a próxima coleta: deixar lixo na calçada é proibido, e queimar também. Avise a Secretaria e relate aqui.', fonte: 'Lei municipal 2.280/2005, arts. 180 e 191; Lei 12.305/2010, art. 47.', href: 'https://crato.ce.gov.br/leis.php?id=132' },
        { pergunta: 'Vi lixo sendo jogado. Como denuncio?', resposta: <>À Secretaria de Meio Ambiente, em <a href="mailto:protocolo.meioambiente@crato.ce.gov.br" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">protocolo.meioambiente@crato.ce.gov.br</a> ou na Rua Coronel Secundo Chaves, 255, das 8h às 17h. Conforme o tipo, pode ser anônima. Diga o endereço ou um ponto de referência e qual o dano: sem o local, não é atendida. A resposta leva de 5 a 90 dias, conforme o caso.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/48' },
        { pergunta: 'Terreno baldio sujo é problema de quem?', resposta: <>Do dono ou de quem usa: a lei do Crato não permite terreno coberto de mato ou com lixo dentro da cidade. Quem fiscaliza é o Controle Urbano: <a href="mailto:controleurbano@crato.ce.gov.br" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">controleurbano@crato.ce.gov.br</a> ou no CAC, Rua José Carvalho, 348, Centro. A denúncia pode ser anônima, e leva em torno de 15 a 20 dias úteis.</>, fonte: 'Lei municipal 2.280/2005, arts. 185 e 198; Carta de Serviços.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/230' },
        { pergunta: 'Pode deixar entulho na calçada?', resposta: 'Não. É proibido deixar lixo, entulho, galhos ou animal morto na calçada, na rua, na praça ou à beira do riacho. Quem faz obra deve manter limpo o trecho da rua. Entulho de obra e de poda é de quem gerou, que deve levar a lugar autorizado; o Cata Treco é para móveis e eletrodomésticos.', fonte: 'Lei municipal 2.280/2005, arts. 180, 183 e 194; Secretaria de Serviços Públicos, 05/06/2026.', href: 'https://crato.ce.gov.br/informa/5598' },
        { pergunta: 'Animal morto na rua: quem recolhe?', resposta: <>O Centro de Zoonoses recebe carcaça de animal doméstico: <a href="tel:+5588993091769" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">(88) 99309-1769</a>. A Carta de Serviços não diz quem busca o animal na rua: pergunte a eles ou à Secretaria de Serviços Públicos.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/221' },
        { pergunta: 'Pode queimar lixo no quintal?', resposta: 'Se incomodar a vizinhança, não, nem no próprio quintal. A lei federal também proíbe queimar lixo a céu aberto.', fonte: 'Lei municipal 2.280/2005, art. 191; Lei 12.305/2010, art. 47.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2010/lei/l12305.htm' },
        { pergunta: 'O que faço com sofá, geladeira e pneu?', resposta: <>O caminhão Cata Treco, da Prefeitura, recolhe. Ponha na frente de casa só no dia marcado para a sua localidade; o cronograma sai toda semana <a href="https://crato.ce.gov.br/informa.php?descr=cata+treco" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">nas notícias da Prefeitura</a>, ou pergunte em <a href={ORGAOS.servicos.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.servicos.contato}</a>. Pneu, pilha, bateria, lâmpada fluorescente e eletrônico também podem voltar a quem vende, que deve receber.</>, fonte: 'Carta de Serviços, Cata Treco; Lei 12.305/2010, art. 33.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/184' },
        { pergunta: 'Coleta seletiva: o que separar?', resposta: <>Papel, papelão, plástico, metal e embalagem longa vida, limpos e secos. Não misture comida, fralda, absorvente, papel higiênico nem papel engordurado. Pilha e lâmpada: Secretaria de Meio Ambiente, Rua Coronel Secundo, 255. Óleo de cozinha: CAC, Rua José Carvalho, 348 (<a href="https://crato.ce.gov.br/informa.php?id=4261" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">lista de 2024</a>). A associação de recicladores (AARC) passa em algumas ruas: <a href={LINK_SELETIVA} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">veja as rotas</a>.</>, fonte: 'Prefeitura, notícia de 21/10/2026.', href: 'https://crato.ce.gov.br/informa.php?id=5868' },
      ]} />

      {poucos ? (rs.length ? (
        <>
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={rs} aoVer={ver} /></Secao>
          <Secao id="mapa-area" rotulo="Mapa" titulo="Lixo, entulho e mato"><MapaServico relatos={relatos} erro={erro} area="limpeza" foco={foco} /></Secao>
          {secaoPneus}
        </>
      ) : null) : <>
      <Secao id="mapa-area" rotulo="Mapa" titulo="Lixo, entulho e mato">
        <MapaServico relatos={relatos} erro={erro} area="limpeza" foco={foco} />
      </Secao>

      {secaoPneus}

      <Secao rotulo="Perto de você" titulo="Lixo perto de você" texto="Entulho, lixo jogado, terreno sujo, mato alto: o que está em aberto a até 1 km de onde você está. Para quem organiza mutirão ou quer cobrar a limpeza de um ponto.">
        {relatos ? <PertoDeVoce relatos={rs.filter((r) => r.subtype !== 'Coleta não passou')} aoVer={ver} /> : <Carregando erro={erro} className="h-12" />}
      </Secao>

      <Secao rotulo="Seu bairro" titulo="O que está aberto no seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou lixo, entulho ou mato em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      {(!relatos || rs.some(parado)) && <Secao rotulo="Acumulado" titulo="Lixo parado há mais tempo" texto="O que alguém confirmou no último mês vem primeiro. Soma o tempo que a pessoa disse que já vinha com os dias desde o relato.">
        {relatos ? <Acumulado relatos={rs} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || temSemana) && <Secao rotulo="Semana da coleta" titulo="Em que dia o caminhão falha" texto="Cada linha é um bairro; cada coluna, um dia da semana. Número alto no mesmo dia da semana: o caminhão costuma falhar nesse dia.">
        {relatos ? <SemanaColeta relatos={rs} /> : <Carregando erro={erro} className="h-48" />}
      </Secao>}

      {(!relatos || temVolta) && <Secao rotulo="Descarte irregular" titulo="Onde o lixo volta a aparecer" texto="Lixo relatado aqui em dias diferentes. A lei do Crato proíbe jogar lixo na rua.">
        {relatos ? <PontosQueVoltam relatos={descarteNaCidade} aoVer={ver} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {descarte.some((r) => r.fotos.length > 0) && <Secao rotulo="Fotos" titulo="O que os moradores fotografaram" texto="Toda foto passa pela moderação antes de aparecer. Rosto e placa de carro não são publicados.">
        <MuralFotos relatos={descarte} vazio="" />
      </Secao>}

      <Secao rotulo="Prazo" titulo="Quanto tempo o lixo fica" texto="Do relato até alguém dizer que limparam, entre os casos já resolvidos. Coleta perdida que passou no dia seguinte não entra: só o que foi marcado como resolvido.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.limpeza.categorias[r.category as keyof typeof AREAS.limpeza.categorias]?.label} ordem={Object.values(AREAS.limpeza.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="A quem reclamar, em ordem">
        <EscadaReclamacao area="limpeza" passos={[
          { orgao: 'servicos', quando: 'Recolher o lixo, varrer a rua e cortar o mato: Secretaria de Serviços Públicos.' },
          { orgao: 'meioAmbiente', quando: 'Lixo jogado: fiscalização ambiental.' },
          { orgao: 'controleUrbano', quando: 'Terreno baldio sujo, com mato ou sem muro: Controle Urbano.' },
          { orgao: 'ouvidoria', quando: 'Sem resposta: Ouvidoria da Prefeitura, que tem 30 dias.' },
        ]} />
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">Mato alto e lixo acumulado também vão pelo aplicativo Crato Conectado, no canal Resolve aí, com foto ou vídeo: <a href="https://conectado.crato.ce.gov.br/app" target="_blank" rel="noopener noreferrer" className="font-semibold">conectado.crato.ce.gov.br/app</a>. <a href="https://crato.ce.gov.br/informa/4784/prefeitura-lan-a-aplicativo-crato-conectado-inicia" target="_blank" rel="noopener noreferrer" className="text-xs underline decoration-white/25 underline-offset-4 hover:decoration-current">Notícia da Prefeitura, 22/06/2025.</a></p>
      </Secao>
    </PaginaArea>
  );
}
