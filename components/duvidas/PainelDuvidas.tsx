'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useVoltarFecha } from '../useVoltarFecha';
import Link from 'next/link';
import { PRINCIPAIS, TODAS, buscar } from '@/lib/duvidas';
import Busca from './Busca';
import Pergunta from './Pergunta';

// Ponto que pulsa no "?" até a pessoa abrir as dúvidas uma vez. Sem armazenamento
// (aba anônima), não insiste.
const VISTO = 'ac-duvidas-visto';
const jaAbriu = () => { try { return localStorage.getItem(VISTO) === '1'; } catch { return true; } };
const ouvir = (avisar: () => void) => { window.addEventListener('ac:duvidas-visto', avisar); return () => window.removeEventListener('ac:duvidas-visto', avisar); };
const marcarAberto = () => {
  try { localStorage.setItem(VISTO, '1'); } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event('ac:duvidas-visto'));
};

// Abre o painel numa pergunta, de qualquer lugar do site: abrirDuvida('o-que-acontece').
export const abrirDuvida = (id?: string) => window.dispatchEvent(new CustomEvent('ac:duvida', { detail: id }));

// Botão "?" do cabeçalho + painel lateral (de baixo, no celular) com busca e as
// perguntas mais comuns. Responde sem tirar a pessoa da página em que está.
export default function PainelDuvidas() {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState('');
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const gatilho = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const busca = useRef<HTMLInputElement>(null);
  const visto = useSyncExternalStore(ouvir, jaAbriu, () => true);

  const fechar = useCallback(() => {
    setAberto(false);
    gatilho.current?.focus();
  }, []);
  const saindo = useVoltarFecha(aberto, fechar);
  const irEmbora = () => { saindo(); setAberto(false); };

  useEffect(() => {
    const abrir = (e: Event) => {
      const id = (e as CustomEvent<string | undefined>).detail;
      setTermo('');
      setAbertas(id ? new Set([id]) : new Set());
      setAberto(true);
      marcarAberto();
    };
    window.addEventListener('ac:duvida', abrir);
    return () => window.removeEventListener('ac:duvida', abrir);
  }, []);

  // Foco entra na busca, Esc fecha, Tab circula dentro do painel.
  useEffect(() => {
    if (!aberto) return;
    const t = setTimeout(() => busca.current?.focus({ preventScroll: true }), 60);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fechar();
      if (e.key !== 'Tab' || !painel.current) return;
      const f = [...painel.current.querySelectorAll<HTMLElement>('a, button, input')].filter((x) => !x.closest('[inert]'));
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', tecla);
    return () => { clearTimeout(t); document.removeEventListener('keydown', tecla); };
  }, [aberto, fechar]);

  const alternar = (id: string) => setAbertas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const achadas = termo.trim() ? buscar(termo) : null;
  // pergunta aberta de fora (pelo evento) que não está entre as principais vem primeiro
  const iniciais = [...new Set([...[...abertas].filter((id) => !PRINCIPAIS.includes(id)), ...PRINCIPAIS])]
    .map((id) => TODAS.find((d) => d.id === id))
    .filter((d): d is (typeof TODAS)[number] => !!d);
  const lista = achadas ?? iniciais;

  return (
    <>
      <button
        ref={gatilho}
        type="button"
        onClick={() => abrirDuvida()}
        aria-haspopup="dialog"
        data-tour="duvidas"
        aria-label="Dúvidas: como funciona"
        className="relative flex h-10 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink-muted transition-colors hover:bg-white/8 hover:text-ink"
      >
        <span className="relative">
          {!visto && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex"><span className="size-2 rounded-full bg-accent ring-2 ring-night" /></span>}
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" /><path d="M12 17h.01" />
          </svg>
        </span>
        Dúvidas
      </button>

      {/* portal: o cabeçalho tem backdrop-filter, que vira o "fixed" relativo a ele e
          prendia o painel na altura do cabeçalho */}
      {aberto && createPortal(
        <div className="fixed inset-0 z-[70] print:hidden">
          <button type="button" aria-label="Fechar dúvidas" onClick={fechar} className="fundo-painel absolute inset-0 bg-night/70 backdrop-blur-sm" />
          <div
            ref={painel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="painel-duvidas-titulo"
            className="painel-lateral absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl border border-white/10 bg-surface shadow-[0_-20px_60px_-20px_rgba(0,0,0,.8)] sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[440px] sm:rounded-none sm:rounded-l-3xl"
          >
            <div className="flex items-center justify-between gap-4 px-6 pb-4 pt-5">
              <div>
                <p className="eyebrow">Central de dúvidas</p>
                <h2 id="painel-duvidas-titulo" className="mt-1 text-xl font-bold tracking-[-0.02em]">Como funciona?</h2>
              </div>
              <button type="button" onClick={fechar} aria-label="Fechar" className="grid size-10 place-items-center rounded-full bg-white/7 text-ink-muted transition-colors hover:bg-white/12 hover:text-ink">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <div className="px-6">
              <Busca ref={busca} valor={termo} mudar={setTermo} />
            </div>
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">
              <p className="text-xs font-medium text-ink-muted first-letter:uppercase" aria-live="polite">
                {achadas ? (achadas.length ? `${achadas.length} resposta${achadas.length === 1 ? '' : 's'}` : 'nada encontrado') : 'mais perguntadas'}
              </p>
              <div className="mt-1">
                {lista.map((d, i) => (
                  <div key={d.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                    <Pergunta d={d} aberta={abertas.has(d.id) || (achadas?.length === 1)} alternar={() => alternar(d.id)} aoNavegar={irEmbora} />
                  </div>
                ))}
              </div>
              {achadas && !achadas.length && (
                <p className="mt-3 text-sm text-ink-muted">Tente outras palavras, como &quot;falso&quot;, &quot;anônimo&quot; ou &quot;boletim&quot;.</p>
              )}
            </div>
            {/* à direita sobra lugar para o "Sair rápido", que fica por cima do painel */}
            <div className="flex flex-wrap items-center gap-2 border-t border-white/[.07] py-4 pl-6 pr-6 [body:has(.saida-rapida)_&]:pr-40">
              <Link href="/duvidas" onClick={irEmbora} className="btn-primary !px-4 !py-2.5 text-xs">Todas as dúvidas</Link>
              <Link href="/ajuda" onClick={irEmbora} className="btn-secondary !px-4 !py-2.5 text-xs">Rede de apoio</Link>
              <a href="tel:190" className="ml-auto text-xs text-ink-muted hover:text-ink">Emergência <strong className="text-ink">190</strong></a>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
