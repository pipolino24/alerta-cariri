'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AREAS, ORGAOS } from '@/lib/areas';
import MapaServico, { useVer } from './MapaDinamico';
import { PadroesDaArea, padroesDaArea } from './Padroes';
import { chaveEscola, redeDaEscola, semAcento } from '@/lib/padroes';
import { Carregando, Barras, CabecalhoArea, Categorias, Compartilhar, Copiar, Estado, LinkCobrar, NoSeuBairro, PaginaArea, PerguntasRapidas, QuemResolve, Secao, TempoDeResposta, Vazio, VotoSituacao, contar } from './pecas';
import { aberto, dia, diaDeAula, diasAcumulados, diasDesde, haQuanto, hojeIso, nomeLugar, useRelatos, type Relato } from './useRelatos';

// Dias sem professor em marcas de giz, de cinco em cinco, como no quadro (até 30; depois o número basta).
// Dias sem aula: turma sem professor ou escola fechada sem aviso (dias distintos, não relatos)
const SEM_AULA = new Set(['Turma sem professor', 'Escola fechada sem aviso']);
const UMA_LINHA = new Set(['Turma sem professor', 'Merenda ruim']);
// turma sem professor: o que quem relatou contou mais os dias desde o relato
const diasSemProfessor = (r: Relato) => diasAcumulados(r) ?? diasDesde(r.occurred_on);
// dias sem aula nos últimos 30, em "há k dias": escola fechada é o dia do relato; turma sem professor vai
// do começo até alguém dizer que o professor chegou (aberta, até hoje). A mesma conta de "Turmas sem
// professor": antes o cartão da escola contava datas de relato e dizia 1 dia onde a turma somava 28.
const faixa = (r: Relato, confirmada: boolean): [number, number] => {
  const d = diasDesde(r.occurred_on);
  // o que quem relatou contou de antes do relato vale para aberta e para resolvida: resolver hoje não encolhe a conta
  const de = Math.max(d, (diasAcumulados(r) ?? 0) - 1);
  if (r.subtype !== 'Turma sem professor') return [de, d];
  // sem ninguém falar da turma há mais de um mês, a conta para no relato: é o que o cartão da turma também diz
  if (aberto(r) && !confirmada) return [de, d];
  return aberto(r) ? [Math.max(diasSemProfessor(r) - 1, 0), 0] : [de, diasDesde(r.resolvido_em ?? r.occurred_on)];
};
const diasSemAula = (lista: Relato[]) => {
  const sem = lista.filter((r) => SEM_AULA.has(r.subtype));
  // um relato de ontem confirma o de dois meses atrás, da mesma etapa
  // só relato da turma: "escola fechada" de anteontem não diz que a turma de 100 dias atrás segue sem professor
  const faladas = new Set(sem.filter((r) => r.subtype === 'Turma sem professor' && aberto(r) && (r.votos_aberto || diasDesde(r.occurred_on) <= 30)).map((r) => r.detalhes.etapa ?? ''));
  const fs = sem.map((r) => faixa(r, faladas.has(r.detalhes.etapa ?? '')));
  return Array.from({ length: 30 }, (_, k) => k).filter((k) => diaDeAula(dia(k)) && fs.some(([de, ate]) => k <= de && k >= ate)).length;
};

function Tracos({ n }: { n: number }) {
  const t = Math.min(n, 30);
  const grupos = Math.ceil(t / 5);
  // as marcas riscam quando aparecem: a dez telas do topo, a animação acabava antes de alguém ver
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.visto = '1'; io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <svg ref={svg} viewBox={`0 0 ${grupos * 26} 20`} className="giz h-5 w-auto text-(--area-tinta)" style={{ maxWidth: `${grupos * 26}px` }} aria-hidden="true">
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
  const [todas, setTodas] = useState(false);
  const dias = diasSemProfessor;
  // um cartão por escola e etapa: três pais da mesma turma são uma turma (fica a conta maior)
  const vistas = new Set<string>();
  // sem o nome da escola, cada relato é a sua turma
  const chaveTurma = (r: Relato) => { const e = nomeLugar(r.detalhes.escola); return e ? `${chaveEscola(e)}|${r.detalhes.etapa ?? ''}` : r.id; };
  const abertas = relatos.filter((r) => r.subtype === 'Turma sem professor' && aberto(r));
  const quantos = new Map<string, number>();
  for (const r of abertas) quantos.set(chaveTurma(r), (quantos.get(chaveTurma(r)) ?? 0) + 1);
  // há quantos dias alguém falou desta turma: um relato de ontem confirma o de dois meses atrás
  const faladaHa = new Map<string, number>();
  for (const r of abertas) faladaHa.set(chaveTurma(r), Math.min(faladaHa.get(chaveTurma(r)) ?? Infinity, r.votos_aberto ? 0 : diasDesde(r.occurred_on)));
  const maisNovo = new Map<string, string>();
  for (const r of abertas) if (r.occurred_on > (maisNovo.get(chaveTurma(r)) ?? '')) maisNovo.set(chaveTurma(r), r.occurred_on);
  // a ordem é do relato mais recente: por dias sem professor seria ranking de escola
  const lista = abertas.sort((a, b) => dias(b) - dias(a))
    .filter((r) => { const k = chaveTurma(r); if (vistas.has(k)) return false; vistas.add(k); return true; })
    // pelo relato mais novo da turma: o cartão fica com a conta maior, de um relato velho, e a turma de ontem ia para o fim
    .sort((a, b) => (maisNovo.get(chaveTurma(b)) ?? '').localeCompare(maisNovo.get(chaveTurma(a)) ?? ''));
  if (!lista.length) return null;
  return (
    <>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {(todas ? lista : lista.slice(0, 6)).map((r) => {
        const n = dias(r);
        // relato de junho sem voto, em dezembro: "192 dias, pelo menos" afirma o que ninguém voltou para dizer
        const semConfirmar = (faladaHa.get(chaveTurma(r)) ?? 0) > 30;
        const nome = nomeLugar(r.detalhes.escola) ?? `Escola não informada, ${r.neighborhood}`;
        // um relato só: numa escola com uma turma por etapa, a etapa e o dia já são um professor, e a falta pode ser licença
        const sozinho = !nomeLugar(r.detalhes.escola) || quantos.get(chaveTurma(r)) === 1;
        return (
          <li key={r.id} className="min-w-0">
            {/* a conta só cresce até alguém dizer que o professor chegou: o voto fica no próprio cartão */}
            <article className="flex h-full w-full flex-col gap-3 rounded-3xl border border-white/8 bg-white/[.03] p-5">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block break-words text-sm font-semibold">{nome}</span>
                  <span className="block break-words text-xs text-ink-muted">{[!sozinho && r.detalhes.etapa, r.neighborhood].filter(Boolean).join(' · ')}</span>
                </span>
                <Estado r={r} />
              </span>
              <span className="flex items-end gap-3">
                {/* sem nome de escola, ou sem ninguém confirmar, o número grande afirmava o que ninguém viu */}
                {n && (semConfirmar || !nomeLugar(r.detalhes.escola)) ? <span className="text-sm font-semibold">Relatada {haQuanto(r.occurred_on)}.{semConfirmar ? ' Ninguém confirmou depois.' : ''}</span> : n ? <>
                  <span className="text-3xl font-extrabold leading-none tabular-nums">{n}</span>
                  <span className="pb-0.5 text-xs text-ink-muted">{n === 1 ? 'dia' : 'dias'} sem professor, pelo menos, contando sábado e domingo</span>
                </> : <span className="text-sm font-semibold">Relatado hoje</span>}
              </span>
              {/* sem ninguém confirmar, as marcas contariam dias que ninguém viu */}
              {!semConfirmar && nomeLugar(r.detalhes.escola) && <span className="flex items-center gap-2">{n > 0 && <Tracos n={n} />}{n > 30 && <span className="text-xs font-semibold text-ink-muted">+{n - 30}</span>}</span>}
              <VotoSituacao id={r.id} continua="Continua sem professor" resolveu="O professor chegou" sobre={nome} className="mt-auto pt-1" />
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
                <button type="button" onClick={() => aoVer(r)} className="inline-block underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Ver no mapa<span className="sr-only">: {nome}</span></button>
                {/* o grupo dos pais é onde está quem pode dizer se o professor chegou. Sem nome de aluno nem de professor */}
                {nomeLugar(r.detalhes.escola) && <LinkCobrar area="educacao" lugar={nome} />}
                {!sozinho && <Compartilhar caminho={`/educacao?ver=${r.id}`} rotulo="Compartilhar" sobre={nome} texto={`${nome}: turma sem professor${n && !semConfirmar ? ` há pelo menos ${n} ${n === 1 ? 'dia' : 'dias'}` : ''}. O professor já chegou aí? Diga no Alerta Cariri:`} />}
              </span>
            </article>
          </li>
        );
      })}
    </ul>
    {lista.length > 6 && <button type="button" onClick={() => setTodas((t) => !t)} className="mt-4 text-xs font-semibold text-amber underline underline-offset-4 pointer-coarse:py-2.5">{todas ? 'Mostrar menos' : `Ver todas as ${lista.length} turmas`}</button>}
    </>
  );
}

function linhasDeRotas(relatos: Relato[]) {
  // "Sítio Baixio" e "Sitio Baixio" são a mesma rota: agrupa sem acento, mostra a primeira grafia
  // ônibus em mau estado não é dia de falha
  const rs = relatos.filter((r) => r.subtype === 'Transporte escolar não passou' && diaDeAula(r.occurred_on));
  const grafia = new Map<string, string>();
  for (const r of rs) { const n = nomeLugar(r.detalhes.rota); if (n && !grafia.has(semAcento(n))) grafia.set(semAcento(n), n); }
  // dias, não relatos: quatro pais da mesma manhã são uma falha só, não quatro
  const vistos = new Set<string>();
  const porDia = rs.filter((r) => { const n = nomeLugar(r.detalhes.rota); const k = n && `${semAcento(n)}|${r.occurred_on}`; if (!k || vistos.has(k)) return false; vistos.add(k); return true; });
  // a partir de 3 dias e em ordem alfabética: com 1 dia, é a manhã de uma criança numa comunidade; por quantidade, é ranking
  return contar(porDia, (r) => { const n = nomeLugar(r.detalhes.rota); return n && grafia.get(semAcento(n)); }, 999).filter((l) => l.n >= 3).sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR')).slice(0, 12);
}

export default function PaginaEducacao() {
  const { relatos, erro } = useRelatos('educacao');
  const [foco, ver] = useVer();
  const [todas, setTodas] = useState(false);
  const [buscaEscola, setBuscaEscola] = useState('');
  const rs = relatos ?? [];
  // por escola: o nome vem escrito por quem relatou; relatos sem nome ficam em "escola não informada"
  const escolas = useMemo(() => {
    // a mesma escola escrita de jeitos diferentes ("Escola X", "ESCOLA X", "EEF X") cai no mesmo grupo
    const m = new Map<string, { nome: string; rs: Relato[] }>();
    for (const r of relatos ?? []) {
      // sem escola, o cartão seria "transporte não passou hoje, Sítio Tal" ou "falta vaga, nesta rua": a criança, não a escola
      if (!nomeLugar(r.detalhes.escola) && (r.category === 'educacao_transporte' || r.subtype === 'Falta de vaga em creche ou escola')) continue;
      const nome = nomeLugar(r.detalhes.escola) ?? `Escola não informada, ${r.neighborhood}`;
      const k = chaveEscola(nome);
      const g = m.get(k) ?? { nome, rs: [] };
      g.rs.push(r);
      m.set(k, g);
    }
    return [...m.values()].map((g) => [g.nome, g.rs] as const).sort((a, b) => b[1][0].occurred_on.localeCompare(a[1][0].occurred_on));
  }, [relatos]);

  // até 4 relatos, os cartões das escolas e o mapa: "nenhuma turma sem professor" soaria como notícia sobre a cidade
  const poucos = (!!relatos && rs.length < 5) || (erro && !relatos);
  const temTurma = rs.some((r) => r.subtype === 'Turma sem professor' && aberto(r));
  const padroes = useMemo(() => padroesDaArea('educacao', relatos ?? []), [relatos]);
  const rotas = useMemo(() => linhasDeRotas(relatos ?? []), [relatos]);
  // sem escola, transporte e vaga falam da criança, não da escola (a mesma regra de "Escola por escola")
  const doBairro = rs.filter((r) => nomeLugar(r.detalhes.escola) || !(r.category === 'educacao_transporte' || r.subtype === 'Falta de vaga em creche ou escola'));
  // com ou sem a sigla, com ou sem acento: "pedro felicio" acha a "EEF Pedro Felício"
  const procurada = chaveEscola(buscaEscola);
  // "creche" e "EEF" saem da chave: procuradas assim, nada achava, e a tela dizia que ninguém citou
  const achadas = procurada ? escolas.filter(([nome]) => chaveEscola(nome).includes(procurada) || semAcento(nome).includes(semAcento(buscaEscola.trim()))) : escolas;
  const fechadasHoje = new Set(rs.filter((r) => r.subtype === 'Escola fechada sem aviso' && r.occurred_on === hojeIso() && nomeLugar(r.detalhes.escola)).map((r) => chaveEscola(nomeLugar(r.detalhes.escola)!))).size;
  const citadas = escolas.filter(([nome, lista]) => !nome.startsWith('Escola não informada') && lista.some((r) => diasDesde(r.occurred_on) <= 180)).length;

  const secaoEscolas = (
      <Secao id="escolas" rotulo="Por escola" titulo="Escola por escola">
        {escolas.length > 6 && <>
          <label htmlFor="busca-escola" className="block text-sm font-semibold">Procurar uma escola</label>
          <input id="busca-escola" type="search" value={buscaEscola} onChange={(e) => setBuscaEscola(e.target.value)} placeholder="Nome da escola" autoComplete="off" className="field mb-4 max-w-sm" />
        </>}
        {procurada && !achadas.length && <p className="text-sm text-ink-muted">Ninguém citou uma escola com esse nome. <Link href={`/relatar?${new URLSearchParams({ area: 'educacao', escola: buscaEscola.trim() })}`} className="font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Relatar esta escola</Link></p>}
        {relatos && (escolas.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(todas || procurada ? achadas : achadas.slice(0, 9)).map(([nome, lista]) => (
              <li key={nome} className="card min-w-0 p-5">
                <p className="text-xs font-semibold text-(--area-tinta)">{redeDaEscola(lista) ?? (lista.some((r) => r.detalhes.rede && r.detalhes.rede !== 'Não sei') ? 'Quem relatou discordou de quem é a escola' : 'Não disseram de quem é a escola')}</p>
                <p className="mt-1 text-base font-semibold">{nome}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{lista.length} {lista.length === 1 ? 'relato' : 'relatos'} · {lista.filter((r) => aberto(r)).length} em aberto</p>
                {(() => {
                  // sem o nome, são escolas diferentes do bairro: a conta não diz nada
                  const dias = nome.startsWith('Escola não informada') ? 0 : diasSemAula(lista);
                  return dias > 0 && (
                    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <Tracos n={dias} />
                      <span><span className="font-semibold">{dias} {dias === 1 ? 'dia de aula' : 'dias de aula'}</span> com turma sem professor ou escola fechada, nos últimos 30 dias</span>
                    </p>
                  );
                })()}
                <div className="mt-2 flex flex-wrap gap-x-4">
                  {lista.some((r) => aberto(r) && r.detalhes.escola) && <LinkCobrar area="educacao" lugar={nome} />}
                  {!nome.startsWith('Escola não informada') && <Link href={`/relatar?${new URLSearchParams({ area: 'educacao', escola: nome })}`} className="inline-block py-1 text-sm font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Relatar nesta escola</Link>}
                </div>
                <ul className="mt-3 space-y-1.5">
                  {/* a turma numa linha só: as datas em fila ("há 7 dias", "há 14 dias") mostram o horário de um professor, que os padrões escondem de propósito */}
                  {/* (a merenda ruim também: é o horário de quem cozinha.) O aberto representa a linha: o mais novo resolvido dizia "Resolvido" com a turma aberta */}
                  {lista.filter((r) => !UMA_LINHA.has(r.subtype) || (lista.find((x) => x.subtype === r.subtype && aberto(x)) ?? lista.find((x) => x.subtype === r.subtype)) === r).slice(0, 4).map((r) => {
                    const turmas = UMA_LINHA.has(r.subtype) ? lista.filter((x) => x.subtype === r.subtype).length : 0;
                    return (
                    <li key={r.id}>
                      <button type="button" onClick={() => ver(r)} className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl px-2 py-1.5 text-left text-xs transition-colors hover:bg-white/5">
                        <span className="min-w-0 break-words">{r.subtype} <span className="text-ink-muted">· {turmas > 1 ? `${turmas} relatos, o último ${haQuanto(r.occurred_on)}` : haQuanto(r.occurred_on)}</span>{r.subtype === 'Escola fechada sem aviso' && !diaDeAula(r.occurred_on) && <span className="block text-ink-muted">Pode ser férias ou fim de semana: confira com a escola.</span>}</span>
                        <Estado r={r} />
                      </button>
                    </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        ) : <Vazio area="educacao" rotulo={rs.length ? 'Relatar' : undefined} texto="Ninguém citou uma escola pelo nome ainda." />)}
        {escolas.length > 9 && !procurada && <button type="button" onClick={() => setTodas((t) => !t)} className="mt-4 text-xs font-semibold text-amber underline underline-offset-4">{todas ? 'Mostrar menos' : `Ver todas as ${escolas.length}`}</button>}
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
        atalho={relatos && escolas.length > 0 && <>
          <a href="#escolas" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Procurar minha escola</a>
          {temTurma && !poucos && <a href="#turmas" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Ver as turmas sem professor</a>}
        </>}
        titulo={<>Escola é direito. <span className="t-giz" data-falta={temTurma || undefined}>Falta<svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8C18 4 34 9 50 6s34-3 48 1" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg></span> não é rotina.</>}
        texto="Turma sem professor, merenda que não chegou, transporte escolar que não passou, escola caindo aos pedaços. Nunca escreva o nome de aluno, professor ou funcionário: só o da escola."
        aoVivo={relatos && !rs.length ? 'Ainda sem relatos aqui. Os telefones abaixo já valem.' : relatos ? (citadas ? `${citadas} ${citadas === 1 ? 'escola citada' : 'escolas citadas'} nos últimos 6 meses${fechadasHoje ? ` · hoje, ${fechadasHoje} ${fechadasHoje === 1 ? 'relatada como fechada' : 'relatadas como fechadas'}` : ''}` : 'Nenhuma escola citada pelo nome nos últimos 6 meses') : 'carregando…'}
      />
      <PerguntasRapidas itens={[
        { pergunta: 'Meu filho está sem professor. O que faço?', resposta: <>Fale com a direção e anote desde quando. Escola do município: Secretaria de Educação, <a href={ORGAOS.educacao.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.educacao.contato}</a>. Do Estado: CREDE 18, <a href={ORGAOS.crede.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.crede.contato}</a>. Oferecer o ensino de forma irregular é responsabilidade da autoridade, e o Conselho Tutelar, <a href={ORGAOS.conselhoTutelar.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.conselhoTutelar.contato}</a>, pode requisitar o serviço.</>, fonte: 'ECA, arts. 54, § 2º, e 136, III, a.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm' },
        { pergunta: 'A criança tem direito a vaga perto de casa?', resposta: 'Tem, com vaga na mesma escola para irmãos na mesma etapa. Desde o dia em que faz 4 anos, a vaga é na escola mais próxima.', fonte: 'ECA, art. 53; LDB, art. 4º.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l8069.htm' },
        { pergunta: 'Escola fechada ou sem professor. E os dias de aula?', resposta: <>A lei pede pelo menos 200 dias de aula por ano, e cabe à escola cumprir os dias e as horas-aula. Pergunte à Secretaria como vai cumprir. <Copiar texto="Peço informar como a escola [nome da escola] vai repor os dias sem aula e cumprir os dias letivos e as horas-aula (LDB, arts. 12, III, e 24, I)." rotulo="Copiar o pedido" feito="Pedido copiado" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current" /></>, fonte: 'LDB, arts. 12, III, e 24, I.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9394.htm' },
        { pergunta: 'Quem cuida do transporte escolar?', resposta: <>Aluno de escola municipal: a Prefeitura. De escola estadual: o Estado. Para quem mora na zona rural, o governo federal ajuda a pagar (<a href="https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/programas/pnate" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">PNATE</a>), e o Conselho do Fundeb fiscaliza.</>, fonte: 'LDB, arts. 10, VII, e 11, VI.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9394.htm' },
        { pergunta: 'O que olhar no transporte?', resposta: 'Autorização afixada dentro do veículo, com a lotação. Faixa escrita ESCOLAR, cinto em todos os assentos e inspeção a cada seis meses. Motorista com mais de 21 anos, categoria D e curso próprio.', fonte: 'Código de Trânsito, arts. 136 a 138.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm' },
        { pergunta: 'Viu criança sofrendo violência?', resposta: <>Não relate aqui. Disque 100: é de graça, não precisa dizer o nome e atende 24 horas. Ou o Conselho Tutelar, <a href={ORGAOS.conselhoTutelar.href} className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">{ORGAOS.conselhoTutelar.contato}</a>.</>, fonte: 'Carta de Serviços da Prefeitura; ECA, art. 13.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=124' },
        { pergunta: 'Criança com deficiência: podem negar a matrícula?', resposta: 'Não: recusar a matrícula por causa da deficiência é crime. A rede deve oferecer atendimento especializado, profissional de apoio e intérprete de Libras, quando precisar. Não escreva a condição da criança no relato.', fonte: 'Lei 7.853/1989, art. 8º, I; Lei 13.146/2015, arts. 27 e 28; ECA, art. 54, III.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm' },
        { pergunta: 'A escola está sem água ou sem banheiro?', resposta: 'A Prefeitura ou o Estado, conforme quem cuida da escola, deve fazer o saneamento, inclusive em caráter de emergência, e garantir água potável. A escola também pode usar o dinheiro do PDDE para isso. Relate como estrutura precária e peça o protocolo.', fonte: 'Lei 11.947/2009, arts. 2º, VII, 17, VII, e 23, §§ 1º e 2º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l11947.htm' },
        { pergunta: 'Que documentos levar para a matrícula?', resposta: 'Aluno novo: certidão de nascimento, CPF e RG, transferência ou declaração de escolaridade, duas fotos 3x4, comprovante de residência, cartão de vacinação, cópia do cartão do SUS e do Crato Cuidando de Você, uma pasta escolar e o histórico, quando houver. Quem já estuda: comprovante de residência, vacinação, a ficha de matrícula, telefones e cópia do CPF e do RG dos pais; com 18 anos ou mais, os do estudante. Confirme na Secretaria, Rua Teodorico Teles Neto, s/n, Mirandão, das 8h às 17h: a lista pública ainda cita a ficha de 2021. Escola pública é de graça. Sem o cartão de vacinas, ou com vacina faltando, a escola encaminha ao posto e avisa por escrito: a lei do Crato não fala em negar a matrícula. Sem histórico escolar, a escola pode avaliar e colocar na série certa, menos no 1º ano.', fonte: 'Carta de Serviços, Matrícula Escolar.; Lei municipal 3.609/2019, arts. 1º e 2º; LDB, art. 24, II', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico.php?cod=136' },
        { pergunta: 'Meu filho precisa de merenda especial. Tem?', resposta: 'Para quem precisa de atenção individualizada, deve haver cardápio especial, com base em recomendação médica e nutricional. Peça à escola ou à Secretaria. Não escreva a condição da criança no relato.', fonte: 'Lei 11.947/2009, art. 12, § 2º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l11947.htm' },
        { pergunta: 'Merenda ruim ou faltando. A quem reclamar?', resposta: <>Dúvida: FNDE, <a href="tel:0800616161" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">0800 616161</a>, opção 1, de segunda a sexta, das 8h às 20h. Denúncia: <a href={ORGAOS.falabr.href} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Fala.BR</a>, Ministério Público ou Conselho de Alimentação Escolar.</>, fonte: 'Lei 11.947/2009, art. 10.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l11947.htm' },
      ]} />

      {poucos ? (rs.length ? <>{secaoEscolas}{secaoMapa}</> : null) : <>
      {secaoMapa}

      <Secao rotulo="Seu bairro" titulo="Escolas do seu bairro">
        {relatos ? <NoSeuBairro relatos={doBairro} aoVer={ver} vazio="Ninguém relatou problema de escola em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>

      {(!relatos || temTurma) && <Secao id="turmas" rotulo="Sem professor" titulo="Turmas sem professor" texto="Cada marca é um dia sem professor (as marcas vão até 30); sábado, domingo e férias entram na conta. Ela parte do que quem relatou informou e segue até alguém dizer, no cartão ou no mapa, que o professor chegou.">
        {relatos ? <SemProfessor relatos={rs} aoVer={ver} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {secaoEscolas}
      </>}

      <Secao id="quem-resolve" rotulo="Primeiro, de quem é a escola" titulo="Municipal ou estadual?" texto="Creche e ensino fundamental costumam ser do município. Ensino médio, do Estado. Cada um tem um caminho.">
        <QuemResolve
          pergunta="Quem cuida da escola?"
          opcoes={[
            { rotulo: 'Municipal (creche e fundamental)', orgaos: ['educacao', 'ouvidoria'], nota: 'Merenda e transporte escolar da rede municipal também são da Secretaria Municipal de Educação.' },
            { rotulo: 'Estadual (ensino médio)', orgaos: ['crede', 'ceara155'], nota: 'A CREDE 18 coordena as escolas estaduais da região do Crato.' },
            { rotulo: 'Federal (IFCE)', orgaos: ['falabr'], nota: 'O IFCE é federal: a reclamação vai pelo Fala.BR.' },
            { rotulo: 'Falta vaga em creche', orgaos: ['educacao', 'defensoria', 'mpce'], nota: <>O município deve levantar todo ano quantas crianças de até 3 anos precisam de vaga, e publicar o resultado (Lei 14.851/2024). Cada criança pode exigir a vaga em creche e pré-escola (<a href="https://noticias.stf.jus.br/postsnoticias/supremo-decide-que-oferta-de-creche-e-pre-escola-e-obrigacao-do-poder-publico/" target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-4 hover:decoration-current">STF, Tema 548</a>). A rede deve divulgar a lista de espera, com a ordem e os critérios (LDB, art. 5º, § 1º, IV). Leve a negativa, o protocolo ou o número na lista à Defensoria, que cobra na Justiça, de graça.</> },
            { rotulo: 'Criança fora da escola', orgaos: ['conselhoTutelar', 'defensoria'], nota: 'O Conselho Tutelar atende a criança e pode acionar a família e o poder público. Não escreva o nome dela no relato.' },
            { rotulo: 'Não sei', orgaos: ['ouvidoria', 'mpce'], nota: <>Veja as listas das <a href="https://crato.ce.gov.br/unidadeeducacao.php" target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-4 hover:decoration-current">escolas municipais</a> e das <a href="https://www.crede18.seduc.ce.gov.br/crato" target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-4 hover:decoration-current">estaduais</a>. Na dúvida, a Ouvidoria da Prefeitura recebe a reclamação.</> },
          ]}
        />
      </Secao>

      {!poucos && <>
      <Secao rotulo="Por tipo" titulo="O que falta nas escolas" texto="Todos os relatos dos últimos 6 meses, inclusive os já resolvidos.">
        {relatos ? <Categorias area="educacao" relatos={rs.filter((r) => diasDesde(r.occurred_on) < 180)} /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      {(!relatos || padroes.length > 0) && <Secao rotulo="Padrões" titulo="O que se repete na escola" texto="A mesma falta, na mesma escola, no mesmo dia da semana, em pelo menos 3 das últimas 8 semanas.">
        {relatos ? <PadroesDaArea area="educacao" relatos={rs} vazio="" acao={(p) => <LinkCobrar area="educacao" lugar={p.chave} />} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || rotas.length > 0) && <Secao rotulo="Transporte escolar" titulo="Rotas em que o transporte falhou" texto="Dias com falha, pelo que quem relatou escreveu como rota ou comunidade (vários pais no mesmo dia contam uma vez). Aparece a partir de 3 dias. Rota que se repete não é acaso: cobre a Secretaria.">
        {relatos ? <Barras linhas={rotas} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {(!relatos || rs.some((r) => r.resolvido_em)) && <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até o problema ser resolvido, entre os casos já resolvidos: professor que chegou, merenda que voltou, transporte que voltou a passar.">
        {relatos ? <TempoDeResposta relatos={rs} grupo={(r) => AREAS.educacao.categorias[r.category as keyof typeof AREAS.educacao.categorias]?.label} ordem={Object.values(AREAS.educacao.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>}
      </>}
    </PaginaArea>
  );
}
