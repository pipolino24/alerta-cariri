'use client';

import { useEffect, useId, useRef, useState } from 'react';

// Seletor de data próprio (dd/mm/aaaa + calendário), no lugar do <input type="date"> nativo.
// Valor externo sempre em ISO (aaaa-mm-dd) ou ''. Sem dependências.
type Props = {
  id: string;
  name?: string;
  value: string; // ISO ou ''
  onChange: (iso: string) => void;
  min?: string; // ISO
  foraDoIntervalo?: string; // a mensagem da data recusada, quando a página sabe dizer o porquê
  max?: string; // ISO
  maxToday?: boolean;
  required?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
};

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const pad = (n: number) => String(n).padStart(2, '0');
// "hoje" no fuso do Crato, como o servidor confere: celular com relógio em outro fuso não escolhe amanhã
const localToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
const isoToText = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const mask = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');
function textToIso(t: string) {
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd)) return null;
  return `${yyyy}-${mm}-${dd}`;
}

export default function DatePicker({ id, name, value, onChange, min, max, maxToday, required, foraDoIntervalo, ...aria }: Props) {
  const [text, setText] = useState(isoToText(value));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<{ y: number; m: number } | null>(null);
  const [today, setToday] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const labelId = useId();

  // O onChange abaixo também avisa data inválida mandando ''. Sem esta marca, o efeito
  // tratava isso como "limparam o campo por fora" e APAGAVA o que a pessoa estava
  // digitando ao corrigir a data — ela via o texto sumir e recebia "Preencha este campo".
  const mudancaDaqui = useRef(false);

  // Mantém o texto em sincronia quando o valor muda por fora (ex.: limpar formulário).
  useEffect(() => {
    if (mudancaDaqui.current) {
      mudancaDaqui.current = false;
      return;
    }
    const t = isoToText(value);
    const el = input.current;
    if (el && el.value !== t && (value === '' || textToIso(el.value) !== value)) {
      el.setCustomValidity('');
      const timer = setTimeout(() => setText(t), 0);
      return () => clearTimeout(timer);
    }
  }, [value]);

  const limitMax = () => (maxToday ? localToday() : max);
  const within = (iso: string) => (!min || iso >= min) && (!limitMax() || iso <= limitMax()!);

  // só marca quando o valor muda de fato: sair do campo vazio não muda nada, o efeito não roda, e a marca presa
  // fazia o próximo "Hoje" ser tratado como mudança daqui. A data ficava vazia, com "Preencha este campo"
  const avisar = (iso: string) => { mudancaDaqui.current = iso !== value; onChange(iso); };

  function validate(t: string) {
    const el = input.current;
    if (!el) return;
    if (!t) { el.setCustomValidity(''); avisar(''); return; }
    const iso = textToIso(t);
    if (!iso) { el.setCustomValidity('Data inválida. Use dd/mm/aaaa.'); avisar(''); return; }
    if (!within(iso)) { el.setCustomValidity(iso > (limitMax() ?? '9999') ? 'A data não pode ser no futuro.' : foraDoIntervalo ?? 'Data fora do intervalo aceito.'); avisar(''); return; }
    el.setCustomValidity('');
    avisar(iso);
  }

  function openCalendar() {
    const base = value || localToday();
    setView({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
    setToday(localToday());
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); input.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  function pick(iso: string) {
    setText(isoToText(iso));
    input.current?.setCustomValidity('');
    onChange(iso);
    setOpen(false);
    input.current?.focus();
  }

  const days: (string | null)[] = [];
  if (view) {
    const first = new Date(view.y, view.m, 1).getDay();
    const count = new Date(view.y, view.m + 1, 0).getDate();
    for (let i = 0; i < first; i++) days.push(null);
    for (let d = 1; d <= count; d++) days.push(`${view.y}-${pad(view.m + 1)}-${pad(d)}`);
  }

  return (
    <div ref={box} className="relative">
      <div className="relative">
        <input
          ref={input}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          required={required}
          maxLength={10}
          value={text}
          onChange={(e) => { const t = mask(e.target.value); setText(t); if (t.length === 10 || t === '') validate(t); }}
          onBlur={(e) => validate(e.target.value)}
          className="field pr-12"
          {...aria}
        />
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openCalendar())}
          aria-label="Abrir calendário"
          aria-expanded={open}
          className="absolute right-2 top-1/2 mt-1 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink-muted transition-colors hover:bg-white/8 hover:text-ink"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
        </button>
      </div>

      {open && view && (
        <div role="dialog" aria-labelledby={labelId} className="rise absolute left-0 z-50 mt-2 w-72 rounded-2xl border border-white/10 bg-surface p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)]">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setView(view.m === 0 ? { y: view.y - 1, m: 11 } : { y: view.y, m: view.m - 1 })} aria-label="Mês anterior" className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-white/8 hover:text-ink">‹</button>
            <p id={labelId} className="text-sm font-semibold capitalize">{MONTHS[view.m]} {view.y}</p>
            <button type="button" onClick={() => setView(view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 })} aria-label="Próximo mês" className="grid size-8 place-items-center rounded-full text-ink-muted hover:bg-white/8 hover:text-ink">›</button>
          </div>
          <div className="mt-2 grid grid-cols-7 text-center text-[0.625rem] font-semibold uppercase tracking-wider text-ink-muted">
            {WEEK.map((w, i) => <span key={i} className="py-1">{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {days.map((iso, i) => iso ? (
              <button
                key={iso}
                type="button"
                onClick={() => pick(iso)}
                disabled={!within(iso)}
                aria-pressed={iso === value}
                aria-label={new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
                className={`mx-auto grid size-9 place-items-center rounded-full text-sm transition-colors disabled:opacity-25 ${iso === value ? 'bg-accent font-semibold text-on-accent' : 'hover:bg-white/10'} ${iso === today && iso !== value ? 'ring-1 ring-accent/60' : ''}`}
              >
                {Number(iso.slice(8, 10))}
              </button>
            ) : <span key={`e${i}`} />)}
          </div>
          <div className="mt-2 flex justify-between border-t border-white/8 pt-2 text-xs">
            <button type="button" onClick={() => { setText(''); input.current?.setCustomValidity(''); onChange(''); setOpen(false); }} className="rounded-full px-3 py-1.5 text-ink-muted hover:bg-white/8 hover:text-ink">Limpar</button>
            <button type="button" onClick={() => pick(localToday())} disabled={!within(localToday())} className="rounded-full px-3 py-1.5 font-semibold text-amber hover:bg-white/8 disabled:opacity-40">Hoje</button>
          </div>
        </div>
      )}
    </div>
  );
}
