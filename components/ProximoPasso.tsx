import Link from 'next/link';
import CanalCartao from './CanalCartao';
import { situacaoDo, type CanalId } from '@/lib/ajuda';

// Depois do relato, o canal oficial certo para aquele tipo de caso. O relato aqui
// não chega à polícia; sem este passo, ele fica só no mapa.
export default function ProximoPasso({ category, subtype, boletim }: { category: string; subtype: string; boletim: string }) {
  const s = situacaoDo(category, subtype);
  const registrou = boletim === 'sim';
  // quem já registrou não precisa ver o caminho do boletim de novo
  const filtrados: CanalId[] = registrou ? s.canais.filter((c) => c !== 'boOnline' && c !== 'delegacia') : [...s.canais];
  const canais = filtrados.length ? filtrados : (['defensoria'] as CanalId[]);
  return (
    <section aria-labelledby="proximo-passo" className="rise relative mt-10 border-t border-white/10 pt-8 text-left" style={{ animationDelay: '500ms' }}>
      <p className="eyebrow">Próximo passo · {s.titulo}</p>
      <h2 id="proximo-passo" className="mt-2 text-xl font-semibold tracking-[-0.01em]">
        {registrou ? 'Você já registrou o boletim. Se precisar de apoio:' : 'Este relato não chega à polícia.'}
      </h2>
      {!registrou && (
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {s.id === 'anonimo'
            ? 'Para o caso ser investigado, o caminho mais seguro é a denúncia anônima: ninguém pergunta o seu nome.'
            : 'Para o caso ser investigado e entrar nas estatísticas oficiais, ele precisa de um boletim de ocorrência. Para este tipo de caso:'}
        </p>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {canais.map((c) => <CanalCartao key={c} id={c} compacto />)}
      </div>
      {'passos' in s && (
        <ul className="mt-5 space-y-2 text-sm leading-relaxed text-ink-muted">
          {s.passos.map((p) => (
            <li key={p} className="flex gap-3"><span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />{p}</li>
          ))}
        </ul>
      )}
      <Link href={`/ajuda#${s.id}`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-amber underline underline-offset-4">
        Ver toda a rede de apoio
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>
      </Link>
    </section>
  );
}
