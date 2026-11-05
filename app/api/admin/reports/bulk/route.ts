import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { SUBTIPOS_SENSIVEIS_SQL } from '@/lib/categories';
import { lerJson } from '@/lib/corpo';

const input = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(['publicar', 'remover']),
  reason: z.string().trim().max(300).nullable().optional(),
});

// Ação em lote na fila de retidos: evita clicar um por um em dezenas de relatos.
export async function PATCH(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: 'Seleção inválida' }, { status: 400 });
  const { ids, action, reason } = parsed.data;
  const admin = auth.admin.id;

  const motivo = reason?.trim() || null;
  // `returning` para saber o que de fato mudou: ids que outro admin já tinha mexido
  // (ou excluído) não entram na conta, e a tela deixa de dizer "20" quando foram 13.
  let tocados: { id: string }[];
  if (action === 'publicar') {
    tocados = await sql`update reports set status = 'publicado', removed_reason = null, removed_at = null, removed_by = null, moderated_at = now()
      where id in ${sql(ids)} and status = 'retido'
        -- caso sensível fica retido para alguém LER o texto: não sai por lote, só um a um
        and not (sensitive_lock or category = 'sexual' or subtype = any(${SUBTIPOS_SENSIVEIS_SQL}))
        -- retido com motivo (possível nome, doença, lugar sem CEP) também: o formulário prometeu que uma pessoa confere
        and not coalesce(filter_issues, '[]'::jsonb) @> '[{"severity":"hold"}]'::jsonb
      returning id`; // só retidos: removido não volta por lote
    // publicar é decidir a favor: fecha as denúncias abertas, senão a fila nunca zera
    if (tocados.length) {
      await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'mantido'
        where report_id in ${sql(tocados.map((t) => t.id))} and resolved_at is null`;
    }
  } else {
    tocados = await sql`update reports set status = 'removido', removed_reason = ${motivo ?? 'ação em lote'}, removed_at = now(), removed_by = ${admin}
      where id in ${sql(ids)} and status = 'retido' returning id`; // o lote é da fila de retidos: o que outro admin publicou no meio tempo não sai junto
    if (tocados.length) {
      await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido'
        where report_id in ${sql(tocados.map((t) => t.id))} and resolved_at is null`;
    }
  }
  if (tocados.length) {
    await sql`insert into moderation_log ${sql(tocados.map((t) => ({ report_id: t.id, action: action === 'publicar' ? 'publicado' : 'removido', reason: motivo ?? 'ação em lote', admin_id: admin })))}`;
  }
  return NextResponse.json({ ok: true, afetados: tocados.length, pedidos: ids.length });
}
