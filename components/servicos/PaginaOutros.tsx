'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { REPARTICAO_SENSIVEL, AREAS, ORGAOS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { Carregando, Barras, CabecalhoArea, Categorias, EscadaReclamacao, EuTambem, LinkCobrar, ListaRelatos, NoSeuBairro, PaginaArea, PerguntasRapidas, Secao, TempoDeResposta, VotoSituacao, contar } from './pecas';
import { acimaDoAcaso, semAcento } from '@/lib/padroes';
import { aberto, diaUtil, diasDesde, ehDiaUtil, haQuanto, hojeIso, nomeLugar, somaDias, useRelatos, type Relato } from './useRelatos';

// Quanto a Ouvidoria tem para responder: 30 dias, prorrogáveis uma vez por igual período, com justificativa (Lei 13.460/2017, art. 16).
// A data fica neste aparelho: o prazo só importa dali a um mês, quando a pessoa volta sem lembrar o dia.
const CHAVE_OUVIDORIA = 'ac-pedido-ouvidoria';
const br = (iso: string) => iso.split('-').reverse().join('/');
function PrazoOuvidoria() {
  const [dia, setDia] = useState('');
  const [hoje, setHoje] = useState('');
  /* eslint-disable react-hooks/set-state-in-effect -- data do aparelho, lida depois da montagem (o servidor está em UTC) */
  useEffect(() => {
    setHoje(hojeIso());
    try { setDia(localStorage.getItem(CHAVE_OUVIDORIA) ?? ''); } catch { /* sem armazenamento */ }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  // só desde a lei, e o "0002-11-02" do meio da digitação não apaga a data guardada
  const vale = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= '2017-06-27' && (!hoje || d <= hoje);
  const escolher = (v: string) => {
    setDia(v);
    try { if (!v) localStorage.removeItem(CHAVE_OUVIDORIA); else if (vale(v)) localStorage.setItem(CHAVE_OUVIDORIA, v); } catch { /* só nesta visita */ }
  };
  const ok = vale(dia);
  const prazo = ok ? diaUtil(somaDias(dia, 30)) : '';
  const prorrogado = ok ? diaUtil(somaDias(dia, 60)) : '';
  return (
    <div className="card mt-6 p-5 md:p-6">
      <label htmlFor="dia-ouvidoria" className="text-sm font-semibold">Reclamou na Ouvidoria? Quando?</label>
      <input id="dia-ouvidoria" type="date" max={hoje || undefined} value={dia} onChange={(e) => escolher(e.target.value)} className="field !w-auto" />
      <p role="status" className="mt-3 text-sm leading-relaxed">
        {dia && !ok && 'Confira a data: precisa ser de hoje para trás.'}
        {ok && (hoje <= prazo
          ? <>Resposta até <span className="font-semibold">{br(prazo)}</span>. Com justificativa, a Ouvidoria pode prorrogar uma vez, até <span className="font-semibold">{br(prorrogado)}</span>.</>
          : hoje <= prorrogado
            ? <>Os 30 dias acabaram em {br(prazo)}. Só vale esperar até <span className="font-semibold">{br(prorrogado)}</span> se a Ouvidoria avisou, com justificativa. Sem aviso, cobre com o número do protocolo.</>
            : <>O prazo acabou em {br(prorrogado)}, mesmo com prorrogação. Leve o protocolo à Defensoria ou ao Ministério Público.</>)}
      </p>
    </div>
  );
}

// A repartição abriu hoje? Antes de sair de casa (e perder o dia de trabalho): se alguém disse que ela
// estava fechada hoje, e em quais dias da semana ela mais aparece fechada nas últimas 8 semanas.
// Escolhe-se pelo nome escrito nos relatos (grafias agrupadas sem acento).
const FECHADA = 'Repartição fechada no horário';
const SEMANA_LONGA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const NO_PERIODO: Record<string, string> = { madrugada: 'de madrugada', manha: 'de manhã', tarde: 'à tarde', noite: 'à noite' };
function AbriuHoje({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const id = useId();
  // lembrada neste aparelho: quem depende do CRAS volta a olhar o mesmo CRAS
  const [guardada, setEscolhidaEstado] = useState(() => { try { return typeof window === 'undefined' ? '' : localStorage.getItem('ac-reparticao') ?? ''; } catch { return ''; } });
  // celular dividido: abrir já em "CREAS" ou "CAPS AD" conta da família o que ela talvez não queira contar
  const setEscolhida = (v: string) => { setEscolhidaEstado(v); try { localStorage.setItem('ac-reparticao', REPARTICAO_SENSIVEL.test(v) ? '' : v); } catch { /* sem armazenamento */ } };
  const grafia = new Map<string, string>();
  for (const r of relatos) { const n = nomeLugar(r.detalhes.reparticao); if (n && !grafia.has(semAcento(n))) grafia.set(semAcento(n), n); }
  const nomes = [...grafia.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // a guardada que saiu da lista: o seletor dizia "Escolha", e o aviso, o nome dela
  // sem acento: um relato novo com outra grafia zerava a repartição guardada
  const escolhida = nomes.find((n) => semAcento(n) === semAcento(guardada)) ?? '';
  if (!nomes.length) return null;
  const fechadas = relatos.filter((r) => r.subtype === FECHADA && semAcento(nomeLugar(r.detalhes.reparticao) ?? '') === semAcento(escolhida));
  const deHoje = fechadas.filter((r) => r.occurred_on === hojeIso());
  // fechada de manhã, aberta à tarde: quem passou depois diz "já abriu" e o aviso deixa de assustar
  const alvo = deHoje.find((r) => aberto(r));
  // feriado e fim de semana não são falha: "às segundas, 3 de 8" saía de duas segundas de feriado
  const dias = [...new Set(fechadas.filter((r) => diasDesde(r.occurred_on) < 56 && ehDiaUtil(r.occurred_on)).map((r) => r.occurred_on))];
  const porDia = Array.from({ length: 7 }, (_, d) => dias.filter((x) => new Date(x + 'T12:00:00Z').getUTCDay() === d).length);
  const max = Math.max(...porDia);
  // a partir de 3 dias: "mais às segundas" com 2 dias já é o horário de alguém
  // o mesmo teste dos padrões: "mais às segundas e às terças" com 3, 3, 2, 2 e 2 é acaso
  const piores = max >= 3 && acimaDoAcaso(max, dias.length, 1 / 7) ? porDia.flatMap((n, d) => (n === max ? [`${d === 0 || d === 6 ? 'aos' : 'às'} ${SEMANA_LONGA[d]}`] : [])) : [];
  // "Ninguém relatou fechada" no domingo soa como "está aberta"
  const semExpediente = !ehDiaUtil(hojeIso());
  // só dia útil, como a conta das 8 semanas: "a última vez foi há 3 dias. Nenhum relato nas últimas 8 semanas" vinha de um feriado
  const ultima = fechadas.filter((r) => ehDiaUtil(r.occurred_on)).map((r) => r.occurred_on).sort().at(-1);
  return (
    <div className="card p-5 md:p-6">
      <label htmlFor={id} className="text-sm font-semibold">Repartição</label>
      <select id={id} value={escolhida} onChange={(e) => setEscolhida(e.target.value)} className="field max-w-full">
        <option value="">Escolha</option>
        {nomes.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <p role="status" className="mt-4 text-sm">
        {escolhida && (deHoje.length
          ? alvo ? <><span className="font-semibold">Hoje alguém encontrou {escolhida} fechada{alvo.period ? ` ${NO_PERIODO[alvo.period]}` : ' no horário'}.</span> Ligue antes de ir, se puder.</>
            : <>Hoje encontraram {escolhida} fechada, mas depois disseram que <span className="font-semibold">já abriu</span>.</>
          : <>Ninguém relatou {escolhida} fechada hoje, o que não quer dizer que abriu{semExpediente ? ': hoje é fim de semana ou feriado, e a maioria das repartições não abre' : ''}.{ultima ? ` A última vez foi ${haQuanto(ultima)}.` : ''}</>)}
        {escolhida && ` ${dias.length ? `Nas últimas 8 semanas, foi encontrada fechada em ${dias.length} ${dias.length === 1 ? 'dia' : 'dias'}${piores.length ? `, mais ${new Intl.ListFormat('pt-BR', { type: 'conjunction' }).format(piores)}` : ''}.` : deHoje.length ? '' : 'Nenhum relato de fechada no horário nas últimas 8 semanas.'}`}
      </p>
      {escolhida && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {alvo
            ? <><EuTambem key={alvo.id} r={alvo} rotulo="Também encontrei fechada" /><button type="button" onClick={() => aoVer(alvo)} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {escolhida}</span></button></>
            : <Link href={`/relatar?${new URLSearchParams({ area: 'outros', tipo: FECHADA, reparticao: escolhida })}`} className="btn-area">Encontrei fechada</Link>}
        </div>
      )}
      {escolhida && alvo && <VotoSituacao key={alvo.id} id={alvo.id} continua="Continua fechada" resolveu="Já abriu" className="mt-4 max-w-sm" />}
    </div>
  );
}

// Um cartão por prédio (grafias juntas), com o voto no relato mais recente dele.
function SemAcessibilidade({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const predios = new Map<string, Relato[]>();
  for (const r of relatos) {
    if (r.subtype !== 'Falta de acessibilidade em prédio público' || !aberto(r)) continue;
    // sem o nome, cada relato é um cartão: dois prédios do Centro viravam um, e "já adaptaram" fechava só um deles
    const k = semAcento(nomeLugar(r.detalhes.reparticao) ?? r.id);
    predios.set(k, [...(predios.get(k) ?? []), r]);
  }
  if (!predios.size) return null;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {[...predios.values()].map((rs) => {
        const r = rs.reduce((a, b) => (b.occurred_on > a.occurred_on ? b : a));
        const nome = nomeLugar(r.detalhes.reparticao) ?? r.neighborhood;
        return (
          <li key={r.id} className="card flex min-w-0 flex-col gap-1 p-5">
            <span className="break-words text-sm font-semibold">{nome}</span>
            <span className="text-xs text-ink-muted">{r.neighborhood} · {rs.length > 1 ? `${rs.length} relatos, o último ${haQuanto(r.occurred_on)}` : '1 relato'}</span>
            <VotoSituacao id={r.id} continua="Continua assim" resolveu="Já adaptaram" sobre={nome} className="mt-auto pt-3" />
            <button type="button" onClick={() => aoVer(r)} className="inline-block self-start py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {nome}</span></button>
          </li>
        );
      })}
    </ul>
  );
}

export default function PaginaOutros() {
  const { relatos, erro } = useRelatos('outros', 365);
  const [foco, ver] = useVer();
  // até 4 relatos, uma lista e o mapa: "0 relatos no último ano" soaria como se tudo funcionasse
  const poucos = (!!relatos && relatos.length < 5) || (erro && !relatos);
  const ano = useMemo(() => (relatos ?? []).filter((r) => diasDesde(r.occurred_on) < 365), [relatos]);
  const padroes = useMemo(() => padroesDaArea('outros', relatos ?? []), [relatos]);
  const temNome = (relatos ?? []).some((r) => nomeLugar(r.detalhes.reparticao));
  const temAcesso = (relatos ?? []).some((r) => r.subtype === 'Falta de acessibilidade em prédio público' && aberto(r));
  // "Secretaria de Saúde" e "Secretaria de Saude" são uma barra só, com o primeiro nome escrito
  const reparticoes = useMemo(() => {
    const nomes = new Map<string, string>();
    // grafias de todos os relatos (também dos abertos de mais de um ano, que precisam do documento)
    for (const r of relatos ?? []) { const n = nomeLugar(r.detalhes.reparticao); if (n && !nomes.has(semAcento(n))) nomes.set(semAcento(n), n); }
    const nome = (r: (typeof ano)[number]) => { const n = nomeLugar(r.detalhes.reparticao); return n && nomes.get(semAcento(n)); };
    // as que têm algo em aberto ganham o documento para levar ao balcão ou à Ouvidoria
    // ordem alfabética: "as mais citadas" seria ranking de repartição
    return { barras: contar(ano, nome, 999).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')), abertas: [...new Set((relatos ?? []).filter((r) => aberto(r)).map(nome).filter((n): n is string => !!n))] };
  }, [ano, relatos]);
  return (
    <PaginaArea area="outros">
      <CabecalhoArea
        area="outros"
        erro={erro}
        atalho={<>
          {/* o telefone só atende em dia útil; pelo portal, a qualquer hora e sem se identificar */}
          <a href={ORGAOS.ouvidoria.extra!.href} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Reclamar na Ouvidoria</a>
          <Link href={`/relatar?${new URLSearchParams({ area: 'outros', tipo: FECHADA })}`} className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Encontrei fechada</Link>
        </>}
        titulo={<>Serviço público que <span className="t-carimbo" data-carimba={(relatos ?? []).some((r) => aberto(r)) || undefined}>não funcionou</span>.</>}
        texto="Repartição fechada no horário, atendimento que demorou o dia todo, prédio público sem rampa. O que não cabe nas outras áreas entra aqui."
        aoVivo={relatos && !relatos.length ? 'Ainda sem relatos aqui. Os canais lá embaixo já valem.' : relatos ? (ano.length ? `${ano.length} ${ano.length === 1 ? 'relato' : 'relatos'} no último ano` : (() => { const n = relatos.filter((r) => aberto(r)).length; return n === 0 ? 'Nenhum relato novo no último ano.' : `Nenhum relato novo no último ano; ${n} de antes ${n === 1 ? 'segue' : 'seguem'} em aberto`; })()) : 'carregando…'}
      />
      <PerguntasRapidas itens={[
        { pergunta: 'Fui mal atendido. O que posso fazer?', resposta: 'O atendimento tem de ser com respeito e cortesia. Reclame na Ouvidoria: pode ser falando, ninguém pode exigir o motivo, e o seu nome é protegido.', fonte: 'Lei 13.460/2017, arts. 5º, I, e 10, §§ 2º, 4º e 7º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm' },
        { pergunta: 'Exigiram firma reconhecida ou cópia autenticada?', resposta: 'Em regra, não podem. O próprio servidor confere a assinatura e compara a cópia com o original, sem cobrar. Certidão de nascimento pode ser trocada por identidade, e título de eleitor só é exigido para votar ou ser candidato. Vale para a Prefeitura também.', fonte: 'Lei 13.726/2018, arts. 1º e 3º, I, II, IV e V.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13726.htm' },
        { pergunta: 'Podem recusar minha reclamação?', resposta: 'Não, e têm de dar comprovante.', fonte: 'Lei 13.460/2017, arts. 11 e 12.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm' },
        { pergunta: 'A repartição tem de informar o horário?', resposta: 'Tem: no próprio lugar e na internet.', fonte: 'Lei 13.460/2017, art. 6º, VI.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/lei/l13460.htm' },
        { pergunta: 'Quem tem prioridade na fila?', resposta: 'Pessoa com deficiência ou autismo, 60 anos ou mais, grávida, quem amamenta, quem leva criança de colo, pessoa obesa e quem anda com dificuldade. Mais de 80 anos vêm antes dos demais idosos. Sem fila própria, é logo depois do atendimento em andamento. Doador de sangue vem depois de todos esses, com comprovante de até 120 dias.', fonte: 'Lei 10.048/2000, arts. 1º e 2º; Estatuto da Pessoa Idosa, art. 3º, § 2º.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l10048.htm' },
        { pergunta: 'Onde faço o CadÚnico?', resposta: <>Rua Nossa Senhora de Fátima, s/n, Centro, de segunda a sexta, das 8h às 17h, ou <a href="tel:+558835218117" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">(88) 3521-8117</a>. Vai o responsável pela família, com CPF ou título de eleitor. O cadastro é de graça e abre a porta do Bolsa Família, do BPC e da tarifa social.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=133' },
        { pergunta: 'Identidade e certidão pagam?', resposta: <>A primeira identidade é de graça, e a nova, para quem tem a antiga, conta como primeira. O registro de nascimento e de óbito, e a primeira certidão de cada um, também. Para agendar no Crato: <a href="https://servicos.crato.ce.gov.br/agendamento-cidadao" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">agendamento do cidadão</a>.</>, fonte: 'Lei 7.116/1983, art. 2º, § 3º; Decreto 10.977/2022, art. 26, § 4º; Lei 9.534/1997, art. 1º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/decreto/d10977.htm' },
        { pergunta: 'Prédio público sem rampa pode?', resposta: 'Não. Prédio público já existente deve garantir acessibilidade.', fonte: 'Lei 13.146/2015, art. 57.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm' },
      ]} />
      {poucos ? (relatos?.length ? (
        <>
          {temNome && <Secao rotulo="Hoje" titulo="A repartição abriu hoje?"><AbriuHoje relatos={relatos} aoVer={ver} /></Secao>}
          <Secao id="mapa-area" rotulo="Mapa" titulo="Onde"><MapaServico relatos={relatos} erro={erro} area="outros" foco={foco} /></Secao>
          <Secao rotulo="Relatos" titulo="O que já relataram"><ListaRelatos relatos={relatos} aoVer={ver} /></Secao>
          {temAcesso && <Secao rotulo="Acessibilidade" titulo="Prédios sem rampa ou sem acesso"><SemAcessibilidade relatos={relatos} aoVer={ver} /></Secao>}
        </>
      ) : null) : <>
      {(!relatos || temNome) && <Secao rotulo="Hoje" titulo="A repartição abriu hoje?" texto="Antes de sair de casa: veja se alguém encontrou a repartição fechada hoje, e em que dias da semana isso mais acontece.">
        {relatos ? <AbriuHoje relatos={relatos} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}
      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} erro={erro} area="outros" foco={foco} />
      </Secao>
      <Secao rotulo="Seu bairro" titulo="No seu bairro">
        {relatos ? <NoSeuBairro relatos={relatos} aoVer={ver} vazio="Ninguém relatou problema de atendimento em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>
      <Secao rotulo="Por tipo" titulo="O que mais aparece" texto="No último ano.">
        {relatos ? <Categorias area="outros" relatos={ano} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>
      {(!relatos || reparticoes.barras.length > 0) && <Secao rotulo="Repartições" titulo="Repartições citadas" texto="No último ano, em ordem alfabética, pelo nome que quem relatou escreveu. Conta relatos, não mede o atendimento. Relato sem o nome da repartição fica de fora.">
        {relatos ? <div className="card p-6"><Barras linhas={reparticoes.barras} vazio="Nenhuma repartição citada pelo nome ainda." /></div> : <Carregando erro={erro} className="h-32" />}
        {reparticoes.abertas.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-semibold">Documento para cobrar, repartição por repartição</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{reparticoes.abertas.map((n) => <li key={n}><LinkCobrar area="outros" lugar={n} rotulo={n} /></li>)}</ul>
          </div>
        )}
      </Secao>}
      {(!relatos || temAcesso) && <Secao rotulo="Acessibilidade" titulo="Prédios sem rampa ou sem acesso" texto="Quem depende de rampa precisa saber antes de sair de casa. Este defeito não passa com o tempo: fica na lista até alguém dizer que adaptaram.">
        {relatos ? <SemAcessibilidade relatos={relatos} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}
      {(!relatos || padroes.length > 0) && <Secao rotulo="Padrões" titulo="Repartição fechada no mesmo dia da semana" texto="A mesma repartição fechada no horário, no mesmo dia da semana, em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="outros" relatos={relatos} vazio="" /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}
      <Secao rotulo="Recentes" titulo="Últimos relatos">
        {relatos ? <ListaRelatos relatos={relatos} aoVer={ver} vazio="Nenhum relato por enquanto." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>
      {(!relatos || (relatos ?? []).some((r) => r.resolvido_em)) && <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até alguém dizer que resolveu, entre os casos já resolvidos.">
        {relatos ? <TempoDeResposta relatos={relatos} grupo={(r) => AREAS.outros.categorias[r.category as keyof typeof AREAS.outros.categorias]?.label} ordem={Object.values(AREAS.outros.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>}

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Os canais que valem para tudo" texto="Com medo de represália? A Ouvidoria da Prefeitura aceita manifestação anônima, com protocolo e senha para acompanhar.">
        <EscadaReclamacao area="outros" passos={[
          { orgao: 'ouvidoria', quando: 'Serviço da Prefeitura: a Ouvidoria não pode recusar e tem 30 dias. Pode pedir mais 30, uma vez só.' },
          { orgao: 'ceara155', quando: 'Órgão do Governo do Estado: Ceará Transparente.' },
          { orgao: 'falabr', quando: 'INSS, Receita, Correios e outros órgãos federais: Fala.BR.' },
          { orgao: 'defensoria', quando: 'Direito negado (saúde, educação, assistência): orientação de graça.' },
          { orgao: 'mpce', quando: 'Problema coletivo que ninguém resolve: Ministério Público.' },
        ]} />
        <PrazoOuvidoria />
      </Secao>
    </PaginaArea>
  );
}
