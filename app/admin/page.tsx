import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin-auth';
import { supabaseConfigured } from '@/lib/supabase/server';
import AdminDashboard from '@/components/admin/AdminDashboard';

// A página só cuida do acesso; os dados vêm pelas rotas do painel, com paginação.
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
  return <AdminDashboard admin={admin} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="shimmer h-40 rounded-2xl" />}>
      <Content />
    </Suspense>
  );
}
