import Link from 'next/link';
import Explorer from '@/components/Explorer';
import CaminhoDoRelato from '@/components/CaminhoDoRelato';
import { CITY } from '@/lib/cities';

export default function Page() {
  return (
    <>
      <Explorer />

      <section id="como-funciona" className="grade mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <div className="reveal mx-auto max-w-2xl text-center">
          <p className="eyebrow">Como funciona</p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] md:text-5xl">Do relato ao mapa, em poucos minutos.</h2>
          <p className="mt-4 text-ink-muted md:text-lg">
            A gente não investiga: mapeia. Um filtro barra dado pessoal e ofensa antes de publicar, e o que fica em dúvida
            espera revisão. Tem pergunta? Veja as <Link href="/duvidas" className="text-amber hover:underline">dúvidas frequentes</Link>.
          </p>
        </div>
        <CaminhoDoRelato />
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="card card-hover reveal p-8">
            <h3 className="text-lg font-semibold">O que este mapa não é</h3>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-ink-muted">
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não é boletim de ocorrência nem substitui o 190.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não é ranking de bairros: quem mais relata não é quem mais sofre.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não soma relatos comunitários a dados oficiais.</li>
            </ul>
          </div>
          <div className="card card-hover reveal p-8" style={{ '--i': 1 } as React.CSSProperties}>
            <h3 className="text-lg font-semibold">Para quem é</h3>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              Moradores que querem registrar e acompanhar o que acontece no bairro, e um projeto de extensão em Direito Penal
              que usa os relatos para educação jurídica e leitura territorial responsável.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="grade reveal relative overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(70%_120%_at_50%_120%,rgba(255,90,61,0.35),rgba(26,34,41,0.6)_60%)] px-6 py-16 text-center md:py-24">
          {/* radar: anéis saindo do centro, um atrás do outro */}
          {/* atraso em style: a classe utilitária perde para o "animation" do .anel (CSS fora de camada) */}
          <span aria-hidden="true" className="anel" />
          <span aria-hidden="true" className="anel" style={{ animationDelay: '2s' }} />
          <span aria-hidden="true" className="anel" style={{ animationDelay: '4s' }} />
          <p className="rotulo relative justify-center">Canal aberto · {CITY.label}</p>
          <h2 className="relative mt-4 text-3xl font-bold tracking-[-0.02em] md:text-5xl">Viu ou viveu algo no {CITY.label}?</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-ink-muted md:text-lg">Leva dois minutos. Sem conta. Você recebe um protocolo para acompanhar o relato.</p>
          <Link href="/relatar" className="btn-primary relative mt-9">Relatar agora</Link>
        </div>
      </section>
    </>
  );
}
