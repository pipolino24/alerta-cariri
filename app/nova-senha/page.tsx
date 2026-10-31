import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { currentUser } from '@/lib/auth';
import NovaSenhaForm from '@/components/NovaSenhaForm';

export const metadata: Metadata = { title: 'Senha nova', robots: { index: false } };

// Chega aqui pelo link do e-mail (já com sessão, via /auth/confirmar) ou pela conta, para trocar a senha.
async function Content() {
  await connection(); // depende da sessão
  const user = await currentUser();
  if (user) return <NovaSenhaForm />;
  return (
    <div className="card mt-8 p-6" role="status">
      <p className="font-semibold">Link vencido</p>
      <p className="mt-2 text-sm text-ink-muted">Para criar uma senha nova, peça um link pelo e-mail da conta.</p>
      <Link href="/entrar/recuperar" className="btn-primary mt-5 w-full">Pedir link</Link>
    </div>
  );
}

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-sm px-5 pb-24 pt-16">
      <p className="eyebrow">Sua conta</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.02em]">Senha nova.</h1>
      <Suspense fallback={<div className="shimmer mt-8 h-64 rounded-2xl" />}>
        <Content />
      </Suspense>
    </div>
  );
}
