import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { ACTIVE_CITY, CITY_IDS, type CityId } from '@/lib/cities';
import { isIsoDate } from '@/lib/report-schema';

// Números agregados da seção pública. Rota própria, com cache, porque a seção
// fica abaixo do mapa: assim o agregado não atrasa o carregamento do mapa.
//
// O principal é a subnotificação: quantos relatos nunca viraram boletim de
// ocorrência. É o número que nenhuma fonte oficial pode ter, porque o que não
// foi registrado na polícia não está no banco da polícia.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const to = q.get('to') ?? new Date().toISOString().slice(0, 10);
  const from = q.get('from') ?? new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  if (!isIsoDate(from) || !isIsoDate(to)) return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 });
  const city = (q.get('city') ?? ACTIVE_CITY) as CityId;
  if (!CITY_IDS.includes(city)) return NextResponse.json({ error: 'Cidade inválida' }, { status: 400 });

  const [b] = await sql`
    select
      count(*) filter (where police_report = 'sim')::int as com_boletim,
      count(*) filter (where police_report = 'nao')::int as sem_boletim,
      count(*) filter (where police_report = 'nao_sei')::int as nao_sei,
      count(*) filter (where police_report is null)::int as sem_resposta,
      max(created_at) as ultimo_relato
    from reports
    where status = 'publicado' and city = ${city} and occurred_on between ${from} and ${to}`;

  // A conta só considera quem sabia responder: "não sei" e relatos antigos,
  // de antes da pergunta existir, ficam de fora para o número não mentir.
  const base = b.com_boletim + b.sem_boletim;
  const semBoletim = base > 0 ? Math.round((b.sem_boletim / base) * 100) : null;

  return NextResponse.json(
    {
      subnotificacao: { percentual: semBoletim, base, com_boletim: b.com_boletim, sem_boletim: b.sem_boletim, nao_sei: b.nao_sei, sem_resposta: b.sem_resposta },
      ultimo_relato: b.ultimo_relato,
    },
    { headers: { 'Cache-Control': 'public, max-age=600' } },
  );
}
