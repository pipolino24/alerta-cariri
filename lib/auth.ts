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
    // Os metadados vêm do navegador no cadastro: qualquer um manda o que quiser.
    const meta = (u.user_metadata ?? {}) as { name?: unknown; birth_date?: unknown };
    const name = typeof meta.name === 'string' ? meta.name.trim().slice(0, 80) || undefined : undefined;
    return { id: u.id, email: u.email ?? '', name, birthDate: nascimentoValido(meta.birth_date) ? meta.birth_date : undefined };
  } catch {
    return null;
  }
}

// AAAA-MM-DD que existe no calendário, de 1900 até hoje. Sem isso "2026-13-45" chegava
// ao banco e derrubava /conta e o salvar do perfil com erro 500.
export function nascimentoValido(d: unknown): d is string {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d) && d >= '1900-01-01' && t <= Date.now();
}
