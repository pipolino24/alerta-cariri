import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Busca de relatos para o painel: texto, protocolo, bairro, e-mail do autor; filtro por status e por autor.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const text = (q.get('q') ?? '').trim().slice(0, 80);
  const status = q.get('status') ?? '';
  const user = q.get('user') ?? '';
  const like = `%${text}%`;
  const rows = await sql`
    select r.id, r.protocol, r.cep, r.category, r.subtype, r.neighborhood, r.status, r.description, r.public_summary, r.filter_issues,
           r.occurred_on::text, r.period, r.created_at::text, r.ip, r.device, r.user_id, r.removed_reason, r.edited_at::text,
           p.email as author_email, p.name as author_name,
           (select count(*)::int from report_flags f where f.report_id = r.id and f.resolved_at is null) as open_flags
    from reports r left join profiles p on p.user_id = r.user_id
    where (${text} = '' or r.description ilike ${like} or r.protocol ilike ${like} or r.neighborhood ilike ${like} or p.email ilike ${like} or r.ip = ${text})
      and (${status} = '' or r.status = ${status})
      and (${user} = '' or r.user_id::text = ${user})
    order by r.created_at desc
    limit 100`;
  return NextResponse.json(rows);
}
