'use client';

import { useEffect } from 'react';

// Saída rápida: quem relata violência doméstica pode estar sendo vigiado de perto.
// Um toque, ou Esc duas vezes, troca a página por uma busca qualquer, e o replace
// tira esta página do "voltar". O que estava digitado no formulário se perde junto.
const NEUTRA = 'https://www.google.com/search?q=previs%C3%A3o+do+tempo+crato';
// Esvazia a tela antes de trocar de endereço: enquanto a busca carrega, quem olha
// por cima do ombro já não vê nada.
const sair = () => {
  document.title = 'Google';
  document.body.replaceChildren();
  window.location.replace(NEUTRA);
};

export default function SaidaRapida() {
  useEffect(() => {
    let ultimo = 0;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Esc que fecha uma janela (calendário, painel de dúvidas) não conta: senão fechar
      // e apertar de novo tirava a pessoa da página sem ela querer
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) { ultimo = 0; return; }
      if (e.timeStamp - ultimo < 700) sair();
      ultimo = e.timeStamp;
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  return (
    <button
      type="button"
      onClick={sair}
      title="Sai para uma página de busca. Atalho: Esc duas vezes."
      className="glass fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-accent/40 px-4 py-2.5 text-xs font-semibold text-ink shadow-[0_8px_30px_rgba(0,0,0,.45)] transition-colors hover:bg-accent hover:text-night print:hidden md:bottom-6 md:right-6"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />
      </svg>
      Sair rápido
      <span className="sr-only">: troca esta página por uma busca. Atalho: Esc duas vezes.</span>
    </button>
  );
}
