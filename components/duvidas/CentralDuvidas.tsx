'use client';

import { useEffect, useState } from 'react';
import { GRUPOS, buscar } from '@/lib/duvidas';
import Busca from './Busca';
import Pergunta from './Pergunta';

// Página /duvidas: busca no topo, perguntas por assunto embaixo. Um link com
// #id (de outra página ou do painel rápido) abre e mostra aquela pergunta.
export default function CentralDuvidas() {
  const [termo, setTermo] = useState('');
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const alternar = (id: string) => setAbertas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  useEffect(() => {
    const abrirDoEndereco = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id || !GRUPOS.some((g) => g.itens.some((d) => d.id === id))) return;
      setAbertas((s) => new Set(s).add(id));
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    };
    abrirDoEndereco();
    window.addEventListener('hashchange', abrirDoEndereco);
    return () => window.removeEventListener('hashchange', abrirDoEndereco);
  }, []);

  const achadas = termo.trim() ? buscar(termo) : null;

  return (
    <div className="mt-10">
      <Busca valor={termo} mudar={setTermo} className="mx-auto max-w-xl" />
      {achadas ? (
        <div className="mx-auto mt-8 max-w-3xl" aria-live="polite">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-muted">
            {achadas.length ? `${achadas.length} resposta${achadas.length === 1 ? '' : 's'}` : 'nada encontrado'}
          </p>
          {achadas.length ? (
            <div className="mt-2">
              {achadas.map((d, i) => (
                <div key={d.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                  <Pergunta d={d} aberta={abertas.has(d.id) || achadas.length === 1} alternar={() => alternar(d.id)} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink-muted">
              Tente outras palavras, como &quot;falso&quot;, &quot;anônimo&quot; ou &quot;boletim&quot;. Se for urgente, ligue 190.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-14 space-y-12">
          {GRUPOS.map((g, gi) => (
            <section key={g.id} aria-labelledby={`grupo-${g.id}`} className="reveal grid gap-4 md:grid-cols-[240px_1fr] md:gap-10">
              <h2 id={`grupo-${g.id}`} className="flex items-baseline gap-3 text-lg font-semibold tracking-[-0.01em] md:sticky md:top-32 md:self-start">
                <span className="font-mono text-[11px] text-amber tabular-nums">{String(gi + 1).padStart(2, '0')}</span>
                {g.titulo}
              </h2>
              <div className="border-t border-white/[.07]">
                {g.itens.map((d) => <Pergunta key={d.id} idAncora={d.id} d={d} aberta={abertas.has(d.id)} alternar={() => alternar(d.id)} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
