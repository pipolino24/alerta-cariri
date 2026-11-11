'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { comportamento } from '@/lib/movimento';
import OrgaoCartao from '../relato/OrgaoCartao';
import { PONTO_DO_LUGAR, CEO, TIPOS_UNIDADE, TIPO_UNIDADE, UNIDADES, agoraNaUnidade, buscaUnidade, fechadoHoje, outraFonte, responsavelDaUnidade, unidadePorNome, type Unidade } from '@/lib/unidades-saude';
import { acharBairro, semDistrito } from '@/lib/bairros';
import { horaNoCrato } from '@/lib/cities';
import { AREAS, ORGAOS } from '@/lib/areas';
import { ehDomiciliar } from '@/lib/categories';
import { AlertaRisco, Carregando, Barras, CabecalhoArea, CartaoRelato, Compartilhar, EscadaReclamacao, Icone, LinkCobrar, NoSeuBairro, PaginaArea, PerguntasRapidas, Secao, TempoDeResposta, VotoSituacao, contar, distancia } from './pecas';
import { aberto, diasDesde, haQuanto, hojeIso, useRelatos, type Relato } from './useRelatos';
import { ehFeriado } from '@/lib/feriados';
import { PadroesDaArea, REGRAS } from './Padroes';
import { chaveRemedio, metros, nomeRemedio } from '@/lib/padroes';
import { remediosEmFalta } from './remedios';
import type { TotaisDaSaude } from '@/lib/padroes';
import MapaDinamico, { verNoMapa } from './MapaDinamico';


const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const SEMANAS = 8;
// sem isto, quem mora num distrito só achava o próprio lugar na lista depois que alguém de lá relatasse
const BAIRROS_DAS_UNIDADES = [...new Set(UNIDADES.map((u) => semDistrito(u.bairro)))];
// sem ponto no mapa nem bairro na lista: o ponto de outra unidade do mesmo lugar
const menos = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);

// A semana do posto: em cada dia da semana, quais das últimas 8 semanas tiveram relato de
// atendimento ou de remédio. Responde a pergunta de quem vai sair de casa: "hoje costuma ter?"
function SemanaDoPosto({ relatos, semHoje }: { relatos: Relato[]; semHoje: boolean }) {
  const hoje = hojeIso();
  const h = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  const dias = new Set(relatos.filter(REGRAS.saude![0].filtro).map((r) => r.occurred_on));
  // a data do dia `w` na semana `k` (0 = a mais recente, terminando hoje)
  const data = (w: number, k: number) => menos(hoje, ((h - w + 7) % 7) + 7 * k);
  // "ninguém relatou" ao lado de 3 relatos antigos ou de estrutura: com menos de 3 dias nestas 8 semanas, a grade nada diz
  if ([...dias].filter((d) => d >= menos(hoje, SEMANAS * 7 - 1)).length < 3) return null;
  const fim = [...dias].some((d) => d >= menos(hoje, SEMANAS * 7 - 1) && [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  const linhas = (fim ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5]).map((w) => ({ w, marcas: Array.from({ length: SEMANAS }, (_, i) => dias.has(data(w, SEMANAS - 1 - i))) }));
  const hojeLinha = linhas.find((l) => l.w === h);
  const vezes = hojeLinha?.marcas.filter(Boolean).length ?? 0;
  const fds = h === 0 || h === 6; // sábado e domingo: "dos últimos"
  return (
    <div className="mt-5 rounded-2xl border border-white/8 p-4">
      <p className="text-sm font-semibold">
        {hojeLinha && !semHoje
          ? vezes ? `Hoje é ${DIAS_LONGOS[h]}. Em ${vezes} ${fds ? 'dos últimos' : 'das últimas'} ${SEMANAS} ${DIAS_LONGOS[h]}s houve relato de problema aqui.` : `Hoje é ${DIAS_LONGOS[h]}. Ninguém relatou falta de atendimento ou remédio aqui ${fds ? 'nos últimos' : 'nas últimas'} ${SEMANAS} ${DIAS_LONGOS[h]}s.`
          : `Semana a semana, nas últimas ${SEMANAS}`}
      </p>
      <table className="mt-3 w-full border-separate border-spacing-[3px]">
        <caption className="sr-only">Dias com relato de falta de atendimento ou de remédio, nas últimas {SEMANAS} semanas</caption>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.w} className={l.w === h ? 'text-ink' : 'text-ink-muted'}>
              <th scope="row" className={`w-9 pr-1 text-left text-[0.6875rem] ${l.w === h ? 'font-bold' : 'font-medium'}`}>{DIAS[l.w]}</th>
              {l.marcas.map((m, i) => (
                <td key={i} className="p-0">
                  <span className="sr-only">{data(l.w, SEMANAS - 1 - i).split('-').reverse().join('/')}: {m ? 'houve relato' : 'nenhum relato'}</span>
                  <span
                    aria-hidden="true"
                    title={`${data(l.w, SEMANAS - 1 - i).split('-').reverse().join('/')}${m ? ': houve relato' : ''}`}
                    className={`block h-3.5 rounded-[3px] ${m ? 'bg-(--area)' : l.w === h ? 'bg-white/14' : 'bg-white/6'}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex justify-between pl-10 text-[0.65625rem] text-ink-muted"><span>há {SEMANAS - 1} semanas</span><span>esta semana</span></p>
    </div>
  );
}

// Os relatos da unidade ficam todos no mesmo ponto do mapa: é aqui que se chega a cada um.
function ListaUnidade({ relatos, aoVer }: { relatos: Relato[]; aoVer: (r: Relato) => void }) {
  const [todos, setTodos] = useState(false);
  if (!relatos.length) return <p className="text-sm text-ink-muted">Ninguém relatou nada desta unidade. Se algo não funcionou, conte.</p>;
  return (
    <>
      {(todos ? relatos : relatos.slice(0, 6)).map((r) => <CartaoRelato key={r.id} r={r} aoVer={aoVer} />)}
      {relatos.length > 6 && (
        <button type="button" onClick={() => setTodos((t) => !t)} className="text-xs font-semibold text-amber underline underline-offset-4">
          {todos ? 'Mostrar menos' : `Ver todos os ${relatos.length}`}
        </button>
      )}
    </>
  );
}

// Quem foi lá: das respostas dos últimos 90 dias, se no fim foi atendido no mesmo dia e quanto esperou.
// É a conta de quem relatou um problema (não de todo mundo que foi ao posto), e o texto diz isso.
function QuemFoiLa({ totais }: { totais?: Record<string, Record<string, number>> }) {
  // o servidor só manda a soma, e com 5 respostas ou mais: "2 de 2" e a barra cheia pareciam resultado
  if (!totais) return null;
  const soma = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  const linhas = [
    totais.atendido && { rotulo: 'Atendidos no mesmo dia', n: totais.atendido['Sim, no mesmo dia'] ?? 0, de: soma(totais.atendido) },
    totais.espera && { rotulo: 'Esperaram mais de 3 horas', n: (totais.espera['Mais de 3 horas'] ?? 0) + (totais.espera['Mais de um dia'] ?? 0), de: soma(totais.espera) },
  ].filter((l): l is { rotulo: string; n: number; de: number } => !!l);
  return (
    <div className="mt-5">
      <p className="text-xs font-semibold text-ink-muted">Entre quem relatou problema aqui, nos últimos 90 dias</p>
      <ul className="mt-2 space-y-2">
        {linhas.map((l) => (
          <li key={l.rotulo} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
            <span>{l.rotulo}</span>
            <span className="font-semibold tabular-nums">{l.n} de {l.de}</span>
            <span aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-white/[.07]"><span className="bar block h-full rounded-full bg-(--area)" style={{ width: `${(l.n / l.de) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// carregando ou com a carga falhada, a ficha não mostra contas: "0 relatos" pareceria resposta (e o
// "Mandar a ficha" mandaria isso para o grupo)
function FichaUnidade({ u, relatos, totais, carregando, erro, aoVer, aoFechar }: { u: Unidade; relatos: Relato[]; totais: TotaisDaSaude | null; carregando: boolean; erro: boolean; aoVer: (r: Relato) => void; aoFechar: () => void }) {
  const ok = !carregando && !erro;
  // ao abrir, o foco vai para o nome da unidade (o botão clicado na lista some); só na abertura
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); }, []);
  const recentes = relatos.filter((r) => diasDesde(r.occurred_on) < 90);
  const semMedico = recentes.filter((r) => r.subtype === 'Falta de médico' || r.subtype === 'Falta de especialista').length;
  // citada uma vez só, num posto pequeno, é a consulta de alguém
  const especialidades = contar(recentes, (r) => r.detalhes.especialidade, 4).filter((e) => e.n >= 2);
  const diaHoje = new Date(`${hojeIso()}T12:00:00Z`).getUTCDay();
  const semAtenderHoje = fechadoHoje(u.horario, diaHoje);
  // feriado numa sexta: para quem atende de segunda a sexta, é como domingo
  const noFeriado = !semAtenderHoje && ehFeriado(hojeIso()) ? fechadoHoje(u.horario, 0) : null;
  // fim de semana e feriado já têm o aviso deles; no feriado, a lista não diz se abre
  const [hh, mm] = horaNoCrato().split(':').map(Number);
  const agora = semAtenderHoje || ehFeriado(hojeIso()) ? null : agoraNaUnidade(u.horario, diaHoje, hh * 60 + mm);
  const emFalta = remediosEmFalta(relatos).map((g) => g.nome);
  const deHoje = relatos.filter((r) => r.occurred_on === hojeIso());
  return (
    <div className="entra-dir">
      <button type="button" onClick={aoFechar} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <Icone d="M15 18l-6-6 6-6" className="size-4" largura={2.4} /> Todas as unidades
      </button>
      <p className="text-sm font-semibold text-(--area-tinta)">{TIPO_UNIDADE[u.tipo]}</p>
      <h3 ref={titulo} tabIndex={-1} className="mt-1 text-2xl font-bold tracking-[-0.02em] outline-none">{u.nome}</h3>
      <p className="mt-1 text-sm text-ink-muted">{u.bairro}{u.tipo === 'hospital' ? '' : ` · Unidade ${u.esfera === 'consorcio' ? 'do Consórcio de Saúde da microrregião' : 'da Prefeitura do Crato'}`}</p>
      {ok && deHoje.length > 0 && <p className="mt-3 text-sm font-semibold">Hoje: {deHoje.length === 1 ? '1 relato' : `${deHoje.length} relatos`}, {[...new Set(deHoje.map((r) => r.subtype.toLowerCase()))].join(', ')}.</p>}
      {/* o mais útil mesmo sem relato nenhum: quando abre, onde fica, para onde ligar */}
      {(u.horario || u.endereco || u.telefone) && (
        <div className="mt-4 rounded-2xl border border-white/8 p-4 text-sm leading-relaxed">
          {semAtenderHoje && <p className="mb-1 font-semibold">Hoje é {DIAS_LONGOS[diaHoje]}: pela lista, esta unidade atende {semAtenderHoje}.</p>}
          {noFeriado && <p className="mb-1 font-semibold">Hoje é feriado: pela lista, esta unidade atende {noFeriado}. Confirme antes de ir.</p>}
          {agora?.texto && <p className="mb-1 font-semibold">{agora.texto}</p>}
          {u.horario && <p>{u.horario}</p>}
          {u.endereco && <p className="text-ink-muted">{u.endereco}</p>}
          {outraFonte(u) && <p className="text-ink-muted">{outraFonte(u)}</p>}
          <div className="mt-1 flex flex-wrap gap-x-5">
            {u.telefone && <a href={`tel:+55${u.telefone.replace(/\D/g, '')}`} className="inline-block py-1 font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">{u.telefone}</a>}
            {/* na porta, às 7h30, com o posto fechado: o relato já chega com a unidade e o tipo */}
            {agora?.aberta && u.tipo !== 'hospital' && !(u.id === CEO && [0, 6].includes(diaHoje)) && <Link href={`/relatar?${new URLSearchParams({ area: 'saude', unidade: u.id, tipo: 'Unidade fechada no horário' })}`} className="inline-block py-1 font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Encontrei fechada</Link>}
            {/* na fila: o relato já chega com a unidade e o tipo */}
            {agora?.aberta && u.tipo === 'usf' && [['Sem médico hoje', 'Falta de médico'], ['Sem ficha', 'Não conseguiu ficha ou vaga'], ['Faltou remédio', 'Falta de remédio']].map(([rotulo, tipo]) => <Link key={tipo} href={`/relatar?${new URLSearchParams({ area: 'saude', unidade: u.id, tipo })}`} className="inline-block py-1 font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">{rotulo}</Link>)}
          </div>
          <p className="mt-1 text-xs text-ink-muted">{u.esfera === 'consorcio' ? 'Do site do Consórcio de Saúde.' : u.tipo === 'hospital' ? 'Do cadastro nacional de saúde (CNES).' : 'Da lista da Prefeitura, de junho de 2026.'} {u.tipo === 'hospital' ? 'Emergência: ligue 192 ou vá direto.' : 'Vale ligar antes de ir.'}</p>
        </div>
      )}
      {u.esfera === 'consorcio' && <p className="mt-3 text-sm leading-relaxed text-ink-muted">Primeiro passa pelo posto: ele encaminha, e o município agenda. Leve documento com foto, Cartão SUS e a guia; sem documento, o exame é remarcado. Colonoscopia: vá à Policlínica 72 horas antes, para a consulta de enfermagem e o preparo. Colonoscopia, retossigmoidoscopia, endoscopia, tomografia com contraste e pequenos procedimentos só com acompanhante maior de 18 anos. <a href="https://cpsmcrato.ce.gov.br/secretaria/6" target="_blank" rel="noopener noreferrer" className="text-xs underline decoration-white/25 underline-offset-4 hover:decoration-current">Consórcio de Saúde.</a></p>}
      {erro && <p role="alert" className="mt-5 text-sm">Não deu para carregar os relatos desta unidade agora. Tente de novo em instantes.</p>}
      {carregando && <div className="shimmer mt-5 h-20 rounded-2xl" />}
      {ok && !relatos.length && <p className="mt-5 text-sm text-ink-muted">{ehDomiciliar('saude', '', u.nome) ? `${/ponto de apoio/i.test(u.nome) ? 'Relatos deste ponto de apoio não aparecem aqui: num lugar tão pequeno, apontariam quem foi atendido.' : 'Relatos desta equipe não aparecem aqui: o lugar seria a casa de quem está doente.'} Quando há algum, só o total do mês aparece, mais abaixo na página.` : 'Ainda sem relatos desta unidade. Foi lá e faltou algo? Conte aqui: ' + (u.tipo === 'hospital' ? 'é assim que a página começa a mostrar o que falta nesta unidade.' : 'é assim que a página começa a responder se hoje costuma ter.')}</p>}
      {!u.ponto && <p className="mt-3 text-xs text-ink-muted">Esta unidade ainda não tem ponto no mapa.</p>}
      {ok && relatos.length > 0 && <><dl className="mt-5 grid grid-cols-3 gap-2">
        {[[recentes.length === 1 ? 'relato em 90 dias' : 'relatos em 90 dias', recentes.length], ['sem médico ou especialista', semMedico], ['em aberto, de qualquer data', relatos.filter((r) => aberto(r)).length]].map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse rounded-2xl border border-white/8 bg-white/[.03] p-3">
            <dt className="mt-1 text-[0.6875rem] leading-tight text-ink-muted">{k}</dt>
            <dd className="text-2xl font-bold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {emFalta.length > 0 && <p className="mt-3 text-sm"><span className="font-semibold">Em falta aqui, nos últimos 30 dias:</span> {emFalta.join(', ')}.</p>}
      {/* quem chega pelo link de uma ficha nem passa pelo topo da página: isto não pode parecer dado oficial */}
      <p className="mt-2 text-xs text-ink-muted">Contado do que moradores relataram; ninguém confere cada relato.</p>
      <QuemFoiLa totais={totais?.unidades[u.nome]} />
      {/* com um ou dois relatos, a semana inteira dizia "ninguém relatou" sobre um posto de que quase não se sabe nada */}
      <SemanaDoPosto relatos={relatos} semHoje={!!semAtenderHoje} />
      {especialidades.length > 0 && (
        <p className="mt-4 text-xs text-ink-muted">Mais citadas: {especialidades.map((e) => `${e.rotulo} (${e.n})`).join(' · ')}</p>
      )}</>}
      <Link href={`/relatar?area=saude&unidade=${u.id}`} className="btn-area mt-5">
        <Icone d="M12 5v14M5 12h14" className="size-4" largura={2.6} /> Relatar problema nesta unidade
      </Link>
      {/* com os relatos ainda chegando (ou sem carregar), a ficha diria "0 relatos" e o compartilhar mandaria isso */}
      {ok && relatos.length > 0 && <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {relatos.some(aberto) && <LinkCobrar area="saude" unidade={u.id} nomeUnidade={u.nome} />}
        {/* só relato antigo: mandaria "0 relatos nos últimos 90 dias", que soa como posto sem problema */}
        {recentes.length > 0 && <Compartilhar
          caminho={`/saude?u=${u.id}#${u.id}`}
          rotulo="Mandar a ficha desta unidade"
          texto={`${u.nome}: ${recentes.length} ${recentes.length === 1 ? 'relato' : 'relatos'} de moradores nos últimos 90 dias${semMedico ? `, ${semMedico} de falta de médico ou especialista` : ''}. Alerta Cariri:`}
        />}
      </div>}
      <div className="mt-6 space-y-2">
        {carregando ? <Carregando erro={erro} className="h-24" /> : ok && relatos.length > 0 && <ListaUnidade relatos={relatos} aoVer={aoVer} />}
      </div>
      <p className="mt-6 text-xs font-semibold text-ink-muted">Quem responde por esta unidade</p>
      <div className="mt-2 grid gap-2">
        {responsavelDaUnidade(u).map((o, i) => <OrgaoCartao key={o} id={o} compacto destaque={i === 0} />)}
      </div>
    </div>
  );
}

// A mesma regra da ficha: no feriado, só o que atende 24 horas
function abertaAgora(u: Unidade) {
  const [hh, mm] = horaNoCrato().split(':').map(Number);
  const dia = new Date(`${hojeIso()}T12:00:00Z`).getUTCDay();
  // a lista põe o CEO aberto no fim de semana; a Carta de Serviços, só a urgência do sábado de manhã. Na dúvida, fica fora do filtro
  if (u.id === CEO && (dia === 0 || dia === 6)) return false;
  const r = agoraNaUnidade(u.horario, dia, hh * 60 + mm);
  return !!r?.aberta && (!ehFeriado(hojeIso()) || /^24 horas/i.test(u.horario ?? ''));
}

function RemediosEmFalta({ lista: toda }: { lista: ReturnType<typeof remediosEmFalta> }) {
  // com 10 em falta, ficavam 8, e os dois últimos em ordem alfabética sumiam sem aviso
  const [todos, setTodos] = useState(false);
  const lista = todos ? toda : toda.slice(0, 8);
  if (!lista.length) return <p className="text-sm text-ink-muted">Nenhum remédio ou vacina segue em falta nos últimos 30 dias, a partir de 2 relatos do mesmo lugar.</p>;
  return (
    <>
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {lista.map(({ nome, onde }) => {
        const alvo = onde[0][1].alvo;
        return (
          <li key={nome} className="card min-w-0 p-5">
            <p className="text-base font-semibold">{nome}</p>
            <p className="mt-0.5 text-xs font-semibold text-(--area-tinta)">Faltou em {onde.length} {onde.length === 1 ? 'lugar' : 'lugares'}</p>
            <ul className="mt-3 space-y-1.5 text-xs">
              {onde.slice(0, 4).map(([lugar, l]) => (
                <li key={lugar} className="flex justify-between gap-3"><span className="min-w-0 truncate">{lugar}</span><span className="shrink-0 text-ink-muted">{haQuanto(l.alvo.occurred_on)}</span></li>
              ))}
              {onde.length > 4 && <li><details><summary className="cursor-pointer text-ink-muted pointer-coarse:py-2">e mais {onde.length - 4}</summary><ul className="mt-1.5 space-y-1.5">{onde.slice(4).map(([lugar, l]) => <li key={lugar} className="flex justify-between gap-3"><span className="min-w-0 truncate">{lugar}</span><span className="shrink-0 text-ink-muted">{haQuanto(l.alvo.occurred_on)}</span></li>)}</ul></details></li>}
            </ul>
            {/* o voto vale para o relato mais recente, e o cartão diz de onde: quem foi buscar sabe se chegou */}
            <p className="mt-4 text-xs font-semibold">{onde[0][0]}:</p>
            <VotoSituacao key={alvo.id} id={alvo.id} continua="Ainda falta" resolveu="Já chegou" className="mt-1.5" />
          </li>
        );
      })}
    </ul>
    {!todos && toda.length > 8 && <button type="button" onClick={() => setTodos(true)} className="btn-secondary mt-4">Ver {toda.length === 9 ? 'o outro' : `os outros ${toda.length - 8}`}</button>}
    </>
  );
}

// A busca de posto mora aqui, com o próprio estado: cada letra digitada refaz só esta lista, não a
// página toda (no Android barato, a página inteira a cada letra travava a digitação).
function ListaUnidades({ mesPorUnidade, aoEscolher }: { mesPorUnidade: Map<string, Relato[]>; aoEscolher: (id: string) => void }) {
  const [soAbertas, setSoAbertas] = useState(false);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [aqui, setAqui] = useState<{ lat: number; lng: number } | null>(null);
  const [avisoAqui, setAvisoAqui] = useState('');
  function localizar() {
    if (!('geolocation' in navigator) || !window.isSecureContext) return setAvisoAqui('Este navegador não oferece localização aqui.');
    setAvisoAqui('Procurando onde você está…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setAqui({ lat: p.coords.latitude, lng: p.coords.longitude }); setAvisoAqui(''); },
      (e) => setAvisoAqui(e.code === e.PERMISSION_DENIED ? 'Permissão negada. Libere a localização no navegador para ordenar por distância.' : 'Não deu para saber onde você está agora. Tente de novo.'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }
  // sem ponto no mapa, a conta é pelo centro do bairro (e a lista diz isso): uma USF sem ponto não é a mais longe
  const longe = useCallback((u: Unidade) => { const p = u.ponto ?? acharBairro(semDistrito(u.bairro))?.center ?? PONTO_DO_LUGAR.get(u.bairro); return aqui && p ? metros(aqui, { lng: p[0], lat: p[1] }) : Infinity; }, [aqui]);
  // as com relato nos últimos 30 dias primeiro, sempre em ordem alfabética: por quantidade seria ranking de bairro (a maioria dos postos tem nome de bairro)
  const lista = useMemo(() => {
    const achou = buscaUnidade(busca);
    return UNIDADES.filter((u) => (!tipo || u.tipo === tipo) && achou(u) && (!soAbertas || abertaAgora(u)))
      .map((u) => ({ u, n: mesPorUnidade.get(u.nome)?.length ?? 0 }))
      .sort((a, b) => (aqui ? longe(a.u) - longe(b.u) : 0) || Number(b.n > 0) - Number(a.n > 0) || a.u.nome.localeCompare(b.u.nome, 'pt-BR'))
      .map(({ u }) => u);
  }, [busca, tipo, soAbertas, mesPorUnidade, aqui, longe]);
  return (
    <>
      <label htmlFor="busca-posto" className="sr-only">Buscar unidade</label>
      <div className="relative">
        <Icone d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.3-4.3" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
        <input id="busca-posto" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Posto ou bairro" className="field !mt-0 !pl-10" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[['', 'Todas'], ...Object.entries(TIPOS_UNIDADE)].map(([id, rotulo]) => (
          <button key={id} type="button" aria-pressed={tipo === id} onClick={() => setTipo(id)} className={`rounded-full px-3 py-1.5 text-[0.6875rem] font-semibold transition-colors pointer-coarse:py-2.5 ${tipo === id ? 'bg-(--area) text-on-vivid' : 'bg-white/6 text-ink-muted hover:text-ink'}`}>{rotulo}</button>
        ))}
        <button type="button" aria-pressed={soAbertas} onClick={() => setSoAbertas(!soAbertas)} className={`rounded-full px-3 py-1.5 text-[0.6875rem] font-semibold transition-colors pointer-coarse:py-2.5 ${soAbertas ? 'bg-(--area) text-on-vivid' : 'bg-white/6 text-ink-muted hover:text-ink'}`}>Abertas agora</button>
      </div>
      {/* às 22h, "emergência" e "upa" terminavam no telefone de uma repartição */}
      {/emerg|urgen|\bupa\b|samu|socorro/i.test(busca) && <p role="status" className="mt-3 rounded-2xl border border-(--area)/35 bg-(--area)/10 p-3 text-sm leading-relaxed">É urgência? Ligue <a href="tel:192" className="font-semibold underline underline-offset-4">192</a>, o SAMU. A lista não tem UPA: abaixo estão os hospitais. Confirme por telefone qual atende urgência pelo SUS.</p>}
      {soAbertas && <p className="mt-3 text-xs text-ink-muted">Pelo horário da lista da Prefeitura (nos hospitais, do cadastro nacional, o CNES). Vale ligar antes de ir.</p>}
      <div className="mt-3">
        <button type="button" onClick={localizar} className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">{aqui ? 'Atualizar a distância' : 'Ver as mais perto de mim'}</button>
        <p role="status" className="text-xs text-ink-muted">{avisoAqui || (aqui ? 'Em linha reta. “Pelo bairro” é a conta até o bairro, quando a unidade não tem ponto no mapa; as “sem distância” ficam no fim. A mais perto pode não ser a que atende a sua rua: vale ligar antes. Sua localização fica neste aparelho.' : '')}</p>
      </div>
      <ul className="mt-4 max-h-[52dvh] space-y-1 overflow-y-auto overscroll-contain pr-1">
        {lista.map((x) => {
          const mes = mesPorUnidade.get(x.nome) ?? [];
          return (
            <li key={x.id}>
              <button type="button" data-unidade={x.id} onClick={() => aoEscolher(x.id)} className="group flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-white/[.05]">
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${mes.length ? 'bg-(--area)' : 'border border-white/25'}`} />
                <span className="min-w-0 flex-1 basis-40">
                  {/* 37 das 57 unidades tinham o nome cortado em 360 px, e quem tinha relato perdia o bairro */}
                  <span className="line-clamp-2 block text-sm font-medium">{x.nome}</span>
                  <span className="block truncate text-xs text-ink-muted">{aqui ? (longe(x) < Infinity ? `${x.ponto ? distancia(longe(x)) : `${distancia(Math.max(longe(x), 500))}, pelo bairro`} · ` : 'sem distância · ') : ''}{x.bairro}</span>
                  {mes[0] && <span className="block truncate text-xs text-ink-muted">{mes[0].subtype} · {haQuanto(mes[0].occurred_on)}</span>}
                </span>
                {mes.length > 0 && <span className="shrink-0 text-xs font-semibold tabular-nums text-(--area-tinta)">{mes.length} em 30 dias</span>}
              </button>
            </li>
          );
        })}
        {!lista.length && <li className="px-3 py-4 text-sm text-ink-muted">{tipo && UNIDADES.some(buscaUnidade(busca))
          ? <>Nenhuma neste filtro. <button type="button" onClick={() => setTipo('')} className="font-semibold underline decoration-white/25 underline-offset-4 pointer-coarse:py-2.5">Procurar em todas as unidades</button></>
          : <>Nenhuma unidade com esse nome. O posto que atende o seu bairro pode ficar no bairro vizinho: pergunte na Secretaria de Saúde, <a href={ORGAOS.saudeMunicipal.href} className="font-semibold underline decoration-white/25 underline-offset-4">{ORGAOS.saudeMunicipal.contato}</a>.</>}</li>}
      </ul>
    </>
  );
}

// Tudo o que vem depois das unidades: só se refaz quando os relatos mudam (abrir uma unidade ou tocar
// em "ver no mapa" não recalcula padrões, remédios e prazos)
const AbaixoDasUnidades = memo(function AbaixoDasUnidades({ relatos, protegidos, totais, erro, ver }: { relatos: Relato[] | null; protegidos: Relato[]; totais: TotaisDaSaude | null; erro: boolean; ver: (r: Relato) => void }) {
  const noventa = useMemo(() => (relatos ?? []).filter((r) => diasDesde(r.occurred_on) < 90), [relatos]);
  const noMes = protegidos.filter((r) => r.occurred_on.startsWith(hojeIso().slice(0, 7))).length;
  // com poucos relatos, as contas não dizem nada e "nenhum" soaria como resposta sobre o posto
  // as contas daqui são de 90 dias: seis relatos de quatro meses atrás davam quatro caixas de "sem dados"
  const poucos = (!!relatos && noventa.length < 5) || (erro && !relatos);
  const remedios = useMemo(() => remediosEmFalta(relatos ?? []), [relatos]);
  // "Insulína", "insulina" e "Losartana 50mg" e "Losartana" são uma barra só, com a primeira grafia escrita
  const grafiaRemedio = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of noventa) { const n = nomeRemedio(r.detalhes.remedio), k = chaveRemedio(n); if (n && k && !m.has(k)) m.set(k, n); }
    return m;
  }, [noventa]);
  return (
    <>
      {/* com erro de carga, o aviso já está no topo */}
      {(relatos ? relatos.length > 0 : !erro) && <Secao rotulo="Seu bairro" titulo="No seu bairro">
        {relatos ? <NoSeuBairro relatos={relatos} aoVer={ver} extras={BAIRROS_DAS_UNIDADES} vazio="Ninguém relatou problema de saúde em aberto no seu bairro." /> : <Carregando erro={erro} className="h-16" />}
      </Secao>}

      {poucos && noMes > 0 && <p className="mx-auto max-w-6xl px-5 pt-10 text-sm text-ink-muted">Este mês, {noMes === 1 ? '1 relato' : `${noMes} relatos`} de transporte de paciente ou atendimento em casa, sem lugar nem dia: o lugar seria a casa de quem está doente.</p>}

      {/* quatro relatos na cidade, dois de insulina no mesmo posto: as contas ainda não dizem nada, mas isto diz */}
      {(!poucos || remedios.length > 0) && <Secao rotulo="Remédios" titulo="Remédio e vacina em falta, posto por posto" texto="Nos últimos 30 dias, a partir de 2 relatos do mesmo remédio no mesmo lugar: citado uma vez só, o nome e o lugar juntos poderiam dizer quem foi buscar. Antes de sair de casa, veja se o seu posto aparece; o remédio pode estar em outra unidade.">
        {relatos ? <RemediosEmFalta lista={remedios} /> : <Carregando erro={erro} className="h-32" />}
      </Secao>}

      {!poucos && <>
      <Secao rotulo="Padrões" titulo="O que se repete" texto="Unidades onde o mesmo problema volta no mesmo dia da semana, nas últimas 8 semanas. É o histórico que vale levar à Secretaria de Saúde.">
        {relatos ? <PadroesDaArea area="saude" relatos={relatos} vazio="Nada se repetiu ainda: é preciso o mesmo problema na mesma unidade, no mesmo dia da semana, em pelo menos 3 semanas." /> : <Carregando erro={erro} className="h-32" />}
      </Secao>

      <Secao rotulo="Últimos 90 dias" titulo="O que mais falta" texto="Contado a partir das respostas de quem relatou. Remédio e especialidade só entram quando ao menos dois relatos do mesmo lugar citam o mesmo; nunca doença ou diagnóstico.">
        {relatos ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            ['Tipo de problema', contar(noventa, (r) => r.subtype)],
            ['Especialidade', contar(noventa, (r) => r.detalhes.especialidade).filter((l) => l.n >= 2)],
            ['Remédio ou vacina', contar(noventa, (r) => grafiaRemedio.get(chaveRemedio(r.detalhes.remedio) ?? '')).filter((l) => l.n >= 2)],
            ['No fim, foi atendido?', Object.entries(totais?.cidade.atendido ?? {}).map(([rotulo, n]) => ({ rotulo, n })).sort((a, b) => b.n - a.n)],
          ].filter(([, linhas]) => (linhas as unknown[]).length > 0).map(([titulo, linhas]) => (
            <div key={titulo as string} className="card min-w-0 p-6 [overflow-wrap:anywhere]">
              <h3 className="mb-5 text-base font-semibold">{titulo as string}</h3>
              <Barras linhas={linhas as { rotulo: string; n: number }[]} />
            </div>
          ))}
        </div> : <Carregando erro={erro} className="h-56" />}
        {/* o número sem lugar nem dia: é o que dá para mostrar sem apontar a casa de ninguém */}
        {noMes > 0 && <p className="mt-4 text-sm text-ink-muted">Este mês, {noMes === 1 ? '1 relato' : `${noMes} relatos`} de transporte de paciente ou atendimento em casa. Não {noMes === 1 ? 'aparece' : 'aparecem'} no mapa nem nas listas: o lugar seria a casa de quem está doente.</p>}
      </Secao>

      <Secao rotulo="Prazo" titulo="Quanto tempo leva para resolver" texto="Do relato até o problema ser resolvido, entre os casos já resolvidos.">
        {relatos ? <TempoDeResposta relatos={relatos} grupo={(r) => AREAS.saude.categorias[r.category as keyof typeof AREAS.saude.categorias]?.label} ordem={Object.values(AREAS.saude.categorias).map((c) => c.label)} vazio="Ainda não há casos resolvidos para medir." /> : <Carregando erro={erro} className="h-24" />}
      </Secao>

      </>}

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Saúde tem mais de um dono. O posto é da Prefeitura." texto="O SUS é um sistema nacional, e cada unidade tem quem responda por ela. Reclamar no lugar certo encurta o caminho.">
        <EscadaReclamacao area="saude" passos={[
          { orgao: 'saudeMunicipal', quando: 'Primeiro: a Secretaria Municipal de Saúde, que cuida de posto, CAPS, centros de especialidades, Zoonoses e farmácia do posto.' },
          { orgao: 'ouvidoria', quando: 'Sem resposta: Ouvidoria da Prefeitura, que tem 30 dias para responder.' },
          { orgao: 'sus136', quando: 'Também vale o 136: telefone do governo federal, que passa a reclamação a quem cuida da unidade.' },
          { orgao: 'defensoria', quando: 'Tratamento ou remédio negado: a Defensoria cobra na Justiça, de graça.' },
        ]} />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[
            { esfera: 'Consórcio da região', quem: 'Consórcio de Saúde da Microrregião do Crato', o: 'Administra a Policlínica Aderson Tavares Bezerra e o transporte de pacientes para consulta ou exame em outra cidade da região.', orgao: 'consorcio' as const },
            { esfera: 'Estado', quem: 'Secretaria da Saúde do Ceará', o: 'A parte do Estado no SUS. O SAMU do Crato é do Estado. A ouvidoria recebe reclamação sobre o que é estadual.', orgao: 'sesa' as const },
          ].map((x) => (
            <div key={x.esfera} className="card flex flex-col p-6">
              <p className="text-sm font-semibold text-(--area-tinta)">{x.esfera}</p>
              <p className="mt-2 text-lg font-semibold">{x.quem}</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">{x.o}</p>
              <div className="mt-4"><OrgaoCartao id={x.orgao} compacto /></div>
            </div>
          ))}
        </div>
      </Secao>
    </>
  );
});

export default function PaginaSaude() {
  const { relatos, protegidos, totais, erro } = useRelatos('saude');
  const [escolhida, setEscolhida] = useState('');
  const escolhidaRef = useRef('');
  // tocar num relato leva até o mapa: no celular ele fica embaixo da lista; no computador ele só
  // acompanha a rolagem dentro da seção das unidades, e das seções de baixo fica fora da tela.
  // O foco do mapa vai por aviso (verNoMapa): não refaz a página.
  const ver = useCallback((r: Relato) => {
    verNoMapa(r.id);
    const mapa = document.getElementById('mapa-saude');
    const b = mapa?.getBoundingClientRect();
    if (b && !mapa!.querySelector('[data-sem-mapa]') && (innerWidth < 1024 || b.top < 0 || b.bottom > innerHeight)) mapa!.scrollIntoView({ behavior: comportamento(), block: 'center' });
  }, []);
  // ao fechar, o foco volta para a unidade na lista (teclado e leitor de tela não se perdem), também pelo "voltar"
  const empurrou = useRef(false);
  const fechar = useCallback(() => {
    const antes = escolhidaRef.current;
    if (!antes) return;
    escolhidaRef.current = '';
    setEscolhida('');
    requestAnimationFrame(() => (document.querySelector<HTMLElement>(`[data-unidade="${antes}"]`) ?? document.getElementById('busca-posto'))?.focus());
  }, []);
  // tocar numa unidade do mapa abre a ficha dela, que no celular fica acima do mapa
  const escolherUnidade = useCallback((id: string) => {
    const antes = escolhidaRef.current;
    if (id === antes) return; // o mesmo marcador de novo: nem um passo a mais no histórico
    // o ?u= do link que chegou é da primeira ficha: copiado da barra depois de trocar, a prévia dizia a unidade errada
    const sem = () => { const q = new URLSearchParams(location.search); q.delete('u'); const t = q.toString(); return location.pathname + (t ? `?${t}` : ''); };
    if (!id) {
      // fechar desfaz o passo que abrir empurrou: senão cada ficha aberta deixava um "voltar" que não faz nada.
      // O popstate fecha a ficha e devolve o foco. Chegou pelo link (sem passo nosso): só tira a âncora.
      if (empurrou.current && location.hash === `#${antes}`) { empurrou.current = false; history.back(); return; }
      history.replaceState(history.state, '', sem());
      fechar();
      return;
    }
    escolhidaRef.current = id;
    setEscolhida(id);
    // abrir empurra um passo: o "voltar" do celular fecha a ficha (pelo hashchange) em vez de sair da página.
    // Com uma ficha já aberta (outro marcador), troca o passo em vez de empilhar
    if (antes) history.replaceState(history.state, '', `${sem()}#${id}`);
    else { history.pushState(history.state, '', `${sem()}#${id}`); empurrou.current = true; }
    if (innerWidth < 1024) requestAnimationFrame(() => document.getElementById('ficha-unidade')?.scrollIntoView({ behavior: comportamento(), block: 'start' }));
  }, [fechar]);

  // /saude#id-da-unidade abre a ficha (é o link que "Mandar a ficha" manda)
  useEffect(() => {
    const abrir = (inicio: boolean) => {
      let id = '';
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* link cortado no meio de um %: ignora */ }
      // /saude?u=id sem a âncora (o endereço oficial da ficha, o que fica na prévia): também abre
      if (!id && inicio) id = new URLSearchParams(location.search).get('u') ?? '';
      // só abre ou fecha por link de unidade (ou sem âncora); "#quem-resolve" e afins não mexem na ficha
      if (!id) { empurrou.current = false; fechar(); }
      else if (UNIDADES.some((x) => x.id === id)) {
        escolhidaRef.current = id;
        setEscolhida(id);
        // quem chega pelo link do WhatsApp vê a ficha, não o topo da página
        if (inicio) requestAnimationFrame(() => document.getElementById('ficha-unidade')?.scrollIntoView({ block: 'start' }));
      }
    };
    abrir(true);
    const mudou = () => abrir(false);
    addEventListener('hashchange', mudou);
    addEventListener('popstate', mudou);
    return () => { removeEventListener('hashchange', mudou); removeEventListener('popstate', mudou); };
  }, [fechar]);

  const porUnidade = useMemo(() => {
    const m = new Map<string, Relato[]>();
    for (const r of relatos ?? []) if (r.detalhes.unidade) { const k = unidadePorNome(r.detalhes.unidade)?.nome ?? r.detalhes.unidade; const l = m.get(k); if (l) l.push(r); else m.set(k, [r]); }
    return m;
  }, [relatos]);
  // os relatos do último mês de cada unidade, calculados uma vez (lista, ordem e mapa usam os mesmos)
  const mesPorUnidade = useMemo(() => new Map([...porUnidade].map(([k, rs]) => [k, rs.filter((r) => diasDesde(r.occurred_on) < 30)] as const)), [porUnidade]);
  const pontos = useMemo(
    () => UNIDADES.filter((u) => u.ponto).map((u) => ({ id: u.id, nome: u.nome, lng: u.ponto![0], lat: u.ponto![1], n: mesPorUnidade.get(u.nome)?.length ?? 0 })),
    [mesPorUnidade],
  );
  const u = UNIDADES.find((x) => x.id === escolhida);
  const comProblema = UNIDADES.filter((x) => mesPorUnidade.get(x.nome)?.length).length;

  return (
    <PaginaArea area="saude">
      <CabecalhoArea
        area="saude"
        erro={erro}
        atalho={<a href="#unidades" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Procurar meu posto</a>}
        titulo={<>Seu posto está <span className="t-pulso" data-bate={UNIDADES.some((x) => mesPorUnidade.get(x.nome)?.some(aberto)) || undefined}>funcionando</span>?</>}
        texto="Faltou médico, a consulta foi desmarcada, não tinha remédio? Cada unidade de saúde do Crato tem a sua ficha, com o que os moradores relataram e a quem cobrar."
        aoVivo={relatos && !relatos.length ? `Ainda sem relatos${protegidos.length ? ' por unidade' : ''}. As unidades e os telefones abaixo já valem.` : relatos && !comProblema ? 'Ninguém relatou problema em unidade nos últimos 30 dias.' : relatos ? `${comProblema} ${comProblema === 1 ? 'unidade' : 'unidades'} com relato nos últimos 30 dias` : 'carregando…'}
      />
      <AlertaRisco itens={[{ texto: 'Urgência ou emergência?', numero: '192', quem: 'o SAMU' }, { texto: 'Crise emocional ou pensamento de suicídio?', numero: '188', quem: 'o CVV, 24 horas, de graça' }]} />
      <Secao id="unidades" rotulo="Unidades" titulo="Procure a sua unidade" texto="A lista é a da Prefeitura, mais os hospitais e a Policlínica. No mapa, quanto maior o círculo, mais relatos nos últimos 30 dias.">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div id="ficha-unidade" className="card min-w-0 p-5">
            {u && <FichaUnidade totais={totais} key={u.id} u={u} relatos={porUnidade.get(u.nome) ?? []} carregando={relatos === null && !erro} erro={erro} aoVer={ver} aoFechar={() => escolherUnidade('')} />}
            {/* a lista segue montada debaixo da ficha: ao fechar, a busca e o filtro continuam como estavam */}
            <div hidden={!!u}><ListaUnidades mesPorUnidade={mesPorUnidade} aoEscolher={escolherUnidade} /></div>
          </div>
          <div id="mapa-saude" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            {/* carregamento sob demanda e aviso no lugar do mapa que falhar (ver MapaDinamico) */}
            <MapaDinamico relatos={relatos} erro={erro} area="saude" unidades={pontos} aoEscolherUnidade={escolherUnidade} focoUnidade={escolhida} className="h-[52dvh] min-h-[380px] lg:h-[70dvh]" />
          </div>
        </div>
      </Secao>

      <PerguntasRapidas itens={[
        { pergunta: 'Faltou remédio no posto. E agora?', resposta: <>Tente a <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/81" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Farmácia Central</a>, Rua Sete de Setembro, 150, São Miguel: atende todo o Crato, de graça, com a receita em duas vias, documento com foto, CPF e Cartão SUS. A Farmácia Popular também dá de graça remédio para pressão alta, diabetes, asma, osteoporose, colesterol alto, rinite, Parkinson, glaucoma e anticoncepção, fralda geriátrica para incontinência e absorvente, em farmácia credenciada: leve documento com foto, CPF e receita válida, do SUS ou particular. Não pode ir? Outra pessoa pode retirar, com procuração pública ou particular com firma reconhecida ou assinatura eletrônica.</>, fonte: 'Farmácia Popular.', href: 'https://www.gov.br/saude/farmaciapopular' },
        { pergunta: 'Não tem médico hoje. O que o posto deve fazer?', resposta: 'Mesmo com dificuldade temporária, a direção e a equipe devem acolher, dar informações claras e encaminhar você, sem discriminação nem privilégio. Pergunte para onde ir.', fonte: 'Portaria de Consolidação 1/2017, art. 3º, § 5º.', href: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2017/prc0001_03_10_2017.html' },
        { pergunta: 'É urgência e dizem que aqui não atende?', resposta: 'Na urgência ou emergência, qualquer serviço de saúde deve receber, cuidar e encaminhar se precisar. Com risco de vida ou lesão grave, a remoção para outro serviço deve ser em tempo hábil e segura. Na dúvida, 192.', fonte: 'Portaria de Consolidação 1/2017, art. 3º, §§ 2º e 3º.', href: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2017/prc0001_03_10_2017.html' },
        { pergunta: 'Estou sem Cartão SUS ou CPF. Podem negar?', resposta: 'Não, se outro documento válido identificar você, e o cadastro pode ser feito depois. Na urgência, a falta de documento também não impede.', fonte: 'Portaria de Consolidação 1/2017, art. 265.', href: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2017/prc0001_03_10_2017.html' },
        { pergunta: 'Moro fora da área do posto. Podem me mandar embora?', resposta: 'O posto deve ouvir e avaliar você mesmo de fora da área, e encaminhar conforme a necessidade. Perto da entrada devem estar afixados o horário, o mapa com a cobertura de cada equipe, os serviços e as escalas. E deve haver como registrar reclamação: livro, caixa ou canal eletrônico.', fonte: 'Portaria 2.436/2017, item 3.3.', href: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2017/prt2436_22_09_2017.html' },
        { pergunta: 'Primeira vez no posto: o que levar?', resposta: 'Para se cadastrar no posto mais perto de casa: CPF, RG, comprovante de endereço e Cartão SUS. O atendimento é agendado; na urgência, há triagem por prioridade.', fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/223' },
        { pergunta: 'Dor de dente à noite ou no sábado?', resposta: 'Urgência de dentista no Centro de Especialidades, Rua José Marrocos, 570, Pinto Madeira: de segunda a sexta, das 17h às 21h, e no sábado, das 7h30 às 11h30.', fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/219' },
        { pergunta: 'Remédio controlado ou de alto custo: onde pedir?', resposta: <>Na Farmácia Central, Rua Sete de Setembro, 150, São Miguel, de graça. Controlado: documento com foto, CPF, Cartão SUS e receita de até 30 dias; atendimento em até 15 dias úteis depois do cadastro. <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/80" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Alto custo</a>: pedido presencial, com receita, formulário e laudo do médico, documentos, comprovante de residência e exames, em 10 a 40 dias corridos.</>, fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/81' },
        { pergunta: 'Quem tem prioridade na fila?', resposta: 'Pessoa com deficiência ou autismo, 60 anos ou mais, grávida, quem amamenta, quem leva criança de colo, pessoa obesa e quem anda com dificuldade. Na saúde, mais de 80 anos vêm antes dos demais idosos, fora emergência. Sem fila própria, é logo depois do atendimento em andamento. Doador de sangue vem depois de todos esses, com comprovante de até 120 dias.', fonte: 'Lei 10.048/2000, arts. 1º e 2º; Estatuto da Pessoa Idosa, art. 15, § 7º.', href: 'https://www.planalto.gov.br/ccivil_03/leis/l10048.htm' },
        { pergunta: 'Mulher pode levar acompanhante?', resposta: 'Toda mulher pode levar um adulto da escolha dela em consulta ou exame, sem avisar antes. No centro cirúrgico e na UTI pode haver restrição.', fonte: 'Lei 14.737/2023.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14737.htm' },
        { pergunta: 'Tive uma exposição de risco ao HIV. E agora?', resposta: 'O remédio que previne o HIV depois da exposição, a PEP, deve começar em até 72 horas. No Crato, o Centro Municipal de Infectologia dá sem agendamento: Rua André Cartaxo, 478, Palmeiral, em frente ao SESC, de segunda a sexta, das 7h30 às 17h. Leve documento com foto, CPF e Cartão SUS. Lá também tem teste rápido de HIV, sífilis e hepatites, sem agendamento.', fonte: 'Carta de Serviços da Prefeitura.', href: 'https://servicos.crato.ce.gov.br/carta_servicos/servico/222' },
        { pergunta: 'Câncer tem prazo?', resposta: 'Na suspeita, com pedido do médico, os exames devem sair em até 30 dias. Com o diagnóstico, o primeiro tratamento no SUS começa em até 60 dias.', fonte: 'Lei 12.732/2012, art. 2º.', href: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12732.htm' },
        { pergunta: 'Não tenho como ir à consulta ou exame: quem leva?', resposta: <>O Consórcio tem transporte para quem tem consulta ou exame marcado: <a href="tel:+558820181891" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">(88) 2018-1891</a>. Pela Prefeitura, peça à Secretaria de Saúde, com o agendamento e os documentos seus e do acompanhante: <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/89" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">no mínimo 3 dias antes</a> dentro do município, e o carro busca em casa; 15 dias antes para passagem.</>, fonte: 'Consórcio de Saúde.', href: 'https://cpsmcrato.ce.gov.br/secretaria/7' },
        { pergunta: 'Consulta, exame ou cirurgia: como acompanho a fila?', resposta: <>No posto, o pedido entra no sistema e gera um Protocolo de Acesso: peça e guarde. Pela <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/90" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Central de Regulação</a>, espere o contato dela e depois pegue no posto o Protocolo de Agendamento; mantenha o cadastro em dia no Regula Crato. <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/93" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Cirurgia</a>: leve a AIH ao Setor de Cirurgias da Secretaria de Saúde. No Ceará, a posição na lista de cirurgias eletivas aparece no Saúde Digital, no Ceará App ou no plantão de cirurgia, por ligação ou WhatsApp, de segunda a sexta, das 7h às 18h: (85) 98411-7648.</>, fonte: 'Carta de Serviços; Secretaria da Saúde do Ceará.', href: 'https://www.ce.gov.br/saude/programa-de-cirurgias-eletivas/' },
        { pergunta: 'O tratamento não existe no Crato. Quem ajuda na viagem?', resposta: <>Fica a mais de 50 km e tem dia marcado? O médico do SUS pode pedir ajuda para passagem, alimentação e pernoite, conforme a verba do município. No Crato, vá ao <a href="https://servicos.crato.ce.gov.br/carta_servicos/servico/88" target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">setor de TFD</a> da Secretaria de Saúde, Rua Sete de Setembro, 150, com receita, laudo, Cartão SUS e comprovante de residência, e saia com o comprovante de fila de espera. O agendamento é da regulação estadual.</>, fonte: 'Portaria SAS 55/1999.', href: 'https://bvsms.saude.gov.br/bvs/saudelegis/sas/1999/prt0055_24_02_1999.html' },
      ]} />

      <AbaixoDasUnidades relatos={relatos} protegidos={protegidos} totais={totais} erro={erro} ver={ver} />
    </PaginaArea>
  );
}
