import { cacheLife } from 'next/cache';
import { sql } from './db';
import { ACTIVE_CITY } from './cities';
import type { CategoryId, PeriodId } from './categories';
import type { AreaId } from './areas';

// Boletim mensal: resumo do que foi relatado em um mês, pela data do fato.
// Tudo sai da view public_reports (a mesma do mapa): caso sensível já vem com o
// ponto generalizado e a data no dia 1º, então entra no mês certo e fica fora
// de dia da semana e período.
export const FORMATO_MES = /^(20\d{2})-(0[1-9]|1[0-2])$/;
export const K = 3; // tipo ou categoria com menos que isso aparece como "menos de 3"
export const MINIMO = 5; // abaixo disso o boletim só dá o total: detalhe de 3 relatos vira leitura errada
const MINIMO_BOLETIM = 30; // subnotificação: mesma regra da rota /api/estatisticas

export type Boletim = {
  mes: string;
  fechado: boolean;
  congelado: boolean; // fechado há pelo menos um mês: a subnotificação já não muda
  ate: string; // último dia contado (hoje, no mês em andamento)
  total: number;
  anterior: number;
  bairros: number;
  sensiveis: number;
  categorias: { id: CategoryId; n: number }[];
  tipos: { tipo: string; categoria: CategoryId; n: number }[];
  periodos: Partial<Record<PeriodId, number>>;
  semana: number[];
  subnotificacao: { percentual: number; base: number } | null;
  // serviços públicos: o que foi relatado, quanto chegou ao órgão e quanto já se resolveu
  servicos: { area: Exclude<AreaId, 'seguranca'>; n: number; comunicados: number; resolvidos: number }[];
};

const proximo = (mes: string, d: number) => {
  const [a, m] = mes.split('-').map(Number);
  const x = new Date(Date.UTC(a, m - 1 + d, 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
};
export const mesAnterior = (mes: string) => proximo(mes, -1);
export const nomeDoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  const s = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return s[0].toUpperCase() + s.slice(1);
};
export const mesSeguinte = (mes: string) => proximo(mes, 1);

// `hoje` (AAAA-MM-DD no Crato) vem de fora: dentro do cache, o now() do banco ficava
// congelado até uma hora, e o mês que acabou de virar seguia "parcial" depois da meia-noite.
export async function boletimDe(mes: string, hoje: string): Promise<Boletim> {
  'use cache';
  // relato tirado do ar some do boletim em até uma hora: o perfil 'hours' só expirava em um dia
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  const ini = `${mes}-01`;
  const fim = `${mesSeguinte(mes)}-01`;
  const antes = `${mesAnterior(mes)}-01`;
  // uma consulta por vez: o pooler em modo transação não aceita paralelo na mesma conexão (lib/db.ts)
  const [a] = await sql`
    with r as (
      select category, subtype, neighborhood, period, occurred_on from public_reports
      where city = ${ACTIVE_CITY} and area = 'seguranca' and occurred_on >= ${ini} and occurred_on < ${fim}
    )
    select
      (select count(*)::int from r) as total,
      (select count(distinct neighborhood)::int from r where neighborhood <> 'Outra localidade') as bairros,
      (select count(*)::int from r where period is null) as sensiveis,
      (select coalesce(json_agg(json_build_object('id', category, 'n', n) order by n desc, category), '[]')
         from (select category, count(*)::int as n from r group by 1) c) as categorias,
      (select coalesce(json_agg(json_build_object('tipo', subtype, 'categoria', category, 'n', n) order by n desc, subtype), '[]')
         from (select subtype, category, count(*)::int as n from r group by 1, 2) t) as tipos,
      (select coalesce(json_object_agg(period, n), '{}')
         from (select period, count(*)::int as n from r where period is not null group by 1) p) as periodos,
      (select coalesce(json_object_agg(d, n), '{}')
         from (select extract(dow from occurred_on)::int as d, count(*)::int as n from r where period is not null group by 1) s) as semana,
      (select count(*)::int from public_reports
         where city = ${ACTIVE_CITY} and area = 'seguranca' and occurred_on >= ${antes} and occurred_on < ${ini}) as anterior,
      (select coalesce(json_agg(json_build_object('area', area, 'n', n, 'comunicados', c, 'resolvidos', z) order by n desc, area), '[]')
         from (select area, count(*)::int as n, count(*) filter (where comunicado = 'sim')::int as c,
                      count(*) filter (where resolvido_em is not null)::int as z
               from public_reports
               where city = ${ACTIVE_CITY} and area <> 'seguranca' and occurred_on >= ${ini} and occurred_on < ${fim}
               group by 1) s) as servicos,
      date_trunc('month', ${hoje}::date)::date > ${ini}::date as fechado,
      date_trunc('month', ${hoje}::date)::date >= (${fim}::date + interval '1 month')::date as congelado,
      least(${hoje}::date, ${fim}::date - 1)::text as ate`;

  // Subnotificação só um mês depois de o mês fechar, contando relatos enviados até
  // então: daí em diante o número não muda, e comparar antes e depois de um relato
  // atrasado não revela a resposta de ninguém.
  let subnotificacao: Boletim['subnotificacao'] = null;
  if (a.congelado) {
    const [b] = await sql`
      select count(*) filter (where police_report = 'sim')::int as sim,
             count(*) filter (where police_report = 'nao')::int as nao
      from reports
      where status = 'publicado' and city = ${ACTIVE_CITY} and area = 'seguranca' and relation = 'vitima' and occurred_on >= ${ini} and occurred_on < ${fim}
        and created_at < (${fim}::date + interval '1 month')::timestamp at time zone 'America/Fortaleza'`;
    const base = b.sim + b.nao;
    if (base >= MINIMO_BOLETIM) {
      subnotificacao = { percentual: Math.round(((b.nao / base) * 100) / 5) * 5, base: Math.floor(base / 10) * 10 };
    }
  }

  const semana = new Array<number>(7).fill(0);
  for (const [d, n] of Object.entries(a.semana as Record<string, number>)) semana[Number(d)] = n;
  return {
    mes,
    fechado: a.fechado,
    congelado: a.congelado,
    ate: a.ate,
    total: a.total,
    anterior: a.anterior,
    bairros: a.bairros,
    sensiveis: a.sensiveis,
    categorias: a.categorias,
    tipos: a.tipos,
    periodos: a.periodos,
    semana,
    subnotificacao,
    servicos: a.servicos,
  };
}

// Meses com relato, do mais recente para o mais antigo.
export async function mesesComRelato(): Promise<{ mes: string; n: number }[]> {
  'use cache';
  cacheLife('hours');
  const rows = await sql`
    select to_char(occurred_on, 'YYYY-MM') as mes, count(*)::int as n
    from public_reports where city = ${ACTIVE_CITY} and area = 'seguranca'
    group by 1 order by 1 desc`;
  return rows.map((r) => ({ mes: r.mes, n: r.n }));
}
