'use client';

import { Fragment, useLayoutEffect, useState } from 'react';

// Com cacheComponents, o Next esconde a página ao navegar em vez de desmontá-la, e o
// que estava digitado volta inteiro quando alguém abre a página de novo (até no
// "voltar"). Num relato de violência doméstica, num celular dividido, isso entrega
// tudo. Este invólucro joga fora o que está dentro assim que a página é escondida:
// a limpeza do useLayoutEffect roda na hora de esconder, e a chave nova remonta do zero.
export default function Esquecer({ children }: { children: React.ReactNode }) {
  const [vez, setVez] = useState(0);
  useLayoutEffect(() => () => setVez((v) => v + 1), []);
  return <Fragment key={vez}>{children}</Fragment>;
}
