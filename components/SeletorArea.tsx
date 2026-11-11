'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AREAS, AREA_IDS, areaDaRota, rotaDaArea } from '@/lib/areas';
import IconeArea from './IconeArea';
import { useVoltarFecha } from './useVoltarFecha';

// grade 2×2 cheia, no mesmo desenho dos pictogramas das áreas
const GRADE = 'M4 4h7v7H4Zm9 0h7v7h-7ZM4 13h7v7H4Zm9 0h7v7h-7Z';

// Ao lado do logo: em que área do Alerta Cariri a pessoa está, e as outras. Cada área
// é uma página própria (segurança é a inicial). Abre um painel com todas de uma vez,
// cada uma na cor que tem no site.
export default function SeletorArea() {
  return <SeletorBase path={usePathname()} />;
}

export function SeletorBase({ path }: { path: string }) {
  const atual = areaDaRota(path);
  const info = atual ? AREAS[atual] : null;
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const saindo = useVoltarFecha(aberto, () => setAberto(false));

  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); botao.current?.focus(); } };
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fora);
    caixa.current?.querySelector<HTMLElement>('[aria-current="page"], a')?.focus();
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fora); };
  }, [aberto]);

  return (
    <div ref={caixa} className="relative estreito:order-last estreito:mt-1 estreito:w-full">
      <button
        ref={botao}
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-controls={aberto ? 'painel-areas' : undefined}
        style={{ '--cor': info?.cor ?? '#E4AF61' } as React.CSSProperties}
        className="seletor-area group flex h-9 items-center gap-2 rounded-full border border-white/10 pl-3 pr-2.5 text-xs font-semibold transition-colors hover:border-white/20 estreito:h-10 estreito:w-full estreito:text-sm"
      >
        {atual ? <IconeArea area={atual} className="size-4 text-(--cor-tinta)" /> : (
          <svg viewBox="0 0 24 24" className="size-4 text-amber" fill="currentColor" aria-hidden="true"><path d={GRADE} /></svg>
        )}
        <span>{info?.curto ?? 'Áreas'}</span>
        {/* o nome sozinho não diz que dá para trocar: quem chega pela primeira vez lê o que o botão faz */}
        <span className="sr-only font-medium text-ink-muted estreito:not-sr-only estreito:ml-auto estreito:text-xs xl:not-sr-only">{info ? 'Trocar de área' : 'Escolher'}</span>
        <svg viewBox="0 0 24 24" className={`size-3.5 text-ink-muted transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>

      {aberto && (
        <nav
          id="painel-areas"
          aria-label="Áreas do Alerta Cariri"
          className="painel-areas fixed inset-x-3 top-[4.25rem] max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-3xl estreito:absolute estreito:inset-x-0 estreito:top-[calc(100%+8px)] estreito:max-h-[calc(100dvh-7.5rem)] border border-white/10 bg-surface/95 p-3 shadow-[0_30px_80px_-24px_rgba(0,0,0,.85)] backdrop-blur-xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-[calc(100%+12px)] sm:w-[640px] sm:p-4"
        >
          <p className="px-2 pb-3 pt-1 text-sm font-semibold">O que você quer acompanhar no Crato?</p>
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {AREA_IDS.map((a) => {
              const x = AREAS[a];
              const aqui = a === atual;
              return (
                <li key={a}>
                  <Link
                    replace
                    href={rotaDaArea(a)}
                    onClick={() => { if (!aqui) saindo(); setAberto(false); }}
                    aria-current={aqui ? 'page' : undefined}
                    style={{ '--cor': x.cor } as React.CSSProperties}
                    className={`item-area flex h-full items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-white/6 ${aqui ? 'bg-white/8' : ''}`}
                  >
                    <IconeArea area={a} className="mt-0.5 size-5 shrink-0 text-(--cor-tinta)" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-tight">{x.curto}</span>
                      <span className={`mt-0.5 line-clamp-2 text-xs leading-snug ${aqui ? 'text-ink' : 'text-ink-muted'}`}>{x.frase}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
