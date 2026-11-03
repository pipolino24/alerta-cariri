import Link from 'next/link';
import Explorer from '@/components/Explorer';
import CaminhoDoRelato from '@/components/CaminhoDoRelato';
import { CITY } from '@/lib/cities';
import { AREAS, AREA_IDS, rotaDaArea } from '@/lib/areas';
import IconeArea from '@/components/IconeArea';
import Emblema from '@/components/servicos/Emblema';

export default function Page() {
  return (
    <>
      {/* Antes do mapa, uma explicação curta (como nas outras áreas): o que é, o que não é */}
      <header style={{ '--area': AREAS.seguranca.cor } as React.CSSProperties} className="entrada-cabecalho mx-auto max-w-6xl px-5 pb-6 pt-8 md:pt-10 print:hidden">
        <Emblema area="seguranca" className="size-16 text-(--area-tinta)" />
        <div className="mt-3 min-w-0">
          <h1 className="text-3xl font-bold tracking-[-0.03em] md:text-5xl">O que acontece nas ruas do {CITY.label}.</h1>
          <p className="mt-2 max-w-2xl leading-relaxed text-ink-muted md:text-lg">
            Assalto, furto, golpe e violência contados por quem mora aqui, no mapa abaixo. Não é boletim de ocorrência nem dado oficial:
            em emergência, ligue <span className="font-semibold text-ink">190</span>. Casos sensíveis aparecem só com o mês e um ponto aproximado.
          </p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
            <Link href="/relatar?area=seguranca" className="text-ink underline decoration-white/25 underline-offset-4 hover:decoration-current">Relatar o que aconteceu</Link>
            <a href="#como-funciona" className="text-ink-muted underline decoration-white/15 underline-offset-4 hover:text-ink">Como funciona</a>
          </p>
        </div>
      </header>
      <Explorer />

      <section id="como-funciona" className="grade mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Como funciona</p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] md:text-5xl">Do relato ao mapa, em poucos minutos.</h2>
          <p className="mt-4 text-ink-muted md:text-lg">
            A gente não investiga: mapeia. Um filtro barra dado pessoal e ofensa antes de publicar, e o que fica em dúvida
            espera revisão. Tem pergunta? Veja as <Link href="/duvidas" className="text-amber hover:underline">dúvidas frequentes</Link>.
          </p>
        </div>
        <CaminhoDoRelato />
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="card card-hover p-8">
            <h3 className="text-lg font-semibold">O que este mapa não é</h3>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-ink-muted">
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não é boletim de ocorrência nem substitui o 190.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não é ranking de bairros: quem mais relata não é quem mais sofre.</li>
              <li className="flex gap-3"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />Não soma relatos comunitários a dados oficiais.</li>
            </ul>
          </div>
          <div className="card card-hover p-8">
            <h3 className="text-lg font-semibold">Para quem é</h3>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">
              Moradores que querem registrar e acompanhar o que acontece no bairro, e um projeto de extensão em Direito Penal
              que usa os relatos para educação jurídica e leitura territorial responsável.
            </p>
          </div>
        </div>
      </section>

      {/* As outras áreas: cada uma é uma página com a sua lógica, não um filtro deste mapa */}
      <section aria-labelledby="alem" className="mx-auto max-w-6xl px-5 pb-24">
        <div className="grid gap-8 border-t border-white/10 pt-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div>
            <h2 id="alem" className="text-3xl font-bold tracking-[-0.02em] md:text-4xl">O {CITY.label} também se mede pelos serviços.</h2>
            <p className="mt-3 text-ink-muted">Falta d’água, posto sem médico, buraco, rua apagada. Cada área tem a sua página, com o que a comunidade relatou e a quem cobrar.</p>
          </div>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {AREA_IDS.filter((a) => a !== 'seguranca').map((a) => (
              <li key={a} className="border-b border-white/8">
                <Link href={rotaDaArea(a)} style={{ '--cor': AREAS[a].cor } as React.CSSProperties} className="item-area group flex items-center gap-3 py-3.5">
                  <IconeArea area={a} className="size-5 shrink-0 text-(--cor-tinta)" />
                  <span className="flex-1 text-sm font-semibold">{AREAS[a].rotulo}</span>
                  <span aria-hidden="true" className="text-ink-muted transition-transform duration-200 group-hover:translate-x-1">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="flex flex-col items-start gap-6 rounded-2xl bg-accent px-6 py-10 text-on-accent md:flex-row md:items-center md:justify-between md:px-10">
          <div>
            <h2 className="text-3xl font-bold tracking-[-0.02em] md:text-4xl">Viu ou viveu algo no {CITY.label}?</h2>
            <p className="mt-2 max-w-xl opacity-80">Leva dois minutos e não precisa de conta. Você recebe um protocolo para acompanhar o relato.</p>
          </div>
          <Link href="/relatar" className="inline-flex shrink-0 items-center rounded-full bg-on-accent px-6 py-3 text-sm font-bold text-accent transition-opacity hover:opacity-90">Relatar agora</Link>
        </div>
      </section>
    </>
  );
}
