'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import DatePicker from './DatePicker';

export default function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const r = await fetch('/api/auth/cadastro', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, name: name.trim(), birth }), signal: AbortSignal.timeout?.(20_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error ?? 'Não foi possível criar a conta agora. Tente de novo.');
    if (!j?.sessao) return setSent(true); // confirmação por e-mail ativada no Supabase
    router.replace('/conta');
    router.refresh();
  }

  if (sent) {
    return (
      <div className="card mt-8 p-6" role="status">
        <p className="font-semibold">Confira seu e-mail</p>
        <p className="mt-2 text-sm text-ink-muted">Enviamos um link de confirmação para {email}. Depois de confirmar, é só <Link href="/entrar" className="text-amber underline underline-offset-4">entrar</Link>.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mt-8 space-y-5 p-6">
      <div>
        <label htmlFor="name" className="block text-sm font-medium">Nome <span className="text-ink-muted">(opcional)</span></label>
        <input id="name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field" />
      </div>
      <div>
        <label htmlFor="birth" className="block text-sm font-medium">Data de nascimento <span className="text-ink-muted">(opcional)</span></label>
        <DatePicker id="birth" value={birth} onChange={setBirth} min="1900-01-01" maxToday />
      </div>
      <div>
        <label htmlFor="email" className="block text-sm font-medium">E-mail</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium">Senha</label>
        <input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
        <p className="mt-1.5 text-xs text-ink-muted">Pelo menos 8 caracteres.</p>
      </div>
      <p className="text-xs leading-relaxed text-ink-muted">
        Seus dados ficam privados; o mapa nunca mostra quem relatou. Nome e nascimento são opcionais e só servem para a sua
        conta. Ao criar a conta você aceita os{' '}
        <Link href="/termos" className="text-amber underline underline-offset-4">termos de uso</Link> e a{' '}
        <Link href="/privacidade" className="text-amber underline underline-offset-4">política de privacidade</Link>.
      </p>
      {err && <p role="alert" className="text-xs font-medium text-accent">{err}</p>}
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? 'Criando…' : 'Criar conta'}</button>
      <p className="text-center text-xs text-ink-muted">Já tem conta? <Link href="/entrar" className="text-amber underline underline-offset-4">Entrar</Link></p>
    </form>
  );
}
