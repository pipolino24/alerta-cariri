import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

const input = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(['publicar', 'remover']),
  reason: z.string().trim().max(300).nullable().optional(),
});

// Ação em lote na fila de retidos: evita clicar um por um em dezenas de relatos.
export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Seleção inválida' }, { status: 400 });
  const { ids, action, reason } = parsed.data;
  const admin = auth.admin.id;

  if (action === 'publicar') {
    await sql`update reports set status = 'publicado', removed_reason = null, removed_at = null, removed_by = null, moderated_at = now() where id in ${sql(ids)}`;
  } else {
    await sql`update reports set status = 'removido', removed_reason = ${reason ?? null}, removed_at = now(), removed_by = ${admin} where id in ${sql(ids)}`;
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido' where report_id in ${sql(ids)} and resolved_at is null`;
  }
  await sql`insert into moderation_log ${sql(ids.map((id) => ({ report_id: id, action: action === 'publicar' ? 'publicado' : 'removido', reason: reason ?? 'ação em lote', admin_id: admin })))}`;
  return NextResponse.json({ ok: true, afetados: ids.length });
}
