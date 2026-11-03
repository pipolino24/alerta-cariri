'use client';

import { useEffect, useState } from 'react';
import { AREA_IDS } from '@/lib/areas';
import { LinhaPadrao, padroesDaArea, REGRAS, type PadraoDescrito } from '../servicos/Padroes';
import { deFeatures, hojeIso } from '../servicos/useRelatos';

// Visão geral do painel: o que se repete em todas as áreas, do mais frequente para o menos.
// É o que vale levar a cada órgão ("às segundas, em 6 das últimas 8").
export default function PainelPadroes() {
  const [lista, setLista] = useState<PadraoDescrito[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const de = new Date(Date.parse(hojeIso()) - 60 * 86400_000).toISOString().slice(0, 10);
    fetch(`/api/reports?${new URLSearchParams({ area: 'todas', from: de, to: hojeIso() })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((fc) => {
        const rs = deFeatures(fc);
        setLista(AREA_IDS.filter((a) => REGRAS[a]).flatMap((a) => padroesDaArea(a, rs.filter((r) => r.area === a)))
          .sort((a, b) => b.vezes / b.de - a.vezes / a.de || b.ultimo.localeCompare(a.ultimo)).slice(0, 12));
      })
      .catch((e: Error) => { if (e.name !== 'AbortError') setLista([]); });
    return () => ctrl.abort();
  }, []);
  return (
    <div className="card p-6">
      <h3 className="text-sm font-semibold">O que se repete <span className="text-ink-muted">· serviços públicos, 60 dias</span></h3>
      <p className="mt-1 text-xs text-ink-muted">Mesmo problema, mesmo lugar, mesmo horário ou dia da semana, em pelo menos 3 dias diferentes.</p>
      {lista === null ? <div className="shimmer mt-4 h-24 rounded-xl" /> : lista.length ? (
        <ul className="mt-2 divide-y divide-white/8">{lista.map((p) => <LinhaPadrao key={`${p.area}${p.tipo}${p.chave}${p.quando}${p.frase}`} p={p} mostrarArea />)}</ul>
      ) : <p className="mt-4 text-sm text-ink-muted">Nenhum padrão por enquanto.</p>}
    </div>
  );
}
