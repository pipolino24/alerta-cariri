'use client';

import { useMemo, useState } from 'react';
import { TIPOS_UNIDADE, UNIDADES, buscaUnidade, unidadePorId } from '@/lib/unidades-saude';

// Qual posto, hospital ou centro? A lista é a da Prefeitura (mais os hospitais do CNES).
// Unidade com local conferido dispensa o CEP e o mapa: o ponto é o próprio prédio.
export default function UnidadeSaude({ valor, aoEscolher, erro }: { valor: string; aoEscolher: (id: string) => void; erro?: string }) {
  const [busca, setBusca] = useState('');
  const escolhida = valor ? unidadePorId(valor) : undefined;
  const grupos = useMemo(() => {
    const lista = UNIDADES.filter(buscaUnidade(busca));
    return Object.keys(TIPOS_UNIDADE).map((t) => [t, lista.filter((u) => u.tipo === t)] as const).filter(([, us]) => us.length);
  }, [busca]);

  if (escolhida) {
    return (
      <div className="rise flex items-start gap-3 rounded-2xl border border-(--area)/40 bg-(--area)/[0.07] p-4">
        <span aria-hidden="true" className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-(--area)/20 text-(--area-tinta)">
          <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{escolhida.nome}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {escolhida.bairro} · {escolhida.ponto ? 'o ponto no mapa é o da unidade' : 'se puder, marque o local no mapa abaixo'}
          </p>
        </div>
        <button type="button" onClick={() => aoEscolher('')} className="shrink-0 text-xs font-semibold text-amber underline underline-offset-4">Trocar</button>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor="busca-unidade" className="block text-sm font-medium">Qual unidade de saúde?</label>
      <input
        id="busca-unidade"
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Nome do posto ou bairro: Vila Alta, Seminário…"
        autoComplete="off"
        className="field"
        aria-describedby={erro ? 'unidade-erro' : undefined}
        aria-invalid={erro ? true : undefined}
      />
      <p role="status" className="sr-only">{busca.trim() ? `${grupos.reduce((n, [, us]) => n + us.length, 0)} unidades encontradas` : ''}</p>
      <div className="mt-2 max-h-72 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-white/[0.02] p-1.5" role="group" aria-label="Unidades de saúde">
        {grupos.length === 0 && <p className="px-3 py-4 text-sm text-ink-muted">Nenhuma unidade com esse nome. Se não estiver na lista, informe o CEP abaixo.</p>}
        {grupos.map(([t, us]) => (
          <div key={t}>
            <p className="px-3 pb-1 pt-3 text-xs font-semibold text-ink-muted">{TIPOS_UNIDADE[t]}</p>
            {us.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => aoEscolher(u.id)}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
              >
                <span className="min-w-0">
                  <span className="block text-sm leading-snug">{u.nome}</span>
                  <span className="block text-xs text-ink-muted">{u.bairro}</span>
                </span>
                {u.esfera === 'estadual' && <span className="shrink-0 rounded-full bg-white/8 px-2 py-0.5 text-[0.625rem] text-ink-muted">Estado</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      {erro && <p id="unidade-erro" role="alert" className="mt-1.5 text-xs font-medium text-accent">{erro}</p>}
    </div>
  );
}
