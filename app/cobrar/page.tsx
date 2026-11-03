import type { Metadata } from 'next';
import { Suspense } from 'react';
import Cobrar from '@/components/servicos/Cobrar';

export const metadata: Metadata = {
  title: 'Documento para cobrar',
  description: 'Os problemas em aberto de um bairro numa folha para imprimir ou salvar em PDF e levar ao órgão responsável.',
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-5 py-16"><div className="shimmer h-96 rounded-[6px]" /></div>}>
      <Cobrar />
    </Suspense>
  );
}
