import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { supabaseServer } from '@/lib/supabase/server';
import { COOKIE_MARCA, ehCookieDeSessao } from '@/lib/supabase/cookies';

// Sair. Apaga os cookies mesmo se o Supabase falhar (conta já excluída, sessão vencida).
export async function POST() {
  await (await supabaseServer()).auth.signOut({ scope: 'local' }).catch(() => null);
  const store = await cookies();
  for (const c of store.getAll()) if (ehCookieDeSessao(c.name)) store.delete(c.name);
  store.delete(COOKIE_MARCA);
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}
