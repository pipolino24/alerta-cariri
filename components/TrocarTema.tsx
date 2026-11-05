'use client';

import { useEffect, useRef } from 'react';
import { useTema, type Tema } from './useTema';
import { CHAVE_TEMA } from '@/lib/tema';


// Sol e lua no mesmo desenho dos outros ícones: forma cheia, sem traço fino.
const SOL = 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm-.9-5.5h1.8v3h-1.8zm0 18h1.8v3h-1.8zM1.5 11.1h3v1.8h-3zm18 0h3v1.8h-3zM4.2 5.5l1.3-1.3 2.1 2.1-1.3 1.3zm12.2 12.2 1.3-1.3 2.1 2.1-1.3 1.3zM4.2 18.5l2.1-2.1 1.3 1.3-2.1 2.1zM16.4 6.3l2.1-2.1 1.3 1.3-2.1 2.1z';
const LUA = 'M20.5 14.6A8.8 8.8 0 0 1 9.4 3.5 9 9 0 1 0 20.5 14.6Z';

export default function TrocarTema({ className = '', comNome = false, naLinha = false }: { className?: string; comNome?: boolean; naLinha?: boolean }) {
  const tema = useTema();
  const botao = useRef<HTMLButtonElement>(null);
  // a barra do navegador segue o tema escolhido: com o aparelho no escuro e o site no claro, ficava preta em cima da página clara
  useEffect(() => {
    for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = tema === 'light' ? '#F4F2ED' : '#0B0E12';
  }, [tema]);
  // a outra aba aberta acompanha: o cookie só vale para ela ao recarregar
  useEffect(() => {
    const canal = new BroadcastChannel(CHAVE_TEMA);
    canal.onmessage = (e) => { document.documentElement.dataset.theme = e.data; };
    return () => canal.close();
  }, []);

  function trocar() {
    const prox: Tema = tema === 'light' ? 'dark' : 'light';
    // um ano; o servidor lê para já mandar a página no tema escolhido
    document.cookie = `${CHAVE_TEMA}=${prox}; Path=/; Max-Age=31536000; SameSite=Lax`;
    const canal = new BroadcastChannel(CHAVE_TEMA);
    canal.postMessage(prox);
    canal.close();
    const html = document.documentElement;
    const aplicar = () => { html.dataset.theme = prox; };
    const doc = document as Document & { startViewTransition?: (f: () => void) => { ready: Promise<void>; finished: Promise<void> } };
    if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return aplicar();
    // o tema novo se abre num círculo que nasce no botão
    const r = botao.current!.getBoundingClientRect();
    html.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
    html.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
    html.classList.add('trocando-tema');
    const t = doc.startViewTransition(aplicar);
    // sem condição de animar (aba em segundo plano, outra transição no meio), o navegador pula a
    // animação e rejeita `ready`; o tema muda do mesmo jeito, então o erro não precisa vazar
    t.ready.catch(() => {});
    t.finished.finally(() => html.classList.remove('trocando-tema'));
  }

  const claro = tema === 'light';
  return (
    <button
      ref={botao}
      type="button"
      onClick={trocar}
      aria-label={claro ? 'Usar tema escuro' : 'Usar tema claro'}
      title={claro ? 'Tema escuro' : 'Tema claro'}
      className={naLinha
        ? `flex w-full flex-row-reverse items-center justify-between rounded-xl px-4 py-3 text-sm font-medium text-ink-muted transition-colors hover:bg-white/8 ${className}`
        : `flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink-muted transition-colors hover:bg-white/8 hover:text-ink ${className}`}
    >
      <svg viewBox="0 0 24 24" className="tema-icone size-[18px]" fill="currentColor" aria-hidden="true" key={tema}>
        <path d={claro ? LUA : SOL} />
      </svg>
      {/* de 1024 a 1179 px, com os links ao lado, o nome quebrava em duas linhas e empurrava "Como funciona" */}
      {(comNome || naLinha) && <span className={naLinha ? '' : 'whitespace-nowrap max-sm:hidden lg:max-[1179px]:hidden'}>{claro ? 'Tema escuro' : 'Tema claro'}</span>}
    </button>
  );
}
