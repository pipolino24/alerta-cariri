'use client';

import { useCallback, useEffect, useRef, useState, useId } from 'react';
import { useRouter } from 'next/navigation';
import { BOLETIM, CATEGORIES, CATEGORY_IDS, PERIODS, RELATIONS, ehSensivel, type BoletimId, type PeriodId } from '@/lib/categories';
import { FLAG_REASONS } from '@/lib/flags';
import { PEDIDOS } from '@/lib/privacidade';
import Contagem from '@/components/Contagem';
import { TARJA, partes, resolver, type Censura } from '@/lib/tarja';
import { AREAS, AREA_IDS, CATEGORIAS, COMUNICADO, ORGAOS, ehAreaId, perguntasDe, type AreaId, tinta } from '@/lib/areas';
import { ACTIVE_CITY, CITIES, CITY_IDS } from '@/lib/cities';
import { BAIRROS, acharBairro } from '@/lib/bairros';
import { metros } from '@/lib/padroes';
import FilaFotos from './FilaFotos';
import PainelPadroes from './PainelPadroes';
import { comportamento } from '@/lib/movimento';

export type Report = {
  id: string; protocol: string; cep?: string | null; category: string; subtype: string; neighborhood: string; status: string;
  description: string; public_summary?: string | null; occurred_on: string; period?: string; created_at?: string;
  filter_issues?: unknown; ip?: string | null; device?: unknown; user_id?: string | null; author_email?: string | null;
  removed_reason?: string | null; removed_at?: string | null; edited_at?: string | null; open_flags?: number;
  relation?: string | null; lat?: number | null; lng?: number | null; sensitive_lock?: boolean; city?: string | null;
  police_report?: string | null;
  redactions?: unknown;
  device_hash?: string | null; mesmo_aparelho?: number; parecidos?: string[] | null; confirmacoes?: number;
  historico?: { action: string; reason: string | null; created_at: string; admin_id: string | null }[] | null;
  area?: string; detalhes?: Record<string, string> | null; detalhes_privados?: Record<string, string> | null;
  comunicado?: string | null; ainda_acontece?: string | null; resolvido_em?: string | null; resolvido_por?: string | null;
  fotos?: { id: string; status: string }[] | null;
};
// Um item da fila é um RELATO com as denúncias abertas dele, não uma denúncia solta.
export type Denuncia = { id: string; reason: string; details: string | null; created_at: string; ip: string | null; device?: unknown };
export type Flag = Report & { report_id: string; denuncias: Denuncia[] };
export type Person = { user_id: string; email: string; name: string | null; birth_date: string | null; phone: string | null; created_at: string; reports: number; is_admin: boolean };
export type Pedido = { id: string; kind: string; email: string; protocol: string | null; message: string | null; ip: string | null; created_at: string; answered_at: string | null; answer_note: string | null };
type Overview = {
  contagens: { hoje: number; semana: number; retidos: number; retido_mais_antigo?: string | null; publicados: number; removidos: number; denuncias: number; pessoas: number; privacidade: number; fotos: number; areas: Record<string, number> };
  serie: { dia: string; n: number }[];
  bairros: { bairro: string; n: number }[];
};
type Aba = 'visao' | 'denuncias' | 'retidos' | 'fotos' | 'relatos' | 'pessoas' | 'privacidade';
type Lista<T> = { itens: T[]; total: number; carregando: boolean };

const PAGINA = 20;
// Há quanto tempo está na fila: sem isto, retido antigo não se distinguia do de hoje.
const diasNaFila = (quando: string) => Math.floor((Date.now() - Date.parse(quando)) / 86_400_000);
const quantoNaFila = (quando: string) => { const n = diasNaFila(quando); return n <= 0 ? 'hoje' : n === 1 ? 'há 1 dia' : `há ${n} dias`; };

// Relato sem CEP conferido: a caixa da cidade cobre também Juazeiro e Barbalha, e o card só dizia "Centro".
// ponytail: centro mais perto, não o limite oficial; trocar por polígono do IBGE quando houver.
function ConferirLugar({ r }: { r: Report }) {
  if (r.lat == null || r.lng == null) return null;
  const p = { lat: +r.lat, lng: +r.lng };
  const distancia = (c: readonly [number, number]) => metros(p, { lng: c[0], lat: c[1] });
  const cidade = [...CITY_IDS].sort((a, b) => distancia(CITIES[a].center) - distancia(CITIES[b].center))[0];
  const bairro = acharBairro(r.neighborhood);
  return (
    <p className="mt-2 rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs">
      Lugar sem CEP conferido: {cidade === ACTIVE_CITY ? `o ponto fica mais perto de ${CITIES[cidade].label}` : <span className="font-semibold">o ponto fica mais perto de {CITIES[cidade].label}, não do Crato</span>}
      {bairro ? `, a ${(distancia(bairro.center) / 1000).toFixed(1)} km do centro do bairro ${bairro.name}.` : `. Bairro digitado à mão: ${r.neighborhood}.`} Confira no mapa antes de publicar.
    </p>
  );
}

const STATUS: Record<string, string> = { publicado: 'Publicado', retido: 'Retido', removido: 'Removido' };
// O moderation_log guarda a única explicação de por que um relato foi retido por
// texto repetido ou por denúncias. Até agora nada no painel lia essa tabela.
const ACOES_LOG: Record<string, string> = {
  auto_retido: 'Retido pela checagem', publicado: 'Publicado', removido: 'Removido',
  restaurado: 'Restaurado', editado: 'Editado', denuncia_ignorada: 'Denúncias mantidas no ar', excluido: 'Excluído',
  censurado: 'Trecho censurado', censura_removida: 'Censura desfeita',
  fechado_junto: 'Fechado junto com outro relato', reaberto: 'Reaberto pela moderação',
  foto_aprovar: 'Foto aprovada', foto_recusar: 'Foto recusada', foto_quarentena: 'Foto em quarentena',
  foto_editada: 'Foto corrigida (rosto ou placa borrados)', foto_editada_aprovada: 'Foto corrigida e aprovada',
  exportar_pessoal: 'Exportação com dados pessoais', privacidade_respondida: 'Pedido de privacidade respondido',
};
const vazio = <T,>(): Lista<T> => ({ itens: [], total: 0, carregando: false });
// fmt: data pura vinda do banco ("2026-10-29"), lida como dia local, sem fuso no meio.
const fmt = (s?: string | null) => (s ? new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') : '—');
// fmtDia/fmtHora: carimbo de tempo em ISO; converte para o horário de quem está lendo.
// Usar fmt aqui mostrava o dia seguinte em tudo que foi enviado depois das 21h.
const fmtDia = (s?: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR') : '—');
const fmtHora = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

const ROTULOS: Record<string, string> = {
  navegador: 'Navegador', idiomaPedido: 'Idioma do pedido', origemLocal: 'Origem do IP', latIp: 'Lat. do IP', lngIp: 'Long. do IP',
  provedor: 'Provedor (ASN)', recebidoEm: 'Recebido em', tela: 'Tela', janela: 'Janela', pixelRatio: 'Densidade', fuso: 'Fuso',
  idiomas: 'Idiomas', plataforma: 'Plataforma', marcas: 'Navegador declarado', movel: 'Celular', toque: 'Pontos de toque',
  nucleos: 'Núcleos', memoria: 'Memória (GB)', conexao: 'Conexão', cookies: 'Cookies',
  modelo: 'Modelo do aparelho', sistemaVersao: 'Versão do sistema', arquitetura: 'Arquitetura', versaoCompleta: 'Versão completa',
  automatizado: 'Navegador automatizado', tempoNoFormulario: 'Tempo no formulário', origem: 'Chegou de', pontoPor: 'Ponto marcado por',
  gps: 'GPS do aparelho', paisIp: 'País do IP', cepIp: 'CEP do IP', fusoIp: 'Fuso do IP', cadeiaIp: 'Cadeia de IPs', alertas: 'Alertas',
};

// Valor legível de um sinal do aparelho: objeto e lista viram texto, tempo vira segundos.
function valorSinal(k: string, v: unknown) {
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  if (k === 'tempoNoFormulario' && typeof v === 'number') return `${Math.round(v / 1000)} s`;
  if (k === 'pontoPor') return ({ gps: 'GPS do aparelho', cep: 'busca do CEP', mapa: 'toque no mapa' } as Record<string, string>)[String(v)] ?? String(v);
  if (k === 'gps' && v && typeof v === 'object') {
    const g = v as { lat: number; lng: number; precisao: number; dentroDaCidade: boolean };
    return `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)} · precisão ${g.precisao} m · ${g.dentroDaCidade ? 'dentro' : 'FORA'} da cidade`;
  }
  if (Array.isArray(v)) return v.length ? v.join('; ') : 'nenhum';
  if (v && typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

// Linhas antigas podem ter chegado como texto JSON; normaliza antes de usar.
function comoObjeto(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === 'string') { try { const o = JSON.parse(v); return o && typeof o === 'object' ? (o as Record<string, unknown>) : null; } catch { return null; } }
  return typeof v === 'object' ? (v as Record<string, unknown>) : null;
}
function comoLista(v: unknown): { label: string; match: string; kind?: string; severity?: string }[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { try { const o = JSON.parse(v); return Array.isArray(o) ? o : []; } catch { return []; } }
  return [];
}

function Dispositivo({ dados: bruto, titulo }: { dados?: unknown; titulo: string }) {
  const dados = comoObjeto(bruto);
  if (!dados || Object.keys(dados).length === 0) return null;
  return (
    <details className="mt-2 w-full">
      <summary className="cursor-pointer text-[0.6875rem] font-medium text-amber">{titulo}</summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-xl bg-white/[0.03] p-3 text-[0.6875rem] sm:grid-cols-2">
        {Object.entries(dados).map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="shrink-0 text-ink-muted">{ROTULOS[k] ?? k}:</dt>
            <dd className="min-w-0 break-words">{valorSinal(k, v)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function EditForm({ r, onDone }: { r: Report; onDone: () => void }) {
  const uid = useId();
  const [cat, setCat] = useState<string>(r.category);
  // crime só vira outro crime; serviço pode mudar de área (esgoto relatado como água)
  const seg = (r.area ?? 'seguranca') === 'seguranca';
  const [sub, setSub] = useState(r.subtype);
  const [nb, setNb] = useState(r.neighborhood);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [resumo, setResumo] = useState(r.public_summary ?? '');
  const [desproteger, setDesproteger] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErro('');
    const res = await fetch(`/api/admin/reports/${r.id}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      // o texto só vai se mudou (com o que o admin viu, para o servidor recusar se outro mexeu)
      body: JSON.stringify({ action: 'editar', category: cat, subtype: sub, neighborhood: nb, desproteger, detalhes: Object.keys(respostas).length ? respostas : undefined, antes: { category: r.category, subtype: r.subtype, neighborhood: r.neighborhood }, ...(resumo.trim() !== (r.public_summary ?? '').trim() ? { public_summary: resumo, resumo_antes: r.public_summary } : {}) }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) return onDone();
    // antes isto falhava calado: o botão voltava de "Salvando…" para "Salvar" e pronto
    const d = await res?.json().catch(() => null);
    setErro(d?.error ?? 'Não foi possível salvar. Tente de novo.');
  }
  return (
    <form onSubmit={salvar} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${uid}-cat`} className="block text-xs font-medium">Categoria</label>
        {/* foco aqui ao abrir: sem ele, digitar depois do atalho E disparava os outros atalhos */}
        <select id={`${uid}-cat`} autoFocus value={cat} onChange={(e) => { setCat(e.target.value); setSub(''); }} className="field">
          {seg
            ? CATEGORY_IDS.map((id) => <option key={id} value={id}>{CATEGORIES[id].label}</option>)
            : AREA_IDS.filter((a) => a !== 'seguranca').map((a) => (
                <optgroup key={a} label={AREAS[a].rotulo}>
                  {Object.entries(AREAS[a].categorias as Record<string, { label: string }>).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
                </optgroup>
              ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${uid}-sub`} className="block text-xs font-medium">Tipo</label>
        <select id={`${uid}-sub`} value={sub} onChange={(e) => setSub(e.target.value)} required className="field">
          <option value="" disabled>Selecione</option>
          {(CATEGORIAS[cat]?.subtypes ?? []).map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${uid}-nb`} className="block text-xs font-medium">Bairro</label>
        <input id={`${uid}-nb`} list={`${uid}-bairros`} value={nb} onChange={(e) => setNb(e.target.value)} required className="field" />
        <datalist id={`${uid}-bairros`}>{BAIRROS.map((b) => <option key={b.name} value={b.name} />)}</datalist>
      </div>
      {/* o filtro pode ter segurado um nome numa resposta ("EEF Pedro, filha da Ana"): sem isto, só restava publicar o nome ou tirar o relato */}
      {!seg && perguntasDe(r.area as AreaId, sub).filter((q) => q.tipo === 'texto' && r.detalhes?.[q.id]).map((q) => (
        <div key={q.id} className="sm:col-span-2">
          <label htmlFor={`${uid}-${q.id}`} className="block text-xs font-medium">{q.rotulo} (vazio apaga a resposta)</label>
          <input id={`${uid}-${q.id}`} value={respostas[q.id] ?? r.detalhes?.[q.id] ?? ''} onChange={(e) => setRespostas((x) => ({ ...x, [q.id]: e.target.value }))} maxLength={80} className="field" />
        </div>
      ))}
      <div className="sm:col-span-2">
        <label htmlFor={`${uid}-txt`} className="block text-xs font-medium">Texto público (o original fica privado)</label>
        <textarea id={`${uid}-txt`} value={resumo} onChange={(e) => setResumo(e.target.value)} rows={3} maxLength={2000} className="field" />
        {/[⟦⟧]/.test(resumo) && (
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            Marcas como ⟦1⟧ são trechos censurados: no mapa viram uma tarja preta. Apagar a marca aqui tira a tarja e o
            trecho some de vez do texto público. Para censurar um trecho novo, feche a edição, selecione o trecho no texto
            e use o botão Censurar.
          </p>
        )}
      </div>
      {/* também quando a trava foi desligada mas o tipo segue sensível: sem o aviso, a próxima troca de tipo revelava o ponto */}
      {(r.sensitive_lock || ehSensivel(r.category, r.subtype)) && (
        <div className="rounded-2xl border border-amber/30 bg-amber/[0.07] p-4 sm:col-span-2">
          <p className="text-xs font-semibold text-amber">Proteção reforçada ativa</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {r.area === 'saude' ? 'Este caso não vai ao mapa nem às listas: só entra no total do mês, sem bairro, texto nem respostas.' : 'O mapa mostra este caso com cerca de 1,1 km de imprecisão e só o mês do fato.'} Reclassificar o tipo não tira
            essa proteção. Se tirar, o ponto passa a aparecer com cerca de 110 metros e o dia exato fica visível.
          </p>
          <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
            <input type="checkbox" checked={desproteger} onChange={(e) => setDesproteger(e.target.checked)} className="mt-0.5 size-4 shrink-0 rounded accent-accent" />
            <span>Tirar a proteção reforçada deste relato. Só marque se tiver certeza de que não há vítima exposta.</span>
          </label>
        </div>
      )}
      {erro && <p role="alert" className="text-xs font-medium text-accent sm:col-span-2">{erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary !px-4 !py-2 text-xs disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" onClick={onDone} className="btn-secondary !px-4 !py-2 text-xs">Cancelar</button>
      </div>
    </form>
  );
}

const comoCensuras = (v: unknown): Censura[] => {
  const x = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return []; } })() : v;
  return Array.isArray(x) ? (x as Censura[]) : [];
};
const alertasDe = (device: unknown): string[] => {
  const d = comoObjeto(device);
  return Array.isArray(d?.alertas) ? (d!.alertas as string[]) : [];
};
const curto = (t: string) => (t.length > 28 ? `${t.slice(0, 26)}…` : t);

// Texto público com tarja. O admin vê o trecho censurado, marcado como tal; o
// mapa recebe █████ no lugar, sem o texto embaixo. Selecionar um trecho e clicar
// em "Censurar" substitui todas as ocorrências dele no texto público.
function TextoCensuravel({ r, aoMudar }: { r: Report; aoMudar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [selecao, setSelecao] = useState('');
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState('');
  // sem texto público, nada vai ao mapa: mostrar a descrição privada como "texto no mapa" levava
  // a censurar (e publicar) o resto dela
  const texto = r.public_summary ?? '';
  const censuras = comoCensuras(r.redactions);
  const original = resolver(texto, censuras);

  // Guarda a última seleção feita DENTRO deste texto. No celular, tocar no botão
  // apaga a seleção antes do clique; por isso ela é lembrada aqui.
  useEffect(() => {
    const ver = () => {
      const s = window.getSelection();
      const box = caixa.current;
      if (!s || !box || s.isCollapsed) return;
      const dentro = !!s.anchorNode && !!s.focusNode && box.contains(s.anchorNode) && box.contains(s.focusNode);
      setSelecao(dentro ? s.toString() : '');
    };
    document.addEventListener('selectionchange', ver);
    return () => document.removeEventListener('selectionchange', ver);
  }, []);

  async function enviar(corpo: Record<string, unknown>) {
    setBusy(true);
    setErro('');
    const res = await fetch(`/api/admin/reports/${r.id}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setSelecao('');
      window.getSelection()?.removeAllRanges();
      return aoMudar();
    }
    const d = await res?.json().catch(() => null);
    setErro(d?.error ?? 'Não foi possível aplicar a censura.');
  }

  function censurarSelecao() {
    const t = selecao.trim();
    if (t.length < 2) return setErro('Selecione pelo menos 2 caracteres do texto.');
    const vezes = texto.split(t).length - 1;
    if (vezes > 1 && !window.confirm(`"${curto(t)}" aparece ${vezes} vezes no texto. Censurar todas?`)) return;
    enviar({ action: 'censurar', trecho: t });
  }

  if (r.public_summary == null) return <p className="mt-3 text-xs text-ink-muted">Sem texto público: o mapa não mostra texto deste relato.</p>;
  return (
    <div className="mt-3">
      <p className="text-[0.625rem] font-semibold uppercase tracking-[0.18em] text-ink-muted">
        {r.area === 'saude' && r.sensitive_lock ? 'Texto (não vai ao público: só entra no total do mês)' : r.sensitive_lock || ehSensivel(r.category, r.subtype) ? 'Texto (não vai ao mapa: caso sensível mostra só o tipo, o mês e a zona)' : r.area === 'saude' || r.category === 'limpeza_descarte' ? 'Texto (só aparece com 5 relatos no mesmo lugar)' : 'Texto no mapa'} {censuras.length > 0 && <span className="normal-case tracking-normal">· {censuras.length} trecho(s) censurado(s)</span>}
      </p>
      <div ref={caixa} className="mt-1.5 text-sm leading-relaxed selection:bg-accent/40">
        {partes(texto).map((p, i) => {
          if (p.tipo === 'texto') return <span key={i}>{p.valor}</span>;
          const c = censuras.find((x) => x.n === p.n);
          return (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={() => c && window.confirm(`Desfazer a censura de "${curto(c.texto)}"? O trecho volta a aparecer no mapa.`) && enviar({ action: 'descensurar', n: p.n })}
              title="Censurado: no mapa aparece como tarja preta, sem o texto. Clique para desfazer."
              className="tarja-admin"
            >
              {c?.texto ?? TARJA}
              <span aria-hidden="true" className="tarja-admin-rotulo">censurado</span>
            </button>
          );
        })}
      </div>
      {original !== r.description && (
        <p className="mt-1.5 text-xs text-ink-muted">Texto original enviado: {r.description}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !selecao.trim()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={censurarSelecao}
          className="btn-secondary !px-3 !py-1.5 text-xs disabled:opacity-40"
        >
          {busy ? 'Aplicando…' : selecao.trim() ? `Censurar "${curto(selecao.trim())}"` : 'Selecione um trecho para censurar'}
        </button>
      </div>
      {erro && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{erro}</p>}
    </div>
  );
}

// Serviço público: respostas, comunicação ao órgão (com o que só o painel vê) e fotos.
function DetalhesServico({ r, area }: { r: Report; area: AreaId }) {
  const d = r.detalhes ?? {};
  const p = r.detalhes_privados ?? {};
  const perguntas = perguntasDe(area, r.subtype).filter((q) => d[q.id]);
  const canal = d.canal ? (d.canal in ORGAOS ? ORGAOS[d.canal as keyof typeof ORGAOS].nome : 'outro órgão') : '';
  return (
    <div className="mt-3 grid gap-x-6 gap-y-1 rounded-xl border border-white/8 bg-white/[.03] p-3 text-xs sm:grid-cols-2">
      {d.unidade && <p className="sm:col-span-2"><span className="text-ink-muted">Unidade:</span> {d.unidade}</p>}
      {d.hora && <p><span className="text-ink-muted">Hora:</span> {d.hora}</p>}
      {perguntas.map((q) => <p key={q.id}><span className="text-ink-muted">{q.rotulo}</span> {d[q.id]}</p>)}
      <p className="sm:col-span-2">
        <span className="text-ink-muted">Órgão:</span> {r.comunicado ? COMUNICADO[r.comunicado as keyof typeof COMUNICADO] ?? r.comunicado : '—'}
        {canal && ` · ${canal}`}{d.resposta && ` · ${d.resposta}`}
        {p.protocolo && <span className="text-amber"> · protocolo do órgão {p.protocolo} (privado)</span>}
        {p.motivo && <span className="text-amber"> · não comunicou: {p.motivo} (privado)</span>}
      </p>
      <p className="sm:col-span-2">
        <span className="text-ink-muted">Situação:</span>{' '}
        {r.resolvido_em ? `resolvido em ${fmt(r.resolvido_em)} (${r.resolvido_por ?? '—'})` : r.ainda_acontece === 'sim' ? 'continua' : r.ainda_acontece === 'nao' ? 'parou' : 'em aberto'}
      </p>
      {(r.fotos?.length ?? 0) > 0 && (
        <p className="sm:col-span-2"><span className="text-ink-muted">Fotos:</span> {r.fotos!.map((f) => f.status).join(', ')} (modere na aba Fotos)</p>
      )}
    </div>
  );
}

function Cartao({
  r, chave, selecionado, onSelecionar, children, editando, setEditando, aoMudar, aoBuscar, ativo, aoFocar,
}: {
  ativo?: boolean; // cartão sob o cursor do teclado (J/K)
  aoFocar?: () => void; // clique ou foco no cartão leva o cursor do teclado para ele
  aoBuscar?: (texto: string) => void;
  // chave: identidade do CARTÃO. Na aba Denúncias o mesmo relato aparece uma vez por
  // denúncia, e usar r.id abria o formulário de edição em todos os cartões ao mesmo tempo.
  r: Report; chave?: string; selecionado?: boolean; onSelecionar?: (id: string) => void; children?: React.ReactNode;
  editando: string | null; setEditando: (v: string | null) => void; aoMudar: () => void;
}) {
  const cor = CATEGORIAS[r.category]?.color ?? '#8A939C';
  const area = ehAreaId(r.area) ? r.area : 'seguranca';
  const eu = chave ?? r.id;
  return (
    <li data-ativo={ativo || undefined} onPointerDownCapture={aoFocar} onFocusCapture={aoFocar} className={`card p-5 transition-[box-shadow,border-color] duration-200 ${ativo ? '!border-accent/60 shadow-[0_0_0_1px_rgba(255,90,61,.35),0_18px_40px_-20px_rgba(255,90,61,.45)]' : ''}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {onSelecionar && (
          <input
            type="checkbox" checked={!!selecionado} onChange={() => onSelecionar(r.id)}
            aria-label={`Selecionar relato ${r.protocol}`} className="size-4 accent-accent"
          />
        )}
        {area !== 'seguranca' && <span className="rounded-full border px-2 py-0.5 font-semibold" style={{ borderColor: AREAS[area].cor + '66', color: tinta(AREAS[area].cor) }}>{AREAS[area].curto}</span>}
        <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: cor + '22', color: tinta(cor) }}>{CATEGORIAS[r.category]?.label ?? r.category}</span>
        <span className="font-medium text-ink">{r.subtype}</span>
        {/* sem "·" na frente: quebrando a linha no celular ele ficava sobrando no começo */}
        <span className="text-ink-muted">{r.neighborhood} · fato em {fmt(r.occurred_on)}</span>
        {(r.confirmacoes ?? 0) > 0 && (
          <span title="Pessoas que disseram ter visto ou sabido do mesmo fato (uma por conexão)" className="rounded-full bg-[#7BD389]/15 px-2 py-0.5 font-semibold text-ok">
            {r.confirmacoes} confirma{r.confirmacoes === 1 ? 'ção' : 'ções'}
          </span>
        )}
        {(r.sensitive_lock || ehSensivel(r.category, r.subtype)) && (
          <span title={r.area === 'saude' ? 'Não vai ao mapa: só entra no total do mês' : 'O mapa mostra este caso com ~1,1 km de imprecisão e só o mês do fato'} className="rounded-full bg-amber/15 px-2 py-0.5 font-semibold text-amber">
            Proteção reforçada
          </span>
        )}
        {r.status === 'retido' && r.created_at && <span className={`rounded-full px-2 py-0.5 font-semibold ${diasNaFila(r.created_at) >= 2 ? 'bg-accent/15 text-accent' : 'bg-white/5 text-ink-muted'}`}>{quantoNaFila(r.created_at)}</span>}
        <span className="font-mono text-ink-muted sm:ml-auto">{r.protocol} · {STATUS[r.status] ?? r.status}</span>
      </div>
      <TextoCensuravel r={r} aoMudar={aoMudar} />
      {area !== 'seguranca' && <DetalhesServico r={r} area={area} />}
      {comoLista(r.filter_issues).length > 0 && (
        <p className="mt-2 text-xs text-amber">Filtro: {comoLista(r.filter_issues).map((i) => (i.match ? `${i.label} ("${i.match}")` : i.label)).join('; ')}</p>
      )}
      {/* sempre: voltou para a fila por denúncia, ou por mais de um motivo, e o "Filtro" antigo escondia o de agora */}
      {r.status === 'retido' && (
        <p className="mt-2 text-xs text-amber">
          Motivo: {r.historico?.find((h) => h.action === 'auto_retido')?.reason ?? 'não registrado'}
        </p>
      )}
      {comoLista(r.filter_issues).some((i) => i.kind === 'cep') && <ConferirLugar r={r} />}
      {(r.historico?.length ?? 0) > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-ink-muted hover:text-ink">Histórico de moderação ({r.historico!.length})</summary>
          <ol className="mt-2 space-y-1 border-l border-white/10 pl-3">
            {r.historico!.map((h, i) => (
              <li key={i} className="text-ink-muted">
                <span className="text-ink">{ACOES_LOG[h.action] ?? h.action}</span> · {fmtHora(h.created_at)}
                {h.reason ? ` · ${h.reason}` : ''}
                {h.admin_id ? '' : ' · automático'}
              </li>
            ))}
          </ol>
        </details>
      )}
      <p className="mt-2 text-[0.6875rem] text-ink-muted">
        {r.relation ? `${RELATIONS[r.relation as keyof typeof RELATIONS] ?? r.relation} · ` : ''}
        {r.police_report ? `BO: ${BOLETIM[r.police_report as BoletimId]?.label ?? r.police_report} · ` : ''}
        {r.period ? `${PERIODS[r.period as PeriodId] ?? r.period} · ` : ''}
        {r.lat != null && r.lng != null && (
          <>
            {/* 4 casas (~10 m): basta para conferir o lugar, sem mandar o ponto exato para fora;
                caso sensível vai com 3 (~110 m), a mesma precisão que o mapa público nunca passa disso */}
            <a href={(() => { const k = r.sensitive_lock || ehSensivel(r.category, r.subtype) ? 3 : 4; const la = (+r.lat).toFixed(k), lo = (+r.lng!).toFixed(k); return `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=${k === 3 ? 15 : 17}/${la}/${lo}`; })()} target="_blank" rel="noreferrer" className="text-amber underline underline-offset-4">ver o ponto</a>
            {' · '}
          </>
        )}
        Enviado {fmtHora(r.created_at)} · IP {r.ip ?? '—'} · CEP {r.cep ?? '—'} · autor {r.author_email ?? (r.user_id ? 'conta excluída' : 'anônimo')}
        {r.removed_reason ? ` · removido: ${r.removed_reason}` : ''}{r.edited_at ? ` · editado ${fmtHora(r.edited_at)}` : ''}
        {r.open_flags ? ` · ${r.open_flags} denunciante(s)` : ''}
      </p>
      {alertasDe(r.device).length > 0 && (
        <p className="mt-2 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent">
          Alerta de fraude: {alertasDe(r.device).join('; ')}
        </p>
      )}
      {(r.parecidos?.length ?? 0) > 0 && (
        <p className="mt-2 text-xs text-amber">
          Possível duplicado (mesmo tipo, até ~300 m, até 1 dia de diferença):{' '}
          {r.parecidos!.map((p, i) => (
            <span key={p}>
              {i > 0 && ', '}
              <button type="button" onClick={() => aoBuscar?.(p)} className="font-mono underline hover:no-underline">{p}</button>
            </span>
          ))}
        </p>
      )}
      {(r.mesmo_aparelho ?? 0) > 1 && r.device_hash && (
        <p className="mt-2 text-xs text-amber">
          Mesmo aparelho em {r.mesmo_aparelho} relatos ·{' '}
          <button type="button" onClick={() => aoBuscar?.(r.device_hash!)} className="underline hover:no-underline">ver todos</button>
        </p>
      )}
      <Dispositivo dados={r.device} titulo="Aparelho de quem relatou" />
      <div className="mt-4 flex flex-wrap gap-2">
        {children}
        <button type="button" onClick={() => setEditando(editando === eu ? null : eu)} className="btn-secondary !px-3 !py-1.5 text-xs">
          {editando === eu ? 'Fechar edição' : 'Editar / censurar'}
        </button>
      </div>
      {editando === eu && <EditForm r={r} onDone={() => { setEditando(null); aoMudar(); }} />}
    </li>
  );
}

function Grafico({ serie }: { serie: { dia: string; n: number }[] }) {
  const max = Math.max(1, ...serie.map((d) => d.n));
  return (
    <div className="card p-6">
      <h3 className="text-sm font-semibold">Relatos por dia <span className="text-ink-muted">· 14 dias</span></h3>
      <div className="mt-5 flex h-28 items-end gap-1.5">
        {serie.map((d, i) => (
          // h-full no item: sem altura definida aqui, a porcentagem da barra virava zero
          <div key={d.dia} className="group relative flex h-full flex-1 items-end" title={`${fmt(d.dia)}: ${d.n}`}>
            <div className="coluna w-full rounded-t bg-accent/70 transition-colors group-hover:bg-accent" style={{ height: `${Math.max(3, (d.n / max) * 100)}%`, animationDelay: `${i * 30}ms` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[0.625rem] uppercase tracking-wider text-ink-muted">
        <span>{fmt(serie[0]?.dia)}</span>
        <span className="text-accent">pico {max}/dia</span>
        <span>{fmt(serie.at(-1)?.dia)}</span>
      </div>
    </div>
  );
}

// Fila vazia e falha de carregamento parecem iguais na tela se ninguém disser a diferença.
function Vazio({ falhou, texto, recarregar }: { falhou: boolean; texto: string; recarregar: () => void }) {
  if (!falhou) return <p className="mt-4 text-sm text-ink-muted">{texto}</p>;
  return (
    <div className="card mt-4 flex flex-wrap items-center gap-3 p-5">
      <p className="text-sm text-ink-muted">Não deu para carregar esta lista. Ela pode não estar vazia.</p>
      <button type="button" onClick={recarregar} className="btn-secondary !px-3 !py-1.5 text-xs">Tentar de novo</button>
    </div>
  );
}

function Mais({ lista, carregar }: { lista: Lista<unknown>; carregar: () => void }) {
  return (
    <div className="mt-4 flex items-center justify-between text-xs text-ink-muted">
      <span>mostrando {lista.itens.length} de {lista.total}</span>
      {lista.itens.length < lista.total && (
        <button type="button" onClick={carregar} disabled={lista.carregando} className="btn-secondary !px-4 !py-2 text-xs disabled:opacity-60">
          {lista.carregando ? 'Carregando…' : 'Carregar mais'}
        </button>
      )}
    </div>
  );
}

// Cartão de um pedido de privacidade. Fica no nível do módulo para não remontar
// a cada render e perder o texto que o admin está digitando na anotação.
function CartaoPedido({ p, busy, aoResponder }: { p: Pedido; busy: boolean; aoResponder: (id: string, nota: string) => void }) {
  const [nota, setNota] = useState('');
  const aberto = !p.answered_at;
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${aberto ? 'bg-accent/15 text-accent' : 'bg-white/8 text-ink-muted'}`}>
          {PEDIDOS[p.kind as keyof typeof PEDIDOS]?.label ?? p.kind}
        </span>
        <span className="font-medium text-ink">{p.email}</span>
        {p.protocol && <span className="font-mono text-ink-muted">{p.protocol}</span>}
        <span className="font-mono text-ink-muted sm:ml-auto">{aberto ? 'Aberto' : 'Respondido'}</span>
      </div>
      {p.message && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{p.message}</p>}
      <p className="mt-2 text-[0.6875rem] text-ink-muted">
        Recebido {fmtHora(p.created_at)} · IP {p.ip ?? '—'}
        {p.answered_at ? ` · respondido ${fmtHora(p.answered_at)}` : ''}
      </p>
      {p.answer_note && <p className="mt-1 text-xs text-ink-muted">Anotação: {p.answer_note}</p>}
      {aberto && (
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000}
            placeholder="O que foi feito (fica no registro)"
            className="field !mt-0 min-w-[220px] flex-1 text-sm"
          />
          <button type="button" disabled={busy} onClick={() => aoResponder(p.id, nota)} className="btn-secondary !px-3 !py-1.5 text-xs">
            Marcar como respondido
          </button>
        </div>
      )}
    </li>
  );
}

export default function AdminDashboard({ admin }: { admin: { id: string; email: string } }) {
  const router = useRouter();
  const [aba, setAba] = useState<Aba>('visao');
  const [visao, setVisao] = useState<Overview | null>(null);
  const [flags, setFlags] = useState<Lista<Flag>>(vazio<Flag>());
  const [retidos, setRetidos] = useState<Lista<Report>>(vazio<Report>());
  const [relatos, setRelatos] = useState<Lista<Report>>(vazio<Report>());
  const [pessoas, setPessoas] = useState<Lista<Person>>(vazio<Person>());
  const [pedidos, setPedidos] = useState<Lista<Pedido>>(vazio<Pedido>());
  const [pedidosAbertos, setPedidosAbertos] = useState(true);
  const [editando, setEditando] = useState<string | null>(null);
  // cursor do teclado nas filas de moderação (Retidos e Denúncias)
  const [cursor, setCursor] = useState(0);
  const trocarAba = (a: Aba) => { setCursor(0); setAba(a); };
  const [selecao, setSelecao] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [categoria, setCategoria] = useState('');
  const [areaFiltro, setAreaFiltro] = useState('');
  // filtros da última busca: "Carregar mais" e a exportação seguem estes, não o que está digitado
  // e ainda não foi buscado (a página 2 e o CSV saíam de outro recorte)
  const [aplicados, setAplicados] = useState<Record<string, string>>({});
  const [usuario, setUsuario] = useState('');
  const [pq, setPq] = useState('');

  // Falha de carregamento precisa ficar distinguível de "fila vazia": antes o admin
  // lia "Nenhuma denúncia pendente" quando o que houve foi a conexão cair.
  const [falhou, setFalhou] = useState(false);
  const pegar = useCallback(async (url: string) => {
    const r = await fetch(url).catch(() => null);
    if (!r?.ok) {
      const d = await r?.json().catch(() => null);
      setMsg(d?.error ?? (r?.status === 401 ? 'Sua sessão expirou. Entre de novo.' : 'Não foi possível carregar.'));
      setFalhou(true);
      return null;
    }
    setFalhou(false);
    setMsg('');
    return r.json();
  }, []);

  const [atualizado, setAtualizado] = useState('');
  const carregarVisao = useCallback(async () => {
    const v = await pegar('/api/admin/overview');
    setVisao(v);
    if (v) setAtualizado(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  }, [pegar]);

  const carregarFlags = useCallback(async (mais = false) => {
    setFlags((s) => ({ ...s, carregando: true }));
    const off = mais ? flags.itens.length : 0;
    const d = await pegar(`/api/admin/flags?limit=${PAGINA}&offset=${off}`);
    setFlags((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, flags.itens.length]);

  const [motivoRetido, setMotivoRetido] = useState('');
  const carregarRetidos = useCallback(async (mais = false) => {
    setRetidos((s) => ({ ...s, carregando: true }));
    const off = mais ? retidos.itens.length : 0;
    const d = await pegar(`/api/admin/reports?status=retido&limit=${PAGINA}&offset=${off}&motivo=${motivoRetido}`);
    setRetidos((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, retidos.itens.length, motivoRetido]);

  const carregarRelatos = useCallback(async (mais = false, filtros?: { q?: string; status?: string; category?: string; user?: string; area?: string }) => {
    setRelatos((s) => ({ ...s, carregando: true }));
    const f = filtros ?? (mais ? aplicados : { q, status, category: categoria, user: usuario, area: areaFiltro });
    if (!mais) setAplicados(Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<string, string>);
    const off = mais ? relatos.itens.length : 0;
    const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), limit: String(PAGINA), offset: String(off) });
    const d = await pegar(`/api/admin/reports?${params}`);
    setRelatos((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, q, status, categoria, usuario, areaFiltro, aplicados, relatos.itens.length]);

  const carregarPessoas = useCallback(async (mais = false, texto?: string) => {
    setPessoas((s) => ({ ...s, carregando: true }));
    const off = mais ? pessoas.itens.length : 0;
    const d = await pegar(`/api/admin/users?q=${encodeURIComponent(texto ?? pq)}&limit=${PAGINA}&offset=${off}`);
    setPessoas((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, pq, pessoas.itens.length]);

  const carregarPedidos = useCallback(async (mais = false, abertos?: boolean) => {
    setPedidos((s) => ({ ...s, carregando: true }));
    const off = mais ? pedidos.itens.length : 0;
    const so = (abertos ?? pedidosAbertos) ? '1' : '0';
    const d = await pegar(`/api/admin/privacidade?abertos=${so}&limit=${PAGINA}&offset=${off}`);
    setPedidos((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, pedidos.itens.length, pedidosAbertos]);

  // Carrega a aba escolhida, uma vez, fora do ciclo do efeito.
  useEffect(() => {
    const t = setTimeout(() => {
      if (aba === 'visao' && !visao) carregarVisao();
      if (aba === 'denuncias' && flags.itens.length === 0 && flags.total === 0) carregarFlags();
      // sempre de novo: a fila muda sem ninguém aqui, e entrar na aba via a de horas atrás
      if (aba === 'retidos') carregarRetidos();
      if (aba === 'relatos' && relatos.itens.length === 0 && relatos.total === 0) carregarRelatos();
      if (aba === 'pessoas' && pessoas.itens.length === 0 && pessoas.total === 0) carregarPessoas();
      if (aba === 'privacidade' && pedidos.itens.length === 0 && pedidos.total === 0) carregarPedidos();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, motivoRetido]);

  // devolve a promessa: a ação só libera o painel quando a fila já veio atualizada
  const recarregar = useCallback(() => {
    const cargas: Promise<unknown>[] = [carregarVisao()];
    if (aba === 'denuncias') cargas.push(carregarFlags());
    if (aba === 'retidos') { setSelecao(new Set()); cargas.push(carregarRetidos()); }
    if (aba === 'relatos') cargas.push(carregarRelatos());
    if (aba === 'privacidade') cargas.push(carregarPedidos());
    return Promise.all(cargas);
  }, [aba, carregarVisao, carregarFlags, carregarRetidos, carregarRelatos, carregarPedidos]);

  async function acao(url: string, body: Record<string, unknown>) {
    setBusy(true);
    setMsg('');
    const r = await fetch(url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) {
      // a API explica o que houve (sessão caída, outro admin já decidiu, tipo inválido);
      // jogar isso fora deixava tudo como "não foi possível"
      // 409: a fila na tela estava velha; atualiza antes de liberar (e o recado vem depois: a recarga limpa a mensagem)
      if (r?.status === 409) await recarregar().catch(() => null);
      setMsg(d?.error ?? 'Não foi possível aplicar a ação.');
      return setBusy(false);
    }
    // ocupado até a fila nova chegar: um atalho apertado nesse meio agia sobre o item já decidido
    await recarregar().catch(() => null);
    // o recado depois da recarga: ela limpa a mensagem ao terminar, e o aviso sumia antes de alguém ler
    if (typeof d?.afetados === 'number' && typeof d?.pedidos === 'number' && d.afetados < d.pedidos) {
      setMsg(`${d.afetados} de ${d.pedidos} relatos mudaram. Os outros seguem na fila: caso sensível ou com motivo de revisão sai um a um, ou já foi decidido.`);
    }
    setBusy(false);
  }
  const acaoRelato = (id: string, action: 'remover' | 'publicar' | 'restaurar' | 'excluir' | 'reabrir', r?: Report) => {
    let reason: string | null = null;
    // o atalho P publicava caso sensível sem pergunta nenhuma: esse existe para alguém LER antes
    const alvo = r ?? retidos.itens.find((x) => x.id === id);
    if (action === 'publicar' && alvo && (alvo.sensitive_lock || ehSensivel(alvo.category, alvo.subtype)) && !window.confirm(alvo.area === 'saude' ? 'Este caso só entra no total do mês, sem bairro nem texto. Publicar?' : 'Caso sensível: você leu o texto todo? Publicar?')) return;
    // telefone ou nome que a checagem só reteve sai sem máscara: o atalho não pode passar por cima
    if (action === 'publicar' && alvo && !(alvo.sensitive_lock || ehSensivel(alvo.category, alvo.subtype))) {
      const duvida = comoLista(alvo.filter_issues).filter((i) => i.severity === 'hold' && i.kind !== 'cep');
      if (duvida.length && !window.confirm(`A checagem apontou: ${duvida.map((i) => i.label).join('; ')}. Você leu o texto? Publicar?`)) return;
    }
    if (action === 'remover') {
      reason = window.prompt('Motivo da remoção (fica no registro):');
      if (reason === null) return;
      if (!reason.trim() && !window.confirm('Sem motivo o registro fica sem explicação. Remover assim mesmo?')) return;
    }
    // Restaurar um relato que a própria pessoa tirou do ar é desfazer a vontade dela.
    if (action === 'restaurar' && (r?.removed_reason === 'retirado pelo autor' || r?.removed_reason === 'conta excluída pelo autor')
      && !window.confirm('Este relato foi retirado pela própria pessoa que relatou. Colocar de volta no mapa mesmo assim?')) return;
    if (action === 'excluir' && !window.confirm(`Excluir ${r?.protocol ?? 'este relato'} definitivamente? Isso apaga também as denúncias sobre ele e não pode ser desfeito.`)) return;
    return acao(`/api/admin/reports/${id}`, { action, reason });
  };
  const acaoDenuncia = (id: string, resolution: 'mantido' | 'removido') => acao(`/api/admin/flags/${id}`, { resolution });

  // "ver todos do mesmo aparelho": troca para a busca já filtrada pelo identificador
  const buscarPor = (termo: string) => {
    setQ(termo); setStatus(''); setCategoria(''); setUsuario(''); setAreaFiltro(''); setAba('relatos');
    carregarRelatos(false, { q: termo });
  };
  const responderPedido = (id: string, note: string) => acao(`/api/admin/privacidade/${id}`, { note });
  // mesmos filtros da busca, para a exportação sair igual ao que está na tela
  const filtrosAtuais = () => new URLSearchParams(aplicados).toString();
  async function acaoLote(action: 'publicar' | 'remover') {
    const ids = [...selecao];
    if (!ids.length) return;
    let reason: string | null = null;
    if (action === 'remover') { reason = window.prompt(`Motivo da remoção dos ${ids.length} relatos:`); if (reason === null) return; }
    else if (!window.confirm(`Publicar ${ids.length} relatos retidos?`)) return;
    await acao('/api/admin/reports/bulk', { ids, action, reason });
    setSelecao(new Set());
  }
  const alternar = (id: string) => setSelecao((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Atalhos de moderação: J/K (ou setas) andam pela fila; nos Retidos P publica, R tira do ar,
  // E edita, X seleciona; nas Denúncias M mantém e A acata. Nunca enquanto se digita.
  useEffect(() => {
    if (aba !== 'retidos' && aba !== 'denuncias') return;
    const ids = aba === 'retidos' ? retidos.itens.map((r) => r.id) : flags.itens.map((f) => f.report_id);
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as Element | null;
      if (e.metaKey || e.ctrlKey || e.altKey || !ids.length) return;
      // campo de digitação bloqueia; a caixa de seleção do cartão não (clicada, ela fica com o foco)
      if (alvo?.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      const i = Math.min(cursor, ids.length - 1);
      const mover = (n: number) => {
        e.preventDefault();
        const novo = Math.max(0, Math.min(ids.length - 1, i + n));
        setCursor(novo);
        requestAnimationFrame(() => document.querySelector('[data-ativo]')?.scrollIntoView({ block: 'center', behavior: comportamento() }));
      };
      if (k === 'j' || k === 'arrowdown') return mover(1);
      if (k === 'k' || k === 'arrowup') return mover(-1);
      // tecla segurada repete o evento: sem isto, publicava este e o próximo sem ninguém ler
      if (busy || e.repeat) return;
      const id = ids[i];
      if (aba === 'retidos') {
        if (k === 'p') acaoRelato(id, 'publicar');
        else if (k === 'r') acaoRelato(id, 'remover');
        else if (k === 'e') setEditando(editando === id ? null : id);
        else if (k === 'x') alternar(id);
        else return;
      } else {
        if (k === 'm') acaoDenuncia(id, 'mantido');
        else if (k === 'a') { if (window.confirm('Acatar a denúncia e tirar o relato do ar?')) acaoDenuncia(id, 'removido'); }
        else return;
      }
      e.preventDefault();
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });

  async function sair() {
    await fetch('/api/auth/sair', { method: 'POST' }).catch(() => null);
    // recarga de verdade: com navegação do Next, o painel (IPs, e-mails) ficava escondido na memória
    window.location.replace('/entrar');
    router.refresh();
  }

  const c = visao?.contagens;
  const abas: { id: Aba; label: string; n?: number }[] = [
    { id: 'visao', label: 'Visão geral' },
    { id: 'denuncias', label: 'Denúncias', n: c?.denuncias },
    { id: 'retidos', label: 'Retidos', n: c?.retidos },
    { id: 'fotos', label: 'Fotos', n: c?.fotos },
    { id: 'relatos', label: 'Todos os relatos' },
    { id: 'pessoas', label: 'Pessoas', n: c?.pessoas },
    { id: 'privacidade', label: 'Privacidade', n: c?.privacidade },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Administração</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em]">Painel</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[0.65625rem] uppercase tracking-[0.12em] text-ink-muted">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
            <span className="normal-case tracking-normal">{admin.email}</span>
            {atualizado && <span>· atualizado {atualizado}</span>}
          </p>
        </div>
        <button type="button" onClick={sair} className="btn-secondary !py-2.5 text-xs">Sair</button>
      </div>

      <div role="tablist" className="mt-8 flex flex-wrap gap-1 rounded-2xl bg-white/7 p-1 text-xs font-semibold">
        {abas.map((t) => (
          <button key={t.id} role="tab" id={`aba-${t.id}`} aria-controls={`painel-${t.id}`} aria-selected={aba === t.id} onClick={() => trocarAba(t.id)}
            className={`rounded-xl px-4 py-2 transition-colors ${aba === t.id ? 'bg-white/14 text-ink' : 'text-ink-muted hover:text-ink'}`}>
            {t.label}{t.n ? ` · ${t.n}` : ''}
          </button>
        ))}
      </div>
      {msg && <p role="alert" className="mt-4 text-sm text-accent">{msg}</p>}

      {aba === 'visao' && (
        <section role="tabpanel" id="painel-visao" aria-labelledby="aba-visao" tabIndex={-1} className="entra-dir mt-6">
          {!visao ? <div className="shimmer h-40 rounded-2xl" /> : (
            <>
              {/* Os números que exigem ação levam direto para a fila: antes a Visão geral
                  mostrava "Denúncias abertas 39" e não havia como clicar em lugar nenhum. */}
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {([
                  { r: 'Relatos hoje', v: c!.hoje },
                  { r: 'Últimos 7 dias', v: c!.semana },
                  { r: c!.retido_mais_antigo ? `Retidos · o mais antigo ${quantoNaFila(c!.retido_mais_antigo)}` : 'Retidos', v: c!.retidos, tom: c!.retidos ? 'text-amber' : '', ir: 'retidos' as Aba },
                  { r: 'Denúncias abertas', v: c!.denuncias, tom: c!.denuncias ? 'text-accent' : '', ir: 'denuncias' as Aba },
                  { r: 'Publicados', v: c!.publicados },
                  { r: 'Removidos', v: c!.removidos },
                  { r: 'Pessoas cadastradas', v: c!.pessoas, ir: 'pessoas' as Aba },
                  { r: 'Privacidade em aberto', v: c!.privacidade, tom: c!.privacidade ? 'text-accent' : '', ir: 'privacidade' as Aba },
                  { r: 'Fotos para moderar', v: c!.fotos ?? 0, tom: c!.fotos ? 'text-amber' : '', ir: 'fotos' as Aba },
                ]).map((x, i) => (
                  <div key={x.r} style={{ animationDelay: `${i * 45}ms` }} className={`card rise p-5 ${x.ir ? 'card-hover cursor-pointer' : ''}`} onClick={x.ir ? () => trocarAba(x.ir!) : undefined}>
                    <dt className="text-xs text-ink-muted">
                      {x.ir ? (
                        <button type="button" onClick={() => trocarAba(x.ir!)} className="text-left transition-colors hover:text-ink">
                          {x.r} <span aria-hidden="true">→</span>
                        </button>
                      ) : x.r}
                    </dt>
                    <dd className={`mt-2 text-3xl font-bold tabular-nums ${x.tom ?? ''}`}><Contagem valor={x.v} de={0} ms={900} /></dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4"><PainelPadroes /></div>
              <div className="mt-4 grid gap-4 md:grid-cols-[2fr_1fr]">
                <Grafico serie={visao.serie} />
                <div className="card p-6">
                  <h3 className="text-sm font-semibold">Bairros com mais relatos <span className="text-ink-muted">· 30 dias</span></h3>
                  <ul className="mt-4 space-y-2 text-sm">
                    {visao.bairros.map((b) => (
                      <li key={b.bairro} className="flex justify-between gap-3">
                        <span className="truncate">{b.bairro}</span>
                        <span className="tabular-nums text-ink-muted">{b.n}</span>
                      </li>
                    ))}
                    {visao.bairros.length === 0 && <li className="text-ink-muted">Sem relatos no período.</li>}
                  </ul>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {aba === 'denuncias' && (
        <section role="tabpanel" id="painel-denuncias" aria-labelledby="aba-denuncias" tabIndex={-1} className="entra-dir mt-6">
          <p className="text-sm text-ink-muted">
            Um item por relato, com todas as denúncias abertas sobre ele. Decidir resolve todas de uma vez.
            Com denúncias de 3 redes e 3 aparelhos diferentes, de conexões do Brasil, o relato sai do ar sozinho até você decidir (no máximo 5 retiradas automáticas por hora no site todo).
          </p>
          <p className="rotulo mt-3 hidden md:flex">teclado · J/K anda · M mantém no ar · A acata e tira do ar</p>
          {flags.itens.length === 0 && !flags.carregando ? <Vazio falhou={falhou} recarregar={() => carregarFlags()} texto="Nenhuma denúncia pendente." /> : (
            <>
              <ul className="mt-4 space-y-3">
                {flags.itens.map((f, i) => (
                  <Cartao key={f.report_id} ativo={i === Math.min(cursor, flags.itens.length - 1)} aoFocar={() => setCursor(i)} r={{ ...f, id: f.report_id }} editando={editando} setEditando={setEditando} aoMudar={recarregar} aoBuscar={buscarPor}>
                    <div className="w-full space-y-1.5">
                      {(f.denuncias ?? []).map((d) => (
                        <div key={d.id} className="text-xs text-accent">
                          {FLAG_REASONS[d.reason as keyof typeof FLAG_REASONS] ?? d.reason}
                          {d.details ? ` — "${d.details}"` : ''}
                          <span className="text-ink-muted"> · {fmtHora(d.created_at)}{d.ip ? ` · IP ${d.ip}` : ''}</span>
                          <Dispositivo dados={d.device} titulo="Aparelho de quem denunciou" />
                        </div>
                      ))}
                    </div>
                    <button type="button" disabled={busy} onClick={() => window.confirm('Acatar a denúncia e tirar o relato do ar?') && acaoDenuncia(f.report_id, 'removido')} className="btn-secondary !px-3 !py-1.5 text-xs">
                      Acatar e tirar do ar
                    </button>
                    <button type="button" disabled={busy} onClick={() => acaoDenuncia(f.report_id, 'mantido')} className="btn-secondary !px-3 !py-1.5 text-xs">
                      Manter no ar {(f.denuncias?.length ?? 0) > 1 ? `(decide as ${f.denuncias.length})` : ''}
                    </button>
                  </Cartao>
                ))}
              </ul>
              <Mais lista={flags} carregar={() => carregarFlags(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'retidos' && (
        <section role="tabpanel" id="painel-retidos" aria-labelledby="aba-retidos" tabIndex={-1} className="entra-dir mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">A checagem automática encontrou algo em dúvida. Publique, edite ou tire do ar.</p>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Filtrar pelo motivo" value={motivoRetido} onChange={(e) => setMotivoRetido(e.target.value)} className="field !mt-0 !w-auto !py-1.5 text-xs">
                <option value="">Todos os motivos</option>
                <option value="cep">Lugar sem CEP</option>
                <option value="nome">Possível nome</option>
                <option value="saude">Doença ou diagnóstico</option>
                <option value="sensivel">Caso sensível</option>
                <option value="ferido">Pessoa ferida ou casa</option>
                <option value="casa">Casa ou vizinho</option>
                <option value="servidor">Servidor ou profissional</option>
                <option value="crianca">Criança ou escola</option>
                <option value="acusacao">Crime atribuído a um cargo</option>
                <option value="endereco">Endereço</option>
                <option value="telefone">Número que parece telefone</option>
                <option value="sem">Sem motivo de filtro (conexão, teto, texto repetido)</option>
              </select>
              <button type="button" onClick={() => setSelecao(selecao.size === retidos.itens.length ? new Set() : new Set(retidos.itens.map((r) => r.id)))}
                className="btn-secondary !px-3 !py-1.5 text-xs">
                {selecao.size === retidos.itens.length && retidos.itens.length > 0 ? 'Limpar seleção' : 'Selecionar os visíveis'}
              </button>
              <button type="button" disabled={!selecao.size || busy} onClick={() => acaoLote('publicar')} className="btn-primary !px-3 !py-1.5 text-xs disabled:opacity-40">
                Publicar {selecao.size || ''}
              </button>
              <button type="button" disabled={!selecao.size || busy} onClick={() => acaoLote('remover')} className="btn-secondary !px-3 !py-1.5 text-xs disabled:opacity-40">
                Tirar do ar {selecao.size || ''}
              </button>
            </div>
          </div>
          <p className="rotulo mt-3 hidden md:flex">teclado · J/K anda · P publica · R tira do ar · E edita · X seleciona</p>
          {retidos.itens.length === 0 && !retidos.carregando ? <Vazio falhou={falhou} recarregar={() => carregarRetidos()} texto="Nada retido." /> : (
            <>
              <ul className="mt-4 space-y-3">
                {retidos.itens.map((r, i) => (
                  <Cartao key={r.id} ativo={i === Math.min(cursor, retidos.itens.length - 1)} aoFocar={() => setCursor(i)} r={r} selecionado={selecao.has(r.id)} onSelecionar={alternar} editando={editando} setEditando={setEditando} aoMudar={recarregar} aoBuscar={buscarPor}>
                    <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'publicar')} className="btn-primary !px-3 !py-1.5 text-xs">Publicar</button>
                    <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'remover')} className="btn-secondary !px-3 !py-1.5 text-xs">Tirar do ar</button>
                  </Cartao>
                ))}
              </ul>
              <Mais lista={retidos} carregar={() => carregarRetidos(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'fotos' && (
        <section role="tabpanel" id="painel-fotos" aria-labelledby="aba-fotos" tabIndex={-1} className="entra-dir">
          <FilaFotos aoMudar={carregarVisao} />
        </section>
      )}

      {aba === 'relatos' && (
        <section role="tabpanel" id="painel-relatos" aria-labelledby="aba-relatos" tabIndex={-1} className="entra-dir mt-6">
          <form onSubmit={(e) => { e.preventDefault(); carregarRelatos(false); }} className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Texto, protocolo, bairro, e-mail do autor ou IP" className="field !mt-0 min-w-[220px] flex-1" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="pill-select">
              <option value="">Todos os status</option>
              <option value="publicado">Publicados</option>
              <option value="retido">Retidos</option>
              <option value="removido">Removidos</option>
            </select>
            <select value={areaFiltro} onChange={(e) => { setAreaFiltro(e.target.value); setCategoria(''); }} className="pill-select">
              <option value="">Todas as áreas</option>
              {AREA_IDS.map((a) => <option key={a} value={a}>{AREAS[a].curto}</option>)}
            </select>
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="pill-select">
              <option value="">Todas as categorias</option>
              {Object.entries(CATEGORIAS).filter(([, c]) => !areaFiltro || c.area === areaFiltro).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
            </select>
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
            {usuario && <button type="button" onClick={() => { setUsuario(''); carregarRelatos(false, { q, status, category: categoria, user: '', area: areaFiltro }); }} className="btn-secondary !py-2.5 text-xs">Limpar autor</button>}
          </form>
          {/* Exportar o recorte da busca: sem isto, atender portabilidade da LGPD
              ou mandar os números do mês para fora só abrindo o banco. */}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <span>Exportar o resultado da busca:</span>
            <a href={`/api/admin/exportar?${filtrosAtuais()}`} className="btn-secondary !px-3 !py-1.5 text-xs">CSV sem dados pessoais</a>
            <a href={`/api/admin/exportar?${filtrosAtuais()}&pessoal=1`} className="btn-secondary !px-3 !py-1.5 text-xs text-amber">
              CSV com IP e autor
            </a>
          </div>
          {relatos.carregando && relatos.itens.length === 0 ? <div className="shimmer mt-4 h-24 rounded-2xl" /> :
            relatos.itens.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Nenhum relato encontrado.</p> : (
            <>
              <ul className="mt-4 space-y-3">
                {relatos.itens.map((r) => (
                  <Cartao key={r.id} r={r} editando={editando} setEditando={setEditando} aoMudar={recarregar} aoBuscar={buscarPor}>
                    {r.status === 'retido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'publicar')} className="btn-primary !px-3 !py-1.5 text-xs">Publicar</button>}
                    {r.status !== 'removido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'remover')} className="btn-secondary !px-3 !py-1.5 text-xs">Tirar do ar</button>}
                    {r.status === 'removido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'restaurar', r)} className="btn-secondary !px-3 !py-1.5 text-xs">Restaurar</button>}
                    {r.resolvido_em && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'reabrir')} className="btn-secondary !px-3 !py-1.5 text-xs">Reabrir</button>}
                    <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'excluir', r)} className="btn-secondary !px-3 !py-1.5 text-xs text-accent">Excluir</button>
                  </Cartao>
                ))}
              </ul>
              <Mais lista={relatos} carregar={() => carregarRelatos(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'pessoas' && (
        <section role="tabpanel" id="painel-pessoas" aria-labelledby="aba-pessoas" tabIndex={-1} className="entra-dir mt-6">
          <form onSubmit={(e) => { e.preventDefault(); carregarPessoas(false); }} className="flex flex-wrap gap-2">
            <input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="E-mail, nome ou telefone" className="field !mt-0 min-w-[220px] flex-1" />
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
          </form>
          {pessoas.itens.length === 0 && !pessoas.carregando ? <Vazio falhou={falhou} recarregar={() => carregarPessoas()} texto="Ninguém encontrado." /> : (
            <>
              <ul className="mt-4 space-y-2">
                {pessoas.itens.map((p) => (
                  <li key={p.user_id} className="card flex flex-wrap items-center gap-3 p-4 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {p.name || '(sem nome)'} <span className="text-ink-muted">· {p.email}</span>
                        {p.is_admin && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[0.625rem] font-semibold text-accent">admin</span>}
                      </p>
                      <p className="text-xs text-ink-muted">Nascimento {fmt(p.birth_date)} · telefone {p.phone || '—'} · cadastro em {fmtDia(p.created_at)} · {p.reports} relato(s)</p>
                    </div>
                    <button type="button" onClick={() => { setAba('relatos'); setUsuario(p.user_id); setQ(''); setStatus(''); setCategoria(''); setAreaFiltro(''); carregarRelatos(false, { user: p.user_id }); }}
                      className="btn-secondary !px-3 !py-1.5 text-xs">Ver relatos</button>
                  </li>
                ))}
              </ul>
              <Mais lista={pessoas} carregar={() => carregarPessoas(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'privacidade' && (
        <section role="tabpanel" id="painel-privacidade" aria-labelledby="aba-privacidade" tabIndex={-1} className="entra-dir mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              Pedidos feitos no formulário da página de privacidade. Acesso e portabilidade têm prazo de 15 dias pela LGPD.
            </p>
            <button
              type="button"
              onClick={() => { const v = !pedidosAbertos; setPedidosAbertos(v); carregarPedidos(false, v); }}
              className="btn-secondary !px-3 !py-1.5 text-xs"
            >
              {pedidosAbertos ? 'Ver todos' : 'Ver só os abertos'}
            </button>
          </div>
          {pedidos.itens.length === 0 && !pedidos.carregando ? (
            <p className="mt-4 text-sm text-ink-muted">{pedidosAbertos ? 'Nenhum pedido aberto.' : 'Nenhum pedido até agora.'}</p>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {pedidos.itens.map((p) => (
                  <CartaoPedido key={p.id} p={p} busy={busy} aoResponder={responderPedido} />
                ))}
              </ul>
              <Mais lista={pedidos} carregar={() => carregarPedidos(true)} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
