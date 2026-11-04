import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Números do topo do painel e a série dos últimos 14 dias.
// O banco roda em UTC: sem converter, "hoje" virava às 21h de Brasília e os relatos
// da noite caíam no dia seguinte no gráfico.
const FUSO = 'America/Fortaleza';
export async function GET() {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;

  const [contagens] = await sql`
    select
      (select count(*)::int from reports where (created_at at time zone ${FUSO})::date = (now() at time zone ${FUSO})::date) as hoje,
      (select count(*)::int from reports where created_at >= now() - interval '7 days') as semana,
      (select count(*)::int from reports where status = 'retido') as retidos,
      (select min(created_at) from reports where status = 'retido') as retido_mais_antigo,
      (select count(*)::int from reports where status = 'publicado') as publicados,
      (select count(*)::int from reports where status = 'removido') as removidos,
      (select count(distinct report_id)::int from report_flags where resolved_at is null) as denuncias,
      (select count(*)::int from profiles) as pessoas,
      (select count(*)::int from privacy_requests where answered_at is null) as privacidade,
      (select count(*)::int from report_photos where status = 'pendente') as fotos,
      (select coalesce(json_object_agg(area, n), '{}') from (select area, count(*)::int as n from reports where status = 'publicado' group by 1) a) as areas`;

  const serie = await sql`
    select to_char(d::date, 'YYYY-MM-DD') as dia, coalesce(c.n, 0)::int as n
    from generate_series(
      (now() at time zone ${FUSO})::date - interval '13 days',
      (now() at time zone ${FUSO})::date,
      interval '1 day') d
    left join (
      select (created_at at time zone ${FUSO})::date as dia, count(*)::int as n from reports
      where created_at >= (now() at time zone ${FUSO})::date - interval '14 days' group by 1
    ) c on c.dia = d::date
    order by 1`;

  const bairros = await sql`
    select neighborhood as bairro, count(*)::int as n from reports
    where status = 'publicado' and occurred_on >= current_date - interval '30 days'
    group by 1 order by 2 desc limit 5`;

  return NextResponse.json({ contagens, serie, bairros });
}
