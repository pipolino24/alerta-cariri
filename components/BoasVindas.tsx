'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CITY } from '@/lib/cities';
import { comecarTour } from './TourMapa';

const CHAVE = 'ac-boas-vindas-v2'; // v2: apresenta as áreas de serviço público

// Quem abre o site pela primeira vez cai direto num mapa cheio de pontos, sem
// saber o que é aquilo. Esta apresentação explica em três telas curtas, em
// linguagem de quem nunca usou um site assim: o que é, o que não é, como usar.
const PASSOS = [
  {
    titulo: 'Um mapa feito por quem mora aqui.',
    texto: (
      <>
        Cada ponto é o relato de um morador do {CITY.label}: um crime que aconteceu, ou um serviço público que falhou,
        como a água que faltou ou o posto sem médico. Assim dá para ver o que acontece, inclusive o que nunca chegou à
        polícia nem ao órgão responsável.
      </>
    ),
    icone: (
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path pathLength="1" d="M12 22s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12Z" /><circle pathLength="1" cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
  {
    titulo: 'Não é a polícia.',
    texto: (
      <>
        O relato aqui é público e ninguém confere se é verdade. Ele <strong>não substitui o boletim de ocorrência</strong>.
        Em emergência, ligue <strong>190</strong>. Para registrar oficialmente, procure a Polícia Civil.
      </>
    ),
    icone: (
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path pathLength="1" d="M12 3 4 6v6c0 5 3.5 8.6 8 9 4.5-.4 8-4 8-9V6l-8-3Z" /><path pathLength="1" d="M12 8v5" /><path d="M12 16h.01" />
      </svg>
    ),
  },
  {
    titulo: 'Como usar.',
    texto: (
      <>
        Arraste e aproxime o mapa para ver a sua região. Toque num ponto para ler o relato. No botão com o nome da área, no topo, você
        troca de área: <strong>segurança, água, saúde, ruas</strong> e outras. Em <strong>Filtros</strong> você escolhe
        o período e o tipo. Aconteceu algo? Toque em <strong>Relatar</strong>: leva dois minutos e
        não precisa de conta. Ninguém é identificado e o ponto no mapa é sempre aproximado.
      </>
    ),
    icone: (
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle pathLength="1" cx="12" cy="12" r="9" /><path pathLength="1" d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
      </svg>
    ),
  },
];

// O armazenamento do navegador pode não existir (aba anônima, bloqueio): nunca quebra a página.
const jaViu = () => {
  try {
    return localStorage.getItem(CHAVE) === '1';
  } catch {
    return true; // sem como lembrar, melhor não insistir a cada visita
  }
};
const marcarVisto = () => {
  try {
    localStorage.setItem(CHAVE, '1');
  } catch {
    /* sem armazenamento: só não lembra */
  }
};

export default function BoasVindas() {
  const [aberto, setAberto] = useState(false);
  const [passo, setPasso] = useState(0);
  const [dir, setDir] = useState<'entra-dir' | 'entra-esq'>('entra-dir');
  // troca de passo lembrando o sentido, para o conteúdo deslizar do lado certo
  const irPara = useCallback((n: number) => {
    setPasso((p) => {
      const alvo = Math.max(0, Math.min(PASSOS.length - 1, n === -1 ? p - 1 : n === -2 ? p + 1 : n));
      setDir(alvo >= p ? 'entra-dir' : 'entra-esq');
      return alvo;
    });
  }, []);
  const caixa = useRef<HTMLDivElement>(null);
  const anterior = useRef<HTMLElement | null>(null);

  // Abre sozinho só na primeira visita e termina oferecendo o tour; o "?" do mapa leva ao tour.
  useEffect(() => {
    const t = setTimeout(() => {
      // chegou por /#tour: o tour já explica tudo, a apresentação não abre por cima
      if (location.hash === '#tour') return marcarVisto();
      // chegou por um link com filtro: veio ver aquilo. A apresentação fica para a próxima visita
      if (location.search) return;
      if (!jaViu()) {
        anterior.current = document.activeElement as HTMLElement | null;
        setAberto(true);
      }
    }, 600);
    return () => clearTimeout(t);
  }, []);

  const fechar = useCallback(() => {
    marcarVisto();
    setAberto(false);
    anterior.current?.focus?.();
  }, []);

  // Teclado: Esc fecha, setas trocam de passo, Tab fica dentro da janela.
  useEffect(() => {
    if (!aberto) return;
    // sem rolar: com o celular deitado, o foco no botão do fim escondia o começo do texto
    caixa.current?.querySelector<HTMLElement>('[data-foco]')?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fechar();
      if (e.key === 'ArrowRight') irPara(-2);
      if (e.key === 'ArrowLeft') irPara(-1);
      if (e.key === 'Tab' && caixa.current) {
        const focaveis = [...caixa.current.querySelectorAll<HTMLElement>('a, button')];
        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [aberto, passo, fechar, irPara]);

  if (!aberto) return null;
  const p = PASSOS[passo];
  const ultimo = passo === PASSOS.length - 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6 print:hidden">
      <button type="button" aria-label="Fechar apresentação" onClick={fechar} className="absolute inset-0 bg-night/75 backdrop-blur-sm" />
      <div
        ref={caixa}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bv-titulo"
        aria-describedby="bv-texto"
        className="rise relative w-full max-w-md rounded-t-3xl border border-white/10 bg-surface px-6 pb-7 pt-6 shadow-[0_30px_80px_-20px_rgba(0,0,0,.8)] sm:rounded-3xl sm:px-8 sm:pb-8 sm:pt-8 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          {/* a apresentação abre na primeira visita, e essa pode ser a de quem está em perigo: o 190 não espera três telas */}
          <p className="text-sm font-semibold">Em perigo agora? <a href="tel:190" className="text-accent underline underline-offset-4">Ligue 190</a> · <Link href="/ajuda#roubado" onClick={fechar} className="whitespace-nowrap underline underline-offset-4">Fui roubado</Link></p>
          <button type="button" onClick={fechar} className="text-xs font-medium text-ink-muted transition-colors hover:text-ink">
            Pular
          </button>
        </div>

        <div key={passo} className={`${dir} mt-6`}>
          <span className="desenha-ja block size-14 text-accent">{p.icone}</span>
          <h2 id="bv-titulo" className="mt-5 text-2xl font-bold tracking-[-0.02em]">{p.titulo}</h2>
          <p id="bv-texto" className="mt-3 text-sm leading-relaxed text-ink-muted [&_strong]:font-semibold [&_strong]:text-ink">
            {p.texto}
          </p>
        </div>

        <div className="mt-7 flex items-center justify-between gap-4">
          <div className="flex gap-1.5" aria-label={`Passo ${passo + 1} de ${PASSOS.length}`} role="img">
            {PASSOS.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === passo ? 'w-6 bg-accent' : 'w-1.5 bg-white/20'}`} />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {passo > 0 && (
              <button type="button" onClick={() => irPara(-1)} className="btn-secondary !px-4 !py-2.5 text-xs">
                Voltar
              </button>
            )}
            {ultimo ? (
              <button type="button" data-foco onClick={() => { fechar(); comecarTour(); }} className="btn-primary !px-5 !py-2.5 text-xs">
                Fazer o tour
              </button>
            ) : (
              <button type="button" data-foco onClick={() => irPara(-2)} className="btn-primary !px-5 !py-2.5 text-xs">
                Continuar
              </button>
            )}
          </div>
        </div>

        {ultimo && (
          <p className="mt-5 text-center text-xs text-ink-muted">
            <button type="button" onClick={fechar} className="font-semibold text-ink hover:underline">Ir direto ao mapa</button> ·{' '}
            Prefere ler antes?{' '}
            <Link href="/regras" onClick={marcarVisto} className="text-amber underline underline-offset-4">Regras do relato</Link> ·{' '}
            <Link href="/duvidas" onClick={marcarVisto} className="text-amber underline underline-offset-4">Dúvidas</Link>
          </p>
        )}
      </div>
    </div>
  );
}

// Botão "?" do mapa: o tour guiado, a qualquer momento.
export function ReabrirBoasVindas() {
  return (
    <button
      type="button"
      onClick={comecarTour}
      aria-label="Como usar o mapa: tour guiado"
      title="Como usar o mapa"
      className="glass flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ink transition-colors hover:bg-white/10 pointer-coarse:h-10"
    >
      <span aria-hidden="true" className="text-sm font-bold">?</span>
      Como usar
    </button>
  );
}
