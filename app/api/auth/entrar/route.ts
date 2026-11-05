import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { clientKey, limited } from '@/lib/rate-limit';
import { lerJson } from '@/lib/corpo';

const entrada = z.object({ email: z.string().trim().email().max(200), password: z.string().min(1).max(200) });

// Login no servidor: a sessão volta em cookie httpOnly, que o JavaScript da página não lê.
export async function POST(req: Request) {
  if (limited(`entrar:${clientKey(req)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 });
  }
  const d = entrada.safeParse(await lerJson(req));
  if (!d.success) return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 400 });
  // também por conta: muitos endereços tentando a mesma senha não passam pelo limite de cima
  if (limited(`entrarConta:${d.data.email.toLowerCase()}`, 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 });
  }
  const { error } = await (await supabaseServer()).auth.signInWithPassword(d.data);
  if (error) {
    const msg = error.code === 'email_not_confirmed' ? 'Confirme seu e-mail antes de entrar.' : 'E-mail ou senha incorretos.';
    return NextResponse.json({ error: msg }, { status: 401 });
  }
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}
