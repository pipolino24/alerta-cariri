'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CATEGORIES, type CategoryId } from '@/lib/categories';
import { corDaCategoria } from '@/lib/areas';
import DatePicker from '@/components/DatePicker';
import { guardarProtocolo } from '../ProtocolLookup';

export type AccountData = {
  email: string;
  profile: { name: string; birth_date: string; phone: string };
  reports: { id: string; protocol: string; category: CategoryId; subtype: string; neighborhood: string; status: string; occurred_on: string; created_at: string }[];
  admin: boolean;
};

const STATUS: Record<string, { label: string; tone: string }> = {
  publicado: { label: 'No mapa', tone: 'text-ok' },
  retido: { label: 'Em revisão', tone: 'text-amber' },
  removido: { label: 'Removido', tone: 'text-accent' },
};
// fmt: data pura do banco ("2026-10-29"), lida como dia local.
const fmt = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR');
// fmtDia: carimbo de tempo em ISO. Com fmt, relato enviado às 22h aparecia no dia seguinte.
// O fuso fixo evita a data do servidor (UTC) divergir da do navegador na hidratação.
const fmtDia = (s: string) => new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
// a página fica aberta horas: "tente de novo" não resolve sessão vencida
const SESSAO = 'Sua sessão acabou. Entre de novo.';

export default function AccountPanel({ data }: { data: AccountData }) {
  const router = useRouter();
  const [p, setP] = useState(data.profile);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [abrirExclusao, setAbrirExclusao] = useState(false);
  const [confirma, setConfirma] = useState('');
  const [tirarRelatos, setTirarRelatos] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erroExclusao, setErroExclusao] = useState('');
  const [excluida, setExcluida] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch('/api/account/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p), signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    setBusy(false);
    setMsg(r?.ok ? 'Perfil salvo.' : r?.status === 401 ? SESSAO : r?.status === 400 ? 'Confira a data de nascimento e o telefone (só números, espaço, parênteses, + e -).' : 'Não foi possível salvar. Tente de novo.');
  }
  async function remove(id: string) {
    if (!window.confirm('Tirar este relato do ar? Ele continua registrado de forma privada.')) return;
    const r = await fetch(`/api/account/reports/${id}`, { method: 'DELETE', signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    if (r?.ok) router.refresh();
    else window.alert(r?.status === 401 ? SESSAO : 'Não foi possível tirar o relato do ar. Tente de novo.');
  }
  async function excluir(e: React.FormEvent) {
    e.preventDefault();
    setExcluindo(true);
    setErroExclusao('');
    const r = await fetch('/api/account', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmacao: confirma.trim().toUpperCase(), tirarRelatos }),
      signal: AbortSignal.timeout?.(20_000),
    }).catch(() => null);
    if (!r?.ok) {
      setExcluindo(false);
      const j = await r?.json().catch(() => null);
      return setErroExclusao(r?.status === 401 ? SESSAO : j?.error ?? 'Não foi possível excluir a conta. Tente de novo.');
    }
    // O login já não existe no servidor; aqui só apaga os cookies deste navegador.
    await fetch('/api/auth/sair', { method: 'POST', signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
    setExcluida(true);
  }
  async function logout() {
    await fetch('/api/auth/sair', { method: 'POST', signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
    // recarga de verdade: com navegação do Next, a página da conta ficava escondida na memória
    window.location.replace('/');
    router.refresh();
  }

  if (excluida) {
    return (
      <div className="card mx-auto max-w-sm p-6 text-center" role="status">
        <p className="text-lg font-semibold">Conta excluída.</p>
        <p className="mt-2 text-sm text-ink-muted">O login e os dados do perfil foram apagados. Relatar continua possível sem conta.</p>
        <Link href="/" className="btn-primary mt-5 w-full">Voltar ao mapa</Link>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-[-0.02em]">{p.name || 'Olá'}</h1>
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
              <li key={r.id} className="card card-hover flex flex-wrap items-center gap-3 p-5">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: CATEGORIES[r.category]?.color ?? corDaCategoria(r.category) }} />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-medium">{r.subtype} <span className="text-ink-muted">· {r.neighborhood}</span></p>
                  <p className="text-xs text-ink-muted">Fato em {fmt(r.occurred_on)} · enviado em {fmtDia(r.created_at)} · <span className="font-mono">{r.protocol}</span></p>
                </div>
                <span className={`text-xs font-semibold ${STATUS[r.status]?.tone ?? ''}`}>{STATUS[r.status]?.label ?? r.status}</span>
                <Link href="/protocolo" onClick={() => guardarProtocolo(r.protocol)} className="btn-secondary !px-3 !py-1.5 text-xs">Ver</Link>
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
        <p className="mt-4 text-sm text-ink-muted">
          Senha: <Link href="/nova-senha" className="text-amber underline underline-offset-4">trocar a senha</Link>
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          <a href="/api/account" download className="text-amber underline underline-offset-4">Baixar meus dados</a>: um arquivo com o perfil e os relatos desta conta.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Excluir conta</h2>
        {data.admin ? (
          <p className="mt-1 text-sm text-ink-muted">Contas da administração não podem ser excluídas por aqui.</p>
        ) : !abrirExclusao ? (
          <>
            <p className="mt-1 text-sm text-ink-muted">Apaga o login e os dados do perfil. Não dá para desfazer.</p>
            <button type="button" onClick={() => setAbrirExclusao(true)} className="btn-secondary mt-4 !text-accent">Excluir minha conta…</button>
          </>
        ) : (
          <form onSubmit={excluir} className="card mt-4 space-y-5 border border-accent/30 p-6">
            <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
              <p>
                <strong className="text-ink">Some:</strong> o seu login, o e-mail, o nome, o nascimento e o telefone. Para relatar de
                novo com conta, será preciso criar outra.
              </p>
              <p>
                <strong className="text-ink">Fica:</strong> os relatos, que já não mostram quem relatou. O IP e os dados do aparelho
                deles são guardados até completar 12 meses, para apurar fraude, como diz a{' '}
                <Link href="/privacidade#quanto-tempo" className="text-amber underline underline-offset-4">política de privacidade</Link>.
              </p>
            </div>
            {data.reports.some((r) => r.status !== 'removido') && (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" checked={tirarRelatos} onChange={(e) => setTirarRelatos(e.target.checked)} className="mt-0.5 size-4 shrink-0 rounded accent-accent" />
                <span>Tirar do ar também os meus relatos</span>
              </label>
            )}
            <div>
              <label htmlFor="confirma" className="block text-sm font-medium">Para confirmar, digite EXCLUIR</label>
              <input id="confirma" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={confirma} onChange={(e) => setConfirma(e.target.value)} className="field" />
            </div>
            {erroExclusao && <p role="alert" className="text-xs font-medium text-accent">{erroExclusao}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={excluindo || confirma.trim().toUpperCase() !== 'EXCLUIR'} className="btn-primary disabled:opacity-40">
                {excluindo ? 'Excluindo…' : 'Excluir conta'}
              </button>
              <button type="button" onClick={() => { setAbrirExclusao(false); setConfirma(''); setErroExclusao(''); }} className="btn-secondary">Cancelar</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
