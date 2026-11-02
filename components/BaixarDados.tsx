'use client';

import { useState } from 'react';
import { baixar, paraCsv } from '@/lib/exportar';

// O último ano inteiro do Crato, direto da mesma API pública do mapa.
const hoje = () => new Date().toLocaleDateString('sv-SE');
const haUmAno = () => { const d = new Date(); d.setDate(d.getDate() - 365); return d.toLocaleDateString('sv-SE'); };

export default function BaixarDados() {
  const [estado, setEstado] = useState<'' | 'baixando' | 'erro'>('');
  async function pegar() {
    setEstado('baixando');
    try {
      const r = await fetch(`/api/reports?${new URLSearchParams({ from: haUmAno(), to: hoje(), area: 'todas' })}`);
      if (!r.ok) throw new Error(String(r.status));
      const fc = await r.json();
      baixar(`alerta-cariri_crato_365-dias_${hoje()}.csv`, paraCsv(fc.features), 'text/csv;charset=utf-8');
      setEstado('');
    } catch {
      setEstado('erro');
    }
  }
  return (
    <div>
      <button type="button" disabled={estado === 'baixando'} onClick={pegar} className="btn-primary text-xs">
        Contagens dos últimos 365 dias · CSV
      </button>
      <p role="status" className="mt-2 text-xs">
        {estado === 'baixando' ? 'Preparando o arquivo…' : estado === 'erro' ? 'Não deu para baixar agora. Tente de novo em instantes.' : ''}
      </p>
    </div>
  );
}
