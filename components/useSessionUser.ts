'use client';

import { useEffect, useState } from 'react';

export type SessionUser = { id: string; email: string; name?: string };

// Quem está logado (null = anônimo; undefined = ainda carregando). A sessão fica em
// cookie httpOnly, então quem responde é o servidor.
export function useSessionUser() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  useEffect(() => {
    const ctrl = new AbortController();
    // rede travada: o cabeçalho ficava sem "Entrar" nem "Minha conta"
    let esgotou = false;
    const limite = setTimeout(() => { esgotou = true; ctrl.abort(); }, 15_000);
    fetch('/api/auth/sessao', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { usuario: null }))
      .then((j: { usuario: SessionUser | null }) => setUser(j.usuario))
      .catch((e: Error) => { if (e.name !== 'AbortError' || esgotou) setUser(null); })
      .finally(() => clearTimeout(limite));
    return () => { clearTimeout(limite); ctrl.abort(); };
  }, []);
  return user;
}
