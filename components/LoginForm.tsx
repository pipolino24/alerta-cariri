'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    // o login acontece no servidor: a sessão volta em cookie que o JavaScript não lê
    const r = await fetch('/api/auth/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error ?? 'Não foi possível entrar agora. Tente de novo.');
    // Só caminho interno. Uma regex não basta: "/<TAB>/site.com" passava nela e o
    // navegador descarta o TAB, virando "//site.com". Resolver a URL e comparar a
    // origem é o que o navegador vai fazer de fato.
    const next = new URLSearchParams(window.location.search).get('next');
    let destino = '/conta';
    if (next) {
      try {
        const u = new URL(next, window.location.origin);
        if (u.origin === window.location.origin) destino = u.pathname + u.search + u.hash;
      } catch {
        destino = '/conta';
      }
    }
    router.replace(destino);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card mt-8 space-y-5 p-6">
      <div>
        <label htmlFor="email" className="block text-sm font-medium">E-mail</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="password" className="block text-sm font-medium">Senha</label>
          <Link href="/entrar/recuperar" className="-my-2 py-2 text-xs text-amber underline underline-offset-4">Esqueci a senha</Link>
        </div>
        <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
      </div>
      {err && <p role="alert" className="text-xs font-medium text-accent">{err}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? 'Entrando…' : 'Entrar'}</button>
      <p className="text-center text-xs text-ink-muted">Ainda não tem conta? <Link href="/cadastro" className="text-amber underline underline-offset-4">Cadastre-se</Link></p>
    </form>
  );
}
