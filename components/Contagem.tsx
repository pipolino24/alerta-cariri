'use client';

import { useEffect, useRef, useState } from 'react';

// Número que sobe até o valor novo (desligado quando a pessoa prefere menos movimento).
// Fica num componente próprio: o estado de cada quadro re-renderiza só o número,
// e não o Explorer inteiro (listas, selects e gráficos) durante a animação.
// "de" faz a primeira exibição contar a partir dele (ex.: 0 no painel).
export default function Contagem({ valor, ms = 700, de }: { valor: number; ms?: number; de?: number }) {
  return <>{useCountUp(valor, ms, de)}</>;
}
function useCountUp(target: number, ms: number, de = target) {
  const [value, setValue] = useState(de);
  const prev = useRef(de);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = reduce || from === target ? 1 : Math.min(1, Math.max(0, (t - t0) / ms));
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}
