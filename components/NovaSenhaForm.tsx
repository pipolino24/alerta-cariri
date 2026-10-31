'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function NovaSenhaForm() {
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
    const sb = supabaseBrowser();
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      if (error.code === 'same_password') return setErr('A senha nova precisa ser diferente da atual.');
      if (error.code === 'weak_password') return setErr('Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.');
      return setErr('Não foi possível trocar a senha. Peça um link novo e tente de novo.');
    }
    // Se alguém entrou na conta com a senha antiga, perde o acesso agora.
    await sb.auth.signOut({ scope: 'others' }).catch(() => null);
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
      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">{busy ? 'Salvando…' : 'Salvar senha nova'}</button>
    </form>
  );
}
