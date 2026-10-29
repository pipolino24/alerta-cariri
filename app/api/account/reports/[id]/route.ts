import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';

// A própria pessoa tira do ar um relato seu (fica registrado como removido pelo autor).
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const rows = await sql`update reports set status = 'removido', removed_reason = 'retirado pelo autor', removed_at = now(), removed_by = ${auth.user.id}
    where id = ${id} and user_id = ${auth.user.id} and status <> 'removido' returning id`;
  if (!rows.length) return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
  // o relato saiu do ar: as denúncias sobre ele não podem ficar pendentes para sempre
  await sql`update report_flags set resolved_at = now(), resolution = 'removido' where report_id = ${id} and resolved_at is null`;
  await sql`insert into moderation_log ${sql({ report_id: id, action: 'removido', reason: 'retirado pelo autor', admin_id: auth.user.id })}`;
  return NextResponse.json({ ok: true });
}
