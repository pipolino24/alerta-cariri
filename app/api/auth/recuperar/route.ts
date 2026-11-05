import { NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabase/server';
import { clientKey, limited } from '@/lib/rate-limit';
import { lerJson } from '@/lib/corpo';

// Pedido de link para senha nova. A resposta é a mesma exista a conta ou não.
export async function POST(req: Request) {
  if (limited(`recuperar:${clientKey(req)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos pedidos seguidos. Espere um pouco e tente de novo.' }, { status: 429 });
  }
  const d = z.object({ email: z.string().trim().email().max(200) }).safeParse(await lerJson(req));
  if (!d.success) return NextResponse.json({ error: 'Confira o e-mail.' }, { status: 400 });
  const { error } = await (await supabaseServer()).auth.resetPasswordForEmail(d.data.email, {
    redirectTo: `${new URL(req.url).origin}/auth/confirmar?next=/nova-senha`,
  });
  if (error?.status === 429) return NextResponse.json({ error: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.' }, { status: 429 });
  return NextResponse.json({ ok: true });
}
