import type { Metadata } from 'next';
import ReportForm from '@/components/ReportForm';
import SaidaRapida from '@/components/SaidaRapida';
import AtalhosDuvidas from '@/components/duvidas/AtalhosDuvidas';
import { CITY } from '@/lib/cities';
import Esquecer from '@/components/Esquecer';

export const metadata: Metadata = { title: 'Relatar' };

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.16),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-2xl px-5 pb-24 pt-16 text-center md:pt-20">
        <p className="eyebrow">Registro voluntário · {CITY.label}</p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">Relatar.</h1>
        <p className="mx-auto mt-4 max-w-xl leading-relaxed text-ink-muted">
          Um crime, a falta d’água, o buraco na rua, o posto sem médico. Leva uns dois minutos. O texto passa por checagem
          automática e a administração pode remover o relato a qualquer momento. Em emergência, ligue 190, 192 ou 193.
        </p>
        <AtalhosDuvidas
          className="mt-6"
          ids={['investigam', 'o-que-acontece', 'anonimo', 'nomear-alguem']}
          rotulos={{ investigam: 'Vai para a polícia?', 'o-que-acontece': 'O que acontece depois?', anonimo: 'Sou identificado?', 'nomear-alguem': 'Posso citar nomes?' }}
        />
        <Esquecer><ReportForm /></Esquecer>
      </div>
      <SaidaRapida />
    </div>
  );
}
