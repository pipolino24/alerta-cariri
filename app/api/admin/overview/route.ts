import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Números do topo do painel e a série dos últimos 14 dias.
export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;

  const [contagens] = await sql`
    select
      (select count(*)::int from reports where created_at >= current_date) as hoje,
      (select count(*)::int from reports where created_at >= now() - interval '7 days') as semana,
      (select count(*)::int from reports where status = 'retido') as retidos,
      (select count(*)::int from reports where status = 'publicado') as publicados,
      (select count(*)::int from reports where status = 'removido') as removidos,
      (select count(*)::int from report_flags where resolved_at is null) as denuncias,
      (select count(*)::int from profiles) as pessoas,
      (select count(*)::int from privacy_requests where answered_at is null) as privacidade`;

  const serie = await sql`
    select to_char(d::date, 'YYYY-MM-DD') as dia, coalesce(c.n, 0)::int as n
    from generate_series(current_date - interval '13 days', current_date, interval '1 day') d
    left join (
      select created_at::date as dia, count(*)::int as n from reports
      where created_at >= current_date - interval '13 days' group by 1
    ) c on c.dia = d::date
    order by 1`;

  const bairros = await sql`
    select neighborhood as bairro, count(*)::int as n from reports
    where status = 'publicado' and occurred_on >= current_date - interval '30 days'
    group by 1 order by 2 desc limit 5`;

  return NextResponse.json({ contagens, serie, bairros });
}
