'use client';

import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export type SessionUser = { id: string; email: string; name?: string };

// Sessão do Supabase no navegador (null = anônimo; undefined = ainda carregando).
export function useSessionUser() {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) { setTimeout(() => setUser(null), 0); return; }
    const sb = supabaseBrowser();
    const toUser = (u: { id: string; email?: string; user_metadata?: { name?: string } } | null) =>
      u ? { id: u.id, email: u.email ?? '', name: u.user_metadata?.name } : null;
    sb.auth.getUser().then(({ data }) => setUser(toUser(data.user)));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setUser(toUser(session?.user ?? null)));
    return () => sub.subscription.unsubscribe();
  }, []);
  return user;
}
