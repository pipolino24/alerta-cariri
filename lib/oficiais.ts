import { cacheLife } from 'next/cache';
import { sql } from './db';
import { ACTIVE_CITY } from './cities';
import dados from './oficiais-crato.json';

// Números oficiais do Crato, só para comparar com os relatos, nunca somados a eles.
// Gerado por scripts/gerar-oficiais.py a partir do Sinesp VDE (MJSP, dados da SSPDS-CE).
export const OFICIAIS = dados;

// Os pares que dá para comparar: indicador oficial por município ↔ tipo do relato.
// Roubo, furto e estupro não entram porque o Sinesp só tem o total do estado.
export const PARES = [
  { id: 'homicidio', oficial: 'Homicídio doloso', tipo: 'Homicídio' },
  { id: 'tentativa_homicidio', oficial: 'Tentativa de homicídio', tipo: 'Tentativa de homicídio' },
  { id: 'feminicidio', oficial: 'Feminicídio', tipo: 'Feminicídio' },
] as const;
export type ParId = (typeof PARES)[number]['id'];

export const oficialNoMes = (id: ParId, mes: string): number | null =>
  (OFICIAIS.series[id] as Record<string, number>)[mes] ?? null;

// Meses de a até b, inclusive (AAAA-MM).
export function mesesEntre(de: string, ate: string) {
  const r: string[] = [];
  let [a, m] = de.split('-').map(Number);
  const [fa, fm] = ate.split('-').map(Number);
  while (a < fa || (a === fa && m <= fm)) {
    r.push(`${a}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; a++; }
  }
  return r;
}

// Relatos publicados por mês do fato e tipo, só dos tipos que têm par oficial.
export async function relatosPorMes(): Promise<Record<string, Record<string, number>>> {
  'use cache';
  cacheLife('hours');
  const rows = await sql`
    select subtype, to_char(occurred_on, 'YYYY-MM') as mes, count(*)::int as n
    from public_reports
    where city = ${ACTIVE_CITY} and subtype in ${sql(PARES.map((p) => p.tipo))}
    group by 1, 2`;
  const r: Record<string, Record<string, number>> = {};
  for (const x of rows) (r[x.subtype] ??= {})[x.mes] = x.n;
  return r;
}
