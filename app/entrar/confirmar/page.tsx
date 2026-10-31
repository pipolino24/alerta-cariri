import type { Metadata } from 'next';
import { Suspense } from 'react';
import ConfirmarLink from '@/components/ConfirmarLink';

export const metadata: Metadata = { title: 'Confirmar acesso', robots: { index: false } };

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-md px-5 pb-24 pt-16 text-center md:pt-20">
      <p className="eyebrow">Link do e-mail</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.03em]">Confirme para continuar.</h1>
      <p className="mt-4 text-sm leading-relaxed text-ink-muted">
        Por segurança, o link do e-mail só abre a sua conta depois deste toque, neste aparelho.
      </p>
      <Suspense fallback={<div className="shimmer mt-8 h-12 rounded-full" />}>
        <ConfirmarLink />
      </Suspense>
    </div>
  );
}
