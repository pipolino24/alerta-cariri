import type { ReactNode } from 'react';
import IndiceVivo from './IndiceVivo';

export type Secao = { id: string; titulo: string; corpo: ReactNode };

// Casca dos documentos legais: cabeçalho, índice que acompanha a rolagem e as seções.
// O índice sai da mesma lista que gera o texto, então nunca aponta para seção que não existe.
export default function Documento({
  sobretitulo, titulo, resumo, atualizadoEm, rotuloData = 'Em vigor desde', secoes, rodape,
}: {
  sobretitulo: string;
  titulo: string;
  resumo: ReactNode;
  atualizadoEm: string;
  rotuloData?: string;
  secoes: Secao[];
  rodape?: ReactNode;
}) {
  return (
    <div className="grade relative">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(55%_45%_at_50%_0%,rgba(255,90,61,0.12),transparent_70%)]" />

      <div className="relative mx-auto max-w-5xl px-5 pb-24 pt-16 md:pt-20">
        <header className="rise max-w-2xl">
          <p className="eyebrow">{sobretitulo}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.03em] md:text-5xl">{titulo}</h1>
          <div className="mt-5 text-base leading-relaxed text-ink-muted">{resumo}</div>
          <p className="mt-6 text-xs text-ink-muted">{rotuloData} {atualizadoEm}.</p>
        </header>

        <div className="mt-14 gap-12 md:grid md:grid-cols-[220px_1fr]">
          <nav aria-label="Seções desta página" className="mb-10 md:mb-0">
            <div className="md:sticky md:top-32">
              <p className="eyebrow">Nesta página</p>
              <IndiceVivo secoes={secoes.map(({ id, titulo }) => ({ id, titulo }))} />
            </div>
          </nav>

          <div className="min-w-0 space-y-12">
            {secoes.map((s, i) => (
              <section key={s.id} id={s.id} className="reveal scroll-mt-32">
                <h2 className="flex gap-3 text-xl font-semibold tracking-[-0.01em]">
                  <span className="w-4 shrink-0 text-right font-mono text-[11px] leading-7 text-amber tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  {s.titulo}
                </h2>
                <div className="mt-4 space-y-4 pl-7 text-sm leading-relaxed text-ink-muted [&_a]:text-amber [&_a:hover]:underline [&_strong]:font-semibold [&_strong]:text-ink">
                  {s.corpo}
                </div>
              </section>
            ))}
            {rodape}
          </div>
        </div>
      </div>
    </div>
  );
}

// Lista com marcador discreto, do jeito que o resto do site usa.
export function Lista({ itens }: { itens: ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {itens.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-ink-muted/50" />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}
