'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from '@/lib/categories';
import { FLAG_REASONS } from '@/lib/flags';
import { PEDIDOS } from '@/lib/privacidade';
import { supabaseBrowser } from '@/lib/supabase/client';

export type Report = {
  id: string; protocol: string; cep?: string | null; category: CategoryId; subtype: string; neighborhood: string; status: string;
  description: string; public_summary?: string | null; occurred_on: string; period?: string; created_at?: string;
  filter_issues?: unknown; ip?: string | null; device?: unknown; user_id?: string | null; author_email?: string | null;
  removed_reason?: string | null; edited_at?: string | null; open_flags?: number;
};
export type Flag = Report & { report_id: string; reason: string; details: string | null; flag_device?: unknown; flag_ip?: string | null };
export type Person = { user_id: string; email: string; name: string | null; birth_date: string | null; phone: string | null; created_at: string; reports: number; is_admin: boolean };
export type Pedido = { id: string; kind: string; email: string; protocol: string | null; message: string | null; ip: string | null; created_at: string; answered_at: string | null; answer_note: string | null };
type Overview = {
  contagens: { hoje: number; semana: number; retidos: number; publicados: number; removidos: number; denuncias: number; pessoas: number; privacidade: number };
  serie: { dia: string; n: number }[];
  bairros: { bairro: string; n: number }[];
};
type Aba = 'visao' | 'denuncias' | 'retidos' | 'relatos' | 'pessoas' | 'privacidade';
type Lista<T> = { itens: T[]; total: number; carregando: boolean };

const PAGINA = 20;
const STATUS: Record<string, string> = { publicado: 'Publicado', retido: 'Retido', removido: 'Removido' };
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
};

// Linhas antigas podem ter chegado como texto JSON; normaliza antes de usar.
function comoObjeto(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === 'string') { try { const o = JSON.parse(v); return o && typeof o === 'object' ? (o as Record<string, unknown>) : null; } catch { return null; } }
  return typeof v === 'object' ? (v as Record<string, unknown>) : null;
}
function comoLista(v: unknown): { label: string; match: string }[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { try { const o = JSON.parse(v); return Array.isArray(o) ? o : []; } catch { return []; } }
  return [];
}

function Dispositivo({ dados: bruto, titulo }: { dados?: unknown; titulo: string }) {
  const dados = comoObjeto(bruto);
  if (!dados || Object.keys(dados).length === 0) return null;
  return (
    <details className="mt-2 w-full">
      <summary className="cursor-pointer text-[11px] font-medium text-amber">{titulo}</summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-xl bg-white/[0.03] p-3 text-[11px] sm:grid-cols-2">
        {Object.entries(dados).map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="shrink-0 text-ink-muted">{ROTULOS[k] ?? k}:</dt>
            <dd className="min-w-0 break-words">{typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v)}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function EditForm({ r, onDone }: { r: Report; onDone: () => void }) {
  const [cat, setCat] = useState<CategoryId>(r.category);
  const [sub, setSub] = useState(r.subtype);
  const [nb, setNb] = useState(r.neighborhood);
  const [resumo, setResumo] = useState(r.public_summary ?? '');
  const [busy, setBusy] = useState(false);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/admin/reports/${r.id}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'editar', category: cat, subtype: sub, neighborhood: nb, public_summary: resumo }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) onDone();
  }
  return (
    <form onSubmit={salvar} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
      <div>
        <label className="block text-xs font-medium">Categoria</label>
        <select value={cat} onChange={(e) => { setCat(e.target.value as CategoryId); setSub(''); }} className="field">
          {CATEGORY_IDS.map((id) => <option key={id} value={id}>{CATEGORIES[id].label}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium">Tipo</label>
        <select value={sub} onChange={(e) => setSub(e.target.value)} required className="field">
          <option value="" disabled>Selecione</option>
          {CATEGORIES[cat].subtypes.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium">Bairro</label>
        <input value={nb} onChange={(e) => setNb(e.target.value)} required className="field" />
      </div>
      <div className="sm:col-span-2">
        <label className="block text-xs font-medium">Texto público (censure aqui; o original fica privado)</label>
        <textarea value={resumo} onChange={(e) => setResumo(e.target.value)} rows={3} maxLength={2000} className="field" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary !px-4 !py-2 text-xs disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" onClick={onDone} className="btn-secondary !px-4 !py-2 text-xs">Cancelar</button>
      </div>
    </form>
  );
}

function Cartao({
  r, chave, selecionado, onSelecionar, children, editando, setEditando, aoMudar,
}: {
  // chave: identidade do CARTÃO. Na aba Denúncias o mesmo relato aparece uma vez por
  // denúncia, e usar r.id abria o formulário de edição em todos os cartões ao mesmo tempo.
  r: Report; chave?: string; selecionado?: boolean; onSelecionar?: (id: string) => void; children?: React.ReactNode;
  editando: string | null; setEditando: (v: string | null) => void; aoMudar: () => void;
}) {
  const cor = CATEGORIES[r.category]?.color ?? '#8A939C';
  const eu = chave ?? r.id;
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {onSelecionar && (
          <input
            type="checkbox" checked={!!selecionado} onChange={() => onSelecionar(r.id)}
            aria-label={`Selecionar relato ${r.protocol}`} className="size-4 accent-accent"
          />
        )}
        <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: cor + '22', color: cor }}>{CATEGORIES[r.category]?.label ?? r.category}</span>
        <span className="font-medium text-ink">{r.subtype}</span>
        {/* sem "·" na frente: quebrando a linha no celular ele ficava sobrando no começo */}
        <span className="text-ink-muted">{r.neighborhood} · fato em {fmt(r.occurred_on)}</span>
        <span className="font-mono text-ink-muted sm:ml-auto">{r.protocol} · {STATUS[r.status] ?? r.status}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed">{r.description}</p>
      {r.public_summary && r.public_summary !== r.description && <p className="mt-1 text-xs text-ink-muted">Público: {r.public_summary}</p>}
      {comoLista(r.filter_issues).length > 0 && (
        <p className="mt-2 text-xs text-amber">Filtro: {comoLista(r.filter_issues).map((i) => `${i.label} ("${i.match}")`).join('; ')}</p>
      )}
      <p className="mt-2 text-[11px] text-ink-muted">
        Enviado {fmtHora(r.created_at)} · IP {r.ip ?? '—'} · CEP {r.cep ?? '—'} · autor {r.author_email ?? 'anônimo'}
        {r.removed_reason ? ` · removido: ${r.removed_reason}` : ''}{r.edited_at ? ` · editado ${fmtHora(r.edited_at)}` : ''}
        {r.open_flags ? ` · ${r.open_flags} denunciante(s)` : ''}
      </p>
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
        {serie.map((d) => (
          <div key={d.dia} className="group relative flex-1" title={`${fmt(d.dia)}: ${d.n}`}>
            <div className="w-full rounded-t bg-accent/70 transition-colors group-hover:bg-accent" style={{ height: `${Math.max(3, (d.n / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-ink-muted">
        <span>{fmt(serie[0]?.dia)}</span>
        <span>pico {max}/dia</span>
        <span>{fmt(serie.at(-1)?.dia)}</span>
      </div>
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
      <p className="mt-2 text-[11px] text-ink-muted">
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
  const [selecao, setSelecao] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [categoria, setCategoria] = useState('');
  const [usuario, setUsuario] = useState('');
  const [pq, setPq] = useState('');

  const pegar = useCallback(async (url: string) => {
    const r = await fetch(url).catch(() => null);
    if (!r?.ok) { setMsg('Não foi possível carregar.'); return null; }
    return r.json();
  }, []);

  const carregarVisao = useCallback(async () => setVisao(await pegar('/api/admin/overview')), [pegar]);

  const carregarFlags = useCallback(async (mais = false) => {
    setFlags((s) => ({ ...s, carregando: true }));
    const off = mais ? flags.itens.length : 0;
    const d = await pegar(`/api/admin/flags?limit=${PAGINA}&offset=${off}`);
    setFlags((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, flags.itens.length]);

  const carregarRetidos = useCallback(async (mais = false) => {
    setRetidos((s) => ({ ...s, carregando: true }));
    const off = mais ? retidos.itens.length : 0;
    const d = await pegar(`/api/admin/reports?status=retido&limit=${PAGINA}&offset=${off}`);
    setRetidos((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, retidos.itens.length]);

  const carregarRelatos = useCallback(async (mais = false, filtros?: { q?: string; status?: string; category?: string; user?: string }) => {
    setRelatos((s) => ({ ...s, carregando: true }));
    const f = filtros ?? { q, status, category: categoria, user: usuario };
    const off = mais ? relatos.itens.length : 0;
    const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), limit: String(PAGINA), offset: String(off) });
    const d = await pegar(`/api/admin/reports?${params}`);
    setRelatos((s) => ({ itens: mais ? [...s.itens, ...(d?.itens ?? [])] : (d?.itens ?? []), total: d?.total ?? 0, carregando: false }));
  }, [pegar, q, status, categoria, usuario, relatos.itens.length]);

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
      if (aba === 'retidos' && retidos.itens.length === 0 && retidos.total === 0) carregarRetidos();
      if (aba === 'relatos' && relatos.itens.length === 0 && relatos.total === 0) carregarRelatos();
      if (aba === 'pessoas' && pessoas.itens.length === 0 && pessoas.total === 0) carregarPessoas();
      if (aba === 'privacidade' && pedidos.itens.length === 0 && pedidos.total === 0) carregarPedidos();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba]);

  const recarregar = useCallback(() => {
    carregarVisao();
    if (aba === 'denuncias') carregarFlags();
    if (aba === 'retidos') { setSelecao(new Set()); carregarRetidos(); }
    if (aba === 'relatos') carregarRelatos();
    if (aba === 'privacidade') carregarPedidos();
  }, [aba, carregarVisao, carregarFlags, carregarRetidos, carregarRelatos, carregarPedidos]);

  async function acao(url: string, body: Record<string, unknown>) {
    setBusy(true);
    setMsg('');
    const r = await fetch(url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setMsg('Não foi possível aplicar a ação.');
    recarregar();
  }
  const acaoRelato = (id: string, action: 'remover' | 'publicar' | 'restaurar' | 'excluir') => {
    let reason: string | null = null;
    if (action === 'remover') { reason = window.prompt('Motivo da remoção (fica no registro):'); if (reason === null) return; }
    if (action === 'excluir' && !window.confirm('Excluir definitivamente? Isso não pode ser desfeito.')) return;
    return acao(`/api/admin/reports/${id}`, { action, reason });
  };
  const acaoDenuncia = (id: string, resolution: 'mantido' | 'removido') => acao(`/api/admin/flags/${id}`, { resolution });
  const responderPedido = (id: string, note: string) => acao(`/api/admin/privacidade/${id}`, { note });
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

  async function sair() {
    await supabaseBrowser().auth.signOut();
    router.replace('/entrar');
    router.refresh();
  }

  const c = visao?.contagens;
  const abas: { id: Aba; label: string; n?: number }[] = [
    { id: 'visao', label: 'Visão geral' },
    { id: 'denuncias', label: 'Denúncias', n: c?.denuncias },
    { id: 'retidos', label: 'Retidos', n: c?.retidos },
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
          <p className="mt-1 text-sm text-ink-muted">{admin.email}</p>
        </div>
        <button type="button" onClick={sair} className="btn-secondary !py-2.5 text-xs">Sair</button>
      </div>

      <div role="tablist" className="mt-8 flex flex-wrap gap-1 rounded-2xl bg-white/7 p-1 text-xs font-semibold">
        {abas.map((t) => (
          <button key={t.id} role="tab" id={`aba-${t.id}`} aria-controls={`painel-${t.id}`} aria-selected={aba === t.id} onClick={() => setAba(t.id)}
            className={`rounded-xl px-4 py-2 transition-colors ${aba === t.id ? 'bg-white/14 text-ink' : 'text-ink-muted hover:text-ink'}`}>
            {t.label}{t.n ? ` · ${t.n}` : ''}
          </button>
        ))}
      </div>
      {msg && <p role="alert" className="mt-4 text-sm text-accent">{msg}</p>}

      {aba === 'visao' && (
        <section role="tabpanel" id="painel-visao" aria-labelledby="aba-visao" tabIndex={-1} className="mt-6">
          {!visao ? <div className="shimmer h-40 rounded-2xl" /> : (
            <>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  { r: 'Relatos hoje', v: c!.hoje },
                  { r: 'Últimos 7 dias', v: c!.semana },
                  { r: 'Retidos', v: c!.retidos, tom: c!.retidos ? 'text-amber' : '' },
                  { r: 'Denúncias abertas', v: c!.denuncias, tom: c!.denuncias ? 'text-accent' : '' },
                  { r: 'Publicados', v: c!.publicados },
                  { r: 'Removidos', v: c!.removidos },
                  { r: 'Pessoas cadastradas', v: c!.pessoas },
                ].map((x) => (
                  <div key={x.r} className="card p-5">
                    <dt className="text-xs text-ink-muted">{x.r}</dt>
                    <dd className={`mt-2 text-3xl font-bold tabular-nums ${x.tom ?? ''}`}>{x.v}</dd>
                  </div>
                ))}
              </dl>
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
        <section role="tabpanel" id="painel-denuncias" aria-labelledby="aba-denuncias" tabIndex={-1} className="mt-6">
          <p className="text-sm text-ink-muted">Alguém viu o relato no mapa e reportou. Com 3 denunciantes distintos o relato sai do ar sozinho até você decidir.</p>
          {flags.itens.length === 0 && !flags.carregando ? <p className="mt-4 text-sm text-ink-muted">Nenhuma denúncia pendente.</p> : (
            <>
              <ul className="mt-4 space-y-3">
                {flags.itens.map((f) => (
                  <Cartao key={f.id} chave={f.id} r={{ ...f, id: f.report_id }} editando={editando} setEditando={setEditando} aoMudar={recarregar}>
                    <p className="w-full text-xs text-accent">
                      Denúncia: {FLAG_REASONS[f.reason as keyof typeof FLAG_REASONS] ?? f.reason}{f.details ? ` — "${f.details}"` : ''}
                      {f.flag_ip ? ` · IP do denunciante ${f.flag_ip}` : ''}
                    </p>
                    <Dispositivo dados={f.flag_device} titulo="Aparelho de quem denunciou" />
                    <button type="button" disabled={busy} onClick={() => acaoDenuncia(f.id, 'removido')} className="btn-secondary !px-3 !py-1.5 text-xs">Acatar e tirar do ar</button>
                    <button type="button" disabled={busy} onClick={() => acaoDenuncia(f.id, 'mantido')} className="btn-secondary !px-3 !py-1.5 text-xs">Ignorar denúncia</button>
                  </Cartao>
                ))}
              </ul>
              <Mais lista={flags} carregar={() => carregarFlags(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'retidos' && (
        <section role="tabpanel" id="painel-retidos" aria-labelledby="aba-retidos" tabIndex={-1} className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">A checagem automática encontrou algo em dúvida. Publique, edite ou tire do ar.</p>
            <div className="flex flex-wrap items-center gap-2">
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
          {retidos.itens.length === 0 && !retidos.carregando ? <p className="mt-4 text-sm text-ink-muted">Nada retido.</p> : (
            <>
              <ul className="mt-4 space-y-3">
                {retidos.itens.map((r) => (
                  <Cartao key={r.id} r={r} selecionado={selecao.has(r.id)} onSelecionar={alternar} editando={editando} setEditando={setEditando} aoMudar={recarregar}>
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

      {aba === 'relatos' && (
        <section role="tabpanel" id="painel-relatos" aria-labelledby="aba-relatos" tabIndex={-1} className="mt-6">
          <form onSubmit={(e) => { e.preventDefault(); carregarRelatos(false); }} className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Texto, protocolo, bairro, e-mail do autor ou IP" className="field !mt-0 min-w-[220px] flex-1" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="pill-select">
              <option value="">Todos os status</option>
              <option value="publicado">Publicados</option>
              <option value="retido">Retidos</option>
              <option value="removido">Removidos</option>
            </select>
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="pill-select">
              <option value="">Todas as categorias</option>
              {CATEGORY_IDS.map((id) => <option key={id} value={id}>{CATEGORIES[id].label}</option>)}
            </select>
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
            {usuario && <button type="button" onClick={() => { setUsuario(''); carregarRelatos(false, { q, status, category: categoria, user: '' }); }} className="btn-secondary !py-2.5 text-xs">Limpar autor</button>}
          </form>
          {relatos.carregando && relatos.itens.length === 0 ? <div className="shimmer mt-4 h-24 rounded-2xl" /> :
            relatos.itens.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Nenhum relato encontrado.</p> : (
            <>
              <ul className="mt-4 space-y-3">
                {relatos.itens.map((r) => (
                  <Cartao key={r.id} r={r} editando={editando} setEditando={setEditando} aoMudar={recarregar}>
                    {r.status === 'retido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'publicar')} className="btn-primary !px-3 !py-1.5 text-xs">Publicar</button>}
                    {r.status !== 'removido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'remover')} className="btn-secondary !px-3 !py-1.5 text-xs">Tirar do ar</button>}
                    {r.status === 'removido' && <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'restaurar')} className="btn-secondary !px-3 !py-1.5 text-xs">Restaurar</button>}
                    <button type="button" disabled={busy} onClick={() => acaoRelato(r.id, 'excluir')} className="btn-secondary !px-3 !py-1.5 text-xs text-accent">Excluir</button>
                  </Cartao>
                ))}
              </ul>
              <Mais lista={relatos} carregar={() => carregarRelatos(true)} />
            </>
          )}
        </section>
      )}

      {aba === 'pessoas' && (
        <section role="tabpanel" id="painel-pessoas" aria-labelledby="aba-pessoas" tabIndex={-1} className="mt-6">
          <form onSubmit={(e) => { e.preventDefault(); carregarPessoas(false); }} className="flex flex-wrap gap-2">
            <input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="E-mail, nome ou telefone" className="field !mt-0 min-w-[220px] flex-1" />
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
          </form>
          {pessoas.itens.length === 0 && !pessoas.carregando ? <p className="mt-4 text-sm text-ink-muted">Ninguém encontrado.</p> : (
            <>
              <ul className="mt-4 space-y-2">
                {pessoas.itens.map((p) => (
                  <li key={p.user_id} className="card flex flex-wrap items-center gap-3 p-4 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {p.name || '(sem nome)'} <span className="text-ink-muted">· {p.email}</span>
                        {p.is_admin && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">admin</span>}
                      </p>
                      <p className="text-xs text-ink-muted">Nascimento {fmt(p.birth_date)} · telefone {p.phone || '—'} · cadastro em {fmtDia(p.created_at)} · {p.reports} relato(s)</p>
                    </div>
                    <button type="button" onClick={() => { setAba('relatos'); setUsuario(p.user_id); setQ(''); setStatus(''); setCategoria(''); carregarRelatos(false, { user: p.user_id }); }}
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
        <section role="tabpanel" id="painel-privacidade" aria-labelledby="aba-privacidade" tabIndex={-1} className="mt-6">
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
