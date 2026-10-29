'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATEGORIES, CATEGORY_IDS, type CategoryId } from '@/lib/categories';
import { FLAG_REASONS } from '@/lib/flags';
import { supabaseBrowser } from '@/lib/supabase/client';

export type Report = {
  id: string; protocol: string; cep?: string | null; category: CategoryId; subtype: string; neighborhood: string; status: string;
  description: string; public_summary?: string | null; occurred_on: string; period?: string; created_at?: string;
  filter_issues?: unknown; ip?: string | null; user_id?: string | null; author_email?: string | null; author_name?: string | null;
  removed_reason?: string | null; edited_at?: string | null; open_flags?: number;
  device?: unknown;
};
export type Flag = Report & { report_id: string; reason: string; details: string | null; flag_device?: unknown; flag_ip?: string | null };
export type Person = { user_id: string; email: string; name: string | null; birth_date: string | null; phone: string | null; created_at: string; reports: number; is_admin: boolean };
export type DashboardData = {
  admin: { id: string; email: string };
  counts: { hoje: number; semana: number; retidos: number; denuncias: number; pessoas: number };
  flags: Flag[];
  held: Report[];
};

type Tab = 'denuncias' | 'retidos' | 'relatos' | 'pessoas';
const STATUS: Record<string, string> = { publicado: 'Publicado', retido: 'Retido', removido: 'Removido' };
const fmt = (s?: string | null) => (s ? new Date(s.includes('T') ? s : s + 'T00:00:00').toLocaleDateString('pt-BR') : '—');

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
const fmtTime = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR') : '—');

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="card p-5">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className={`mt-2 text-3xl font-bold tabular-nums ${tone ?? ''}`}>{value}</p>
    </div>
  );
}

function EditForm({ r, onDone }: { r: Report; onDone: () => void }) {
  const [cat, setCat] = useState<CategoryId>(r.category);
  const [sub, setSub] = useState(r.subtype);
  const [nb, setNb] = useState(r.neighborhood);
  const [summary, setSummary] = useState(r.public_summary ?? '');
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch(`/api/admin/reports/${r.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'editar', category: cat, subtype: sub, neighborhood: nb, public_summary: summary }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) onDone();
  }
  return (
    <form onSubmit={save} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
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
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} maxLength={2000} className="field" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className="btn-primary !px-4 !py-2 text-xs disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" onClick={onDone} className="btn-secondary !px-4 !py-2 text-xs">Cancelar</button>
      </div>
    </form>
  );
}

export default function AdminDashboard({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(data.counts.denuncias ? 'denuncias' : data.counts.retidos ? 'retidos' : 'relatos');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [reports, setReports] = useState<Report[] | null>(null);
  const [pq, setPq] = useState('');
  const [people, setPeople] = useState<Person[] | null>(null);

  async function loadReports(params = { q, status, user: userFilter }) {
    const r = await fetch(`/api/admin/reports?${new URLSearchParams(params)}`).catch(() => null);
    setReports(r?.ok ? await r.json() : []);
  }
  async function loadPeople(query = pq) {
    const r = await fetch(`/api/admin/users?q=${encodeURIComponent(query)}`).catch(() => null);
    setPeople(r?.ok ? await r.json() : []);
  }
  useEffect(() => {
    // Carrega a aba sob demanda (fora do ciclo síncrono do efeito).
    const t = setTimeout(() => {
      if (tab === 'relatos' && reports === null) loadReports();
      if (tab === 'pessoas' && people === null) loadPeople();
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function act(url: string, body: Record<string, unknown>, key: string) {
    setBusy(key);
    setMsg('');
    const r = await fetch(url, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) return setMsg('Não foi possível aplicar a ação.');
    router.refresh();
    if (reports) loadReports();
  }
  const reportAction = (id: string, action: 'remover' | 'publicar' | 'restaurar' | 'excluir') => {
    let reason: string | null = null;
    if (action === 'remover') { reason = window.prompt('Motivo da remoção (fica no registro):'); if (reason === null) return; }
    if (action === 'excluir' && !window.confirm('Excluir definitivamente? Isso não pode ser desfeito.')) return;
    return act(`/api/admin/reports/${id}`, { action, reason }, `${action}:${id}`);
  };
  const flagAction = (id: string, resolution: 'mantido' | 'removido') => act(`/api/admin/flags/${id}`, { resolution }, `flag:${id}`);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    router.replace('/entrar');
    router.refresh();
  }

  const btn = (key: string) => `btn-secondary !px-3 !py-1.5 text-xs ${busy === key ? 'opacity-60' : ''}`;

  const Card = ({ r, children }: { r: Report; children?: React.ReactNode }) => (
    <li className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full px-2 py-0.5 font-semibold" style={{ background: (CATEGORIES[r.category]?.color ?? '#888') + '22', color: CATEGORIES[r.category]?.color ?? '#ccc' }}>{CATEGORIES[r.category]?.label ?? r.category}</span>
        <span className="font-medium text-ink">{r.subtype}</span>
        <span className="text-ink-muted">· {r.neighborhood} · fato em {fmt(r.occurred_on)}</span>
        <span className="ml-auto font-mono text-ink-muted">{r.protocol} · {STATUS[r.status] ?? r.status}</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed">{r.description}</p>
      {r.public_summary && r.public_summary !== r.description && <p className="mt-1 text-xs text-ink-muted">Público: {r.public_summary}</p>}
      {comoLista(r.filter_issues).length > 0 && (
        <p className="mt-2 text-xs text-amber">Filtro: {comoLista(r.filter_issues).map((i) => `${i.label} ("${i.match}")`).join('; ')}</p>
      )}
      <p className="mt-2 text-[11px] text-ink-muted">
        Enviado {fmtTime(r.created_at)} · IP {r.ip ?? '—'} · CEP {r.cep ?? '—'} · autor {r.author_email ? <button type="button" className="text-amber hover:underline" onClick={() => { setTab('relatos'); setUserFilter(r.user_id ?? ''); setQ(''); loadReports({ q: '', status: '', user: r.user_id ?? '' }); }}>{r.author_email}</button> : 'anônimo'}
        {r.removed_reason ? ` · removido: ${r.removed_reason}` : ''}{r.edited_at ? ` · editado ${fmtTime(r.edited_at)}` : ''}{r.open_flags ? ` · ${r.open_flags} denúncia(s)` : ''}
      </p>
      <Dispositivo dados={r.device} titulo="Aparelho de quem relatou" />
      <div className="mt-4 flex flex-wrap gap-2">
        {children}
        <button type="button" onClick={() => setEditing(editing === r.id ? null : r.id)} className={btn(`edit:${r.id}`)}>{editing === r.id ? 'Fechar edição' : 'Editar / censurar'}</button>
        {r.status !== 'removido' && <button type="button" onClick={() => reportAction(r.id, 'remover')} className={btn(`remover:${r.id}`)}>Tirar do ar</button>}
        {r.status === 'removido' && <button type="button" onClick={() => reportAction(r.id, 'restaurar')} className={btn(`restaurar:${r.id}`)}>Restaurar</button>}
        {r.status === 'retido' && <button type="button" onClick={() => reportAction(r.id, 'publicar')} className={`btn-primary !px-3 !py-1.5 text-xs ${busy === `publicar:${r.id}` ? 'opacity-60' : ''}`}>Publicar</button>}
        <button type="button" onClick={() => reportAction(r.id, 'excluir')} className="btn-secondary !px-3 !py-1.5 text-xs text-accent">Excluir</button>
      </div>
      {editing === r.id && <EditForm r={r} onDone={() => { setEditing(null); router.refresh(); if (reports) loadReports(); }} />}
    </li>
  );

  const tabs: { id: Tab; label: string; n?: number }[] = [
    { id: 'denuncias', label: 'Denúncias', n: data.counts.denuncias },
    { id: 'retidos', label: 'Retidos', n: data.counts.retidos },
    { id: 'relatos', label: 'Todos os relatos' },
    { id: 'pessoas', label: 'Pessoas', n: data.counts.pessoas },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Administração</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em]">Painel</h1>
          <p className="mt-1 text-sm text-ink-muted">{data.admin.email}</p>
        </div>
        <button type="button" onClick={logout} className="btn-secondary !py-2.5 text-xs">Sair</button>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat label="Relatos hoje" value={data.counts.hoje} />
        <Stat label="Últimos 7 dias" value={data.counts.semana} />
        <Stat label="Retidos" value={data.counts.retidos} tone={data.counts.retidos ? 'text-amber' : ''} />
        <Stat label="Denúncias abertas" value={data.counts.denuncias} tone={data.counts.denuncias ? 'text-accent' : ''} />
        <Stat label="Pessoas cadastradas" value={data.counts.pessoas} />
      </dl>
      {msg && <p role="alert" className="mt-4 text-sm text-accent">{msg}</p>}

      <div role="tablist" className="mt-10 flex flex-wrap gap-1 rounded-full bg-white/7 p-1 text-xs font-semibold">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rounded-full px-4 py-2 transition-colors ${tab === t.id ? 'bg-white/14 text-ink' : 'text-ink-muted hover:text-ink'}`}>
            {t.label}{t.n ? ` · ${t.n}` : ''}
          </button>
        ))}
      </div>

      {tab === 'denuncias' && (
        <section className="mt-6">
          <p className="text-sm text-ink-muted">Alguém viu o relato no mapa e reportou. Com 3 denúncias abertas o relato sai do ar sozinho até você decidir.</p>
          {data.flags.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Nenhuma denúncia pendente.</p> : (
            <ul className="mt-4 space-y-3">
              {data.flags.map((f) => (
                <Card key={f.id} r={{ ...f, id: f.report_id }}>
                  <p className="w-full text-xs text-accent">
                    Denúncia: {FLAG_REASONS[f.reason as keyof typeof FLAG_REASONS] ?? f.reason}{f.details ? ` — "${f.details}"` : ''}
                    {f.flag_ip ? ` · IP do denunciante ${f.flag_ip}` : ''}
                  </p>
                  <Dispositivo dados={f.flag_device} titulo="Aparelho de quem denunciou" />
                  <button type="button" onClick={() => flagAction(f.id, 'removido')} className={btn(`flag:${f.id}`)}>Acatar e tirar do ar</button>
                  <button type="button" onClick={() => flagAction(f.id, 'mantido')} className={btn(`flag:${f.id}`)}>Ignorar denúncia</button>
                </Card>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'retidos' && (
        <section className="mt-6">
          <p className="text-sm text-ink-muted">A checagem automática encontrou algo em dúvida. Publique, edite ou tire do ar.</p>
          {data.held.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Nada retido.</p> : <ul className="mt-4 space-y-3">{data.held.map((r) => <Card key={r.id} r={r} />)}</ul>}
        </section>
      )}

      {tab === 'relatos' && (
        <section className="mt-6">
          <form onSubmit={(e) => { e.preventDefault(); loadReports(); }} className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Texto, protocolo, bairro, e-mail do autor ou IP" className="field !mt-0 min-w-[240px] flex-1" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="pill-select">
              <option value="">Todos os status</option>
              <option value="publicado">Publicados</option>
              <option value="retido">Retidos</option>
              <option value="removido">Removidos</option>
            </select>
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
            {userFilter && <button type="button" onClick={() => { setUserFilter(''); loadReports({ q, status, user: '' }); }} className="btn-secondary !py-2.5 text-xs">Limpar filtro de autor</button>}
          </form>
          {reports === null ? <div className="shimmer mt-4 h-24 rounded-2xl" /> : reports.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Nenhum relato encontrado.</p> : (
            <ul className="mt-4 space-y-3">{reports.map((r) => <Card key={r.id} r={r} />)}</ul>
          )}
        </section>
      )}

      {tab === 'pessoas' && (
        <section className="mt-6">
          <form onSubmit={(e) => { e.preventDefault(); loadPeople(); }} className="flex flex-wrap gap-2">
            <input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="E-mail, nome ou telefone" className="field !mt-0 min-w-[240px] flex-1" />
            <button type="submit" className="btn-primary !py-2.5 text-xs">Buscar</button>
          </form>
          {people === null ? <div className="shimmer mt-4 h-24 rounded-2xl" /> : people.length === 0 ? <p className="mt-4 text-sm text-ink-muted">Ninguém encontrado.</p> : (
            <ul className="mt-4 space-y-2">
              {people.map((p) => (
                <li key={p.user_id} className="card flex flex-wrap items-center gap-3 p-4 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.name || '(sem nome)'} <span className="text-ink-muted">· {p.email}</span>{p.is_admin && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">admin</span>}</p>
                    <p className="text-xs text-ink-muted">Nascimento {fmt(p.birth_date)} · telefone {p.phone || '—'} · cadastro em {fmt(p.created_at)} · {p.reports} relato(s)</p>
                  </div>
                  <button type="button" onClick={() => { setTab('relatos'); setUserFilter(p.user_id); setQ(''); loadReports({ q: '', status: '', user: p.user_id }); }} className="btn-secondary !px-3 !py-1.5 text-xs">Ver relatos</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
