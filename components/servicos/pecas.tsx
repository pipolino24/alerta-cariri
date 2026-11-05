'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AREAS, CATEGORIAS, tinta, type AreaId, type OrgaoId, ORGAOS } from '@/lib/areas';
import { BAIRROS, OUTRA_LOCALIDADE, acharBairro, semDistrito } from '@/lib/bairros';
import { gradeDePontos, metros } from '@/lib/padroes';
import OrgaoCartao from '../relato/OrgaoCartao';
import IconeArea from '../IconeArea';
import Emblema from './Emblema';
import { abrirFotos } from './fotos';
import { entraNaFolha, aberto, avisarMudanca, diasAcumulados, diasDesde, haQuanto, hojeIso, nomeLugar, passou, segueAcontecendo, somaDias, useMeuBairro, type Relato } from './useRelatos';

export function Icone({ d, className = 'size-5', largura = 1.9 }: { d: string; className?: string; largura?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={largura} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// O botão de relatar diz o que se relata ali ("Relatar saúde" não é português de gente).
const RELATAR: Record<AreaId, string> = {
  seguranca: 'Relatar', agua: 'Relatar falta d’água', esgoto: 'Relatar esgoto ou alagamento', saude: 'Relatar problema no posto',
  ruas: 'Relatar buraco ou placa', iluminacao: 'Relatar rua apagada', limpeza: 'Relatar lixo ou coleta', obras: 'Relatar obra parada',
  educacao: 'Relatar problema na escola', ambiente: 'Relatar queimada ou poluição', outros: 'Relatar outro problema',
};

// o botão diz "falta d'água": a pessoa não precisa escolher de novo
const TIPO_DO_BOTAO: Partial<Record<AreaId, string>> = { agua: 'Falta d’água', iluminacao: 'Lâmpada apagada à noite', obras: 'Obra parada', outros: 'Demora ou descaso no atendimento' };

// Topo de cada página de área: o pictograma na cor da área, o título e a situação agora.
export function CabecalhoArea({ area, titulo, texto, aoVivo, erro, atalho, children }: {
  area: AreaId; titulo: React.ReactNode; texto: React.ReactNode; aoVivo?: React.ReactNode; erro?: boolean; atalho?: React.ReactNode; children?: React.ReactNode;
}) {
  const [meu] = useMeuBairro();
  return (
    <header className="relative mx-auto max-w-6xl px-5 pb-6 pt-12 md:pt-16">
      <Emblema area={area} className="size-16 text-(--area-tinta)" />
      <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-[-0.03em] [overflow-wrap:anywhere] md:text-6xl">{titulo}</h1>
      <p className="mt-4 max-w-2xl leading-relaxed text-ink-muted md:text-lg">{texto}</p>
      {erro ? (
        <p role="alert" className="mt-5 text-sm text-accent">Não deu para carregar os relatos agora. Os telefones e as orientações seguem valendo. <button type="button" onClick={() => dispatchEvent(new Event('online'))} className="font-semibold underline underline-offset-4">Tentar de novo</button></p>
      ) : aoVivo && (
        <p role="status" className="mt-5 flex min-h-10 items-center gap-2 text-sm text-ink">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--area)" />
          {aoVivo}
        </p>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href={`/relatar?${new URLSearchParams({ area, ...(TIPO_DO_BOTAO[area] ? { tipo: TIPO_DO_BOTAO[area] } : {}), ...(acharBairro(meu) ? { bairro: meu } : {}), ...(area === 'agua' ? { agora: '1' } : {}) })}`} className="btn-area">{RELATAR[area]}</Link>
        {atalho}
        <a href="#quem-resolve" className="inline-block text-sm font-semibold text-ink pointer-coarse:py-2.5 underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-current">Quem resolve</a>
      </div>
      {children}
    </header>
  );
}

// Fundo e cor da página inteira de uma área.
export function PaginaArea({ area, children, className = '' }: { area: AreaId; children: React.ReactNode; className?: string }) {
  return (
    <div style={{ '--area': AREAS[area].cor } as React.CSSProperties} className={`relative isolate pb-24 ${className}`}>
      {/* fio da cor da área no topo: a única marca de cor fora dos dados */}
      <div aria-hidden="true" className="h-1 bg-(--area)" />
      {/* aviso do voto que tirou o próprio controle da tela (VotoSituacao) */}
      <p id="aviso-voto" role="status" className="sr-only" />
      {children}
    </div>
  );
}

// rotulo: só para quem lê o código (e o aria-label); na tela fica o título, sem rótulo em caixa alta em cima
export function Secao({ id, rotulo, titulo, texto, children, className = '' }: { id?: string; rotulo: string; titulo: React.ReactNode; texto?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-label={rotulo} className={`mx-auto max-w-6xl px-5 pt-14 ${className}`}>
      <div className="max-w-2xl border-t border-white/10 pt-8">
        <h2 className="text-2xl font-bold tracking-[-0.02em] md:text-3xl">{titulo}</h2>
        {texto && <p className="mt-2 text-sm leading-relaxed text-ink-muted md:text-base">{texto}</p>}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Estado({ r }: { r: Relato }) {
  if (r.resolvido_em) return <span className="chip chip-ok">Resolvido</span>;
  if (passou(r)) return null; // falha de um dia já antiga: ninguém disse que resolveu, só ficou no histórico
  if (!aberto(r)) return <span className="chip">Já se resolveu</span>;
  if (segueAcontecendo(r)) return <span className="chip chip-area">Continua</span>;
  return <span className="chip">Em aberto</span>;
}

// Um relato na lista: toque leva ao ponto no mapa com a ficha aberta.
export function CartaoRelato({ r, aoVer, extra, semFoto = false }: { r: Relato; aoVer?: (r: Relato) => void; extra?: React.ReactNode; semFoto?: boolean }) {
  const c = CATEGORIAS[r.category];
  return (
    <button
      type="button"
      onClick={() => aoVer?.(r)}
      className="group flex w-full items-stretch gap-3 overflow-hidden rounded-2xl border border-white/8 bg-white/[.03] p-3 text-left transition-[border-color,background-color] duration-300 hover:border-white/15 hover:bg-white/[.06]"
    >
      <span aria-hidden="true" className="w-1 shrink-0 rounded-full" style={{ background: c?.color ? tinta(c.color) : 'var(--area)' }} />
      {r.fotos[0] && !semFoto && (
        // eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor
        <img src={`/api/fotos/${r.fotos[0]}`} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-sm font-semibold">{r.subtype}</span>
          <Estado r={r} />
        </span>
        <span className="mt-0.5 block break-words text-xs text-ink-muted">
          {r.detalhes.unidade ?? nomeLugar(r.detalhes.escola) ?? nomeLugar(r.detalhes.reparticao) ?? (r.detalhes.obra && r.detalhes.obra !== 'Outra' ? `${r.detalhes.obra}, ${r.neighborhood}` : r.neighborhood)} · {haQuanto(r.occurred_on)}
        </span>
        {extra ?? (r.comunicado && <span className="mt-1.5 block text-[0.6875rem] text-ink-muted">Órgão: {{ sim: 'já avisado', nao: 'ainda não avisado', nao_sei: 'não se sabe se avisaram' }[r.comunicado]}</span>)}
      </span>
    </button>
  );
}

// semFoto: a lista de "esgoto entrando em casa" não mostra a casa por dentro
export function ListaRelatos({ relatos, aoVer, max = 9, vazio, semFoto }: { relatos: Relato[]; aoVer: (r: Relato) => void; max?: number; vazio?: string; semFoto?: boolean }) {
  // de 30 em 30: "ver todos" com milhares de relatos montava tudo de uma vez e travava celular fraco
  const [n, setN] = useState(max);
  if (!relatos.length) return <p className="text-sm text-ink-muted">{vazio ?? 'Nenhum relato por enquanto.'}</p>;
  const lista = relatos.slice(0, n);
  return (
    <>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {lista.map((r) => (
          <li key={r.id} className="min-w-0"><CartaoRelato r={r} aoVer={aoVer} semFoto={semFoto} /></li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-5">
        {relatos.length > n && <button type="button" onClick={() => setN((v) => v + 30)} className="mt-4 inline-block py-1 text-xs font-semibold text-amber underline underline-offset-4 pointer-coarse:py-2.5">Ver mais {Math.min(30, relatos.length - n)}, de {relatos.length} relatos</button>}
        {n > max && <button type="button" onClick={() => setN(max)} className="mt-4 inline-block py-1 text-xs font-semibold text-ink-muted hover:underline">Mostrar menos</button>}
      </div>
    </>
  );
}

// Fotos aprovadas pela moderação, em mural. Toque amplia.
export function MuralFotos({ relatos, vazio }: { relatos: Relato[]; vazio: React.ReactNode }) {
  const fotos = relatos.flatMap((r) => r.fotos.map((id, i) => ({ r, id, i })));
  // seis caixas tracejadas ocupavam a tela do celular e pareciam foto que não carregou
  if (!fotos.length) return vazio ? <p className="text-sm text-ink-muted">{vazio}</p> : null;
  return (
    <ul className="columns-2 gap-2 sm:columns-3 lg:columns-4">
      {fotos.slice(0, 24).map(({ r, id, i }) => (
        <li key={id} className="mb-2 break-inside-avoid">
          <button type="button" onClick={() => abrirFotos(r.fotos, i)} className="group relative block w-full overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element -- foto servida pela API, já reduzida no servidor */}
            <img src={`/api/fotos/${id}`} alt={`${r.subtype}, ${r.neighborhood}`} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-night/90 to-transparent p-2.5 pt-8 text-left">
              <span className="block truncate text-xs font-semibold">{r.subtype}</span>
              <span className="block truncate text-[0.6875rem] text-ink-muted">{r.neighborhood} · {haQuanto(r.occurred_on)}</span>
              {r.resolvido_em && <span className="mt-0.5 block text-[0.6875rem] font-semibold text-ok">Já resolvido</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// "Isso é com quem?": a pessoa diz o que é e o site mostra o órgão certo.
export function QuemResolve({ pergunta, opcoes }: { pergunta: string; opcoes: { rotulo: string; orgaos: OrgaoId[]; nota?: React.ReactNode }[] }) {
  const [i, setI] = useState(0);
  const o = opcoes[i];
  return (
    <div className="card p-6 md:p-7">
      <p className="text-sm font-semibold">{pergunta}</p>
      <div role="group" aria-label={pergunta} className="mt-3 flex flex-wrap gap-2">
        {opcoes.map((x, k) => (
          <button
            key={x.rotulo}
            type="button"
            aria-pressed={k === i}
            onClick={() => setI(k)}
            className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-200 active:scale-95 ${k === i ? 'border-(--area) bg-(--area) text-on-vivid' : 'border-white/10 bg-white/5 text-ink-muted hover:text-ink'}`}
          >
            {x.rotulo}
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">{o.orgaos.map((id) => ORGAOS[id].nome).join(', ')}</p>
      <div key={i} className="mt-5 grid gap-3 sm:grid-cols-2">
        {o.orgaos.map((id, k) => <OrgaoCartao key={id} id={id} destaque={k === 0} />)}
      </div>
      {o.nota && <p className="mt-4 text-xs leading-relaxed text-ink-muted">{o.nota}</p>}
    </div>
  );
}

// Tarifa social (Lei 14.898/2024, arts. 2º, 4º, 5º e 6º): vale para a conta de água e de esgoto.
export function TarifaSocial() {
  return (
    <div id="tarifa-social" className="card scroll-mt-24 p-6">
      <h3 className="text-lg font-semibold">Tarifa social: 50% de desconto</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">Para famílias com renda de até meio salário mínimo por pessoa, inscritas no CadÚnico ou com alguém que recebe o BPC. O desconto vale sobre os primeiros 15 m³ de consumo da casa.</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">Bolsa Família e BPC não entram na conta da renda. A inclusão deve ser automática. Se o desconto não veio, leve à SAAEC o documento do responsável pela família e o comprovante do CadÚnico ou do BPC: outros documentos não podem ser exigidos. Com eles entregues, não dar o desconto é cobrança indevida.</p>
      {/* a tabela da Ambiental difere da lei, e não deu para confirmar se já mudou: fica dito, sem afirmar quem está certo */}
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">A tabela no site da Ambiental mostra outra coisa para quem recebe Bolsa Família: 50% até 10 m³, 25% de 11 a 13 e 15% de 14 a 15. A lei diz que ela só obriga a empresa depois de refeito o equilíbrio do contrato (art. 6º, § 3º), e não achamos se isso já foi feito. Se a sua conta vier diferente da lei, pergunte e cite a lei.</p>
      <p className="mt-3 flex flex-wrap gap-x-5">
        <a href="https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14898.htm" target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Lei federal 14.898/2024</a>
        <a href="https://www.ambientalcrato.com.br/legislacao-e-tarifas/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-xs font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">Tabela da Ambiental</a>
      </p>
    </div>
  );
}

// Copia um texto; sem área de transferência (navegador dentro de aplicativo), mostra o texto para copiar à mão.
export function Copiar({ texto, rotulo, feito, className }: { texto: string | (() => string); rotulo: string; feito: string; className: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    const t = typeof texto === 'function' ? texto() : texto;
    const ok = await navigator.clipboard?.writeText(t).then(() => true, () => false);
    if (ok) { setCopiado(true); setTimeout(() => setCopiado(false), 2400); }
    else prompt('Copie o texto abaixo:', t);
  }
  return <>
    <button type="button" onClick={copiar} className={className}>{copiado ? 'Copiado' : rotulo}</button>
    <span role="status" className="sr-only">{copiado ? feito : ''}</span>
  </>;
}

// O que quem acabou de ficar sem o serviço pergunta primeiro. Fechadas, para não empurrar o mapa; cada resposta diz de onde veio.
export function PerguntasRapidas({ itens }: { itens: { pergunta: string; resposta: React.ReactNode; fonte: string; href?: string }[] }) {
  return (
    <section aria-labelledby="perguntas-rapidas" className="mx-auto mt-6 max-w-6xl px-5">
      <h2 id="perguntas-rapidas" className="text-sm font-semibold">Perguntas rápidas</h2>
      <div className="mt-2 grid gap-x-8 md:grid-cols-2">
        {itens.map((x) => (
          <details key={x.pergunta} className="border-t border-white/10">
            <summary className="cursor-pointer py-3 text-sm font-semibold">{x.pergunta}</summary>
            <p className="pb-4 text-sm leading-relaxed text-ink-muted [overflow-wrap:anywhere]">
              {x.resposta}{' '}
              {x.href ? <a href={x.href} target="_blank" rel="noopener noreferrer" className="text-xs underline decoration-white/25 underline-offset-4 hover:decoration-current">{x.fonte}</a> : <span className="text-xs">{x.fonte}</span>}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

// O prazo de 72 horas do serviço: quando vence e o passo seguinte. Fica só neste aparelho.
export function Prazo72Horas({ chave, rotulo, venceu, nota }: { chave: string; rotulo: string; venceu: React.ReactNode; nota?: string }) {
  const id = useId();
  const [dia, setDia] = useState('');
  const [hoje, setHoje] = useState('');
  /* eslint-disable react-hooks/set-state-in-effect -- data do aparelho, lida depois da montagem (o servidor está em UTC) */
  useEffect(() => {
    setHoje(hojeIso());
    // o pedido de meses atrás já não é o de agora: abrir com "venceu em março" só confunde
    try { const salvo = localStorage.getItem(chave) ?? ''; if (salvo && diasDesde(salvo) > 30) localStorage.removeItem(chave); else setDia(salvo); } catch { /* sem armazenamento */ }
  }, [chave]);
  /* eslint-enable react-hooks/set-state-in-effect */
  const vale = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= '2020-01-01' && (!hoje || d <= hoje);
  const escolher = (v: string) => {
    setDia(v);
    // o "0002-11-02" do meio da digitação não apaga a data guardada
    try { if (!v) localStorage.removeItem(chave); else if (vale(v)) localStorage.setItem(chave, v); } catch { /* só nesta visita */ }
  };
  const valido = vale(dia);
  const vence = valido ? somaDias(dia, 3) : '';
  const br = (iso: string) => iso.split('-').reverse().join('/');
  return (
    <div id="prazo" className="mt-8 max-w-xl">
      <label htmlFor={id} className="text-sm font-semibold">{rotulo}</label>
      <input id={id} type="date" max={hoje || undefined} value={dia} onChange={(e) => escolher(e.target.value)} className="field !w-auto" />
      {/* a barra enche com os dias que já passaram dos 3 */}
      {valido && <span aria-hidden="true" className="mt-3 block h-1.5 max-w-xs overflow-hidden rounded-full bg-white/[.07]"><span className="bar block h-full rounded-full bg-(--area)" style={{ width: `${Math.max(4, (Math.min(3, diasDesde(dia)) / 3) * 100)}%` }} /></span>}
      <p role="status" className="mt-2 text-sm leading-relaxed">
        {dia && !valido && 'Confira a data: precisa ser de hoje para trás.'}
        {valido && (hoje <= vence
          ? <>O prazo de 72 horas vence em <span className="font-semibold">{br(vence)}</span>.</>
          : <>O prazo de 72 horas venceu em <span className="font-semibold">{br(vence)}</span>. {venceu}</>)}
      </p>
      {nota && <p className="mt-1 text-xs text-ink-muted">{nota}</p>}
    </div>
  );
}

// Escada de reclamação: a quem ir primeiro e a quem subir quando não resolvem.
// area: o documento para cobrar também aqui. Com poucos relatos, as seções que levavam a ele nem aparecem
export function EscadaReclamacao({ passos, area }: { passos: { orgao: OrgaoId; quando: React.ReactNode }[]; area?: AreaId }) {
  return (<>
    <ol className="relative grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {passos.map((p, i) => (
        <li key={p.orgao} className="relative">
          <div className="mb-3 flex items-center gap-3">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${i === 0 ? 'bg-(--area) text-on-vivid' : 'border border-white/15 text-ink-muted'}`}>{i + 1}</span>
            <span className="h-px flex-1 bg-linear-to-r from-white/15 to-transparent" aria-hidden="true" />
          </div>
          <p className="mb-2 text-xs leading-relaxed text-ink-muted">{p.quando}</p>
          <OrgaoCartao id={p.orgao} compacto destaque={i === 0} />
        </li>
      ))}
    </ol>
    {area && <p className="mt-4"><LinkCobrar area={area} rotulo="Montar o documento para cobrar" /></p>}
  </>
  );
}

export function Numero({ rotulo, valor, nota }: { rotulo: string; valor: React.ReactNode; nota?: string; i?: number }) {
  return (
    <div className="card p-5">
      <p className="text-xs font-medium text-ink-muted">{rotulo}</p>
      <p className="mt-2 text-3xl font-bold leading-none tracking-[-0.02em] tabular-nums">{valor}</p>
      {nota && <p className="mt-2 text-xs text-ink-muted">{nota}</p>}
    </div>
  );
}

// Nenhum relato ainda: convite para o primeiro, na voz da área.
export function Vazio({ area, texto, tipo, rotulo = 'Ser o primeiro a relatar' }: { area: AreaId; texto: string; tipo?: string; rotulo?: string }) {
  return (
    <div className="card flex flex-col items-start gap-4 p-7 sm:flex-row sm:items-center">
      <IconeArea area={area} className="size-8 shrink-0 text-(--area-tinta)" />
      <p className="flex-1 text-sm leading-relaxed text-ink-muted">{texto}</p>
      <Link href={`/relatar?${new URLSearchParams({ area, ...(tipo ? { tipo } : {}) })}`} className="btn-area shrink-0">{rotulo}</Link>
    </div>
  );
}

// Barras simples, que crescem quando entram na tela.
export function Barras({ linhas, vazio = 'Sem dados no período.' }: { linhas: { rotulo: string; n: number; cor?: string }[]; vazio?: string }) {
  if (!linhas.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  const max = Math.max(...linhas.map((l) => l.n));
  return (
    <ul className="space-y-3.5">
      {linhas.map((l, i) => (
        <li key={l.rotulo}>
          <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{l.rotulo}</span><span className="shrink-0 tabular-nums text-ink-muted">{l.n}</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/7">
            <div className="bar h-full rounded-full" style={{ width: `${(l.n / max) * 100}%`, background: l.cor ?? 'var(--area)', animationDelay: `${i * 45 + 120}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Conta respostas de uma pergunta (ou de um campo) nos relatos, das mais citadas para as menos.
export function contar<T = Relato>(itens: T[], chave: (x: T) => string | undefined, max = 8) {
  const m = new Map<string, number>();
  for (const x of itens) { const k = chave(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([rotulo, n]) => ({ rotulo, n }));
}

// Pontos que voltam: relatos a menos de ~200 m um do outro. Problema que se repete no
// mesmo lugar é o argumento mais forte para cobrar o órgão. Abrir um ponto mostra a
// história dele, relato por relato.
// metros entre dois relatos (aproximação plana, boa para distâncias de bairro)
export { metros } from '@/lib/padroes';

// minDias e semDatas: som alto aponta um vizinho; com datas e a partir de 2 dias, seria a rotina dele numa lista pública
// distância de verdade (uma grade fixa separava vizinhos a 111 m e juntava pontos a 157 m):
// cada relato entra no primeiro grupo cujo relato mais antigo está a até 200 m
export function pontosQueVoltam(relatos: Relato[], minDias = 2) {
  const grupos: Relato[][] = [];
  const grade = gradeDePontos<{ i: number; g: Relato[] }>();
  for (const r of [...relatos].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
    // o grupo mais antigo entre os que estão a até 200 m do primeiro relato deles
    const g = grade.perto(r).filter((x) => metros(x.g[0], r) <= 200).sort((a, b) => a.i - b.i)[0]?.g;
    if (g) g.push(r);
    else { const novo = [r]; grade.guarda(r, { i: grupos.length, g: novo }); grupos.push(novo); }
  }
  // "volta" é em dias diferentes: dois vizinhos relatando a mesma festa aconteceu uma vez só
  return grupos.filter((g) => new Set(g.map((r) => r.occurred_on)).size >= minDias).sort((a, b) => b.at(-1)!.occurred_on.localeCompare(a.at(-1)!.occurred_on)).slice(0, 8);
}
export function PontosQueVoltam({ relatos, aoVer, vazio, minDias = 2, semDatas = false }: { relatos: Relato[]; aoVer: (r: Relato) => void; vazio: string; minDias?: number; semDatas?: boolean }) {
  const [expandido, setExpandido] = useState('');
  // memo: abrir um grupo não refaz a conta (milhões de medidas de distância com milhares de relatos)
  const lista = useMemo(() => pontosQueVoltam(relatos, minDias), [relatos, minDias]);
  if (!lista.length) return vazio ? <p className="text-sm text-ink-muted">{vazio}</p> : null;
  return (
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {lista.map((g) => {
        const ordem = [...g].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
        const chave = g[0].id;
        const abre = expandido === chave;
        return (
          <li key={chave}>
            <button type="button" onClick={() => setExpandido(abre ? '' : chave)} aria-expanded={abre} className="flex w-full items-center gap-4 py-4 text-left">
              <span className="w-10 shrink-0 text-center text-3xl font-bold leading-none tabular-nums text-(--area-tinta)">{g.length}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{g[0].neighborhood}: {contar(g, (r) => r.subtype, 1)[0]?.rotulo.toLowerCase()}</span>
                <span className="block text-xs text-ink-muted">{g.length} relatos em {new Set(g.map((r) => r.occurred_on)).size} dias diferentes{semDatas ? '' : `, desde ${ordem[0].occurred_on.split('-').reverse().join('/')}`}</span>
              </span>
              <span aria-hidden="true" className={`text-ink-muted transition-transform duration-200 ${abre ? 'rotate-90' : ''}`}>›</span>
            </button>
            {abre && (
              <ol className="mb-4 ml-14 border-l border-white/12 pl-4">
                {ordem.map((r) => (
                  <li key={r.id} className="relative pb-3 text-sm before:absolute before:-left-[21px] before:top-1.5 before:size-2 before:rounded-full before:bg-(--area-tinta)">
                    {!semDatas && <><span className="font-semibold">{r.occurred_on.split('-').reverse().join('/')}</span> · </>}{r.subtype}
                    {r.resolvido_em && <span className="text-xs text-ok"> · resolvido em {r.resolvido_em.split('-').reverse().join('/')}</span>}
                    <button type="button" onClick={() => aoVer(r)} className="ml-2 inline-block py-1 text-xs font-semibold text-ink-muted underline decoration-white/20 underline-offset-4 hover:text-ink">no mapa<span className="sr-only">: {r.subtype}{semDatas ? '' : `, ${r.occurred_on.split('-').reverse().join('/')}`}</span></button>
                  </li>
                ))}
              </ol>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Faixa de emergência: o que não pode esperar relato.
// tel: quando o número não cabe no círculo (0800)
export function AlertaRisco({ itens }: { itens: { texto: string; numero: string; tel?: string; quem: string }[] }) {
  return (
    <div className="mx-auto max-w-6xl px-5">
      <div className="grid gap-2 rounded-2xl border border-accent/30 bg-accent/[.07] p-4 sm:grid-cols-2 sm:p-5">
        {itens.map((x) => (
          <a key={x.texto} href={`tel:${x.tel ?? x.numero}`} className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold tabular-nums text-on-accent">{x.numero}</span>
            <span className="text-sm leading-snug"><span className="font-semibold">{x.texto}</span> <span className="text-ink-muted">Ligue para {x.quem}.</span></span>
          </a>
        ))}
      </div>
    </div>
  );
}

// Categorias da área: número grande e um fio da cor da categoria, sem ícone em quadradinho.
export function Categorias({ area, relatos }: { area: AreaId; relatos: Relato[]; icones?: Record<string, string> }) {
  const cats = Object.entries(AREAS[area].categorias) as [string, { label: string; color: string }][];
  const max = Math.max(1, ...cats.map(([id]) => relatos.filter((r) => r.category === id).length));
  if (!relatos.length) return <p className="text-sm text-ink-muted">Nenhum relato no período.</p>;
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-6 md:grid-cols-4">
      {cats.map(([id, c], i) => {
        const n = relatos.filter((r) => r.category === id).length;
        return (
          <li key={id}>
            <p className="text-4xl font-bold leading-none tabular-nums">{n}</p>
            <p className="mt-2 text-sm text-ink-muted">{c.label}</p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/8">
              <div className="bar h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: tinta(c.color), animationDelay: `${i * 80}ms` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Cor de dado usada como texto: no tema claro escurece (ver --tinta no globals.css).
export { tinta };

// "Continua / já resolveu" para um relato, direto na página (sem abrir o mapa).
// sobre: de qual relato se trata, para o leitor de tela (várias "Continua lá" iguais não dizem nada)
export function VotoSituacao({ id, continua = 'Continua', resolveu = 'Já resolveram', sobre, className = '' }: { id: string; continua?: string; resolveu?: string; sobre?: string; className?: string }) {
  const [st, setSt] = useState<{ msg: string; voto?: string; id: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  // o voto vale para um relato: se o bairro passa a falar por outro (o terceiro voto fechou o mais novo), o
  // botão não fica marcado num relato em que a pessoa não votou
  const outro = !!st && st.id !== id;
  async function votar(voto: 'aberto' | 'resolvido') {
    if (ocupado) return;
    setOcupado(true);
    const secao = raiz.current?.closest('section');
    const r = await fetch(`/api/situacao/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voto }), signal: AbortSignal.timeout?.(15_000) }).catch(() => null); // no 3G parado, o botão ficava apagado para sempre
    const j = await r?.json().catch(() => null);
    setOcupado(false);
    if (r?.ok && j) {
      avisarMudanca(id, { votos_resolvido: j.votos_resolvido, votos_aberto: j.votos_aberto, resolvido_em: j.resolvido_em });
      for (const t of j.tambem ?? []) avisarMudanca(t, { resolvido_em: j.resolvido_em });
    }
    const msg: string = r?.ok && j ? (j.resolvido_em ? 'Anotado. Com os outros votos, ficou como resolvido.' : 'Anotado. Obrigado por atualizar.') : j?.error ?? 'Não deu para registrar agora.';
    // se o voto novo falhou, o anterior continua valendo no servidor: o botão dele segue marcado
    setSt((s) => (r?.ok && j ? { voto, msg, id } : { voto: s?.id === id ? s.voto : undefined, msg, id }));
    // o voto que fecha o último relato tira este controle da tela, com o aviso e o foco dentro dele: o aviso
    // vai para a região da página e o foco para o título da seção, em vez de cair no início da página
    if (r?.ok && j?.resolvido_em) requestAnimationFrame(() => {
      if (raiz.current) return;
      const aviso = document.getElementById('aviso-voto');
      if (aviso) aviso.textContent = msg;
      if (document.activeElement !== document.body) return;
      const titulo = secao?.querySelector('h2');
      titulo?.setAttribute('tabindex', '-1');
      titulo?.focus({ preventScroll: true });
    });
  }
  const marcado = (v: string) => !outro && st?.voto === v;
  return (
    <div ref={raiz} className={className}>
      <div className="flex gap-2">
        {([['aberto', continua], ['resolvido', resolveu]] as const).map(([v, rotulo]) => (
          <button
            key={v}
            type="button"
            aria-disabled={ocupado}
            onClick={() => votar(v)}
            aria-pressed={marcado(v)}
            className={`flex-1 rounded-full border px-3 py-2 text-xs font-semibold transition-colors ${ocupado ? 'opacity-60' : ''} ${marcado(v) ? 'border-(--area) bg-(--area) text-on-vivid' : 'border-white/12 bg-white/5 hover:bg-white/10'}`}
          >
            {rotulo}{sobre && <span className="sr-only">: {sobre}</span>}
          </button>
        ))}
      </div>
      <p role="status" className="mt-1.5 min-h-4 text-[0.6875rem] text-ink-muted">{outro ? 'Anotado. Há outro relato em aberto aqui: diga se ele também segue.' : st?.msg ?? ''}</p>
    </div>
  );
}

// "Avisar no grupo": no celular abre o compartilhar do aparelho; no computador copia texto e link.
// sobre: o que está sendo compartilhado, para o leitor de tela (doze botões "Compartilhar" iguais não dizem nada)
export function Compartilhar({ texto, caminho, rotulo = 'Avisar no grupo', sobre }: { texto: string; caminho: string; rotulo?: string; sobre?: string }) {
  const [feito, setFeito] = useState(false);
  async function enviar() {
    const url = `${location.origin}${caminho}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      // desistir não é falha; aparelho que recusa o compartilhar cai no copiar, em vez de sumir sem aviso
      try { await navigator.share({ text: texto, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const tudo = `${texto} ${url}`;
    const ok = await navigator.clipboard?.writeText(tudo).then(() => true, () => false);
    if (ok) { setFeito(true); setTimeout(() => setFeito(false), 2400); }
    else prompt('Copie o texto abaixo:', tudo); // sem permissão de copiar: a pessoa copia à mão
  }
  return (
    <>
      <button type="button" onClick={enviar} className="inline-block py-0.5 text-sm font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5">
        {feito ? 'Copiado' : rotulo}{sobre && <span className="sr-only">: {sobre}</span>}
      </button>
      {/* o aviso fica fora do botão: dentro, ele mudava o nome do botão para "Copiado Texto copiado" */}
      <span role="status" className="sr-only">{feito ? 'Texto copiado' : ''}</span>
    </>
  );
}

// Perto de você: com a permissão do aparelho, o que está em aberto a até 1 km, do mais perto para o mais
// longe. A posição fica só no aparelho (nada vai ao servidor) e não é guardada. O ponto público é
// arredondado (~100 m), então a distância é aproximada: "uns 250 m".
export const distancia = (m: number) => (m < 150 ? 'menos de 150 m' : m < 1000 ? `uns ${Math.round(m / 50) * 50} m` : `uns ${(m / 1000).toFixed(1).replace('.', ',')} km`);
export function PertoDeVoce({ relatos, aoVer, raio = 1000 }: { relatos: Relato[]; aoVer: (r: Relato) => void; raio?: number }) {
  type Estado = { fase: 'lendo' } | { fase: 'ok'; lat: number; lng: number } | { fase: 'erro'; msg: string };
  const [st, setSt] = useState<Estado | null>(null);
  function localizar() {
    if (!('geolocation' in navigator) || !window.isSecureContext) return setSt({ fase: 'erro', msg: 'Este navegador não oferece localização aqui.' });
    setSt({ fase: 'lendo' });
    navigator.geolocation.getCurrentPosition(
      (p) => setSt({ fase: 'ok', lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => setSt({ fase: 'erro', msg: e.code === e.PERMISSION_DENIED ? 'Permissão negada. Libere a localização no navegador para ver o que está perto.' : 'Não deu para saber onde você está agora. Tente de novo.' }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }
  const todos = st?.fase === 'ok' ? relatos.filter(aberto).map((r) => ({ r, m: metros(st, r) })).filter((x) => x.m <= raio).sort((a, b) => a.m - b.m) : [];
  const perto = todos.slice(0, 9);
  const aviso = st?.fase === 'lendo' ? 'Procurando onde você está…' : st?.fase === 'erro' ? st.msg
    : st?.fase === 'ok' ? (todos.length ? `${todos.length} em aberto a até 1 km${todos.length > perto.length ? `; os ${perto.length} mais perto abaixo` : todos.length > 1 ? ', do mais perto para o mais longe' : ''}` : 'Ninguém relatou nada em aberto a até 1 km de você.')
    : 'Sua localização fica só neste aparelho.';
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={localizar} disabled={st?.fase === 'lendo'} className="btn-secondary text-sm disabled:opacity-60">
          <Icone d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" className="size-4" />
          {st?.fase === 'ok' ? 'Atualizar' : 'Usar minha localização'}
        </button>
        <p role="status" className="text-sm text-ink-muted">{aviso}</p>
      </div>
      {perto.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {perto.map(({ r, m }) => <li key={r.id} className="min-w-0"><CartaoRelato r={r} aoVer={aoVer} extra={<span className="mt-1.5 block text-[0.6875rem] font-semibold text-(--area-tinta)">{/* sítio e casa por dentro vêm numa grade de ~1 km: "a 150 m" seria falso */}{!acharBairro(r.neighborhood) || r.detalhes.dentro === 'Sim' ? 'Perto de você, lugar aproximado' : `A ${distancia(m)} de você`}</span>} /></li>)}
        </ul>
      )}
    </div>
  );
}

// Opções de bairro: a lista oficial e, à parte, distritos e sítios que aparecem nos relatos (posto
// da zona rural, lugar digitado). O bairro guardado em outra página também fica valendo aqui.
export function OpcoesBairro({ relatos, atual, extras = [] }: { relatos: Relato[]; atual: string; extras?: readonly string[] }) {
  const outros = [...new Set([...relatos.map((r) => r.neighborhood), ...extras].map(semDistrito))].filter((n) => n && n !== OUTRA_LOCALIDADE && !BAIRROS.some((b) => b.name === n)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return (
    <>
      {BAIRROS.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
      {outros.length > 0 && <optgroup label="Distritos e outros lugares">{outros.map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
      {atual && !BAIRROS.some((b) => b.name === atual) && !outros.includes(atual) && <option value={atual}>{atual}</option>}
    </>
  );
}

// "No seu bairro": o bairro guardado no aparelho (o mesmo da Água e da Limpeza) e o que segue
// aberto nele, do mais antigo para o mais recente.
// erro: a carga falhou; a lista vazia diria "nada em aberto", e isso não é verdade
export function NoSeuBairro({ relatos, aoVer, extras, vazio }: { relatos: Relato[]; aoVer: (r: Relato) => void; extras?: readonly string[]; vazio: string }) {
  const [bairro, escolher] = useMeuBairro();
  const id = useId();
  const abertos = relatos.filter((r) => semDistrito(r.neighborhood) === bairro && aberto(r)).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={id} className="text-sm font-semibold">Seu bairro</label>
        <select id={id} value={bairro} onChange={(e) => escolher(e.target.value)} className="field !mt-0 !w-auto max-w-full min-w-0 !py-1.5 text-sm">
          <option value="">Escolha</option>
          <OpcoesBairro relatos={relatos} atual={bairro} extras={extras} />
        </select>
        {/* a região de aviso fica montada e visível desde o início (escondida com display:none o leitor não a acompanha) */}
        <p role="status" className="text-sm text-ink-muted">{bairro ? (abertos.length === 1 ? '1 em aberto' : abertos.length ? `${abertos.length} em aberto, do mais antigo para o mais novo` : vazio) : ''}</p>
        {abertos.some(entraNaFolha) && <LinkCobrar area={abertos[0].area} bairro={abertos[0].neighborhood} />}
      </div>
      {bairro && abertos.length > 0 && <div className="mt-4"><ListaRelatos relatos={abertos} aoVer={aoVer} max={6} /></div>}
    </div>
  );
}

// "Eu também passo por isso" fora do mapa: a mesma confirmação anônima do balão (uma por rede).
export function EuTambem({ r, rotulo = 'Eu também passo por isso', className = '' }: { r: Relato; rotulo?: string; className?: string }) {
  const [st, setSt] = useState<{ fase: 'enviando' | 'feito' | 'erro'; msg?: string } | null>(null);
  const travado = st?.fase === 'enviando' || st?.fase === 'feito';
  async function confirmar() {
    if (travado) return;
    setSt({ fase: 'enviando' });
    const resp = await fetch(`/api/confirmacoes/${encodeURIComponent(r.id)}`, { method: 'POST', signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
    const j = await resp?.json().catch(() => null);
    if (resp?.ok && typeof j?.n === 'number') {
      avisarMudanca(r.id, { confirmacoes: j.n });
      setSt({ fase: 'feito', msg: j.nova === false ? 'Esta conexão já tinha confirmado este relato.' : 'Obrigado. Isso soma ao relato.' });
    } else setSt({ fase: 'erro', msg: j?.error ?? 'Não deu para registrar agora. Tente de novo em instantes.' });
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
      {/* aria-disabled, não disabled: desabilitar o botão com o foco nele jogava o foco do teclado para o <body> */}
      <button type="button" onClick={confirmar} aria-disabled={travado} className={`btn-area !py-2 text-sm ${travado ? 'opacity-70' : ''}`}>
        {st?.fase === 'feito' ? 'Anotado' : rotulo}
      </button>
      <span role="status" className="text-xs text-ink-muted">{st?.msg ?? ''}</span>
    </span>
  );
}

// Lugar de uma seção enquanto os relatos chegam. Se a carga falhou, diz isso: a seção vazia diria
// "nada relatado" (até "nada em aberto perto de você", que serve para escolher o caminho à noite).
export function Carregando({ erro, className = 'h-24' }: { erro: boolean; className?: string }) {
  return erro
    ? <p className="text-sm text-ink-muted">Não deu para carregar os relatos agora. Tente de novo em instantes.</p>
    : <div className={`shimmer rounded-2xl ${className}`} />;
}

// Abre o documento para cobrar (/cobrar) com os problemas em aberto do bairro (ou da unidade de saúde, ou da escola).
// lugar: a escola (Educação) ou a repartição (Outros), pelo nome
export function LinkCobrar({ area, bairro, unidade, nomeUnidade, lugar, rotulo = 'Documento para cobrar', className = 'text-sm' }: { area: AreaId; bairro?: string; unidade?: string; nomeUnidade?: string; lugar?: string; rotulo?: string; className?: string }) {
  const q = new URLSearchParams({ area, ...(unidade ? { unidade } : lugar ? { lugar } : { bairro: bairro ?? '' }) });
  const onde = lugar ?? nomeUnidade ?? bairro;
  return <Link href={`/cobrar?${q}`} aria-label={onde ? `Documento para cobrar: ${onde}` : undefined} className={`inline-block py-1 font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2.5 ${className}`}>{rotulo}</Link>;
}

// Quanto tempo leva para resolver, por grupo (bairro, responsável…). Entre os resolvidos, a
// MEDIANA de dias entre o relato e a solução: "metade resolvida em até N dias". A média
// enganaria (um caso de 200 dias puxa tudo). Junto, quantos seguem abertos e há quanto tempo.
// Sem ranking: a ordem é a dada (ou alfabética), com o seu bairro primeiro.
const mediana = (xs: number[]) => { const o = [...xs].sort((a, b) => a - b); const m = o.length >> 1; return o.length % 2 ? o[m] : Math.round((o[m - 1] + o[m]) / 2); };
const prazo = (d: number) => (d === 0 ? 'no mesmo dia' : d === 1 ? 'em até 1 dia' : `em até ${d} dias`);
const em = (d: number) => (d === 0 ? 'no mesmo dia' : `em ${d} ${d === 1 ? 'dia' : 'dias'}`);
export function TempoDeResposta({ relatos, grupo, ordem, vazio }: { relatos: Relato[]; grupo: (r: Relato) => string | undefined; ordem?: string[]; vazio: string }) {
  const [meu] = useMeuBairro();
  const [todos, setTodos] = useState(false);
  const m = new Map<string, { dias: number[]; abertos: number; antigo: number }>();
  for (const r of relatos) {
    const k = grupo(r);
    if (!k) continue;
    const g = m.get(k) ?? { dias: [], abertos: 0, antigo: 0 };
    if (r.resolvido_em) g.dias.push(Math.max(0, Math.round((Date.parse(r.resolvido_em) - Date.parse(r.occurred_on)) / 86400_000)));
    // a mesma idade das placas de "abertos há mais tempo": conta o tempo de antes do relato, se foi informado
    else if (aberto(r)) { g.abertos++; g.antigo = Math.max(g.antigo, diasAcumulados(r) ?? diasDesde(r.occurred_on)); }
    m.set(k, g);
  }
  const linhas = [...m.entries()].filter(([, g]) => g.dias.length || g.abertos)
    .sort(([a], [b]) => Number(b === meu) - Number(a === meu) || (ordem ? ordem.indexOf(a) - ordem.indexOf(b) : a.localeCompare(b, 'pt-BR')));
  if (!linhas.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  // com 2 a 4 casos, a barra e o texto usam o mais demorado; com 5 ou mais, a mediana
  const valor = (d: number[]) => (d.length >= 5 ? mediana(d) : Math.max(...d));
  const max = Math.max(1, ...linhas.map(([, g]) => (g.dias.length ? valor(g.dias) : 0)));
  // numa lista com mediana e com "o mais demorado", a barra comparava contas diferentes: [1, 1, 30] dava 30 e [5, 7, 7, 8, 9] dava 7
  const mesmaConta = new Set(linhas.filter(([, g]) => g.dias.length).map(([, g]) => g.dias.length >= 5)).size === 1;
  // 40 bairros davam 6 telas no celular: o seu bairro vem primeiro, e o resto a um toque
  const vistas = todos || linhas.length <= 9 ? linhas : linhas.slice(0, 8);
  return (<>
    <ul className="divide-y divide-white/8 border-y border-white/8">
      {vistas.map(([k, g]) => {
        const md = g.dias.length ? valor(g.dias) : null;
        return (
          <li key={k} className="grid gap-x-4 gap-y-1 py-3.5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center">
            <span className={`truncate text-sm ${k === meu ? 'font-bold text-(--area-tinta)' : 'font-semibold'}`}>{k}{k === meu && <span className="sr-only"> (seu bairro)</span>}</span>
            <span className="min-w-0">
              {md !== null ? (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {/* trilho de largura fixa: a barra mede o prazo, não o que sobrou do texto (no celular, 26 px
                      para 9 dias e 114 px para 5 dias) */}
                  {/* com um grupo só, a barra enchia sempre, até para 1 dia */}
                  {linhas.length > 1 && mesmaConta && <span aria-hidden="true" className="relative h-2 w-28 shrink-0 rounded-full bg-white/[.06] sm:w-40">
                    <span className="bar absolute inset-y-0 left-0 rounded-full bg-(--area-tinta)" style={{ width: `${Math.max(4, (md / max) * 100)}%` }} />
                  </span>}
                  {/* com 2 a 4 casos, "o do meio" não dizia nada: o mais demorado diz */}
                  <span className="min-w-0 text-sm">{g.dias.length >= 5 ? 'Metade resolvida ' : g.dias.length > 1 ? `${g.dias.length} resolvidos, o mais demorado ` : 'Resolvido '}<span className="font-semibold">{g.dias.length >= 5 ? prazo(md) : em(md)}</span>{g.dias.length >= 5 && <span className="text-ink-muted"> ({g.dias.length} casos)</span>}</span>
                </span>
              ) : <span className="text-sm text-ink-muted">Nenhum caso resolvido ainda</span>}
              {g.abertos > 0 && <span className="mt-0.5 block text-xs text-ink-muted">{g.abertos} {g.abertos === 1 ? 'segue aberto,' : 'seguem abertos, o mais antigo'} {g.antigo ? `há ${g.antigo} ${g.antigo === 1 ? 'dia' : 'dias'}` : 'de hoje'}</span>}
            </span>
          </li>
        );
      })}
    </ul>
    {vistas.length < linhas.length && <button type="button" onClick={() => setTodos(true)} className="btn-secondary mt-4">Ver a lista inteira ({linhas.length})</button>}
  </>);
}
