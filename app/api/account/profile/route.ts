import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/admin-auth';
import { nascimentoValido } from '@/lib/auth';
import { sql } from '@/lib/db';
import { lerJson } from '@/lib/corpo';

const input = z.object({
  name: z.string().trim().max(80).optional().default(''),
  birth_date: z.string().refine(nascimentoValido).optional().or(z.literal('')).default(''),
  phone: z.string().trim().max(20).regex(/^[\d\s()+-]*$/).optional().default(''),
});

export async function PUT(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
  const { name, birth_date, phone } = parsed.data;
  await sql`
    insert into profiles ${sql({ user_id: auth.user.id, email: auth.user.email, name: name || null, birth_date: birth_date || null, phone: phone || null, updated_at: new Date() })}
    on conflict (user_id) do update set email = excluded.email, name = excluded.name, birth_date = excluded.birth_date, phone = excluded.phone, updated_at = now()`;
  return NextResponse.json({ ok: true });
}
