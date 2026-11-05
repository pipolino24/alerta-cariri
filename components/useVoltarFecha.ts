'use client';

import { useEffect, useRef } from 'react';

// No celular, o voltar fecha o que está aberto por cima, em vez de sair da página: abrir empurra um passo, e fechar pelo X desfaz esse passo.
// depois: roda já no passo de baixo, quando ele volta a ser o atual.
// Devolve o que chamar num link que leva a outra página: um history.back() correria com a navegação. Com <Link replace>, a página nova toma o lugar do passo, e o voltar dela não para aqui duas vezes.
export function useVoltarFecha(aberto: boolean, fechar: () => void, depois?: () => void) {
  const cb = useRef({ fechar, depois });
  useEffect(() => { cb.current = { fechar, depois }; });
  const saindo = useRef(false);
  useEffect(() => {
    if (!aberto) return;
    saindo.current = false;
    let pelaVolta = false;
    history.pushState(history.state, '');
    const voltou = () => { pelaVolta = true; cb.current.fechar(); cb.current.depois?.(); };
    addEventListener('popstate', voltou);
    return () => {
      removeEventListener('popstate', voltou);
      if (pelaVolta || saindo.current) return;
      if (cb.current.depois) addEventListener('popstate', () => cb.current.depois?.(), { once: true });
      history.back();
    };
  }, [aberto]);
  return () => { saindo.current = true; };
}
