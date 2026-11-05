import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';
import { lerJson } from '@/lib/corpo';

const input = z.object({ note: z.string().trim().max(1000).optional().default('') });

// Marca um pedido de privacidade como respondido, com a anotação do que foi feito.
// O pedido não é apagado: ele é a prova de que foi atendido.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });
  const parsed = input.safeParse((await lerJson(req)) ?? {});
  if (!parsed.success) return NextResponse.json({ error: 'Anotação muito longa' }, { status: 400 });

  const rows = await sql`
    update privacy_requests
    set answered_at = now(), answer_note = ${parsed.data.note || null}
    where id = ${id} and answered_at is null
    returning id`;
  if (!rows.length) return NextResponse.json({ error: 'Pedido não encontrado ou já respondido' }, { status: 404 });
  // quem respondeu fica no histórico (o pedido de LGPD é prova de atendimento)
  await sql`insert into moderation_log ${sql({ action: 'privacidade_respondida', reason: `pedido ${id}`, admin_id: auth.admin.id })}`;
  return NextResponse.json({ ok: true });
}
