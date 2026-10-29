import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Pessoas cadastradas: busca por e-mail, nome ou telefone.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const text = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  const like = `%${text}%`;
  const rows = await sql`
    select p.user_id, p.email, p.name, p.birth_date::text, p.phone, p.created_at::text,
           (select count(*)::int from reports r where r.user_id = p.user_id) as reports,
           exists (select 1 from admins a where a.user_id = p.user_id) as is_admin
    from profiles p
    where ${text} = '' or p.email ilike ${like} or p.name ilike ${like} or p.phone ilike ${like}
    order by p.created_at desc
    limit 100`;
  return NextResponse.json(rows);
}
