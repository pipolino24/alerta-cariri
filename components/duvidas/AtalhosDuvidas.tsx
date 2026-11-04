'use client';

import { TODAS } from '@/lib/duvidas';
import { abrirDuvida } from './PainelDuvidas';

// Perguntas curtas no lugar onde a dúvida aparece: tocar abre a resposta no painel.
export default function AtalhosDuvidas({ ids, rotulos, className = '' }: { ids: string[]; rotulos?: Record<string, string>; className?: string }) {
  return (
    <div className={`flex flex-wrap justify-center gap-2 ${className}`}>
      {ids.map((id, i) => {
        const d = TODAS.find((x) => x.id === id);
        if (!d) return null;
        return (
          <button
            key={id}
            type="button"
            onClick={() => abrirDuvida(id)}
            style={{ animationDelay: `${200 + i * 70}ms` }}
            className="rise inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-ink-muted transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-ink"
          >
            <span aria-hidden="true" className="grid size-4 place-items-center rounded-full bg-white/10 text-[0.625rem] font-bold text-ink">?</span>
            {rotulos?.[id] ?? d.pergunta}
          </button>
        );
      })}
    </div>
  );
}
