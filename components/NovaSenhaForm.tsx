'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

// Quem chegou pelo link do e-mail troca direto; quem só está logado precisa da senha
// atual. O servidor decide (app/api/auth/senha) e confere; aqui só mostra o campo.
export default function NovaSenhaForm() {
  const [precisaAtual, setPrecisaAtual] = useState<boolean | null>(null);
  const [atual, setAtual] = useState('');
  useEffect(() => {
    fetch('/api/auth/sessao', { signal: AbortSignal.timeout?.(15_000) })
      .then((r) => r.json())
      .then((j: { recuperacao?: boolean }) => setPrecisaAtual(!j.recuperacao))
      .catch(() => setPrecisaAtual(true));
  }, []);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) return setErr('As duas senhas não são iguais.');
    setBusy(true);
    setErr('');
    const r = await fetch('/api/auth/senha', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password, atual: precisaAtual ? atual : undefined }), signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) {
      setBusy(false);
      return setErr(j?.error ?? 'Não foi possível trocar a senha. Tente de novo.');
    }
    setBusy(false);
    setDone(true);
  }

  if (done) {
    return (
      <div className="card mt-8 p-6" role="status">
        <p className="font-semibold">Senha trocada</p>
        <p className="mt-2 text-sm text-ink-muted">Use a senha nova da próxima vez que entrar. Quem estava logado em outro aparelho foi desconectado.</p>
        <Link href="/conta" className="btn-primary mt-5 w-full">Ir para minha conta</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mt-8 space-y-5 p-6">
      {precisaAtual && (
        <div>
          <label htmlFor="atual" className="block text-sm font-medium">Senha atual</label>
          <input id="atual" type="password" required autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} className="field" />
          <p className="mt-1.5 text-xs text-ink-muted">
            Esqueceu? <Link href="/entrar/recuperar" className="text-amber underline underline-offset-4">Peça um link pelo e-mail</Link>.
          </p>
        </div>
      )}
      <div>
        <label htmlFor="password" className="block text-sm font-medium">Senha nova</label>
        <input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
        <p className="mt-1.5 text-xs text-ink-muted">Pelo menos 8 caracteres.</p>
      </div>
      <div>
        <label htmlFor="again" className="block text-sm font-medium">Repita a senha nova</label>
        <input id="again" type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="field" />
      </div>
      {err && <p role="alert" className="text-xs font-medium text-accent">{err}</p>}
      <button type="submit" disabled={busy || precisaAtual === null} className="btn-primary w-full disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar senha nova'}</button>
    </form>
  );
}
