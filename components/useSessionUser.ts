'use client';

import { useEffect, useState } from 'react';

export type SessionUser = { id: string; email: string; name?: string };

// Quem está logado (null = anônimo; undefined = ainda carregando). A sessão fica em
// cookie httpOnly, então quem responde é o servidor.
export function useSessionUser() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/auth/sessao', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { usuario: null }))
      .then((j: { usuario: SessionUser | null }) => setUser(j.usuario))
      .catch((e: Error) => { if (e.name !== 'AbortError') setUser(null); });
    return () => ctrl.abort();
  }, []);
  return user;
}
