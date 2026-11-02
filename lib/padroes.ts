// Padrões que se repetem nos relatos: o mesmo problema, no mesmo lugar, no mesmo horário
// ou no mesmo dia da semana. "Vila Alta fica sem água por volta das 13h em 5 dos últimos
// 30 dias"; "no posto X falta médico às segundas, em 4 das últimas 8".
// Conta DIAS distintos, não relatos: dez pessoas relatando o mesmo dia contam como um dia.
// ponytail: janela fixa e limiar simples (≥3 dias); trocar por teste estatístico se o volume crescer.

export type RelatoPadrao = { occurred_on: string; detalhes: Record<string, string> };
export type Padrao = {
  chave: string; // bairro, unidade, escola…
  tipo: 'hora' | 'semana';
  quando: string; // "por volta das 13h", "às segundas"
  hora?: string; // média dos horários do padrão, "13h10"
  vezes: number; // dias com relato no padrão
  de: number; // dias (ou semanas) observados
  ultimo: string; // AAAA-MM-DD
  marcas: boolean[]; // do mais antigo ao mais recente: aquele dia/semana teve relato?
  dias: string[]; // os dias que formam o padrão
};

const DIA = 86400_000;
const SEMANA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const menosDias = (iso: string, n: number) => new Date(Date.parse(iso) - n * DIA).toISOString().slice(0, 10);
const diaDaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
const minutos = (hora: string) => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
const hhmm = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;

function agrupar<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined) {
  const m = new Map<string, R[]>();
  for (const r of relatos) { const k = chave(r)?.trim(); if (k) m.set(k, [...(m.get(k) ?? []), r]); }
  return m;
}

// Mesmo horário (±1 hora) em dias diferentes, nos últimos `dias` dias.
export function padroesPorHora<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined, hoje: string, { dias = 30, minimo = 3 } = {}): Padrao[] {
  const desde = menosDias(hoje, dias - 1);
  const out: Padrao[] = [];
  for (const [k, rs] of agrupar(relatos.filter((r) => r.occurred_on >= desde && r.occurred_on <= hoje && /^\d{2}:\d{2}$/.test(r.detalhes.hora ?? '')), chave)) {
    let melhor: { h: number; grupo: R[]; dias: Set<string> } | null = null;
    for (let h = 0; h < 24; h++) {
      const grupo = rs.filter((r) => Math.abs(Number(r.detalhes.hora.slice(0, 2)) - h) <= 1);
      const d = new Set(grupo.map((r) => r.occurred_on));
      if (!melhor || d.size > melhor.dias.size || (d.size === melhor.dias.size && grupo.length > melhor.grupo.length)) melhor = { h, grupo, dias: d };
    }
    if (!melhor || melhor.dias.size < minimo) continue;
    const media = Math.round(melhor.grupo.reduce((s, r) => s + minutos(r.detalhes.hora), 0) / melhor.grupo.length / 5) * 5;
    const lista = Array.from({ length: dias }, (_, i) => menosDias(hoje, dias - 1 - i));
    out.push({
      chave: k, tipo: 'hora', quando: `por volta das ${hhmm(media)}`, hora: hhmm(media),
      vezes: melhor.dias.size, de: dias, ultimo: [...melhor.dias].sort().at(-1)!, marcas: lista.map((d) => melhor!.dias.has(d)), dias: [...melhor.dias].sort(),
    });
  }
  return out.sort((a, b) => b.vezes - a.vezes || b.ultimo.localeCompare(a.ultimo));
}

// Mesmo dia da semana, nas últimas `semanas` semanas (conta em quantas daquelas segundas houve relato).
export function padroesPorDiaDaSemana<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined, hoje: string, { semanas = 8, minimo = 3 } = {}): Padrao[] {
  const desde = menosDias(hoje, semanas * 7 - 1);
  const out: Padrao[] = [];
  for (const [k, rs] of agrupar(relatos.filter((r) => r.occurred_on >= desde && r.occurred_on <= hoje), chave)) {
    let melhor: { w: number; dias: Set<string>; grupo: R[] } | null = null;
    for (let w = 0; w < 7; w++) {
      const grupo = rs.filter((r) => diaDaSemana(r.occurred_on) === w);
      const d = new Set(grupo.map((r) => r.occurred_on));
      if (!melhor || d.size > melhor.dias.size) melhor = { w, dias: d, grupo };
    }
    if (!melhor || melhor.dias.size < minimo) continue;
    // as últimas `semanas` ocorrências daquele dia da semana, da mais antiga à mais recente
    const ultimoDia = (() => { let d = hoje; while (diaDaSemana(d) !== melhor!.w) d = menosDias(d, 1); return d; })();
    const lista = Array.from({ length: semanas }, (_, i) => menosDias(ultimoDia, (semanas - 1 - i) * 7));
    const comHora = melhor.grupo.filter((r) => /^\d{2}:\d{2}$/.test(r.detalhes.hora ?? ''));
    const hora = comHora.length >= minimo ? hhmm(Math.round(comHora.reduce((s, r) => s + minutos(r.detalhes.hora), 0) / comHora.length / 5) * 5) : undefined;
    out.push({
      chave: k, tipo: 'semana', quando: `às ${SEMANA[melhor.w]}`, hora,
      vezes: melhor.dias.size, de: semanas, ultimo: [...melhor.dias].sort().at(-1)!, marcas: lista.map((d) => melhor!.dias.has(d)), dias: [...melhor.dias].sort(),
    });
  }
  return out.sort((a, b) => b.vezes - a.vezes || b.ultimo.localeCompare(a.ultimo));
}
