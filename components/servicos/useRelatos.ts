'use client';

import { useEffect, useState } from 'react';
import type { AreaId } from '@/lib/areas';

// Um relato de serviço público como a API devolve (só dados públicos).
export type Relato = {
  id: string;
  area: AreaId;
  category: string;
  subtype: string;
  neighborhood: string;
  public_summary: string | null;
  occurred_on: string;
  period: string | null;
  detalhes: Record<string, string>;
  comunicado: 'sim' | 'nao' | 'nao_sei' | null;
  ainda_acontece: 'sim' | 'nao' | 'nao_sei' | null;
  resolvido_em: string | null;
  fotos: string[];
  votos_resolvido: number;
  votos_aberto: number;
  confirmacoes: number;
  lng: number;
  lat: number;
};

type Fc = { features: { geometry: { coordinates: [number, number] }; properties: Omit<Relato, 'lng' | 'lat'> }[] };
// GeoJSON da API → lista de relatos
export const deFeatures = (fc: Fc): Relato[] => fc.features.map((f) => ({ ...f.properties, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));

const dia = (desloc: number) => new Date(Date.now() - desloc * 86400_000).toLocaleDateString('sv-SE');

// Relatos de uma área nos últimos `dias` (a API aceita até um ano), mais os que seguem
// abertos, de qualquer data. Contas "dos últimos N dias" filtram pela data do relato.
export function useRelatos(area: AreaId, dias = 180) {
  const [relatos, setRelatos] = useState<Relato[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    // Só em desenvolvimento: /agua?demo mostra a página com relatos inventados (lib/demo-servicos.ts)
    if (process.env.NODE_ENV === 'development' && new URLSearchParams(location.search).has('demo')) {
      let vivo = true;
      import('@/lib/demo-servicos').then(({ gerarDemo }) => {
        if (!vivo) return;
        setRelatos(gerarDemo(dia(0)).filter((d) => d.area === area && d.occurred_on >= dia(dias)).map((d, i) => ({
          id: `demo-${i}`, area: d.area, category: d.category, subtype: d.subtype, neighborhood: d.neighborhood,
          public_summary: d.description, occurred_on: d.occurred_on, period: d.period, detalhes: d.detalhes,
          comunicado: d.comunicado as Relato['comunicado'], ainda_acontece: d.ainda_acontece as Relato['ainda_acontece'],
          resolvido_em: d.resolvido_em, fotos: [], votos_resolvido: 0, votos_aberto: 0, confirmacoes: d.confirmacoes, lng: d.lng, lat: d.lat,
        })).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)));
      });
      return () => { vivo = false; };
    }
    const ctrl = new AbortController();
    fetch(`/api/reports?${new URLSearchParams({ area, from: dia(dias), to: dia(0), abertos: '1' })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((fc: Fc) => {
        setRelatos(deFeatures(fc));
        setErro(false);
      })
      // falhou: lista vazia (nada fica "carregando" para sempre) e o topo da página avisa
      .catch((e: Error) => { if (e.name !== 'AbortError') { setErro(true); setRelatos((r) => r ?? []); } });
    return () => ctrl.abort();
  }, [area, dias]);
  return { relatos, erro };
}

// Datas e prazos, sempre no dia local.
export const hojeIso = () => dia(0);
export const diasDesde = (iso: string) => Math.max(0, Math.round((Date.parse(hojeIso()) - Date.parse(iso)) / 86400_000));
export const haQuanto = (iso: string) => { const n = diasDesde(iso); return n === 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };
export const aberto = (r: Relato) => !r.resolvido_em;

// "Há quantos dias?" vale para o dia do relato: um "1 a 2 dias" relatado há um mês já passa
// de um mês. Conta o mínimo de cada resposta mais os dias desde o relato (sem resposta: null).
const MINIMO_DIAS: Record<string, number> = { 'Mais de um mês': 31, 'Mais de uma semana': 8, '3 a 7 dias': 3, '1 a 2 dias': 1 };
export const diasAcumulados = (r: Relato) => (r.detalhes.dias in MINIMO_DIAS ? MINIMO_DIAS[r.detalhes.dias] + diasDesde(r.occurred_on) : null);

// Nome de escola ou repartição escrito à mão: espaços, siglas e maiúsculas no lugar, para
// "escola x", "ESCOLA X" e "Escola X " caírem juntas (na página e nos padrões).
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const SIGLA = /^(eef|emef|eem|eemti|eeep|eeief|emeief|emei|cei|ceja|caic|cras|creas|inss|sine|detran|procon|upa|caps|saaec|enel|ifce|urca|ufca|i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;
export const nomeLugar = (t?: string) => {
  const s = t?.trim().replace(/\s+/g, ' ');
  if (!s) return undefined;
  return s.split(' ').map((p, i) => {
    const limpa = p.replace(/\./g, '');
    if (SIGLA.test(limpa)) return limpa.toUpperCase();
    const m = p.toLowerCase();
    return i > 0 && MINUSCULAS.has(m) ? m : m[0].toUpperCase() + m.slice(1);
  }).join(' ');
};

// Meu bairro: escolhido uma vez (na Água, na Limpeza…), fica guardado neste aparelho e vale
// em todas as páginas. Nada vai para o servidor.
const CHAVE_BAIRRO = 'ac-meu-bairro';
export function useMeuBairro() {
  const [bairro, setBairro] = useState('');
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preferência guardada no aparelho, lida depois da montagem
    try { setBairro(localStorage.getItem(CHAVE_BAIRRO) ?? ''); } catch { /* sem armazenamento */ }
  }, []);
  const escolher = (b: string) => { setBairro(b); try { localStorage.setItem(CHAVE_BAIRRO, b); } catch { /* só nesta visita */ } };
  return [bairro, escolher] as const;
}
