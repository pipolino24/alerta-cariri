'use client';

import { AREAS, perguntasDe, type Area, type AreaId, type Pergunta } from '@/lib/areas';

// Perguntas da área para o tipo escolhido. Todas opcionais: ajudam a entender o caso,
// mas ninguém deixa de relatar por não saber uma resposta. O nome do campo é
// "detalhes.<id>", o mesmo caminho que a API devolve no erro.
export default function PerguntasArea({ area, tipo, respostas, aoMudar, erros }: {
  area: AreaId; tipo: string; respostas: Record<string, string>; aoMudar: (id: string, v: string) => void; erros: Record<string, string>;
}) {
  const perguntas = tipo ? (perguntasDe(area, tipo) as Pergunta[]) : [];
  const avisos = ((AREAS[area] as Area).avisos ?? []).filter((a) => a.tipos.includes(tipo));
  if (!perguntas.length && !avisos.length) return null;
  return (
    <div className="space-y-5">
      {avisos.map((a) => (
        // o alerta no invólucro: no próprio <a>, o papel "alert" apagava o de link e o leitor de tela não
        // dizia que dá para ligar
        <div key={a.texto} role="alert" className="rise">
          <a href={`tel:${a.ligar}`} className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold tabular-nums text-on-accent">{a.rotulo ?? a.ligar}</span>
            <span className="text-sm leading-snug">{a.texto} <span className="font-semibold underline">Toque para ligar.</span></span>
          </a>
        </div>
      ))}
      {perguntas.map((p, i) => {
        const nome = `detalhes.${p.id}`;
        const erro = erros[nome];
        return p.tipo === 'opcao' ? (
          <fieldset key={p.id} className="rise" style={{ animationDelay: `${i * 50}ms` }} aria-describedby={erro ? `${nome}-erro` : undefined}>
            <legend className="text-sm font-medium">{p.rotulo} <span className="font-normal text-ink-muted">(opcional)</span></legend>
            {p.ajuda && <p className="mt-1 text-xs text-ink-muted">{p.ajuda}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {p.opcoes!.map((o) => (
                <label key={o} className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-ink-muted transition-[background-color,color,border-color,transform] duration-200 active:scale-95 has-[:checked]:border-(--area) has-[:checked]:bg-(--area) has-[:checked]:font-semibold has-[:checked]:text-on-vivid has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--area)">
                  <input
                    type="radio"
                    name={nome}
                    value={o}
                    checked={respostas[p.id] === o}
                    onChange={() => aoMudar(p.id, o)}
                    onClick={() => respostas[p.id] === o && aoMudar(p.id, '')}
                    className="sr-only"
                  />
                  {o}
                </label>
              ))}
            </div>
            {erro && <p id={`${nome}-erro`} role="alert" className="mt-1.5 text-xs font-medium text-accent">{erro}</p>}
          </fieldset>
        ) : (
          <div key={p.id} className="rise" style={{ animationDelay: `${i * 50}ms` }}>
            <label htmlFor={nome} className="block text-sm font-medium">{p.rotulo} <span className="font-normal text-ink-muted">(opcional)</span></label>
            <input id={nome} name={nome} maxLength={80} value={respostas[p.id] ?? ''} onChange={(e) => aoMudar(p.id, e.target.value)} className="field" aria-invalid={erro ? true : undefined} aria-describedby={[p.ajuda && `${nome}-dica`, erro && `${nome}-erro`].filter(Boolean).join(' ') || undefined} />
            {p.ajuda && <p id={`${nome}-dica`} className="mt-1.5 text-xs text-ink-muted">{p.ajuda}</p>}
            {erro && <p id={`${nome}-erro`} role="alert" className="mt-1.5 text-xs font-medium text-accent">{erro}</p>}
          </div>
        );
      })}
    </div>
  );
}
