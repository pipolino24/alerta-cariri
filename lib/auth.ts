import { supabaseConfigured, supabaseServer } from './supabase/server';

export type SessionUser = { id: string; email: string; name?: string; birthDate?: string };

// Pessoa logada (Supabase Auth) ou null. Nunca lança: sem Supabase configurado, o site segue anônimo.
export async function currentUser(): Promise<SessionUser | null> {
  if (!supabaseConfigured()) return null;
  try {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    const u = data.user;
    if (!u) return null;
    const meta = (u.user_metadata ?? {}) as { name?: string; birth_date?: string };
    return { id: u.id, email: u.email ?? '', name: meta.name, birthDate: meta.birth_date };
  } catch {
    return null;
  }
}
