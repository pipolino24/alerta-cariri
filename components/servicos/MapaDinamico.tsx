'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import CarregandoMapa from '../CarregandoMapa';
import type { Foco } from './MapaServico';
import type { Relato } from './useRelatos';

// O MapLibre só existe no navegador.
const MapaDinamico = dynamic(() => import('./MapaServico'), {
  ssr: false,
  loading: () => <div className="relative h-[60dvh] min-h-[380px] overflow-hidden rounded-3xl"><CarregandoMapa /></div>,
});
export default MapaDinamico;

// Toque num relato da lista: o mapa voa até ele e abre a ficha.
export function useVer(idMapa = 'mapa-area') {
  const [foco, setFoco] = useState<Foco | null>(null);
  const ver = (r: Relato) => {
    setFoco((f) => ({ id: r.id, vez: (f?.vez ?? 0) + 1 }));
    document.getElementById(idMapa)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return [foco, ver] as const;
}
