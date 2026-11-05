import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/admin-auth';
import { sql, transacao } from '@/lib/db';
import { lerJson } from '@/lib/corpo';

const input = z.object({
  confirmacao: z.literal('EXCLUIR'),
  tirarRelatos: z.boolean().default(false),
});

// A própria pessoa baixa o que a conta guarda (LGPD, art. 18, II e V). IP e aparelho ficam de fora:
// esses vão pelo formulário da Privacidade.
export async function GET() {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const id = auth.user.id;
  const [perfil] = await sql`select name, birth_date::text, phone from profiles where user_id = ${id}`;
  const relatos = await sql`select protocol, area, category, subtype, neighborhood, occurred_on::text, period, description, status, created_at
    from reports where user_id = ${id} order by created_at desc`;
  return NextResponse.json({ email: auth.user.email, perfil: perfil ?? null, relatos }, {
    headers: { 'content-disposition': 'attachment; filename="alerta-cariri-meus-dados.json"', 'cache-control': 'private, no-store' },
  });
}

// A própria pessoa exclui a conta (LGPD, art. 18, VI). Apaga o login e o perfil; os relatos
// ficam no mapa, ainda anônimos, a menos que ela peça para tirar do ar. IP e aparelho dos
// relatos seguem até o expurgo de 12 meses, como diz a política, para apurar fraude.
export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ('response' in auth) return auth.response;
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: 'Confirme digitando EXCLUIR.' }, { status: 400 });
  const id = auth.user.id;
  // Sem esta trava, o último administrador podia se apagar e deixar o painel sem dono.
  const [admin] = await sql`select 1 from admins where user_id = ${id}`;
  if (admin) return NextResponse.json({ error: 'Contas da administração não podem ser excluídas por aqui.' }, { status: 403 });

  await transacao(async (tx) => {
    if (parsed.data.tirarRelatos) {
      const fora = await tx`update reports set status = 'removido', removed_reason = 'conta excluída pelo autor', removed_at = now(), removed_by = ${id}
        where user_id = ${id} and status <> 'removido' returning id`;
      if (fora.length) {
        const ids = fora.map((r) => r.id as string);
        await tx`update report_flags set resolved_at = now(), resolution = 'removido' where report_id in ${tx(ids)} and resolved_at is null`;
        await tx`insert into moderation_log ${tx(ids.map((report_id) => ({ report_id, action: 'removido', reason: 'conta excluída pelo autor', admin_id: id })))}`;
      }
    }
    // o relato fica no mapa, se a pessoa escolheu, mas não aponta mais para quem foi
    await tx`update reports set user_id = null where user_id = ${id}`;
    await tx`delete from profiles where user_id = ${id}`;
    // Sessões, identidades e tokens do login caem junto (on delete cascade no Supabase).
    await tx`delete from auth.users where id = ${id}`;
  });
  return NextResponse.json({ ok: true });
}
