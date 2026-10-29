import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Denúncias abertas, paginadas.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const limit = Math.min(50, Math.max(5, Number(q.get('limit')) || 20));
  const offset = Math.max(0, Number(q.get('offset')) || 0);

  const [{ total }] = await sql`select count(*)::int as total from report_flags where resolved_at is null`;
  const itens = await sql`
    select f.id, f.reason, f.details, f.created_at::text, f.device as flag_device, f.ip as flag_ip,
           r.id as report_id, r.protocol, r.cep, r.category, r.subtype, r.neighborhood, r.status,
           r.description, r.public_summary, r.occurred_on::text, r.ip, r.device, p.email as author_email,
           (select count(distinct x.ip_hash)::int from report_flags x where x.report_id = r.id and x.resolved_at is null) as open_flags
    from report_flags f
    join reports r on r.id = f.report_id
    left join profiles p on p.user_id = r.user_id
    where f.resolved_at is null
    order by f.created_at desc
    limit ${limit} offset ${offset}`;
  return NextResponse.json({ total, itens });
}
