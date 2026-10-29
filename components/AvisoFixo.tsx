import { CITY } from '@/lib/cities';

// Aviso permanente, visível em todas as páginas, no computador e no celular.
// Não é dispensável: o site publica relatos e precisa deixar claro o que ele não é.
export default function AvisoFixo() {
  return (
    <div className="border-b border-amber/20 bg-amber/10 px-4 py-2 text-[11px] leading-snug text-ink-muted sm:px-5 sm:text-xs">
      <p className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
        <span className="rounded-full bg-amber/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber">
          Fase beta
        </span>
        <span>
          Só no <span className="font-semibold text-ink">{CITY.label}</span> por enquanto.
        </span>
        <span>
          Relato público, <span className="font-semibold text-ink">não substitui boletim de ocorrência</span>: comunique
          todo crime à <span className="font-semibold text-ink">Polícia Militar (190)</span> e à{' '}
          <span className="font-semibold text-ink">Polícia Civil</span>.
        </span>
      </p>
    </div>
  );
}
