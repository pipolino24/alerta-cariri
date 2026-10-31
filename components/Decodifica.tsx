'use client';

import { useEffect, useState } from 'react';

const SINAIS = 'ABCDEF0123456789#/<>';

// Texto que "decodifica": cada caractere gira por símbolos aleatórios e trava no lugar,
// da esquerda para a direita.
export default function Decodifica({ texto, className = '', ms = 700 }: { texto: string; className?: string; ms?: number }) {
  const [mostra, setMostra] = useState(texto);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const t0 = performance.now();
    const passo = (t: number) => {
      const p = Math.max(0, Math.min(1, (t - t0) / ms));
      const fixos = Math.floor(p * texto.length);
      setMostra(
        texto
          .split('')
          .map((c, i) => (i < fixos || c === '-' || c === ' ' ? c : SINAIS[Math.floor(Math.random() * SINAIS.length)]))
          .join(''),
      );
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [texto, ms]);
  return (
    <span className={className}>
      {/* leitor de tela lê o texto final; os símbolos girando ficam só para os olhos.
          select-none: copiar com clique triplo trazia o protocolo duas vezes */}
      <span className="sr-only select-none">{texto}</span>
      <span aria-hidden="true">{mostra}</span>
    </span>
  );
}
