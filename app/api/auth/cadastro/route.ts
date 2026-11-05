import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { nascimentoValido } from '@/lib/auth';
import { clientKey, limited } from '@/lib/rate-limit';
import { lerJson } from '@/lib/corpo';

const entrada = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(80).optional(),
  birth: z.string().optional(),
});

export async function POST(req: Request) {
  if (limited(`cadastro:${clientKey(req)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos cadastros em pouco tempo. Tente mais tarde.' }, { status: 429 });
  }
  const d = entrada.safeParse(await lerJson(req));
  if (!d.success) return NextResponse.json({ error: 'Confira os dados: e-mail válido e senha com pelo menos 8 caracteres.' }, { status: 400 });
  const { email, password, name, birth } = d.data;
  const { data, error } = await (await supabaseServer()).auth.signUp({
    email,
    password,
    options: {
      data: { name: name || null, birth_date: nascimentoValido(birth) ? birth : null },
      // o link de confirmação já entra na conta (ver /auth/confirmar)
      emailRedirectTo: `${new URL(req.url).origin}/auth/confirmar?next=/conta`,
    },
  });
  if (error) {
    const msg = /already|registered/i.test(error.message) ? 'Este e-mail já tem conta. Entre com ele.' : 'Não foi possível criar a conta. Confira os dados.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ sessao: !!data.session }, { headers: { 'Cache-Control': 'private, no-store' } });
}
