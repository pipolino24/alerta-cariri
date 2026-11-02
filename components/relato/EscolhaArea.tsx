import { AREAS, AREA_IDS, type AreaId } from '@/lib/areas';
import IconeArea from '../IconeArea';

// Primeira pergunta do relato: sobre o quê? Uma lista, com o pictograma de cada área na
// cor que ela tem no site.
export default function EscolhaArea({ aoEscolher }: { aoEscolher: (a: AreaId) => void }) {
  return (
    <div className="card mt-10 p-6 text-left md:p-8">
      <h2 className="text-2xl font-bold tracking-[-0.02em]">Sobre o que é o relato?</h2>
      <ul className="mt-5 grid gap-1 sm:grid-cols-2">
        {AREA_IDS.map((a) => {
          const x = AREAS[a];
          return (
            <li key={a}>
              <button
                type="button"
                onClick={() => aoEscolher(a)}
                style={{ '--cor': x.cor } as React.CSSProperties}
                className="item-area flex h-full w-full items-start gap-3.5 rounded-xl p-3 text-left transition-colors hover:bg-white/6 focus-visible:bg-white/6"
              >
                <IconeArea area={a} className="mt-0.5 size-6 shrink-0 text-(--cor-tinta)" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{x.rotulo}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{x.frase}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 border-t border-white/10 pt-5 text-xs leading-relaxed text-ink-muted">
        Emergência não espera relato: polícia <a href="tel:190" className="font-semibold text-ink">190</a>, SAMU{' '}
        <a href="tel:192" className="font-semibold text-ink">192</a>, bombeiros <a href="tel:193" className="font-semibold text-ink">193</a>,
        Defesa Civil e Guarda Municipal <a href="tel:153" className="font-semibold text-ink">153</a>.
      </p>
    </div>
  );
}
