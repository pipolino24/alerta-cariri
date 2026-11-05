'use client';

import { agruparObras, semConfirmar } from './obras';
import { padroesDaArea } from './Padroes';
import { remediosEmFalta } from './remedios';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Imprimir from '../Imprimir';
import { AREAS, AREA_IDS, CANAL_DE_OUTRO, CATEGORIAS, ORGAOS, ehAreaId, orgaoDoRelato, perguntasDe, type AreaId, type Orgao, type OrgaoId } from '@/lib/areas';
import { aHora, chaveEscola, semAcento, redeDaEscola } from '@/lib/padroes';
import { dataBr } from './ficha';
import { unidadePorId, unidadePorNome, responsavelDaUnidade, type Unidade } from '@/lib/unidades-saude';
import { Copiar, OpcoesBairro } from './pecas';
import { acharBairro } from '@/lib/bairros';
import { falhaDeColeta } from '@/lib/coleta';
import { aberto, diasAcumulados, diasDesde, entraNaFolha, hojeIso, nomeLugar, useMeuBairro, useRelatos, type Relato } from './useRelatos';

// Documento para cobrar: os problemas em aberto de um bairro (ou de uma unidade de saúde, de uma
// escola ou de uma repartição) numa folha para imprimir ou salvar em PDF e levar ao órgão (balcão, reunião, ouvidoria).
// Um bloco por responsável: no esgoto, a rede vai para a concessionária e o bueiro para a Prefeitura;
// na saúde, o posto vai para a Secretaria Municipal e a Policlínica para o Estado; na educação, a
// escola municipal para a Secretaria e a estadual para a CREDE. Só dados públicos do mapa.
const SERVICOS = AREA_IDS.filter((a) => a !== 'seguranca');
// Sem resposta de quem recebeu, o degrau seguinte, igual ao da página da área: SAAEC → Ouvidoria (a ARCE vem depois);
// Ambiental → ARCE; carro-pipa → Fala.BR (a operação é federal); o resto → Ouvidoria.
// Rodovia e unidade do Estado → Ceará Transparente; DNIT (federal) não tem degrau local, fica sem a linha.
const DEPOIS: Partial<Record<OrgaoId, OrgaoId | null>> = { saaec: 'ouvidoria', defesaCivil: 'falabr', ambiental: 'arce', enel: 'enelOuvidoria', enelOuvidoria: 'arceEnergia', ouvidoria: 'mpce', crede: 'ceara155', arce: 'ceara155', consorcio: 'sesa', sus136: 'saudeMunicipal', falabr: null, conselhoTutelar: 'mpce', tce: null, sesa: 'ceara155', sop: 'ceara155', dnit: null };
const ENDERECO = 'alertacariri.dumbledore.com.br';
// Onde entregar a folha em papel (site de cada um, conferido em 05/11/2026; a SAAEC não publica o horário)
// ("Rodízio sem aviso" já diz isso no nome: o formulário não pergunta de novo)
const semAviso = (r: Relato) => r.detalhes.avisado === 'Não' || r.subtype === 'Rodízio sem aviso';
const BALCAO: Partial<Record<OrgaoId, string>> = {
  saaec: 'Av. Teodorico Teles, 30, Centro',
  seinfra: 'Rua Dom Pedro II, 203, Centro',
  meioAmbiente: 'Rua Coronel Secundo Chaves, 255, Centro, das 8h às 17h',
  ambiental: 'Rua André Cartaxo, 195, Centro, de segunda a sexta, das 8h às 17h',
  servicos: 'Rua José Carvalho, 384, Centro, de segunda a sexta, das 8h às 17h',
  saudeMunicipal: 'Rua Sete de Setembro, 150, São Miguel',
  demutran: 'Av. Perimetral Dom Francisco, 220',
  controleUrbano: 'CAC, Rua José Carvalho, 348, Centro',
  ouvidoria: 'Largo Júlio Saraiva, s/n, Centro, de segunda a sexta, das 8h às 17h',
  educacao: 'Rua Teodorico Teles Neto, s/n, Mirandão, das 8h às 17h',
};
// o lugar escrito à mão de cada área (comparado sem acento, na grafia de nomeLugar)
const CAMPO_LUGAR: Partial<Record<AreaId, string>> = { educacao: 'escola', outros: 'reparticao' };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const PEDIDO = 'Pede-se a verificação dos itens acima, o número de protocolo e a resposta no prazo legal.';

// Sem impressora: o mesmo texto do bloco, para colar no WhatsApp do órgão, na Ouvidoria pela internet ou num e-mail.
// Lê da própria folha: o que se copia é o que está escrito nela.
function CopiarBloco({ area, comPadrao }: { area: AreaId; comPadrao: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const texto = () => {
    const bloco = ref.current!.closest('section')!;
    const titulo = bloco.querySelector('h2')!.innerText;
    const intro = document.querySelector<HTMLElement>('[data-intro]')?.innerText ?? '';
    // o que se repete é o que mais pesa na folha, e ficava fora do texto copiado
    // só no bloco de quem responde pelo padrão: a queda de energia não vai à Seinfra
    const repete = comPadrao ? document.querySelector<HTMLElement>('[data-repete]')?.innerText.replace(/\n{2,}/g, '\n') : undefined;
    const aqui = bloco.querySelectorAll('ol > li').length, todos = document.querySelectorAll('article ol > li').length;
    const itens = bloco.querySelector('ol')?.innerText.replace(/^(\d+)\.\s*\n+/gm, '$1. ').replace(/\n{2,}/g, '\n');
    return [titulo, intro, aqui < todos ? `Com este órgão, ${plural(aqui, 'item', 'itens')}:` : null, repete, itens, PEDIDO, `Mapa e relatos atualizados: ${ENDERECO}/${area}`].filter(Boolean).join('\n\n');
  };
  return <span ref={ref} className="mt-2 inline-block print:hidden"><Copiar texto={texto} rotulo="Copiar para WhatsApp ou e-mail" feito="Texto copiado" className="btn-secondary text-xs" /></span>;
}

export default function Cobrar() {
  const params = useSearchParams();
  const a = params.get('area');
  if (!ehAreaId(a) || a === 'seguranca') {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <h1 className="text-3xl font-bold tracking-[-0.02em]">Documento para cobrar</h1>
        <p className="mt-3 text-ink-muted">Escolha o serviço. Depois, o bairro.</p>
        <ul className="mt-6 flex flex-wrap gap-2">
          {SERVICOS.map((s) => <li key={s}><Link href={`/cobrar?area=${s}`} className="btn-secondary text-sm">{AREAS[s].curto}</Link></li>)}
        </ul>
      </div>
    );
  }
  const unidade = a === 'saude' ? unidadePorId(params.get('unidade') ?? '') : undefined;
  // unidade que não existe não vira o documento do bairro guardado no aparelho (seria outra folha)
  if (params.get('unidade') && !unidade) return <NaoEncontrado area={a} oque="Unidade de saúde não encontrada." />;
  // a escola ou a repartição vem pelo nome, na mesma grafia da página (nomeLugar)
  const lugar = CAMPO_LUGAR[a] ? nomeLugar(params.get('lugar') ?? '') : undefined;
  return <Documento area={a} bairroUrl={params.get('bairro')} unidade={unidade} local={lugar} />;
}

function NaoEncontrado({ area, oque }: { area: AreaId; oque: string }) {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-2xl font-bold tracking-[-0.02em]">{oque}</h1>
      <p className="mt-3 text-ink-muted">O documento só sai para lugares que aparecem nos relatos. <Link href={`/${area}`} className="font-semibold underline underline-offset-4">Voltar para {AREAS[area].curto}</Link></p>
    </div>
  );
}

// A quem vai cada relato (a chave do bloco no documento): um órgão da lista ou, em Outros, a repartição
// escrita à mão ("rep:" + nome sem acento), que o site não sabe se é da Prefeitura, do Estado ou da União.
// Saúde: quem responde pela unidade. Educação: a rede da escola (no documento de uma escola, a rede vale
// para a escola inteira: um "não sei" não manda um item para outra secretaria). Ruas: rodovia CE ou BR.
type Destino = OrgaoId | `rep:${string}`;
const destino = (area: AreaId, r: Relato, rede?: string): Destino => {
  if (area === 'educacao') return orgaoDoRelato(area, { ...r, detalhes: { ...r.detalhes, rede: rede ?? r.detalhes.rede } });
  const rep = area === 'outros' ? nomeLugar(r.detalhes.reparticao) : undefined;
  if (rep) return `rep:${semAcento(rep)}`;
  const u = area === 'saude' ? unidadePorNome(r.detalhes.unidade) : undefined;
  return u ? responsavelDaUnidade(u)[0] : orgaoDoRelato(area, r);
};

function Documento({ area, bairroUrl, unidade, local }: { area: AreaId; bairroUrl: string | null; unidade?: Unidade; local?: string }) {
  const router = useRouter();
  const [meu] = useMeuBairro();
  // a mesma janela da página de Obras: com 180 dias, a obra entregue há 185 voltava a ser cobrada
  const { relatos, erro } = useRelatos(area, ['obras', 'outros', 'ambiente'].includes(area) ? 365 : 180); // a página destas três olha um ano: com 180 dias, o nome que ela mostra podia sumir da folha
  // bairro do endereço: na grafia oficial ("centro" → "Centro") ou como aparece nos relatos (distrito,
  // sítio); qualquer outro texto não vai para o título da folha
  const bairro = bairroUrl ? acharBairro(bairroUrl)?.name ?? (relatos ?? []).find((r) => semAcento(r.neighborhood) === semAcento(bairroUrl))?.neighborhood ?? '' : meu;
  // o lugar do documento: a unidade de saúde, a escola ou a repartição, se veio uma, ou o bairro
  const lugar = unidade?.nome ?? local ?? bairro;
  const especial = !!(unidade || local);
  const A = AREAS[area];
  const chaveDe = (t: string) => (area === 'educacao' ? chaveEscola(t) : semAcento(t));
  const doLugar = (r: Relato) => (unidade ? unidadePorNome(r.detalhes.unidade)?.id === unidade.id : local ? chaveDe(nomeLugar(r.detalhes[CAMPO_LUGAR[area]!]) ?? '') === chaveDe(local) : r.neighborhood === bairro);
  // obra: só os relatos que seguem valendo. O de antes da entrega está "aberto" porque ninguém voltou para dizer
  const obras = area === 'obras' ? agruparObras(relatos ?? []) : [];
  // "mais de um ano", dito depois da entrega, é da vez de antes: a folha e o cartão da obra dão o mesmo tempo
  const tetoDe = new Map(obras.flatMap((o) => o.vivos.map((r) => [r.id, o.parada ?? Infinity] as const)));
  // o cartão diz "ninguém confirmou": a folha não afirma "em aberto há pelo menos 885 dias". Um relato novo da mesma turma confirma o antigo
  const semNovidade = new Set(obras.filter(semConfirmar).flatMap((o) => o.vivos.map((r) => r.id)));
  // o poste de 100 dias e o entulho de 170, sem ninguém confirmar: a página já diz "ninguém confirmou"
  if (area === 'iluminacao' || area === 'limpeza') for (const r of relatos ?? []) if (diasDesde(r.occurred_on) > 30 && !r.votos_aberto && !r.confirmacoes) semNovidade.add(r.id);
  if (area === 'educacao') {
    const turma = (r: Relato) => `${chaveEscola(nomeLugar(r.detalhes.escola) ?? r.id)}|${r.detalhes.etapa ?? ''}`;
    const abertas = (relatos ?? []).filter((r) => r.subtype === 'Turma sem professor' && aberto(r));
    const faladas = new Set(abertas.filter((r) => r.votos_aberto || diasDesde(r.occurred_on) <= 30).map(turma));
    for (const r of abertas) if (!faladas.has(turma(r))) semNovidade.add(r.id);
  }
  const emAberto = area === 'obras' ? obras.flatMap((o) => o.vivos) : (relatos ?? []).filter((r) => aberto(r) && entraNaFolha(r) && (r.subtype !== 'Coleta não passou' || falhaDeColeta(r))); // coleta em dia sem rota, ou antes do fim do horário, a página diz que não é falha. Uma casa só (o disjuntor, a vaga sem escola): a folha apontaria a família
  const abertos = emAberto.filter(doLugar).sort((x, y) => x.occurred_on.localeCompare(y.occurred_on));
  const faltam = area === 'saude' && unidade ? remediosEmFalta(relatos ?? []).filter((g) => g.onde.some(([l]) => l === unidade.nome)).map((g) => g.nome) : [];
  const repetem = lugar ? padroesDaArea(area, relatos ?? []).filter((p) => chaveDe(p.chave) === chaveDe(lugar)) : [];
  // escola ou repartição do endereço que não aparece em relato nenhum: não monta folha com texto do link
  const lugarExiste = !local || (relatos ?? []).some(doLugar);
  // a rede de cada escola é a da escola inteira (a da maioria), também na folha do bairro: um relato que pulou a
  // pergunta não manda um item da escola estadual para a Secretaria
  const porEscola = new Map<string, Relato[]>();
  if (area === 'educacao') for (const r of relatos ?? []) {
    const e = nomeLugar(r.detalhes.escola);
    if (e) { const g = porEscola.get(chaveEscola(e)); if (g) g.push(r); else porEscola.set(chaveEscola(e), [r]); }
  }
  const redePorEscola = new Map([...porEscola].map(([k, rs]) => [k, redeDaEscola(rs)] as const));
  // só padrão, sem relato aberto: o mesmo destino do relato (a escola estadual vai à CREDE), pelo relato mais novo do lugar
  const doPadrao = (relatos ?? []).find(doLugar);
  const destinoDoPadrao = unidade ? responsavelDaUnidade(unidade)[0] : area === 'ruas' ? 'demutran' : area === 'iluminacao' ? 'enel' : area === 'limpeza' ? 'servicos' : doPadrao ? destino(area, doPadrao, redePorEscola.get(chaveEscola(nomeLugar(doPadrao.detalhes.escola) ?? ''))) : A.orgaos[0];
  const paraDoPadrao: Orgao | undefined = String(destinoDoPadrao).startsWith('rep:') ? undefined : ORGAOS[destinoDoPadrao as OrgaoId];
  const contatoDe = (o: Orgao) => `${o.contato}${o.extra ? ` · ${o.extra.rotulo}` : ''}${BALCAO[o.id as OrgaoId] ? ` · ${BALCAO[o.id as OrgaoId]}` : ''}`;
  // o degrau seguinte: a folha também diz a quem subir sem resposta
  const depoisDe = (o?: Orgao): Orgao | undefined => {
    const proximo = o && (unidade ? responsavelDaUnidade(unidade)[1] : DEPOIS[o.id as OrgaoId] === undefined ? 'ouvidoria' : DEPOIS[o.id as OrgaoId]);
    return proximo && proximo !== o?.id ? ORGAOS[proximo] : undefined;
  };
  const grupos = new Map<Destino, Relato[]>();
  const nomeRep = new Map<string, string>();
  // as datas em fila são o horário de um professor ou de quem cozinha: a página junta numa linha, e a folha também. Fica o mais antigo, com a conta
  const JUNTA = new Set(['Turma sem professor', 'Merenda ruim']);
  const chaveJunta = (r: Relato) => `${r.subtype}|${chaveEscola(nomeLugar(r.detalhes.escola) ?? r.id)}`;
  const vezesDe = new Map<string, number>();
  for (const r of abertos) if (JUNTA.has(r.subtype)) vezesDe.set(chaveJunta(r), (vezesDe.get(chaveJunta(r)) ?? 0) + 1);
  const itens = area === 'educacao' ? abertos.filter((r, i, l) => !JUNTA.has(r.subtype) || l.findIndex((x) => chaveJunta(x) === chaveJunta(r)) === i) : abertos;
  for (const r of itens) {
    const k = destino(area, r, redePorEscola.get(chaveEscola(nomeLugar(r.detalhes.escola) ?? '')));
    if (k.startsWith('rep:') && !nomeRep.has(k)) nomeRep.set(k, nomeLugar(r.detalhes.reparticao)!);
    grupos.set(k, [...(grupos.get(k) ?? []), r]);
  }
  // "no bairro Centro", "na escola EEF…", "na repartição Agência do INSS", "em Ponta da Serra" (distrito)
  const noLugar = unidade ? 'na unidade' : local ? (area === 'educacao' ? (/^(?:escola|creche)\b/i.test(local) ? 'na' : 'na escola') : 'na repartição') : acharBairro(lugar) ? 'no bairro' : 'em';

  // o nome do PDF salvo sai do título da aba
  useEffect(() => {
    if (lugar && lugarExiste) document.title = `${A.curto}, ${lugar}: problemas em aberto (${dataBr(hojeIso())})`;
  }, [A.curto, lugar, lugarExiste]);

  const hoje = new Date(hojeIso() + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const comunicados = abertos.filter((r) => r.comunicado === 'sim' && !CANAL_DE_OUTRO[r.category]?.includes(r.detalhes.canal)).length;
  const confirmacoes = abertos.reduce((s, r) => s + r.confirmacoes, 0);
  const antigo = abertos[0];

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-8 sm:px-5 md:pt-12 print:max-w-none print:p-0" style={{ '--area': A.cor } as React.CSSProperties}>
      <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 print:hidden">
        <Link href={`/${area}${unidade ? `#${unidade.id}` : ''}`} className="text-sm font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current">Voltar para {A.curto}</Link>
        {!especial && <label className="flex min-w-0 max-w-full items-center gap-2 text-sm font-semibold">
          Bairro
          <select value={bairro} onChange={(e) => router.replace(`/cobrar?${new URLSearchParams({ area, bairro: e.target.value })}`, { scroll: false })} className="field !mt-0 !w-auto max-w-full min-w-0 !py-1.5 text-sm">
            <option value="">Escolha</option>
            <OpcoesBairro relatos={relatos ?? []} atual={bairro} />
          </select>
        </label>}
        {(abertos.length > 0 || repetem.length > 0) && <span className="sm:ml-auto"><Imprimir /></span>}
      </div>

      <article className="papel rounded-[6px] px-5 py-8 [overflow-wrap:anywhere] shadow-[0_1px_2px_rgba(0,0,0,.12),0_18px_50px_-18px_rgba(0,0,0,.45)] sm:px-12 sm:py-12">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b-2 border-(--area) pb-4 text-xs text-ink-muted">
          <span><span className="font-bold text-ink">Alerta Cariri</span> · relatos da comunidade do Crato</span>
          <span>Crato (CE), {hoje}</span>
        </header>

        <h1 className="mt-6 text-2xl font-bold leading-tight tracking-[-0.02em] sm:text-3xl">
          {A.rotulo}: problemas em aberto{lugar && lugarExiste && <span className="block text-ink-muted">{lugar}</span>}
        </h1>

        {/* o erro antes: distrito na URL com a API fora do ar dizia "escolha o bairro", numa lista que não carregou */}
        {erro && relatos === null ? (
          <p role="alert" className="mt-6 text-sm">Não deu para carregar os relatos agora. Tente de novo em instantes.</p>
        ) : !lugar ? (
          <p className="mt-6 text-sm">Escolha o bairro acima para montar o documento.</p>
        ) : relatos === null ? (
          <div className="mt-6 space-y-3"><div className="shimmer h-5 w-2/3 rounded" /><div className="shimmer h-24 rounded" /></div>
        ) : !lugarExiste ? (
          <p className="mt-6 text-sm">{area === 'educacao' ? 'Escola' : 'Repartição'} não encontrada nos relatos. Volte à página e escolha pelo link de lá.</p>
        ) : !abertos.length && !repetem.length ? (
          <p className="mt-6 text-sm">Nenhum problema de {A.rotulo.toLowerCase()} em aberto {noLugar} {lugar}, pelos relatos até hoje.</p>
        ) : (
          <>
            {/* na terça cedo, antes do relato de hoje: "às terças, 6 de 8" não dizia nada, porque nada estava aberto naquela hora */}
            {!abertos.length && <>
              <p data-intro className="mt-5 text-[0.9375rem] leading-relaxed">Nenhum relato em aberto hoje {noLugar} {lugar}, mas o mesmo problema se repete.</p>
              {/* só com o nome do órgão, a folha não dizia como falar com ele nem deixava copiar o texto */}
              <section className="mt-6">
                <h2 className="break-after-avoid text-base font-bold">Para: {paraDoPadrao?.nome ?? `À direção de ${lugar}`}</h2>
                <p className="break-after-avoid text-sm text-ink-muted">{paraDoPadrao ? contatoDe(paraDoPadrao) : 'À direção. Entregue no atendimento e peça o número do protocolo.'}</p>
                <CopiarBloco area={area} comPadrao />
                {depoisDe(paraDoPadrao) && <p className="mt-3 text-xs text-ink-muted">Sem resposta: {depoisDe(paraDoPadrao)!.nome}, {depoisDe(paraDoPadrao)!.contato}.</p>}
              </section>
            </>}
            {abertos.length > 0 && <p data-intro className="mt-5 text-[0.9375rem] leading-relaxed">
              {plural(abertos.length, 'relato segue', 'relatos seguem')} em aberto {noLugar} {lugar}, segundo {unidade || (local && area === 'outros') ? 'quem foi atendido ou tentou atendimento' : local ? 'relatos de moradores' : 'quem mora ou passa por lá'}.
              {abertos.length > 1 ? ' O mais antigo foi relatado em ' : ' Foi relatado em '}{dataBr(antigo.occurred_on)}{diasDesde(antigo.occurred_on) > 0 && `, há ${plural(diasDesde(antigo.occurred_on), 'dia', 'dias')}`}.
              {comunicados > 0 && !(abertos.length < 5 && (['educacao', 'saude', 'outros', 'ambiente'].includes(area) || abertos.some((r) => r.category === 'limpeza_descarte'))) && ` Em ${comunicados} ${comunicados === 1 ? 'caso' : 'casos'}, quem relatou já tinha avisado o órgão e o problema continua.`}
              {faltam.length > 0 && ` Em falta, segundo ao menos dois relatos: ${faltam.join(', ')}.`}
              {area === 'agua' && abertos.some(semAviso) && ` Em ${plural(abertos.filter(semAviso).length, 'caso', 'casos')}, quem relatou disse que a companhia não avisou antes.`}
              {confirmacoes > 0 && (confirmacoes === 1 ? ' Outra pessoa disse que também passa por isso.' : ` Outras ${confirmacoes} pessoas disseram que também passam por isso.`)}
            </p>}

            {/* o histórico é o que mais pesa: "falta de médico às segundas, 4 de 8" não é um caso, é um padrão */}
            {repetem.length > 0 && (
              <section data-repete className="mt-6 break-inside-avoid-page">
                <h2 className="text-base font-bold">O que se repete</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {repetem.map((p) => <li key={`${p.tipo}${p.quando}${p.frase}`}>{p.frase[0].toUpperCase() + p.frase.slice(1)} {p.quando}, em {p.vezes} {p.tipo === 'hora' ? `dos últimos ${p.de} dias` : `das últimas ${p.de} semanas`}{p.frase === 'tem som alto' ? '' : `; a última em ${dataBr(p.ultimo)}`}.</li>)}
                </ul>
              </section>
            )}

            {[...grupos.entries()].map(([k, rs]) => {
              // repartição escrita à mão (Outros): pode ser da Prefeitura, do Estado ou da União (CRAS, Detran,
              // INSS). O site não sabe de quem é: a folha vai à direção dela, e o degrau seguinte depende da esfera
              const reparticao = nomeRep.get(k);
              const para: Orgao | undefined = reparticao ? undefined : ORGAOS[k as OrgaoId];
              const depois = depoisDe(para);
              return (
                // a lista quebra entre itens: "não quebrar a seção" deixava a primeira folha quase em branco e quebrava igual
                <section key={k} className="mt-8">
                  <h2 className="break-after-avoid text-base font-bold">Para: {reparticao ?? para!.nome}</h2>
                  <p className="break-after-avoid text-sm text-ink-muted">{reparticao ? 'À direção. Entregue no atendimento e peça o número do protocolo.' : contatoDe(para!)}</p>
                  <CopiarBloco area={area} comPadrao={k === destinoDoPadrao} />
                  <ol className="mt-4 divide-y divide-white/12 border-y border-white/12">
                    {rs.map((r, i) => <Item key={r.id} r={r} n={i + 1} area={area} comUnidade={!especial} poucos={abertos.length < 5} teto={tetoDe.get(r.id)} semNovidade={semNovidade.has(r.id)} vezes={JUNTA.has(r.subtype) ? vezesDe.get(chaveJunta(r)) : undefined} />)}
                  </ol>
                  {/* a Carta de Serviços: "denúncias sem identificação do local [...] não poderão ser atendidas" */}
                  {!reparticao && !unidade && area !== 'educacao' && <p className="mt-3 text-xs text-ink-muted">Escreva à mão o endereço ou um ponto de referência de cada item: {para?.id === 'meioAmbiente' ? 'sem o local, a fiscalização não atende a denúncia.' : 'a coordenada sozinha não leva a equipe até o lugar.'}</p>}
                  {/* a mesma orientação da página de Água: água suja em mais de uma casa também é com a Saúde */}
                  {para?.id === 'saaec' && rs.some((r) => r.category === 'agua_qualidade') && <p className="mt-3 text-xs text-ink-muted">Água suja em mais de uma casa: entregue uma cópia à {ORGAOS.saudeMunicipal.nome}, {ORGAOS.saudeMunicipal.contato}.</p>}
                  {reparticao
                    ? <p className="mt-3 text-xs text-ink-muted">Sem resposta: se a repartição é da Prefeitura, {ORGAOS.ouvidoria.nome}, {ORGAOS.ouvidoria.contato}; do Estado, {ORGAOS.ceara155.nome}, {ORGAOS.ceara155.contato}; federal (INSS, Receita, Correios), Fala.BR, falabr.cgu.gov.br.</p>
                    : depois && <p className="mt-3 text-xs text-ink-muted">Sem resposta: {depois.nome}, {depois.contato}.</p>}
                </section>
              );
            })}

            {/* a Lei 13.460/2017, art. 10, pede a identificação de quem reclama: o nome vai à mão, e o site não o guarda */}
            <p className="mt-8 text-sm">{PEDIDO}</p>
            <dl className="mt-6 grid gap-x-6 gap-y-5 text-xs sm:grid-cols-2">
              {['Entregue por (nome)', 'Entregue em', 'Protocolo nº', 'Recebido por'].map((c) => (
                <div key={c}><dt className="text-ink-muted">{c}</dt><dd className="mt-6 border-b border-white/40" /></div>
              ))}
            </dl>
          </>
        )}

        <footer className="mt-10 border-t border-white/12 pt-4 text-[0.6875rem] leading-relaxed text-ink-muted">
          Cada item é um relato público, feito sem identificação por quem mora ou passa no lugar, e não foi conferido pelo órgão. Em aberto quer
          dizer que ninguém (quem relatou, os vizinhos ou a moderação) disse que se resolveu. Pela Lei 13.460/2017, a ouvidoria do serviço público
          responde em até 30 dias, prorrogáveis uma vez.
          {area === 'ambiente' && ' Na Carta de Serviços da Prefeitura: vistoria de árvore em até 15 dias úteis; denúncia ambiental, de 15 a 20; foco de mosquito, visita em até 2 dias úteis.'}
          {area === 'outros' && ' Prédio público já existente deve garantir acessibilidade em todas as dependências (Lei 13.146/2015, art. 57).'}
          {area === 'obras' && ' Valor, empresa, etapas e prazos de obra pública devem estar na internet (Lei 12.527/2011, art. 8º, § 1º, IV e V). Lista da Prefeitura: crato.ce.gov.br/obras.php.'}
          {area === 'educacao' && ' O ano letivo tem no mínimo 200 dias de trabalho escolar (LDB, art. 24, I), e a criança tem direito a escola pública perto de casa (ECA, art. 53, V; LDB, art. 4º, X).'}
          {area === 'iluminacao' && ' A Enel deve resolver reclamação em até 5 dias úteis, ou 10 com visita técnica (ANEEL, REN 1.000/2021, art. 408). O chamado de lâmpada de poste tem até 5 dias úteis (Carta de Serviços da Prefeitura). Número do chamado: ____________.'}
          {area === 'saude' && ' Com dificuldade temporária de atender, a direção e a equipe devem acolher, dar informações claras e encaminhar (Portaria de Consolidação 1/2017, art. 3º, § 5º).'}
          {area === 'ruas' && ' O órgão de trânsito responde por dano causado por falha na manutenção da via e pela falta de sinalização (Código de Trânsito, art. 1º, § 3º, e art. 90, § 1º). Obstáculo que não pode ser retirado deve ser sinalizado de imediato (art. 94). A Seinfra informa visita em até 5 dias úteis (Carta de Serviços). Consertar a calçada é obrigação do dono do imóvel; intimado e sem fazer no prazo, a Prefeitura conserta e cobra (Lei municipal 2.280/2005, art. 93).'}
          {area === 'limpeza' && ' Varrer as ruas, capinar e recolher o lixo são dever da Prefeitura, e terreno com mato ou lixo não é permitido na cidade. A autoridade que sabe de uma infração deve apurar de imediato (Lei municipal 2.280/2005, arts. 175, 178, 198 e 258).'}
          {area === 'agua' && ' Corte planejado precisa ser avisado 72 horas antes, e o prazo do serviço é de 72 horas para falta d’água e 24 horas para vazamento na rede (Resolução ARIS-CE 13/2022, alterada pela 34/2023, art. 232 e Anexo IV).'}
          {area === 'esgoto' && ' Nos indicadores da concessão, a desobstrução de rede ou ramal de esgoto tem prazo de 72 horas (Resolução ARCE 16/2025).'}
          {' '}Mapa e relatos atualizados: {ENDERECO}/{area}.
        </footer>
      </article>
    </div>
  );
}

// comUnidade: no documento de um bairro, cada item diz a unidade de saúde ou a escola; no de uma delas, não repete
function Item({ r, n, area, comUnidade, poucos, teto = Infinity, semNovidade, vezes = 1 }: { r: Relato; n: number; area: AreaId; comUnidade: boolean; poucos: boolean; teto?: number; semNovidade: boolean; vezes?: number }) {
  const acumulado = diasAcumulados(r);
  // o teto é do "há quanto tempo": sem essa resposta vale a data do relato, senão "relatado em abril; em aberto há 3 dias"
  const dias = acumulado === null ? diasDesde(r.occurred_on) : Math.min(acumulado, teto);
  // "não sei" não ajuda a cobrar: fica de fora da folha
  // a escola ou a repartição já está no título do item (ou do documento): não repete nas respostas
  // "há quantos dias" já está somado no "em aberto há pelo menos N dias": repetido, contradizia a conta
  // "está acontecendo agora? Sim" valia na hora do relato; semanas depois, na folha, parece de hoje
  // na saúde, nunca item a item: "02/11, especialidade: psiquiatria" com o posto é o paciente. O que falta vai somado, no começo da folha
  const respostas = perguntasDe(area, r.subtype).filter((q) => !q.privado && !(q.discreto && (poucos || area === 'saude')) && q.id !== CAMPO_LUGAR[area] && q.id !== 'dias' && q.id !== 'parada' && q.id !== 'agora' && r.detalhes[q.id] && !['Não sei', 'Não procurei', 'Outra'].includes(r.detalhes[q.id]!));
  const canal = r.detalhes.canal && r.detalhes.canal in ORGAOS ? ORGAOS[r.detalhes.canal as OrgaoId].nome : null;
  // no posto e na escola, quem recebe a folha pode reconhecer a voz de quem escreveu, ou quem já foi reclamar
  // e na repartição (quem atendia) e no ambiente (o vizinho do som alto)
  // e no terreno baldio (o vizinho denunciado)
  const discreta = (poucos && (['educacao', 'saude', 'outros', 'ambiente'].includes(area) || r.category === 'limpeza_descarte')) || r.detalhes.dentro === 'Sim';
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 py-3.5 text-sm break-inside-avoid">
      <span className="font-bold tabular-nums text-ink-muted">{n}.</span>
      <div className="min-w-0">
        <p><span className="font-bold">{r.subtype}</span> <span className="text-ink-muted">· {(comUnidade && (r.detalhes.unidade ?? nomeLugar(r.detalhes[CAMPO_LUGAR[area] ?? '']))) || CATEGORIAS[r.category]?.label}</span></p>
        <p className="mt-0.5">
          {vezes > 1 ? `${vezes} relatos, o primeiro em ` : 'Relatado em '}{dataBr(r.occurred_on)}{r.detalhes.hora ? `, ${aHora(r.detalhes.hora)}` : ''}
          {semNovidade ? '; ninguém confirmou depois' : dias > 0 && <>; em aberto há {acumulado !== null && 'pelo menos '}<span className="font-semibold">{plural(dias, 'dia', 'dias')}</span></>}.
        </p>
        {respostas.length > 0 && <p className="mt-1 text-ink-muted">{respostas.map((q) => `${q.rotulo.replace(/\?$/, '')}: ${r.detalhes[q.id]}`).join('. ')}.</p>}
        {r.public_summary && !discreta && area !== 'saude' && <p className="mt-1 italic">“{r.public_summary}”</p>}
        <p className="mt-1 text-xs text-ink-muted">
          {[
            !discreta && r.comunicado === 'sim' && `Já avisado${canal ? `: ${canal}` : ' ao órgão'}${r.detalhes.resposta ? (r.detalhes.resposta === 'Resolveram' ? ', o órgão disse que resolveu, mas segue em aberto' : `, resposta: ${r.detalhes.resposta.toLowerCase()}`) : ''}`,
            r.confirmacoes > 0 && `mais ${plural(r.confirmacoes, 'pessoa confirmou', 'pessoas confirmaram')}`,
            area !== 'educacao' && r.detalhes.dentro !== 'Sim' && `local aproximado ${r.lat.toFixed(3)}, ${r.lng.toFixed(3)}`,
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
    </li>
  );
}
