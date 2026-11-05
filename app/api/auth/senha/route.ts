import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { currentUser } from '@/lib/auth';
import { veioDoLinkDoEmail } from '@/lib/sessao';
import { clientKey, limited } from '@/lib/rate-limit';
import { lerJson } from '@/lib/corpo';

const entrada = z.object({ password: z.string().min(8).max(200), atual: z.string().max(200).optional() });

// Troca de senha. Sem vir do link do e-mail, exige a senha atual (conferida aqui).
export async function POST(req: Request) {
  if (limited(`senha:${clientKey(req)}`, 10, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 });
  }
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'O link venceu. Peça outro pelo e-mail.' }, { status: 401 });
  const d = entrada.safeParse(await lerJson(req));
  if (!d.success) return NextResponse.json({ error: 'A senha precisa de pelo menos 8 caracteres.' }, { status: 400 });
  const sb = await supabaseServer();
  if (!(await veioDoLinkDoEmail())) {
    const conferida = d.data.atual ? await sb.auth.signInWithPassword({ email: user.email, password: d.data.atual }) : null;
    if (!conferida || conferida.error) {
      return NextResponse.json({ error: 'A senha atual não confere. Esqueceu? Peça um link pelo e-mail.' }, { status: 403 });
    }
  }
  const { error } = await sb.auth.updateUser({ password: d.data.password });
  if (error) {
    const msg = error.code === 'same_password' ? 'A senha nova precisa ser diferente da atual.'
      : error.code === 'weak_password' ? 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.'
      : 'Não foi possível trocar a senha. Peça um link novo e tente de novo.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  // quem estava em outro aparelho com a senha antiga perde o acesso agora
  await sb.auth.signOut({ scope: 'others' }).catch(() => null);
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}
