import Link from 'next/link';

// Fim de toda página: o que este site NÃO é, e para onde ligar de verdade.
// Os números são os mesmos da rede de apoio (lib/ajuda.ts), conferidos em fonte pública.
const TELEFONES = [
  { n: '190', nome: 'Polícia Militar', href: 'tel:190', destaque: true },
  { n: '192', nome: 'SAMU · ambulância', href: 'tel:192', destaque: true },
  { n: '193', nome: 'Corpo de Bombeiros', href: 'tel:193' },
  { n: '153', nome: 'Guarda Municipal do Crato', href: 'tel:153' },
  { n: '(88) 2113-0540', nome: 'Polícia Civil · Delegacia do Crato', href: 'tel:+558821130540' },
  { n: '(88) 3102-1250', nome: 'Delegacia da Mulher do Crato', href: 'tel:+558831021250' },
  { n: '181', nome: 'Disque-Denúncia, anônimo', href: 'tel:181' },
  { n: '180', nome: 'Central de Atendimento à Mulher', href: 'tel:180' },
  { n: '188', nome: 'CVV · apoio emocional e prevenção do suicídio', href: 'tel:188' },
  { n: '100', nome: 'Direitos Humanos', href: 'tel:100' },
];

export default function AvisoIndependente() {
  return (
    <section aria-labelledby="aviso-independente" className="rounded-3xl border border-amber/25 bg-amber/[0.06] p-6 md:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <div className="lg:w-[38%]">
          <p className="flex items-center gap-2 text-amber">
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 10v4.5M12 17.5h.01" />
            </svg>
            <span id="aviso-independente" className="text-sm font-bold">Projeto independente</span>
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink">
            O Alerta Cariri é um projeto de extensão universitária, <strong>independente</strong>. Não tem relação com a
            Polícia Militar, a Polícia Civil ou qualquer força de segurança pública, nem com o Governo do Estado do Ceará,
            com a Prefeitura do Crato ou qualquer outra prefeitura, nem com o Governo Federal.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            <strong className="text-ink">O relato aqui não é denúncia policial</strong> e não substitui o boletim de
            ocorrência: ninguém é acionado e nada é investigado. Em emergência ou urgência, ligue para um destes números.
          </p>
          <Link href="/ajuda" className="mt-4 inline-block text-sm font-semibold text-amber underline underline-offset-4 pointer-coarse:py-2.5">Toda a rede de apoio, por situação</Link>
        </div>
        <ul className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2" aria-label="Telefones de emergência e apoio">
          {TELEFONES.map((t) => (
            <li key={t.n}>
              <a
                href={t.href}
                className={`group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border px-4 py-3 transition-colors ${t.destaque ? 'border-accent/40 bg-accent/[0.05] hover:border-accent' : 'border-white/8 bg-night/40 hover:border-white/20 hover:bg-white/[0.06]'}`}
              >
                <span className={`shrink-0 text-base font-semibold tabular-nums ${t.destaque ? 'text-accent' : 'text-ink'}`}>{t.n}</span>
                <span className="min-w-0 text-xs leading-snug text-ink-muted group-hover:text-ink">{t.nome}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
