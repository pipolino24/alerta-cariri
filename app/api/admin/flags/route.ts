import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Fila de denúncias agrupada POR RELATO, não por denúncia.
//
// Antes cada denúncia virava um cartão: 78 denúncias abertas eram 39 relatos a
// decidir, com o texto do relato repetido duas ou três vezes, e o admin precisava
// clicar "Ignorar" uma vez por cartão. A decisão é sobre o relato, então a fila é
// de relatos e cada um traz a lista de quem denunciou e por quê.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const limit = Math.min(50, Math.max(5, Number(q.get('limit')) || 20));
  const offset = Math.max(0, Number(q.get('offset')) || 0);

  const [{ total }] = await sql`
    select count(distinct report_id)::int as total from report_flags where resolved_at is null`;
  const itens = await sql`
    select r.id, r.id as report_id, r.protocol, r.cep, r.area, r.detalhes, r.detalhes_privados, r.category, r.subtype, r.neighborhood, r.status,
           r.description, r.public_summary, r.occurred_on::text, r.period, r.relation, r.ip, r.device,
           r.comunicado, r.ainda_acontece, r.resolvido_em::text, r.resolvido_por,
           (select json_agg(json_build_object('id', ph.id, 'status', ph.status) order by ph.ordem) from report_photos ph where ph.report_id = r.id) as fotos,
           r.filter_issues, r.removed_reason, r.edited_at, r.sensitive_lock, r.lat, r.lng, r.created_at, r.police_report, r.redactions,
           (select json_agg(json_build_object('action', m.action, 'reason', m.reason, 'created_at', m.created_at, 'admin_id', m.admin_id) order by m.created_at desc)
            from (select * from moderation_log where report_id = r.id order by created_at desc limit 10) m) as historico,
           p.email as author_email,
           count(distinct f.ip_hash)::int as open_flags,
           json_agg(json_build_object(
             'id', f.id, 'reason', f.reason, 'details', f.details,
             'created_at', f.created_at, 'ip', f.ip, 'device', f.device
           ) order by f.created_at desc) as denuncias
    from report_flags f
    join reports r on r.id = f.report_id
    left join profiles p on p.user_id = r.user_id
    where f.resolved_at is null
    group by r.id, p.email
    order by max(f.created_at) desc
    limit ${limit} offset ${offset}`;
  return NextResponse.json({ total, itens });
}
