import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { supabaseConfigured } from '@/lib/supabase/server';
import AdminDashboard, { type DashboardData } from '@/components/admin/AdminDashboard';

async function Content() {
  await connection(); // página sempre dinâmica: depende da sessão
  if (!supabaseConfigured()) {
    return (
      <div className="card p-8">
        <h1 className="text-xl font-semibold">Supabase não configurado</h1>
        <p className="mt-2 text-sm text-ink-muted">Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY para ativar o login.</p>
      </div>
    );
  }
  const admin = await currentAdmin();
  if (!admin) redirect('/entrar?next=/admin');

  const [counts] = await sql`
    select
      (select count(*)::int from reports where created_at >= current_date) as hoje,
      (select count(*)::int from reports where created_at >= now() - interval '7 days') as semana,
      (select count(*)::int from reports where status = 'retido') as retidos,
      (select count(*)::int from report_flags where resolved_at is null) as denuncias,
      (select count(*)::int from profiles) as pessoas`;
  const flags = await sql`
    select f.id, f.reason, f.details, f.created_at::text, r.id as report_id, r.protocol, r.category, r.subtype, r.neighborhood, r.status,
           r.description, r.public_summary, r.occurred_on::text, r.ip, r.device, f.device as flag_device, f.ip as flag_ip, p.email as author_email,
           (select count(*)::int from report_flags x where x.report_id = r.id and x.resolved_at is null) as open_flags
    from report_flags f join reports r on r.id = f.report_id left join profiles p on p.user_id = r.user_id
    where f.resolved_at is null
    order by f.created_at desc limit 50`;
  const held = await sql`
    select r.id, r.protocol, r.category, r.subtype, r.neighborhood, r.status, r.description, r.public_summary, r.filter_issues, r.occurred_on::text, r.created_at::text, r.ip, r.device, p.email as author_email
    from reports r left join profiles p on p.user_id = r.user_id
    where r.status = 'retido' order by r.created_at desc limit 50`;

  const data: DashboardData = {
    admin,
    counts: counts as DashboardData['counts'],
    flags: flags as unknown as DashboardData['flags'],
    held: held as unknown as DashboardData['held'],
  };
  return <AdminDashboard data={data} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="shimmer h-40 rounded-2xl" />}>
      <Content />
    </Suspense>
  );
}
