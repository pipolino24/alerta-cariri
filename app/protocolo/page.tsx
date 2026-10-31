import type { Metadata } from 'next';
import { Suspense } from 'react';
import ProtocolLookup from '@/components/ProtocolLookup';
import AtalhosDuvidas from '@/components/duvidas/AtalhosDuvidas';
import Esquecer from '@/components/Esquecer';
import SaidaRapida from '@/components/SaidaRapida';

export const metadata: Metadata = { title: 'Consultar protocolo' };

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.14),transparent_70%)]" />
      <div className="relative mx-auto max-w-xl px-5 pb-24 pt-16 text-center md:pt-20">
        <p className="eyebrow">Acompanhamento</p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">Consultar protocolo.</h1>
        <p className="mx-auto mt-4 max-w-md leading-relaxed text-ink-muted">
          Digite o protocolo que você recebeu ao enviar o relato para ver se ele está publicado, em revisão ou fora do ar.
        </p>
        <Suspense fallback={<div className="shimmer mt-10 h-12 rounded-2xl" />}>
          <Esquecer><ProtocolLookup /></Esquecer>
        </Suspense>
        <AtalhosDuvidas
          className="mt-10"
          ids={['nao-apareceu', 'apagar', 'bo-depois', 'removido']}
          rotulos={{ 'nao-apareceu': 'Não apareceu no mapa?', apagar: 'Como apagar?', 'bo-depois': 'Fiz o BO depois', removido: 'Foi tirado do ar?' }}
        />
      </div>
      <SaidaRapida />
    </div>
  );
}
