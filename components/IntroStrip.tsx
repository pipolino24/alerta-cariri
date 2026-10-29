'use client';

import { useSyncExternalStore } from 'react';
import { CITY } from '@/lib/cities';

// Faixa de contexto na primeira visita; some ao clicar em "Entendi" (lembrado neste navegador).
const KEY = 'ac_intro_v1';
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const read = () => { try { return !localStorage.getItem(KEY); } catch { return true; } };
const dismiss = () => { try { localStorage.setItem(KEY, '1'); } catch {} listeners.forEach((l) => l()); };

export default function IntroStrip() {
  const show = useSyncExternalStore(subscribe, read, () => false);
  if (!show) return null;
  return (
    <div className="rise flex items-center gap-3 border-b border-white/5 bg-surface px-5 py-2.5 text-xs text-ink-muted">
      <span className="radar-dot size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
      <p className="min-w-0 leading-relaxed">
        <span className="font-semibold text-ink">Relatos da comunidade do {CITY.label}</span>, revisados antes de publicar. Não são boletins de
        ocorrência; em emergência ligue <span className="font-semibold text-ink">190</span>.
      </p>
      <button type="button" onClick={dismiss} className="ml-auto shrink-0 rounded-full bg-white/8 px-3 py-1.5 font-semibold text-ink transition-colors hover:bg-white/14">
        Entendi
      </button>
    </div>
  );
}
