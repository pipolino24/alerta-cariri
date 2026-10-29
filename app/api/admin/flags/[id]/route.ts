import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

const input = z.object({ resolution: z.enum(['mantido', 'removido']) });

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Decisão inválida' }, { status: 400 });
  const admin = auth.admin.id;
  const [flag] = await sql`select report_id from report_flags where id = ${id}`;
  if (!flag) return NextResponse.json({ error: 'Denúncia não encontrada' }, { status: 404 });

  if (parsed.data.resolution === 'removido') {
    await sql`update reports set status = 'removido', removed_reason = 'denúncia da comunidade', removed_at = now(), removed_by = ${admin} where id = ${flag.report_id}`;
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido' where report_id = ${flag.report_id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: flag.report_id, action: 'removido', reason: 'denúncia da comunidade', admin_id: admin })}`;
  } else {
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'mantido' where id = ${id}`;
    // Se estava retido só por denúncias, volta ao ar.
    await sql`update reports set status = 'publicado' where id = ${flag.report_id} and status = 'retido'
      and not exists (select 1 from report_flags where report_id = ${flag.report_id} and resolved_at is null)`;
    await sql`insert into moderation_log ${sql({ report_id: flag.report_id, action: 'denuncia_ignorada', admin_id: admin })}`;
  }
  return NextResponse.json({ ok: true });
}
