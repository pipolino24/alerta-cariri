'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

export default function RecuperarSenhaForm() {
  // /auth/confirmar manda para cá quando o link do e-mail não serve mais.
  const linkInvalido = useSearchParams().get('link') === 'invalido';
  const [email, setEmail] = useState('');
  const [err, setErr] = useState(linkInvalido ? 'O link venceu ou já foi usado. Peça outro abaixo, no mesmo aparelho em que vai abrir o e-mail.' : '');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/auth/recuperar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error ?? 'Não foi possível enviar agora. Confira o e-mail e tente de novo.');
    setSent(true);
  }

  // A mesma resposta exista a conta ou não: assim ninguém descobre quem está cadastrado.
  if (sent) {
    return (
      <div className="card mt-8 p-6" role="status">
        <p className="font-semibold">Confira seu e-mail</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Se {email} tiver conta, chega em instantes um link para criar uma senha nova. Ele vale por uma hora. Não achou?
          Olhe o spam.
        </p>
        <p className="mt-4 text-xs text-ink-muted"><Link href="/entrar" className="text-amber underline underline-offset-4">Voltar para entrar</Link></p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mt-8 space-y-5 p-6">
      <div>
        <label htmlFor="email" className="block text-sm font-medium">E-mail da conta</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      </div>
      {err && <p role="alert" className="text-xs font-medium text-accent">{err}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? 'Enviando…' : 'Enviar link'}</button>
      <p className="text-center text-xs text-ink-muted">Lembrou? <Link href="/entrar" className="text-amber underline underline-offset-4">Entrar</Link></p>
    </form>
  );
}
