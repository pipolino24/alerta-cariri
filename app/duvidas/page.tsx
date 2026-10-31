import type { Metadata } from 'next';
import Link from 'next/link';
import CentralDuvidas from '@/components/duvidas/CentralDuvidas';
import CaminhoDoRelato from '@/components/CaminhoDoRelato';
import { GRUPOS } from '@/lib/duvidas';
import SaidaRapida from '@/components/SaidaRapida';

export const metadata: Metadata = {
  title: 'Dúvidas frequentes',
  description: 'O que acontece com o seu relato, por que o Alerta Cariri não investiga, como relatar, como reportar um relato falso, anonimato e como ler o mapa.',
};

// Para buscadores e leitores de tela: as mesmas perguntas como FAQPage.
const faq = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: GRUPOS.flatMap((g) => g.itens).map((d) => ({
    '@type': 'Question',
    name: d.pergunta,
    acceptedAnswer: { '@type': 'Answer', text: d.resposta.join(' ').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') },
  })),
};

export default function Page() {
  return (
    <div className="grade relative overflow-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</g, '\\u003c') }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[460px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.14),transparent_70%)]" />
      <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-16 md:pt-20">
        <header className="rise mx-auto max-w-2xl text-center">
          <p className="eyebrow">Central de dúvidas</p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-6xl">Como funciona?</h1>
          <p className="mt-4 leading-relaxed text-ink-muted md:text-lg">
            O Alerta Cariri <strong className="text-ink">não é polícia e não investiga</strong>: ele mapeia o que a
            comunidade relata, para dar visibilidade. Aqui estão as respostas para as dúvidas mais comuns.
          </p>
        </header>

        <CaminhoDoRelato />
        <CentralDuvidas />
        <SaidaRapida />

        <div className="card reveal mt-16 flex flex-wrap items-center justify-between gap-4 p-7">
          <p className="text-sm text-ink-muted">
            Não achou? Em emergência, ligue <a href="tel:190" className="font-semibold text-ink hover:underline">190</a>. Para
            apoio, veja a <Link href="/ajuda" className="text-amber hover:underline">rede de apoio</Link>.
          </p>
          <Link href="/relatar" className="btn-primary text-xs">Relatar</Link>
        </div>
      </div>
    </div>
  );
}
