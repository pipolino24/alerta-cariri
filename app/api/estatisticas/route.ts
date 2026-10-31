import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { ACTIVE_CITY } from '@/lib/cities';
import { clientKey, limited } from '@/lib/rate-limit';

// Subnotificação: quantos relatos nunca viraram boletim de ocorrência.
//
// Esta rota já vazou uma vez, e as regras abaixo existem por causa disso. Com
// datas livres, consultar um dia por vez e subtrair o que o mapa mostra revelava
// o DIA EXATO de casos sensíveis (que o mapa só mostra pelo mês) e, em dia com um
// relato só, a resposta individual sobre o boletim. Por isso:
//
// - só janelas fixas (30, 90 ou 365 dias), terminando ONTEM: não há como escolher
//   um dia isolado, e o número de hoje não muda a cada relato novo;
// - a data usada é a data PÚBLICA: caso sensível conta pelo mês, como no mapa;
// - abaixo de 30 respostas não sai número nenhum;
// - percentual arredondado de 5 em 5 e base arredondada para baixo de 10 em 10,
//   para um relato a mais ou a menos não mudar o que aparece.
const JANELAS = [30, 90, 365] as const;
const MINIMO = 30;

export async function GET(req: Request) {
  if (limited(`estat:${clientKey(req)}`, 60, 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo.' }, { status: 429 });
  }
  const pedido = Number(new URL(req.url).searchParams.get('dias'));
  const dias = (JANELAS as readonly number[]).includes(pedido) ? pedido : 30;

  const [b] = await sql`
    with janela as (
      select (now() at time zone 'America/Fortaleza')::date - 1 as ate,
             (now() at time zone 'America/Fortaleza')::date - ${dias}::int as de
    )
    select
      count(*) filter (where r.police_report = 'sim')::int as sim,
      count(*) filter (where r.police_report = 'nao')::int as nao
    from reports r, janela j
    where r.status = 'publicado' and r.city = ${ACTIVE_CITY}
      and case
        when (r.sensitive_lock or r.category = 'sexual' or r.subtype in ('Feminicídio', 'Violência doméstica'))
          then date_trunc('month', r.occurred_on)::date between date_trunc('month', j.de)::date and j.ate
        else r.occurred_on between j.de and j.ate
      end`;

  const base = b.sim + b.nao;
  const visivel = base >= MINIMO;
  return NextResponse.json(
    {
      janela_dias: dias,
      subnotificacao: visivel
        ? { percentual: Math.round(((b.nao / base) * 100) / 5) * 5, base: Math.floor(base / 10) * 10 }
        : { percentual: null, base: null },
    },
    { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  );
}
