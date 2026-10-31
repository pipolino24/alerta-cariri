import type { Metadata } from 'next';
import { Suspense } from 'react';
import RecuperarSenhaForm from '@/components/RecuperarSenhaForm';

export const metadata: Metadata = { title: 'Esqueci a senha', robots: { index: false } };

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-sm px-5 pb-24 pt-16">
      <p className="eyebrow">Sua conta</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.02em]">Esqueci a senha.</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Informe o e-mail da conta. Enviamos um link para você criar uma senha nova.</p>
      <Suspense fallback={<div className="shimmer mt-8 h-52 rounded-2xl" />}>
        <RecuperarSenhaForm />
      </Suspense>
    </div>
  );
}
