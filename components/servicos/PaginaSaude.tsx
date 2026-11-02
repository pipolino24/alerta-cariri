'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import CarregandoMapa from '../CarregandoMapa';
import OrgaoCartao from '../relato/OrgaoCartao';
import { TIPOS_UNIDADE, UNIDADES, type Unidade } from '@/lib/unidades-saude';
import type { OrgaoId } from '@/lib/areas';
import { Barras, CabecalhoArea, CartaoRelato, Compartilhar, EscadaReclamacao, Icone, PaginaArea, Secao, contar } from './pecas';
import { diasDesde, haQuanto, hojeIso, useRelatos, type Relato } from './useRelatos';
import { PadroesDaArea, REGRAS } from './Padroes';
import type { Foco } from './MapaServico';

const MapaServico = dynamic(() => import('./MapaServico'), { ssr: false, loading: () => <div className="relative h-full min-h-[380px] overflow-hidden rounded-2xl"><CarregandoMapa /></div> });
const normaliza = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Quem responde por cada tipo de unidade (a pessoa não precisa saber a estrutura do SUS).
const responsavel = (u: Unidade): OrgaoId[] =>
  u.esfera === 'estadual' ? ['sesa', 'ceara155'] : u.tipo === 'hospital' ? ['saudeMunicipal', 'sus136'] : ['saudeMunicipal', 'ouvidoria'];

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const SEMANAS = 8;
const menos = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);

// A semana do posto: em cada dia da semana, quais das últimas 8 semanas tiveram relato de
// atendimento ou de remédio. Responde a pergunta de quem vai sair de casa: "hoje costuma ter?"
function SemanaDoPosto({ relatos }: { relatos: Relato[] }) {
  const hoje = hojeIso();
  const h = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  const dias = new Set(relatos.filter(REGRAS.saude![0].filtro).map((r) => r.occurred_on));
  // a data do dia `w` na semana `k` (0 = a mais recente, terminando hoje)
  const data = (w: number, k: number) => menos(hoje, ((h - w + 7) % 7) + 7 * k);
  const fim = [...dias].some((d) => d >= menos(hoje, SEMANAS * 7) && [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  const linhas = (fim ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5]).map((w) => ({ w, marcas: Array.from({ length: SEMANAS }, (_, i) => dias.has(data(w, SEMANAS - 1 - i))) }));
  const hojeLinha = linhas.find((l) => l.w === h);
  const vezes = hojeLinha?.marcas.filter(Boolean).length ?? 0;
  const fds = h === 0 || h === 6; // sábado e domingo: "dos últimos"
  return (
    <div className="mt-5 rounded-2xl border border-white/8 p-4">
      <p className="text-sm font-semibold">
        {hojeLinha
          ? vezes ? `Hoje é ${DIAS_LONGOS[h]}. Em ${vezes} ${fds ? 'dos últimos' : 'das últimas'} ${SEMANAS} ${DIAS_LONGOS[h]}s houve relato de problema aqui.` : `Hoje é ${DIAS_LONGOS[h]}. Nenhum relato ${fds ? 'nos últimos' : 'nas últimas'} ${SEMANAS} ${DIAS_LONGOS[h]}s.`
          : `Semana a semana, nas últimas ${SEMANAS}`}
      </p>
      <table className="mt-3 w-full border-separate border-spacing-[3px]">
        <caption className="sr-only">Dias com relato de falta de atendimento ou de remédio, nas últimas {SEMANAS} semanas</caption>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.w} className={l.w === h ? 'text-ink' : 'text-ink-muted'}>
              <th scope="row" className={`w-9 pr-1 text-left text-[11px] ${l.w === h ? 'font-bold' : 'font-medium'}`}>{DIAS[l.w]}</th>
              {l.marcas.map((m, i) => (
                <td key={i} className="p-0">
                  <span
                    title={`${data(l.w, SEMANAS - 1 - i).split('-').reverse().join('/')}${m ? ': houve relato' : ''}`}
                    className={`celula block h-3.5 rounded-[3px] ${m ? 'bg-(--area)' : l.w === h ? 'bg-white/14' : 'bg-white/6'}`}
                    style={{ animationDelay: `${i * 25}ms` }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex justify-between pl-10 text-[10.5px] text-ink-muted"><span>8 semanas atrás</span><span>esta semana</span></p>
    </div>
  );
}

function FichaUnidade({ u, relatos, aoVer, aoFechar }: { u: Unidade; relatos: Relato[]; aoVer: (r: Relato) => void; aoFechar: () => void }) {
  const recentes = relatos.filter((r) => diasDesde(r.occurred_on) <= 90);
  const semMedico = recentes.filter((r) => r.subtype === 'Falta de médico' || r.subtype === 'Falta de especialista').length;
  const especialidades = contar(recentes, (r) => r.detalhes.especialidade, 4);
  return (
    <div className="entra-dir">
      <button type="button" onClick={aoFechar} className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink">
        <Icone d="M15 18l-6-6 6-6" className="size-4" largura={2.4} /> Todas as unidades
      </button>
      <p className="text-sm font-semibold text-(--area-tinta)">{TIPOS_UNIDADE[u.tipo]}</p>
      <h3 className="mt-1 text-2xl font-bold tracking-[-0.02em]">{u.nome}</h3>
      <p className="mt-1 text-sm text-ink-muted">{u.bairro} · {u.esfera === 'estadual' ? 'Governo do Ceará' : u.tipo === 'hospital' ? 'Hospital' : 'Prefeitura do Crato'}</p>
      <dl className="mt-5 grid grid-cols-3 gap-2">
        {[['relatos em 90 dias', recentes.length], ['sem médico', semMedico], ['em aberto', recentes.filter((r) => !r.resolvido_em).length]].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-white/8 bg-white/[.03] p-3">
            <dd className="text-2xl font-bold tabular-nums">{v}</dd>
            <dt className="mt-1 text-[11px] leading-tight text-ink-muted">{k}</dt>
          </div>
        ))}
      </dl>
      <SemanaDoPosto relatos={relatos} />
      {especialidades.length > 0 && (
        <p className="mt-4 text-xs text-ink-muted">Mais citadas: {especialidades.map((e) => `${e.rotulo} (${e.n})`).join(' · ')}</p>
      )}
      <Link href={`/relatar?area=saude&unidade=${u.id}`} className="btn-area mt-5">
        <Icone d="M12 5v14M5 12h14" className="size-4" largura={2.6} /> Relatar problema nesta unidade
      </Link>
      <div className="mt-3">
        <Compartilhar
          caminho={`/saude#${u.id}`}
          rotulo="Mandar a ficha desta unidade"
          texto={`${u.nome}: ${recentes.length} ${recentes.length === 1 ? 'relato' : 'relatos'} de problema nos últimos 90 dias${semMedico ? `, ${semMedico} de falta de médico` : ''}. Alerta Cariri:`}
        />
      </div>
      <div className="mt-6 space-y-2">
        {relatos.slice(0, 6).map((r) => <CartaoRelato key={r.id} r={r} aoVer={aoVer} />)}
        {!relatos.length && <p className="text-sm text-ink-muted">Nenhum relato desta unidade. Se algo não funcionou, conte.</p>}
      </div>
      <p className="mt-6 text-xs font-semibold text-ink-muted">Quem responde por esta unidade</p>
      <div className="mt-2 grid gap-2">
        {responsavel(u).map((o, i) => <OrgaoCartao key={o} id={o} compacto destaque={i === 0} />)}
      </div>
    </div>
  );
}

export default function PaginaSaude() {
  const { relatos, erro } = useRelatos('saude');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [escolhida, setEscolhida] = useState('');
  const [foco, setFoco] = useState<Foco | null>(null);
  // no celular o mapa fica embaixo da lista: tocar num relato desce até ele
  const ver = (r: Relato) => {
    setFoco((f) => ({ id: r.id, vez: (f?.vez ?? 0) + 1 }));
    if (innerWidth < 1024) document.getElementById('mapa-saude')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  // tocar numa unidade do mapa abre a ficha dela, que no celular fica acima do mapa
  const escolherUnidade = useCallback((id: string) => {
    setEscolhida(id);
    history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search);
    if (innerWidth < 1024) requestAnimationFrame(() => document.getElementById('ficha-unidade')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, []);

  // /saude#id-da-unidade abre a ficha (é o link que "Mandar a ficha" manda)
  useEffect(() => {
    const abrir = () => { const id = decodeURIComponent(location.hash.slice(1)); setEscolhida(UNIDADES.some((x) => x.id === id) ? id : ''); };
    abrir();
    addEventListener('hashchange', abrir);
    return () => removeEventListener('hashchange', abrir);
  }, []);

  const porUnidade = useMemo(() => {
    const m = new Map<string, Relato[]>();
    for (const r of relatos ?? []) if (r.detalhes.unidade) m.set(r.detalhes.unidade, [...(m.get(r.detalhes.unidade) ?? []), r]);
    return m;
  }, [relatos]);
  // unidades com mais relatos no último mês primeiro (o que está acontecendo agora), o resto em ordem alfabética
  const lista = useMemo(() => {
    const q = normaliza(busca.trim());
    const recente = (u: Unidade) => (porUnidade.get(u.nome) ?? []).filter((r) => diasDesde(r.occurred_on) <= 30).length;
    return UNIDADES.filter((u) => (!tipo || u.tipo === tipo) && (!q || normaliza(`${u.nome} ${u.bairro}`).includes(q)))
      .map((u) => ({ u, n: recente(u) }))
      .sort((a, b) => b.n - a.n || a.u.nome.localeCompare(b.u.nome, 'pt-BR'))
      .map(({ u }) => u);
  }, [busca, tipo, porUnidade]);
  const pontos = useMemo(
    () => UNIDADES.filter((u) => u.ponto).map((u) => ({ id: u.id, nome: u.nome, lng: u.ponto![0], lat: u.ponto![1], n: (porUnidade.get(u.nome) ?? []).filter((r) => diasDesde(r.occurred_on) <= 30).length })),
    [porUnidade],
  );
  const u = UNIDADES.find((x) => x.id === escolhida);
  const recentes = (relatos ?? []).filter((r) => diasDesde(r.occurred_on) <= 30);
  const comProblema = new Set(recentes.map((r) => r.detalhes.unidade).filter(Boolean)).size;
  const noventa = (relatos ?? []).filter((r) => diasDesde(r.occurred_on) <= 90);

  return (
    <PaginaArea area="saude">
      <CabecalhoArea
        area="saude"
        erro={erro}
        titulo="Seu posto está funcionando?"
        texto="Faltou médico, a consulta foi desmarcada, não tinha remédio? Cada unidade de saúde do Crato tem a sua ficha, com o que os moradores relataram e a quem cobrar."
        aoVivo={relatos ? `${comProblema} de ${UNIDADES.length} unidades com relato nos últimos 30 dias` : 'carregando…'}
      />

      <Secao rotulo="Unidades" titulo="Procure a sua unidade" texto="A lista é a da Prefeitura, mais os hospitais e a Policlínica. No mapa, quanto maior o círculo, mais relatos no último mês.">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div id="ficha-unidade" className="card min-w-0 scroll-mt-24 p-5">
            {u ? (
              <FichaUnidade key={u.id} u={u} relatos={porUnidade.get(u.nome) ?? []} aoVer={ver} aoFechar={() => escolherUnidade('')} />
            ) : (
              <>
                <label htmlFor="busca-posto" className="sr-only">Buscar unidade</label>
                <div className="relative">
                  <Icone d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.3-4.3" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <input id="busca-posto" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do posto ou bairro" className="field !mt-0 !pl-10" />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[['', 'Todas'], ...Object.entries(TIPOS_UNIDADE)].map(([id, rotulo]) => (
                    <button key={id} type="button" aria-pressed={tipo === id} onClick={() => setTipo(id)} className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${tipo === id ? 'bg-(--area) text-on-vivid' : 'bg-white/6 text-ink-muted hover:text-ink'}`}>{rotulo}</button>
                  ))}
                </div>
                <ul className="mt-4 max-h-[52dvh] space-y-1 overflow-y-auto overscroll-contain pr-1">
                  {lista.map((x) => {
                    const rs = porUnidade.get(x.nome) ?? [];
                    const mes = rs.filter((r) => diasDesde(r.occurred_on) <= 30);
                    return (
                      <li key={x.id}>
                        <button type="button" onClick={() => escolherUnidade(x.id)} className="group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-white/[.05]">
                          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${mes.length ? 'bg-(--area)' : 'border border-white/25'}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{x.nome}</span>
                            <span className="block truncate text-xs text-ink-muted">{mes[0] ? `${mes[0].subtype} · ${haQuanto(mes[0].occurred_on)}` : x.bairro}</span>
                          </span>
                          {mes.length > 0 && <span className="shrink-0 text-xs font-semibold tabular-nums text-(--area-tinta)">{mes.length} no mês</span>}
                        </button>
                      </li>
                    );
                  })}
                  {!lista.length && <li className="px-3 py-4 text-sm text-ink-muted">Nenhuma unidade com esse nome.</li>}
                </ul>
              </>
            )}
          </div>
          <div id="mapa-saude" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <MapaServico relatos={relatos} area="saude" foco={foco} unidades={pontos} aoEscolherUnidade={escolherUnidade} className="h-[52dvh] min-h-[380px] lg:h-[70dvh]" />
          </div>
        </div>
      </Secao>

      <Secao rotulo="Padrões" titulo="O que se repete" texto="Unidades onde o mesmo problema volta no mesmo dia da semana, nas últimas 8 semanas. É o histórico que vale levar à Secretaria de Saúde.">
        {relatos ? <PadroesDaArea area="saude" relatos={relatos} vazio="Nenhum padrão ainda: é preciso o mesmo problema na mesma unidade, no mesmo dia da semana, em pelo menos 3 semanas." /> : <div className="shimmer h-32 rounded-2xl" />}
      </Secao>

      <Secao rotulo="Últimos 90 dias" titulo="O que mais falta" texto="Contado a partir das respostas de quem relatou. Remédio aparece pelo nome que a pessoa escreveu; nunca doença ou diagnóstico.">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            ['Tipo de problema', contar(noventa, (r) => r.subtype)],
            ['Especialidade', contar(noventa, (r) => r.detalhes.especialidade)],
            ['Remédio ou vacina', contar(noventa, (r) => r.detalhes.remedio?.trim())],
            ['No fim, foi atendido?', contar(noventa, (r) => r.detalhes.atendido)],
          ].map(([titulo, linhas]) => (
            <div key={titulo as string} className="card p-6">
              <h3 className="mb-5 text-base font-semibold">{titulo as string}</h3>
              <Barras linhas={linhas as { rotulo: string; n: number }[]} />
            </div>
          ))}
        </div>
      </Secao>

      <Secao id="quem-resolve" rotulo="Quem resolve" titulo="Saúde tem três donos. O posto é da Prefeitura." texto="O SUS é o sistema; quem cuida de cada unidade é uma das três esferas. Reclamar no lugar certo encurta o caminho.">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { esfera: 'Município', quem: 'Secretaria Municipal de Saúde', o: 'Postos (USF), CAPS, centros de especialidades, Zoonoses, farmácia do posto. É quem responde pela falta de médico no posto.', orgao: 'saudeMunicipal' as const },
            { esfera: 'Estado', quem: 'Secretaria da Saúde do Ceará', o: 'Policlínica Regional e hospitais do Estado. Exames e consultas especializadas da região passam por aqui.', orgao: 'sesa' as const },
            { esfera: 'União', quem: 'Ministério da Saúde', o: 'Financia e define regras do SUS. A Ouvidoria 136 recebe a reclamação e encaminha para quem cuida da unidade.', orgao: 'sus136' as const },
          ].map((x) => (
            <div key={x.esfera} className="card flex flex-col p-6">
              <p className="text-sm font-semibold text-(--area-tinta)">{x.esfera}</p>
              <p className="mt-2 text-lg font-semibold">{x.quem}</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">{x.o}</p>
              <div className="mt-4"><OrgaoCartao id={x.orgao} compacto /></div>
            </div>
          ))}
        </div>
        <div className="mt-10">
          <EscadaReclamacao passos={[
            { orgao: 'saudeMunicipal', quando: 'Primeiro: a Secretaria Municipal de Saúde, que cuida do posto.' },
            { orgao: 'ouvidoria', quando: 'Sem resposta: Ouvidoria da Prefeitura, que tem 30 dias para responder.' },
            { orgao: 'sus136', quando: 'Também vale o 136, canal federal que encaminha ao município.' },
            { orgao: 'defensoria', quando: 'Tratamento ou remédio negado: a Defensoria cobra na Justiça, de graça.' },
          ]} />
        </div>
      </Secao>
    </PaginaArea>
  );
}
