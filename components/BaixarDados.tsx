'use client';

import { useState } from 'react';
import { baixar, paraCsv } from '@/lib/exportar';
import { hojeNoCrato } from '@/lib/cities';

// Os últimos 12 meses do Crato, direto da mesma API pública do mapa. Começa no dia 1º: cortado no meio, o primeiro
// mês do CSV contava menos que o boletim do mesmo mês
const hoje = () => hojeNoCrato();
const haUmAno = () => { const [a, m] = hojeNoCrato().split('-').map(Number); return m === 12 ? `${a}-01-01` : `${a - 1}-${String(m + 1).padStart(2, '0')}-01`; };

export default function BaixarDados() {
  const [estado, setEstado] = useState<'' | 'baixando' | 'erro'>('');
  async function pegar() {
    setEstado('baixando');
    try {
      const r = await fetch(`/api/reports?${new URLSearchParams({ from: haUmAno(), to: hoje(), area: 'todas' })}`, { signal: AbortSignal.timeout?.(60_000) });
      if (!r.ok) throw new Error(String(r.status));
      const fc = await r.json();
      baixar(`alerta-cariri_crato_12-meses_${hoje()}.csv`, paraCsv(fc.features), 'text/csv;charset=utf-8');
      setEstado('');
    } catch {
      setEstado('erro');
    }
  }
  return (
    <div>
      <button type="button" disabled={estado === 'baixando'} onClick={pegar} className="btn-primary text-xs">
        Contagens dos últimos 12 meses · CSV
      </button>
      <p role="status" className="mt-2 text-xs">
        {estado === 'baixando' ? 'Preparando o arquivo…' : estado === 'erro' ? 'Não deu para baixar agora. Tente de novo em instantes.' : ''}
      </p>
    </div>
  );
}
