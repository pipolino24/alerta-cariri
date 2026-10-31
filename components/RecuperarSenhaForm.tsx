'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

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
    const { error } = await supabaseBrowser().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirmar?next=/nova-senha`,
    });
    setBusy(false);
    if (error?.status === 429) return setErr('Muitos pedidos seguidos. Espere um minuto e tente de novo.');
    if (error) return setErr('Não foi possível enviar agora. Confira o e-mail e tente de novo.');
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
        <p className="mt-4 text-xs text-ink-muted"><Link href="/entrar" className="text-amber hover:underline">Voltar para entrar</Link></p>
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
      <p className="text-center text-xs text-ink-muted">Lembrou? <Link href="/entrar" className="text-amber hover:underline">Entrar</Link></p>
    </form>
  );
}
