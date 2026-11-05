import type { Metadata } from 'next';
import ReportForm from '@/components/ReportForm';
import SaidaRapida from '@/components/SaidaRapida';
import AtalhosDuvidas from '@/components/duvidas/AtalhosDuvidas';
import Esquecer from '@/components/Esquecer';

export const metadata: Metadata = { title: 'Relatar' };

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.16),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-2xl px-5 pb-24 pt-8 text-center md:pt-20">
        <h1 className="text-4xl font-bold tracking-[-0.03em] md:text-5xl">Relatar.</h1>
        {/* no celular, o formulário aparece mais cedo: o resto do que este texto diz está em "O que acontece depois?" */}
        <p className="mx-auto mt-4 max-w-xl leading-relaxed text-ink-muted">
          <span className="max-sm:hidden">Um crime, a falta d’água, o buraco na rua, o posto sem médico. </span>Leva uns dois minutos. <span className="max-sm:hidden">O texto passa por checagem
          automática e a administração pode remover o relato a qualquer momento. </span>Em emergência, ligue <a href="tel:190" className="font-semibold underline underline-offset-4">190</a>, <a href="tel:192" className="font-semibold underline underline-offset-4">192</a> ou <a href="tel:193" className="font-semibold underline underline-offset-4">193</a>.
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
