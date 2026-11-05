import { CANAIS, type CanalId } from '@/lib/ajuda';

// Um canal da rede de apoio: nome, o contato grande (toca para ligar ou abrir) e o porquê.
export default function CanalCartao({ id, compacto }: { id: CanalId; compacto?: boolean }) {
  const c = CANAIS[id];
  const externo = 'href' in c && c.href.startsWith('http');
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left [overflow-wrap:anywhere]">
      <p className="text-xs font-medium text-ink-muted">{c.nome}</p>
      {'href' in c ? (
        <a
          href={c.href}
          {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="mt-1 inline-flex items-center gap-1.5 text-lg font-semibold tabular-nums pointer-coarse:min-h-10 tracking-tight !text-ink transition-colors hover:!text-accent"
        >
          {c.contato}
          {externo && (
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
          )}
          {externo && <span className="sr-only">(abre em outra aba)</span>}
        </a>
      ) : (
        <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight text-ink">{c.contato}</p>
      )}
      {'extra' in c && (
        <a href={c.extra.href} target="_blank" rel="noopener noreferrer" className="mt-0.5 block py-1 text-xs font-semibold text-amber underline underline-offset-4 pointer-coarse:py-2">
          {c.extra.rotulo}
        </a>
      )}
      {!compacto && 'nota' in c && <p className="mt-2 text-xs leading-relaxed text-ink-muted">{c.nota}</p>}
    </div>
  );
}
