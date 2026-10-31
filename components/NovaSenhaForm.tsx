'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';

// Quem chegou pelo link do e-mail (sessão aberta por recuperação, há pouco) troca direto.
// Quem só está logado precisa da senha atual: num celular dividido, outra pessoa com a
// conta aberta trocava a senha e trancava a dona do lado de fora.
const RECENTE_S = 15 * 60;
function veioDoLink(token: string) {
  try {
    const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const agora = Date.now() / 1000;
    return (p.amr ?? []).some((a: { method?: string; timestamp?: number }) =>
      ['recovery', 'otp', 'magiclink', 'email/signup', 'invite'].includes(a.method ?? '') && agora - (a.timestamp ?? 0) < RECENTE_S);
  } catch {
    return false;
  }
}

export default function NovaSenhaForm() {
  const [precisaAtual, setPrecisaAtual] = useState<boolean | null>(null);
  const [atual, setAtual] = useState('');
  const [email, setEmail] = useState('');
  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => {
      setEmail(data.session?.user.email ?? '');
      setPrecisaAtual(!data.session || !veioDoLink(data.session.access_token));
    });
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
    const sb = supabaseBrowser();
    if (precisaAtual) {
      const conferida = await sb.auth.signInWithPassword({ email, password: atual });
      if (conferida.error) {
        setBusy(false);
        return setErr('A senha atual não confere. Esqueceu? Peça um link pelo e-mail.');
      }
    }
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
      {precisaAtual && (
        <div>
          <label htmlFor="atual" className="block text-sm font-medium">Senha atual</label>
          <input id="atual" type="password" required autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} className="field" />
          <p className="mt-1.5 text-xs text-ink-muted">
            Esqueceu? <Link href="/entrar/recuperar" className="text-amber hover:underline">Peça um link pelo e-mail</Link>.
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
