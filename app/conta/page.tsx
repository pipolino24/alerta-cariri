import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { sql } from '@/lib/db';
import AccountPanel, { type AccountData } from '@/components/account/AccountPanel';
import Esquecer from '@/components/Esquecer';
import SaidaRapida from '@/components/SaidaRapida';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false } };

async function Content() {
  await connection(); // página sempre dinâmica: depende da sessão
  const user = await currentUser();
  if (!user) redirect('/entrar?next=/conta');
  // Garante o perfil (primeiro acesso) com o que veio do cadastro.
  await sql`insert into profiles ${sql({ user_id: user.id, email: user.email, name: user.name ?? null, birth_date: user.birthDate ?? null })}
    on conflict (user_id) do update set email = excluded.email`;
  const [profile] = await sql`select name, birth_date::text, phone from profiles where user_id = ${user.id}`;
  const reports = await sql`select id, protocol, category, subtype, neighborhood, status, occurred_on::text, created_at
    from reports where user_id = ${user.id} order by created_at desc limit 100`;
  const [admin] = await sql`select 1 from admins where user_id = ${user.id}`;
  const data: AccountData = {
    email: user.email,
    profile: { name: profile?.name ?? '', birth_date: profile?.birth_date ?? '', phone: profile?.phone ?? '' },
    reports: reports as unknown as AccountData['reports'],
    admin: !!admin,
  };
  return <Esquecer><AccountPanel data={data} /></Esquecer>;
}

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-3xl px-5 pb-24 pt-12">
      <Suspense fallback={<div className="shimmer h-40 rounded-2xl" />}>
        <Content />
      </Suspense>
      <SaidaRapida />
    </div>
  );
}
