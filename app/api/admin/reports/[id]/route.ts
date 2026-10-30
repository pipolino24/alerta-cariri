import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { CATEGORIES, CATEGORY_IDS, ehSensivel } from '@/lib/categories';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('remover'), reason: z.string().trim().max(300).nullable().optional() }),
  z.object({ action: z.literal('publicar') }),
  z.object({ action: z.literal('restaurar') }),
  z.object({ action: z.literal('excluir') }),
  z.object({
    action: z.literal('editar'),
    category: z.enum(CATEGORY_IDS),
    subtype: z.string().min(1),
    neighborhood: z.string().trim().min(2).max(80),
    public_summary: z.string().trim().max(2000),
    // só com esta marca explícita a proteção reforçada sai; o padrão é manter
    desproteger: z.boolean().optional().default(false),
  }),
]);

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Ação inválida' }, { status: 400 });
  const admin = auth.admin.id;
  const d = parsed.data;

  if (d.action === 'remover') {
    const motivo = d.reason?.trim() || null; // "" vira null: antes gravava vazio e o cartão não mostrava nada
    await sql`update reports set status = 'removido', removed_reason = ${motivo}, removed_at = now(), removed_by = ${admin} where id = ${id}`;
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido' where report_id = ${id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'removido', reason: motivo, admin_id: admin })}`;
  } else if (d.action === 'publicar' || d.action === 'restaurar') {
    await sql`update reports set status = 'publicado', removed_reason = null, removed_at = null, removed_by = null, moderated_at = now() where id = ${id}`;
    // Publicar é decidir a favor do relato: as denúncias abertas sobre ele ficam
    // resolvidas. Sem isto elas seguiam na fila e a denúncia seguinte derrubava
    // o relato na hora, porque a contagem nunca era zerada.
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'mantido' where report_id = ${id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: d.action === 'publicar' ? 'publicado' : 'restaurado', admin_id: admin })}`;
  } else if (d.action === 'excluir') {
    // Exclusão definitiva: some do banco; o log guarda só a ação.
    await sql`insert into moderation_log ${sql({ report_id: null, action: 'excluido', reason: `relato ${id}`, admin_id: admin })}`;
    await sql`delete from reports where id = ${id}`;
  } else {
    if (!CATEGORIES[d.category].subtypes.some((s) => s.label === d.subtype)) return NextResponse.json({ error: 'Tipo não pertence à categoria' }, { status: 400 });
    // Reclassificar pode ACRESCENTAR a proteção reforçada, nunca tirar sem querer:
    // sem isto, trocar "Feminicídio" por "Agressão" revelaria o ponto a ~110 m e o dia exato.
    const trava = d.desproteger ? sql`sensitive_lock = false,` : ehSensivel(d.category, d.subtype) ? sql`sensitive_lock = true,` : sql``;
    await sql`update reports set ${trava} category = ${d.category}, subtype = ${d.subtype}, neighborhood = ${d.neighborhood}, public_summary = ${d.public_summary || null}, edited_at = now(), edited_by = ${admin} where id = ${id}`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'editado', reason: `${d.category}/${d.subtype}${d.desproteger ? ' · proteção reforçada retirada' : ''}`, admin_id: admin })}`;
  }
  return NextResponse.json({ ok: true });
}
