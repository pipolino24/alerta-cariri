'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BAIRROS } from '@/lib/bairros';
import { CITY } from '@/lib/cities';
import { buscarRuas, carregarRuas, type Rua } from '@/lib/ruas';

export type Lugar = { lng: number; lat: number; zoom: number; rotulo: string };
type Opcao =
  | { tipo: 'bairro'; nome: string; centro: [number, number] }
  | { tipo: 'rua'; rua: Rua }
  | { tipo: 'cep'; cep: string };

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const fmtCep = (d: string) => `${d.slice(0, 5)}-${d.slice(5)}`;

// Busca do mapa: bairro, rua (lista do Crato, no próprio aparelho) ou CEP. Escolher voa até o lugar.
// Combobox acessível: setas escolhem, Enter vai, Esc limpa e fecha.
export default function BuscaMapa({ aoIr, compacta = false }: { aoIr: (l: Lugar) => void; compacta?: boolean }) {
  const [texto, setTexto] = useState('');
  const [aberta, setAberta] = useState(!compacta);
  const [ativo, setAtivo] = useState(0);
  const [msg, setMsg] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [foi, setFoi] = useState(''); // "Mapa em Centro": com o campo fechando, ninguém dizia aonde o mapa foi
  const [ruas, setRuas] = useState<Rua[] | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lupa = useRef<HTMLButtonElement>(null);
  const devolver = useRef(false); // o campo fechou com o foco nele: o foco volta para a lupa, não cai no <body>
  const fechar = () => { devolver.current = true; setAberta(false); };
  const pedidoCep = useRef(0); // resposta de CEP atrasada não apaga o que foi digitado depois
  const lista = useId();

  const opcoes = useMemo<Opcao[]>(() => {
    const digitos = texto.replace(/\D/g, '');
    if (/^\d{5}-?\d{0,3}$/.test(texto.trim()) || digitos.length === 8) {
      return digitos.length === 8 ? [{ tipo: 'cep', cep: digitos }] : [];
    }
    const t = sem(texto);
    if (t.length < 2) return [];
    const bairros: Opcao[] = BAIRROS.filter((b) => sem(b.name).includes(t))
      .sort((a, b) => Number(!sem(a.name).startsWith(t)) - Number(!sem(b.name).startsWith(t)))
      .slice(0, 3)
      .map((b) => ({ tipo: 'bairro', nome: b.name, centro: b.center }));
    const achadas: Opcao[] = ruas ? buscarRuas(ruas, texto, 7 - bairros.length).map((rua) => ({ tipo: 'rua', rua })) : [];
    return [...bairros, ...achadas];
  }, [texto, ruas]);

  // a lista de ruas só desce quando alguém começa a digitar
  function digitar(v: string) {
    pedidoCep.current++;
    setBuscando(false);
    setTexto(v);
    setAtivo(0);
    setMsg('');
    setFoi('');
    if (!ruas && v.trim().length >= 2 && !/^\d/.test(v.trim())) carregarRuas().then(setRuas).catch(() => {});
  }

  useEffect(() => {
    if (compacta && aberta) campo.current?.focus();
    if (compacta && !aberta && devolver.current) { devolver.current = false; lupa.current?.focus({ preventScroll: true }); }
  }, [compacta, aberta]);
  // a opção escolhida pelas setas fica sempre à vista dentro da lista que rola
  useEffect(() => {
    document.getElementById(`${lista}-${ativo}`)?.scrollIntoView({ block: 'nearest' });
  }, [ativo, lista]);

  async function escolher(o: Opcao) {
    setMsg('');
    if (o.tipo === 'bairro' || o.tipo === 'rua') {
      aoIr(o.tipo === 'bairro'
        ? { lng: o.centro[0], lat: o.centro[1], zoom: 15, rotulo: o.nome }
        : { lng: o.rua.lng, lat: o.rua.lat, zoom: 16, rotulo: o.rua.nome });
      setFoi(`Mapa em ${o.tipo === 'bairro' ? o.nome : o.rua.nome}`);
      setTexto('');
      if (compacta) fechar();
      return;
    }
    setBuscando(true);
    const vez = ++pedidoCep.current;
    const r = await fetch(`/api/geocode?cep=${o.cep}`, { signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
    const g = await r?.json().catch(() => null);
    if (vez !== pedidoCep.current) return;
    setBuscando(false);
    if (!r?.ok || g?.lng == null) return setMsg(g?.error ?? 'Não achei esse CEP agora. Tente o bairro.');
    if (g.cityId !== 'crato') return setMsg(`Esse CEP é de ${g.city || 'outra cidade'}. Por enquanto o mapa é só do ${CITY.label}.`);
    aoIr({ lng: g.lng, lat: g.lat, zoom: g.precision === 'rua' ? 16 : 15, rotulo: g.street || g.neighborhood || fmtCep(o.cep) });
    setFoi(`Mapa em ${g.street || g.neighborhood || fmtCep(o.cep)}`);
    setTexto('');
    if (compacta) fechar();
  }

  function tecla(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((a) => Math.max(0, Math.min(opcoes.length - 1, a + 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && opcoes[ativo]) { e.preventDefault(); escolher(opcoes[ativo]); }
    else if (e.key === 'Escape') { setTexto(''); setMsg(''); if (compacta) fechar(); }
  }

  const nada = texto.trim().length >= 3 && !opcoes.length && !msg && !buscando && (!!ruas || /^\d/.test(texto.trim()));
  const mostrar = texto.trim().length > 0 && (opcoes.length > 0 || !!msg || buscando || nada);
  const aviso = buscando ? 'Procurando o CEP…' : msg || (nada ? `Nada com esse nome no ${CITY.label}. Tente só um pedaço do nome ou o CEP com 8 números.` : '');
  // sempre montado: região de aviso que nasce junto com o texto não é lida
  const status = <p role="status" className="sr-only">{foi || (mostrar ? aviso || `${opcoes.length} lugar${opcoes.length === 1 ? '' : 'es'} encontrado${opcoes.length === 1 ? '' : 's'}` : '')}</p>;

  if (compacta && !aberta) {
    return (
      <>
      {status}
      <button
        ref={lupa}
        type="button"
        data-tour="busca"
        onClick={() => setAberta(true)}
        aria-label="Buscar rua, bairro ou CEP no mapa"
        title="Buscar rua, bairro ou CEP"
        className="glass flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-ink transition-colors hover:bg-white/10 pointer-coarse:h-10"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        Buscar
      </button>
      </>
    );
  }

  return (
    <>
    {status}
    <div data-tour="busca" className={`relative ${compacta ? 'w-full' : 'w-[280px] max-w-full lg:w-[320px]'}`}>
      <div className="glass flex items-center gap-2 rounded-full pl-4 pr-1.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,.7)] focus-within:ring-2 focus-within:ring-accent/70">
        <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          ref={campo}
          role="combobox"
          aria-expanded={mostrar}
          aria-controls={mostrar ? lista : undefined}
          aria-activedescendant={mostrar && opcoes[ativo] ? `${lista}-${ativo}` : undefined}
          aria-label="Buscar rua, bairro ou CEP no mapa"
          value={texto}
          onChange={(e) => digitar(e.target.value)}
          onKeyDown={tecla}
          onBlur={() => { if (compacta && !texto) setTimeout(() => setAberta(false), 150); }}
          placeholder="Rua, bairro ou CEP"
          autoComplete="off"
          enterKeyHint="go"
          className="campo-busca-mapa min-w-0 flex-1 bg-transparent py-2.5 text-base text-ink placeholder:text-ink-muted sm:text-sm"
        />
        {compacta && (
          <button type="button" onClick={() => { setTexto(''); setMsg(''); fechar(); }} aria-label="Fechar busca" className="grid size-8 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-white/10 hover:text-ink">
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </div>
      {mostrar && (
        <div className="glass rise absolute inset-x-0 top-[calc(100%+6px)] z-20 max-h-[min(40dvh,22rem)] overflow-y-auto overscroll-contain rounded-2xl py-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,.8)]">
          <ul id={lista} role="listbox" aria-label="Lugares encontrados">
            {opcoes.map((o, i) => (
              <li
                key={o.tipo === 'bairro' ? `b-${o.nome}` : o.tipo === 'rua' ? `r-${o.rua.nome}-${o.rua.lng}` : o.cep}
                id={`${lista}-${i}`}
                role="option"
                aria-selected={i === ativo}
                onMouseDown={(e) => { e.preventDefault(); escolher(o); }}
                onMouseEnter={() => setAtivo(i)}
                className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm transition-colors ${i === ativo ? 'bg-white/10 text-ink' : 'text-ink-muted'}`}
              >
                <span aria-hidden="true" className="w-11 shrink-0 text-xs font-medium text-ink-muted">{o.tipo === 'cep' ? 'CEP' : o.tipo === 'rua' ? 'Rua' : 'Bairro'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.tipo === 'bairro' ? o.nome : o.tipo === 'rua' ? o.rua.nome : `Ir para o CEP ${fmtCep(o.cep)}`}</span>
                  {o.tipo === 'rua' && o.rua.perto && <span className="block truncate text-[0.6875rem] text-ink-muted">perto de {o.rua.perto}</span>}
                </span>
              </li>
            ))}
          </ul>
          {(msg || buscando || nada) && (
            <p aria-hidden="true" className="px-4 py-2.5 text-xs text-ink-muted">{aviso}</p>
          )}
        </div>
      )}
    </div>
    </>
  );
}
