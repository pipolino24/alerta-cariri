import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';
import { lerJson } from '@/lib/corpo';

const input = z.object({ resolution: z.enum(['mantido', 'removido']) });

// Decide TODAS as denúncias abertas de um relato de uma vez. O `id` da rota é o
// id do RELATO, porque a decisão é sobre ele: antes, "Ignorar" fechava uma
// denúncia só e o relato ficava retido até o último clique, enquanto "Acatar"
// já fechava todas — assimetria que ninguém na tela conseguia adivinhar.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: 'Decisão inválida' }, { status: 400 });
  const admin = auth.admin.id;

  const abertas = await sql`select id from report_flags where report_id = ${id} and resolved_at is null`;
  if (!abertas.length) return NextResponse.json({ error: 'Este relato já foi decidido por outra pessoa.' }, { status: 409 });

  if (parsed.data.resolution === 'removido') {
    // `status <> 'removido'` preserva a remoção que já existia: sem isso, clicar num
    // cartão velho reescrevia "retirado pelo autor" por "denúncia da comunidade".
    await sql`update reports set status = 'removido', removed_reason = 'denúncia da comunidade', removed_at = now(), removed_by = ${admin}
      where id = ${id} and status <> 'removido'`;
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'removido'
      where report_id = ${id} and resolved_at is null`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'removido', reason: 'denúncia da comunidade', admin_id: admin })}`;
  } else {
    await sql`update report_flags set resolved_at = now(), resolved_by = ${admin}, resolution = 'mantido'
      where report_id = ${id} and resolved_at is null`;
    // Se estava retido só por causa das denúncias, volta ao ar agora que todas foram decididas.
    await sql`update reports set status = 'publicado', moderated_at = now() where id = ${id} and status = 'retido'`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'denuncia_ignorada', reason: `${abertas.length} denúncia(s) mantida(s) no ar`, admin_id: admin })}`;
  }
  return NextResponse.json({ ok: true, decididas: abertas.length });
}
