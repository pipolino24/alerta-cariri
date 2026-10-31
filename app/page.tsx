import Link from 'next/link';
import Explorer from '@/components/Explorer';
import { CITY } from '@/lib/cities';

const STEPS = [
  {
    n: '01',
    title: 'Você relata',
    text: 'Categoria, data, período do dia, bairro e um ponto aproximado no mapa. Sem conta: você recebe um protocolo para acompanhar.',
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path pathLength="1" d="M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12Z" /><circle pathLength="1" cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
  {
    n: '02',
    title: 'A checagem automática roda',
    text: 'Um filtro procura nome, telefone, CPF e ofensa no texto. O que é claro volta na hora para você corrigir; o que fica em dúvida espera um administrador.',
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path pathLength="1" d="M12 3 4 6v6c0 5 3.5 8.6 8 9 4.5-.4 8-4 8-9V6l-8-3Z" /><path pathLength="1" d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
  {
    n: '03',
    title: 'O mapa mostra a área',
    text: 'O relato entra no mapa com localização generalizada (~100 m); casos sensíveis, só por mês e por zona (~1 km). Qualquer pessoa pode reportar um relato que não devia estar ali.',
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle pathLength="1" cx="12" cy="12" r="9" /><circle pathLength="1" cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
];

export default function Page() {
  return (
    <>
      <Explorer />

      <section id="como-funciona" className="grade mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <div className="reveal mx-auto max-w-2xl text-center">
          <p className="eyebrow">Como funciona</p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.02em] md:text-5xl">Do relato ao mapa, em poucos minutos.</h2>
          <p className="mt-4 text-ink-muted md:text-lg">Um filtro automático barra dado pessoal e ofensa antes de publicar. O que fica em dúvida espera revisão.</p>
        </div>
        <ol className="mt-14 grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.n} className="card card-hover reveal p-8" style={{ '--i': i } as React.CSSProperties}>
              <div className="flex items-center justify-between">
                <span className="desenha grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent ring-1 ring-accent/20">{s.icon}</span>
                <span className="font-mono text-xs text-ink-muted">{s.n} / 03</span>
              </div>
              <h3 className="mt-7 text-xl font-semibold">{s.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{s.text}</p>
            </li>
          ))}
        </ol>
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
