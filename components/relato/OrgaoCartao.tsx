import { ESFERAS, ORGAOS, type OrgaoId } from '@/lib/areas';

// Um órgão a quem comunicar: de quem é (Prefeitura, empresa do serviço, Estado…), o
// contato grande para tocar e o porquê. A esfera vem escrita porque a pergunta
// "isso é com quem?" é metade do problema de quem quer reclamar.
export default function OrgaoCartao({ id, compacto, destaque }: { id: OrgaoId; compacto?: boolean; destaque?: boolean }) {
  const o = ORGAOS[id];
  const externo = !!o.href?.startsWith('http');
  return (
    <div className={`rounded-2xl border p-4 text-left [overflow-wrap:anywhere] ${destaque ? 'border-(--area)/50 bg-(--area)/[0.07]' : 'border-white/10 bg-white/[0.03]'}`}>
      <p className="text-xs font-medium text-ink-muted">{ESFERAS[o.esfera]}</p>
      <p className="mt-1 text-sm font-semibold">{o.nome}</p>
      {o.href ? (
        <a
          href={o.href}
          {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className="mt-1 inline-flex items-center gap-1.5 text-lg font-semibold tabular-nums pointer-coarse:min-h-10 tracking-tight !text-ink transition-colors hover:!text-(--area-tinta)"
        >
          {o.contato}
          {externo && <span className="sr-only">(abre em outra aba)</span>}
        </a>
      ) : (
        <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight">{o.contato}</p>
      )}
      {'extra' in o && o.extra && (
        <a href={o.extra.href} target="_blank" rel="noopener noreferrer" className="mt-0.5 block py-1 text-xs font-semibold text-amber underline underline-offset-4 pointer-coarse:py-2">
          {o.extra.rotulo}
        </a>
      )}
      {!compacto && o.nota && <p className="mt-2 text-xs leading-relaxed text-ink-muted">{o.nota}</p>}
    </div>
  );
}
