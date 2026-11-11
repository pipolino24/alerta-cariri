'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';

// "Continuar" do link do e-mail: a sessão só abre com um toque aqui, no aparelho de quem
// pediu. Ver o comentário em app/auth/confirmar/route.ts.
export default function ConfirmarLink() {
  const q = useSearchParams();
  const [enviando, setEnviando] = useState(false);
  const recuperacao = q.get('type') === 'recovery';
  async function continuar() {
    setEnviando(true);
    const r = await fetch('/auth/confirmar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token_hash: q.get('token_hash'), type: q.get('type'), next: q.get('next') }),
      signal: AbortSignal.timeout?.(20_000),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    // replace: o link com o token não fica no "voltar" nem no histórico
    window.location.replace(j?.destino ?? '/entrar');
  }
  return (
    <div className="mt-8">
      <button type="button" onClick={continuar} disabled={enviando} className="btn-primary w-full">
        {enviando ? 'Abrindo…' : recuperacao ? 'Continuar para a senha nova' : 'Continuar e entrar'}
      </button>
      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Só continue se foi você quem pediu este e-mail. Se não pediu, feche esta página: nada acontece.
      </p>
    </div>
  );
}
