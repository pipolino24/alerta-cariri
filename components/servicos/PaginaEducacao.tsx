'use client';

import { useMemo, useState } from 'react';
import { AREAS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea } from './Padroes';
import { redeDaEscola, semAcento } from '@/lib/padroes';
import { Carregando, Barras, CabecalhoArea, Categorias, Compartilhar, Estado, LinkCobrar, NoSeuBairro, PaginaArea, QuemResolve, Secao, TempoDeResposta, Vazio, VotoSituacao, contar } from './pecas';
import { aberto, dia, diaDeAula, diasAcumulados, diasDesde, haQuanto, nomeLugar, useRelatos, type Relato } from './useRelatos';

// Dias sem professor em marcas de giz, de cinco em cinco, como no quadro (até 30; depois o número basta).
// Dias sem aula: turma sem professor ou escola fechada sem aviso (dias distintos, não relatos)
const SEM_AULA = new Set(['Turma sem professor', 'Escola fechada sem aviso']);
// turma sem professor: o que quem relatou contou mais os dias desde o relato
const diasSemProfessor = (r: Relato) => diasAcumulados(r) ?? diasDesde(r.occurred_on);
// dias sem aula nos últimos 30, em "há k dias": escola fechada é o dia do relato; turma sem professor vai
// do começo até alguém dizer que o professor chegou (aberta, até hoje). A mesma conta de "Turmas sem
// professor": antes o cartão da escola contava datas de relato e dizia 1 dia onde a turma somava 28.
const faixa = (r: Relato): [number, number] => {
  const d = diasDesde(r.occurred_on);
  // o que quem relatou contou de antes do relato vale para aberta e para resolvida: resolver hoje não encolhe a conta
  const de = Math.max(d, (diasAcumulados(r) ?? 0) - 1);
  if (r.subtype !== 'Turma sem professor') return [de, d];
  return aberto(r) ? [Math.max(diasSemProfessor(r) - 1, 0), 0] : [de, diasDesde(r.resolvido_em ?? r.occurred_on)];
};
const diasSemAula = (lista: Relato[]) => {
  const fs = lista.filter((r) => SEM_AULA.has(r.subtype)).map(faixa);
  return Array.from({ length: 30 }, (_, k) => k).filter((k) => diaDeAula(dia(k)) && fs.some(([de, ate]) => k <= de && k >= ate)).length;
};

function Tracos({ n }: { n: number }) {
  const t = Math.min(n, 30);
  const grupos = Math.ceil(t / 5);
  return (
    <svg viewBox={`0 0 ${grupos * 26} 20`} className="giz h-5 w-auto text-(--area-tinta)" style={{ maxWidth: `${grupos * 26}px` }} aria-hidden="true">
      {Array.from({ length: grupos }, (_, g) => {
        const k = Math.min(5, t - g * 5);
        return (
          <g key={g} transform={`translate(${g * 26} 0)`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            {Array.from({ length: Math.min(k, 4) }, (_, i) => <path key={i} d={`M${4 + i * 5} 3v14`} style={{ animationDelay: `${(g * 5 + i) * 40}ms` }} />)}
            {k === 5 && <path d="M1 14 21 6" style={{ animationDelay: `${(g * 5 + 4) * 40}ms` }} />}
          </g>
        );
      })}
    </svg>
  );
}

// Turmas sem professor em aberto: há quantos dias, pelo menos (resposta + dias desde o relato).
function SemProfessor({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const dias = diasSemProfessor;
  // um cartão por escola e etapa: três pais da mesma turma são uma turma (fica a conta maior)
  const vistas = new Set<string>();
  const chaveTurma = (r: Relato) => `${semAcento(nomeLugar(r.detalhes.escola) ?? '')}|${r.detalhes.etapa ?? ''}`;
  const abertas = relatos.filter((r) => r.subtype === 'Turma sem professor' && aberto(r));
  const quantos = new Map<string, number>();
  for (const r of abertas) quantos.set(chaveTurma(r), (quantos.get(chaveTurma(r)) ?? 0) + 1);
  // a ordem é do relato mais recente: por dias sem professor seria ranking de escola
  const lista = abertas.sort((a, b) => dias(b) - dias(a))
    .filter((r) => { const e = nomeLugar(r.detalhes.escola); if (!e) return true; const k = chaveTurma(r); if (vistas.has(k)) return false; vistas.add(k); return true; })
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
    .slice(0, 6);
  if (!lista.length) return <Vazio area="educacao" texto="Ninguém relatou turma sem professor em aberto. Se a da sua escola está, relate com o nome da escola e há quantos dias." />;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map((r) => {
        const n = dias(r);
        // relato de junho sem voto, em dezembro: "192 dias, pelo menos" afirma o que ninguém voltou para dizer
        const semConfirmar = !r.votos_aberto && diasDesde(r.occurred_on) > 30;
        const nome = nomeLugar(r.detalhes.escola) ?? `Escola não informada, ${r.neighborhood}`;
        // um relato só: numa escola com uma turma por etapa, a etapa e o dia já são um professor, e a falta pode ser licença
        const sozinho = !nomeLugar(r.detalhes.escola) || quantos.get(chaveTurma(r)) === 1;
        return (
          <li key={r.id} className="min-w-0">
            {/* a conta só cresce até alguém dizer que o professor chegou: o voto fica no próprio cartão */}
            <article className="flex h-full w-full flex-col gap-3 rounded-3xl border border-white/8 bg-white/[.03] p-5">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{nome}</span>
                  <span className="block truncate text-xs text-ink-muted">{[!sozinho && r.detalhes.etapa, r.neighborhood].filter(Boolean).join(' · ')}</span>
                </span>
                <Estado r={r} />
              </span>
              <span className="flex items-end gap-3">
                {n ? <>
                  <span className="text-3xl font-extrabold leading-none tabular-nums">{n}</span>
                  <span className="pb-0.5 text-xs text-ink-muted">{n === 1 ? 'dia corrido' : 'dias corridos'}{semConfirmar ? ', mas ninguém confirmou depois do relato' : ' sem professor, pelo menos'}</span>
                </> : <span className="text-sm font-semibold">Relatado hoje</span>}
              </span>
              <span className="flex items-center gap-2">{n > 0 && <Tracos n={n} />}{n > 30 && <span className="text-xs font-semibold text-ink-muted">+{n - 30}</span>}</span>
              <VotoSituacao id={r.id} continua="Continua sem professor" resolveu="O professor chegou" sobre={nome} className="mt-auto pt-1" />
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
                <button type="button" onClick={() => aoVer(r)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {nome}</span></button>
                {/* o grupo dos pais é onde está quem pode dizer se o professor chegou. Sem nome de aluno nem de professor */}
                {nomeLugar(r.detalhes.escola) && <LinkCobrar area="educacao" lugar={nome} />}
                {!sozinho && <Compartilhar caminho="/educacao" rotulo="Compartilhar" sobre={nome} texto={`${nome}: turma sem professor${n && !semConfirmar ? ` há pelo menos ${n} ${n === 1 ? 'dia corrido' : 'dias corridos'}` : ''}. O professor já chegou aí? Diga no Alerta Cariri:`} />}
              </span>
            </article>
          </li>
        );
      })}
    </ul>
  );
}

function Rotas({ relatos }: { relatos: Relato[] }) {
  // "Sítio Baixio" e "Sitio Baixio" são a mesma rota: agrupa sem acento, mostra a primeira grafia
  // ônibus em mau estado não é dia de falha
  const rs = relatos.filter((r) => r.subtype === 'Transporte escolar não passou' && diaDeAula(r.occurred_on));
  const grafia = new Map<string, string>();
  for (const r of rs) { const n = nomeLugar(r.detalhes.rota); if (n && !grafia.has(semAcento(n))) grafia.set(semAcento(n), n); }
  // dias, não relatos: quatro pais da mesma manhã são uma falha só, não quatro
  const vistos = new Set<string>();
  const porDia = rs.filter((r) => { const n = nomeLugar(r.detalhes.rota); const k = n && `${semAcento(n)}|${r.occurred_on}`; if (!k || vistos.has(k)) return false; vistos.add(k); return true; });
  // a partir de 3 dias e em ordem alfabética: com 1 dia, é a manhã de uma criança numa comunidade; por quantidade, é ranking
  const linhas = contar(porDia, (r) => { const n = nomeLugar(r.detalhes.rota); return n && grafia.get(semAcento(n)); }, 999).filter((l) => l.n >= 3).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')).slice(0, 12);
  return <Barras linhas={linhas} vazio="Nenhuma rota com falha relatada em 3 dias ou mais." />;
}

export default function PaginaEducacao() {
  const { relatos, erro } = useRelatos('educacao');
  const [foco, ver] = useVer();
  const [todas, setTodas] = useState(false);
  const rs = relatos ?? [];
  // por escola: o nome vem escrito por quem relatou; relatos sem nome ficam em "escola não informada"
  const escolas = useMemo(() => {
    // a mesma escola escrita de jeitos diferentes ("Escola X", "ESCOLA X", "escola x ") cai no mesmo grupo
    const chave = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const m = new Map<string, { nome: string; rs: Relato[] }>();
    for (const r of relatos ?? []) {
      // sem escola, o cartão seria "transporte não passou hoje, Sítio Tal" ou "falta vaga, nesta rua": a criança, não a escola
      if (!nomeLugar(r.detalhes.escola) && (r.category === 'educacao_transporte' || r.subtype === 'Falta de vaga em creche ou escola')) continue;
      const nome = nomeLugar(r.detalhes.escola) ?? `Escola não informada, ${r.neighborhood}`;
      const k = chave(nome);
      const g = m.get(k) ?? { nome, rs: [] };
      g.rs.push(r);
      m.set(k, g);
    }
    return [...m.values()].map((g) => [g.nome, g.rs] as const).sort((a, b) => b[1][0].occurred_on.localeCompare(a[1][0].occurred_on));
  }, [relatos]);

  // até 4 relatos, os cartões das escolas e o mapa: "nenhuma turma sem professor" soaria como notícia sobre a cidade
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  const citadas = escolas.filter(([nome, lista]) => !nome.startsWith('Escola não informada') && lista.some((r) => diasDesde(r.occurred_on) <= 180)).length;

  const secaoEscolas = (
      <Secao rotulo="Por escola" titulo="Escola por escola">
        {relatos && (escolas.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(todas ? escolas : escolas.slice(0, 9)).map(([nome, lista]) => (
              <li key={nome} className="card min-w-0 p-5">
                <p className="text-xs font-semibold text-(--area-tinta)">{redeDaEscola(lista) ?? 'Rede não informada'}</p>
                <p className="mt-1 text-base font-semibold">{nome}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{lista.length} {lista.length === 1 ? 'relato' : 'relatos'} · {lista.filter((r) => aberto(r)).length} em aberto</p>
                {(() => {
                  const dias = diasSemAula(lista);
                  return dias > 0 && (
                    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <Tracos n={dias} />
                      <span><span className="font-semibold">{dias} {dias === 1 ? 'dia de aula' : 'dias de aula'}</span> com turma sem professor ou escola fechada, nos últimos 30 dias</span>
                    </p>
                  );
                })()}
                {lista.some((r) => aberto(r) && r.detalhes.escola) && <div className="mt-2"><LinkCobrar area="educacao" lugar={nome} /></div>}
                <ul className="mt-3 space-y-1.5">
                  {lista.slice(0, 4).map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => ver(r)} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/5">
                        <span className="min-w-0 truncate">{r.subtype} <span className="text-ink-muted">· {haQuanto(r.occurred_on)}</span></span>
                        <Estado r={r} />
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : <Vazio area="educacao" texto="Ninguém citou uma escola pelo nome ainda." />)}
        {escolas.length > 9 && <button type="button" onClick={() => setTodas((t) => !t)} className="mt-4 text-xs font-semibold text-amber hover:underline">{todas ? 'Mostrar menos' : `Ver todas as ${escolas.length}`}</button>}
        {!relatos && <Carregando erro={erro} className="h-48" />}
      </Secao>
  );
  const secaoMapa = (
      <Secao id="mapa-area" rotulo="Mapa" titulo="Onde">
        <MapaServico relatos={relatos} erro={erro} area="educacao" foco={foco} />
      </Secao>
  );

  return (
    <PaginaArea area="educacao">
      <CabecalhoArea
        area="educacao"
        erro={erro}
        titulo={<>Escola é direito. <span className="t-giz">Falta<svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8C18 4 34 9 50 6s34-3 48 1" pathLength={1} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg></span> não é rotina.</>}
        texto="Turma sem professor, merenda que não chegou, transporte escolar que não passou, escola caindo aos pedaços. Nunca escreva o nome de aluno, professor ou funcionário: só o da escola."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones logo abaixo já valem.' : relatos ? (citadas ? `${citadas} ${citadas === 1 ? 'escola citada' : 'escolas citadas'} nos últimos 6 meses` : 'Nenhuma escola citada pelo nome nos últimos 6 meses') : 'carregando…'}
      />

      <Secao id="quem-resolve" rotulo="Primeiro, de quem é a escola" titulo="Municipal ou estadual?" texto="Creche e ensino fundamental costumam ser do município. Ensino médio, do Estado. Cada um tem um caminho.">
        <QuemResolve
          pergunta="Qual é a rede da escola?"
          opcoes={[
            { rotulo: 'Municipal (creche e fundamental)', orgaos: ['educacao', 'ouvidoria'], nota: 'Merenda e transporte escolar da rede municipal também são da Secretaria Municipal de Educação.' },
            { rotulo: 'Estadual (ensino médio)', orgaos: ['crede', 'ceara155'], nota: 'A CREDE 18 coordena as escolas estaduais da região do Crato.' },
            { rotulo: 'Federal (IFCE)', orgaos: ['falabr'], nota: 'O IFCE é federal: a reclamação vai pelo Fala.BR.' },
            { rotulo: 'Falta vaga em creche', orgaos: ['educacao', 'defensoria', 'mpce'], nota: 'Vaga em creche e pré-escola é direito da criança, e o município tem o dever de oferecer (STF, 2022). Leve a negativa, o protocolo ou o número na lista de espera à Defensoria, que cobra na Justiça, de graça.' },
            { rotulo: 'Criança fora da escola', orgaos: ['conselhoTutelar', 'defensoria'], nota: 'O Conselho Tutelar atende a criança e pode acionar a família e o poder público. Não escreva o nome dela no relato.' },
            { rotulo: 'Não sei', orgaos: ['ouvidoria', 'mpce'], nota: 'As listas estão em crato.ce.gov.br/unidadeeducacao.php (municipais) e www.crede18.seduc.ce.gov.br/crato (estaduais). Na dúvida, a Ouvidoria da Prefeitura recebe a reclamação.' },
          ]}
        />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="card p-6">
            <h3 className="text-lg font-semibold">Vaga perto de casa</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">A criança tem direito a escola pública perto de casa, com vaga na mesma escola para irmãos na mesma etapa (ECA, art. 53). Desde o dia em que faz 4 anos, a vaga é na escola mais próxima (LDB, art. 4º).</p>
            <a href="https://www.planalto.gov.br/ccivil_03/leis/l8069.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Estatuto da Criança e do Adolescente</a>
          </div>
          <div className="card p-6">
            <h3 className="text-lg font-semibold">O que olhar no transporte</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">Autorização afixada dentro do veículo, com a lotação. Faixa escrita ESCOLAR, cinto em todos os assentos e inspeção a cada seis meses. Motorista com mais de 21 anos, categoria D e curso próprio.</p>
            <a href="https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Código de Trânsito, arts. 136 a 138</a>
          </div>
          <div className="card p-6">
            <h3 className="text-lg font-semibold">Merenda</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">Cada município tem um Conselho de Alimentação Escolar, que fiscaliza a merenda e recebe denúncia. O FNDE também atende: 0800 616161, de segunda a sexta, das 8h às 20h.</p>
            <a href="tel:0800616161" className="mt-3 inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Ligar para o FNDE</a>
          </div>
        </div>
      </Secao>

      {poucos ? (rs.length ? <>{secaoEscolas}{secaoMapa}</> : null) : <>
      <Secao rotulo="Sem professor" titulo="Turmas sem professor" texto="Cada marca é um dia corrido sem professor (as marcas vão até 30); fim de semana e férias entram na conta. Ela parte do que quem relatou informou e segue até alguém dizer, no cartão ou no mapa, que o professor chegou.">
        {relatos ? <SemProfessor relatos={rs} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Seu bairro" titulo="Escolas do seu bairro">
        {relatos ? <NoSeuBairro relatos={rs} aoVer={ver} vazio="Ninguém relatou problema de escola em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      <Secao rotulo="Por tipo" titulo="O que falta nas escolas">
        {relatos ? <Categorias area="educacao" relatos={rs} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      <Secao rotulo="Padrões" titulo="O que se repete na escola" texto="A mesma falta, na mesma escola, no mesmo dia da semana, em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="educacao" relatos={rs} vazio="Nada se repetiu ainda." acao={(p) => <LinkCobrar area="educacao" lugar={p.chave} />} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Transporte escolar" titulo="Rotas em que o transporte falhou" texto="Dias com falha, pelo que quem relatou escreveu como rota ou comunidade (vários pais no mesmo dia contam uma vez). Aparece a partir de 3 dias. Rota que se repete não é acaso: cobre a Secretaria.">
        {relatos ? <Rotas relatos={rs} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      {secaoEscolas}

      <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até o problema ser resolvido, entre os casos já resolvidos: professor que chegou, merenda que voltou, transporte que voltou a passar.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.educacao.categorias[r.category as keyof typeof AREAS.educacao.categorias]?.label} ordem={Object.values(AREAS.educacao.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {secaoMapa}
      </>}
    </PaginaArea>
  );
}
