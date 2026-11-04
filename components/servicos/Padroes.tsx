'use client';

import { AREAS, type AreaId } from '@/lib/areas';
import { padroesPorDiaDaSemana, padroesPorHora, porVolta, semAcento, type Padrao } from '@/lib/padroes';
import { contar } from './pecas';
import { hojeIso, nomeLugar, type Relato } from './useRelatos';

// O que procurar em cada serviço: que relatos, agrupados por quê, por hora ou dia da semana.
// porTipo: procura o padrão de cada tipo de problema separado ("a mesma falta"): sem professor numa
// segunda e sem merenda na outra não são "sem professor às segundas".
type Regra = { tipo: 'hora' | 'semana'; filtro: (r: Relato) => boolean; chave: (r: Relato) => string | undefined; frase?: string; porTipo?: boolean };
const FALTA = new Set(['Falta d’água', 'Água fraca', 'Rodízio sem aviso']);
// "3", "linha 03" e "Linha 3" são a mesma linha; o resto só ganha espaço e inicial maiúscula
const linha = (t?: string) => {
  const s = t?.trim().replace(/\s+/g, ' ');
  if (!s) return undefined;
  const n = /^(?:linha\s*)?0*(\d+)$/i.exec(s);
  return n ? `Linha ${n[1]}` : s[0].toUpperCase() + s.slice(1);
};
export const REGRAS: Partial<Record<AreaId, Regra[]>> = {
  agua: [
    { tipo: 'hora', filtro: (r) => FALTA.has(r.subtype), chave: (r) => r.neighborhood, frase: 'fica sem água ou com água fraca' },
    { tipo: 'semana', filtro: (r) => FALTA.has(r.subtype), chave: (r) => r.neighborhood, frase: 'fica sem água ou com água fraca' },
  ],
  // mau cheiro na mesma hora, em dias diferentes, costuma ser bomba ou extravasor, não um vazamento solto
  esgoto: [{ tipo: 'hora', filtro: (r) => r.subtype === 'Mau cheiro', chave: (r) => r.neighborhood, frase: 'tem mau cheiro' }],
  saude: [{ tipo: 'semana', filtro: (r) => r.category === 'saude_atendimento' || r.category === 'saude_insumos', chave: (r) => r.detalhes.unidade, porTipo: true }],
  iluminacao: [{ tipo: 'hora', filtro: (r) => r.subtype === 'Falta de energia' || r.subtype === 'Energia oscilando', chave: (r) => r.neighborhood, frase: 'fica sem energia ou com energia oscilando' }],
  limpeza: [{ tipo: 'semana', filtro: (r) => r.subtype === 'Coleta não passou', chave: (r) => r.neighborhood, frase: 'a coleta não passa' }],
  educacao: [{ tipo: 'semana', filtro: (r) => r.category !== 'educacao_estrutura', chave: (r) => nomeLugar(r.detalhes.escola), porTipo: true }],
  ruas: [{ tipo: 'hora', filtro: (r) => r.subtype === 'Ônibus ou topic não passou', chave: (r) => linha(r.detalhes.linha) ?? r.neighborhood, frase: 'o ônibus ou a topic não passa' }],
  // som alto que volta na mesma noite da semana ou na mesma hora; queimada de lixo costuma ter hora (fim de tarde)
  ambiente: [
    { tipo: 'semana', filtro: (r) => r.subtype === 'Som alto recorrente', chave: (r) => r.neighborhood, frase: 'tem som alto' },
    { tipo: 'hora', filtro: (r) => r.subtype === 'Som alto recorrente', chave: (r) => r.neighborhood, frase: 'tem som alto' },
    { tipo: 'hora', filtro: (r) => r.subtype === 'Queimada' || r.subtype === 'Fumaça ou cheiro forte', chave: (r) => r.neighborhood, frase: 'tem queimada ou fumaça' },
  ],
  outros: [{ tipo: 'semana', filtro: (r) => r.subtype === 'Repartição fechada no horário', chave: (r) => nomeLugar(r.detalhes.reparticao), frase: 'fechada no horário' }], // sem o nome, fica de fora (repartições diferentes do mesmo bairro não são "a mesma")
};

export type PadraoDescrito = Padrao & { area: AreaId; frase: string };

// Todos os padrões de uma área. Sem frase fixa, usa o problema mais citado daquele lugar.
export function padroesDaArea(area: AreaId, relatos: Relato[], hoje = hojeIso()): PadraoDescrito[] {
  const out: PadraoDescrito[] = [];
  for (const regra of REGRAS[area] ?? []) {
    const todos = relatos.filter(regra.filtro);
    // (sem Map.groupBy: ainda falta em iPhone com iOS 16)
    const porTipo = new Map<string, Relato[]>();
    // push, não cópia: copiar a lista a cada relato era quadrático nos tipos com muitos relatos
    for (const r of todos) { const g = porTipo.get(r.subtype); if (g) g.push(r); else porTipo.set(r.subtype, [r]); }
    for (const rs of regra.porTipo ? [...porTipo.values()] : [todos]) {
      const achados = regra.tipo === 'hora' ? padroesPorHora(rs, regra.chave, hoje) : padroesPorDiaDaSemana(rs, regra.chave, hoje);
      for (const p of achados) {
        // sem frase fixa: o problema mais citado NOS DIAS do padrão, naquele lugar
        const dias = new Set(p.dias);
        const frase = regra.frase ?? (contar(rs.filter((r) => semAcento(regra.chave(r)?.trim() ?? '') === semAcento(p.chave) && dias.has(r.occurred_on)), (r) => r.subtype, 1)[0]?.rotulo.toLowerCase() ?? 'problema relatado');
        out.push({ ...p, area, frase });
      }
    }
  }
  // ordem de tempo (o padrão visto mais recentemente primeiro), nunca "o bairro que mais falha"
  return out.sort((a, b) => b.ultimo.localeCompare(a.ultimo) || a.chave.localeCompare(b.chave, 'pt-BR'));
}

const data = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');
const unidade = (p: Padrao) => (p.tipo === 'hora' ? 'dias' : p.quando.replace(/^(às|aos) /, ''));
// "dos últimos 30 dias", "dos últimos 8 sábados", "das últimas 8 segundas"
const ultimos = (p: Padrao) => (p.tipo === 'hora' || p.quando.startsWith('aos') ? 'dos últimos' : 'das últimas');

// Um padrão: a frase e a fita com cada dia (ou semana) observado.
export function LinhaPadrao({ p, mostrarArea = false }: { p: PadraoDescrito; mostrarArea?: boolean }) {
  return (
    <li className="py-4">
      <p className="text-sm leading-relaxed">
        {mostrarArea && <span className="font-semibold" style={{ color: `color-mix(in oklab, ${AREAS[p.area].cor} var(--tinta), #000)` }}>{AREAS[p.area].curto}. </span>}
        <span className="font-semibold">{p.chave}</span>: {p.frase} {p.quando}
        {p.tipo === 'semana' && p.hora ? `, ${porVolta(p.hora)}` : ''}.
      </p>
      <p className="mt-0.5 text-xs text-ink-muted">Em {p.vezes} {ultimos(p)} {p.de} {unidade(p)}; a última em {data(p.ultimo)}.</p>
      <div role="img" aria-label={`${p.vezes} de ${p.de}`} className={`mt-2 grid gap-[3px] ${p.tipo === 'hora' ? 'grid-cols-[repeat(30,minmax(0,1fr))] max-w-md' : 'grid-cols-8 max-w-[220px]'}`}>
        {p.marcas.map((m, i) => (
          <span key={i} className={`celula h-2.5 rounded-[2px] ${m ? 'bg-(--area-tinta)' : 'bg-white/8'}`} style={{ animationDelay: `${i * 15}ms`, ...(mostrarArea ? { '--area': AREAS[p.area].cor } : {}) } as React.CSSProperties} />
        ))}
      </div>
    </li>
  );
}

export function PadroesDaArea({ area, relatos, vazio }: { area: AreaId; relatos: Relato[]; vazio: string }) {
  const lista = padroesDaArea(area, relatos).slice(0, 8);
  if (!lista.length) return <p className="text-sm text-ink-muted">{vazio}</p>;
  return <ul className="divide-y divide-white/8 border-y border-white/8">{lista.map((p) => <LinhaPadrao key={`${p.tipo}${p.chave}${p.quando}${p.frase}`} p={p} />)}</ul>;
}
