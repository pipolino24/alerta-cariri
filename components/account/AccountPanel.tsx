'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CATEGORIES, type CategoryId } from '@/lib/categories';
import { supabaseBrowser } from '@/lib/supabase/client';
import DatePicker from '@/components/DatePicker';

export type AccountData = {
  email: string;
  profile: { name: string; birth_date: string; phone: string };
  reports: { id: string; protocol: string; category: CategoryId; subtype: string; neighborhood: string; status: string; occurred_on: string; created_at: string }[];
};

const STATUS: Record<string, { label: string; tone: string }> = {
  publicado: { label: 'No mapa', tone: 'text-[#7BD389]' },
  retido: { label: 'Em revisão', tone: 'text-amber' },
  removido: { label: 'Removido', tone: 'text-accent' },
};
// fmt: data pura do banco ("2026-10-29"), lida como dia local.
const fmt = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR');
// fmtDia: carimbo de tempo em ISO. Com fmt, relato enviado às 22h aparecia no dia seguinte.
const fmtDia = (s: string) => new Date(s).toLocaleDateString('pt-BR');

export default function AccountPanel({ data }: { data: AccountData }) {
  const router = useRouter();
  const [p, setP] = useState(data.profile);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch('/api/account/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) }).catch(() => null);
    setBusy(false);
    setMsg(r?.ok ? 'Perfil salvo.' : r?.status === 400 ? 'Confira a data de nascimento e o telefone (só números, espaço, parênteses, + e -).' : 'Não foi possível salvar. Tente de novo.');
  }
  async function remove(id: string) {
    if (!window.confirm('Tirar este relato do ar? Ele continua registrado de forma privada.')) return;
    const r = await fetch(`/api/account/reports/${id}`, { method: 'DELETE' }).catch(() => null);
    if (r?.ok) router.refresh();
    else window.alert('Não foi possível tirar o relato do ar. Tente de novo.');
  }
  async function logout() {
    await supabaseBrowser().auth.signOut();
    router.replace('/');
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Minha conta</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em]">{p.name || 'Olá'}</h1>
          <p className="mt-1 text-sm text-ink-muted">{data.email}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/relatar" className="btn-primary !py-2.5 text-xs">Relatar</Link>
          <button type="button" onClick={logout} className="btn-secondary !py-2.5 text-xs">Sair</button>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Meus relatos <span className="text-ink-muted">({data.reports.length})</span></h2>
        {data.reports.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Você ainda não fez relatos com esta conta.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.reports.map((r) => (
              <li key={r.id} className="card flex flex-wrap items-center gap-3 p-5">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: CATEGORIES[r.category]?.color }} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.subtype} <span className="text-ink-muted">· {r.neighborhood}</span></p>
                  <p className="text-xs text-ink-muted">Fato em {fmt(r.occurred_on)} · enviado em {fmtDia(r.created_at)} · {r.protocol}</p>
                </div>
                <span className={`text-xs font-semibold ${STATUS[r.status]?.tone ?? ''}`}>{STATUS[r.status]?.label ?? r.status}</span>
                <Link href={`/protocolo?p=${r.protocol}`} className="btn-secondary !px-3 !py-1.5 text-xs">Ver</Link>
                {r.status !== 'removido' && <button type="button" onClick={() => remove(r.id)} className="btn-secondary !px-3 !py-1.5 text-xs">Tirar do ar</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Meus dados</h2>
        <p className="mt-1 text-sm text-ink-muted">Tudo aqui é opcional e privado. O mapa nunca mostra quem relatou.</p>
        <form onSubmit={save} className="card mt-4 grid gap-5 p-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="name" className="block text-sm font-medium">Nome</label>
            <input id="name" maxLength={80} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="birth" className="block text-sm font-medium">Data de nascimento</label>
            <DatePicker id="birth" value={p.birth_date} onChange={(v) => setP({ ...p, birth_date: v })} min="1900-01-01" maxToday />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-medium">Telefone</label>
            <input id="phone" inputMode="tel" maxLength={20} value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} className="field" />
          </div>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar'}</button>
            {msg && <span className="text-xs text-ink-muted" role="status">{msg}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
