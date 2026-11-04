import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { NextResponse } from 'next/server';
import { paraPublico } from '@/lib/tarja';
import { SUBTIPOS_SENSIVEIS_SQL } from '@/lib/categories';
import { BAIRROS } from '@/lib/bairros';

// Exportação em CSV dos relatos, com os mesmos filtros da aba "Todos os relatos".
//
// Serve para três coisas que hoje só dá para fazer abrindo o banco: atender um
// pedido de portabilidade da LGPD, passar o recorte do mês para a prefeitura ou
// para a imprensa, e guardar uma cópia antes de uma ação em lote.
//
// Dois modos:
// - padrão (para fora do projeto: prefeitura, imprensa): só relatos PUBLICADOS e com a mesma
//   generalização do mapa (view public_reports): caso sensível sai com o mês, ponto a ~1 km e sem
//   período; sem CEP e sem a relação da pessoa com o fato. Antes saía da tabela crua: o ponto
//   exato, o dia e o CEP de uma violência doméstica iam para a planilha "sem dados pessoais".
// - `pessoal=1` (uso interno: portabilidade da LGPD, cópia antes de ação em lote): tudo, com IP,
//   aparelho e e-mail, e a exportação fica registrada no histórico com quem baixou.
const CAMPOS_PUBLICOS = [
  'city', 'status', 'area', 'category', 'subtype', 'neighborhood',
  'occurred_on', 'period', 'lat', 'lng', 'public_summary', 'created_at',
  'detalhes', 'comunicado', 'ainda_acontece', 'resolvido_em',
] as const;
// o protocolo é chave: com ele, /api/reports/AC-… dá o envio exato e deixa marcar como resolvido
const CAMPOS_INTERNOS = ['protocol', 'cep', 'relation', 'description', 'ip', 'author_email', 'device', 'detalhes_privados'] as const;

const celula = (v: unknown) => {
  if (v === null || v === undefined) return '';
  // Date cai em typeof 'object'; sem este caso a data saía com aspas triplas,
  // porque o JSON.stringify já devolvia um texto entre aspas.
  const t =
    v instanceof Date ? v.toISOString()
    : typeof v === 'object' ? JSON.stringify(v)
    : String(v);
  // Fórmula em CSV: o Excel e o LibreOffice avaliam "=..." mesmo entre aspas. Um
  // relato escrito como =HYPERLINK(...) mandaria IP e e-mail para fora quando o
  // admin abrisse a planilha. O apóstrofo na frente faz a célula virar texto.
  // Número (lat/lng negativos) não é fórmula: só texto ganha o apóstrofo.
  const seguro = typeof v !== 'number' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  // aspas dobradas e campo entre aspas: é o que o Excel e o LibreOffice esperam
  return `"${seguro.replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const comPessoal = q.get('pessoal') === '1';
  const text = (q.get('q') ?? '').trim().slice(0, 80);
  const status = q.get('status') ?? '';
  const categoria = q.get('category') ?? '';
  const user = q.get('user') ?? '';
  const area = q.get('area') ?? '';
  const like = `%${text}%`;

  const filtro = sql`
    (${text} = '' or r.description ilike ${like} or r.protocol ilike ${like} or r.neighborhood ilike ${like} or p.email ilike ${like} or r.ip = ${text} or r.device_hash = ${text})
      and (${categoria} = '' or r.category = ${categoria})
      and (${area} = '' or r.area = ${area})
      and (${user} = '' or r.user_id::text = ${user})`;
  const linhas = comPessoal
    ? await sql`
        select r.*, p.email as author_email
        from reports r left join profiles p on p.user_id = r.user_id
        where ${filtro} and (${status} = '' or r.status = ${status})
        order by r.created_at desc limit 20000`
    : await sql`
        select r.protocol, r.city, r.status, r.area, r.category, r.subtype, r.neighborhood, r.public_summary, x.s as sensivel,
               r.comunicado, r.ainda_acontece,
               case when x.s then date_trunc('month', r.resolvido_em)::date else r.resolvido_em end as resolvido_em,
               -- a mesma regra da view public_reports (db/schema.sql)
               (case when x.s then date_trunc('month', r.occurred_on)::date else r.occurred_on end)::text as occurred_on,
               case when x.s then null else r.period end as period,
               round(r.lat::numeric, case when x.s then 2 else 3 end)::double precision as lat,
               round(r.lng::numeric, case when x.s then 2 else 3 end)::double precision as lng,
               case when x.s then date_trunc('month', r.created_at) else r.created_at end as created_at,
               case when r.area = 'seguranca' then null when x.s then r.detalhes - 'hora' else r.detalhes end as detalhes
        from reports r left join profiles p on p.user_id = r.user_id
        cross join lateral (select r.sensitive_lock or r.category = 'sexual' or r.subtype = any(${SUBTIPOS_SENSIVEIS_SQL}) as s) x
        where ${filtro} and r.status = 'publicado'
        -- ordem pela coluna de SAÍDA (mês, no caso sensível) e o protocolo (aleatório): pela data real de envio,
        -- o caso sensível ficava entre dois relatos com hora exata e o envio dele aparecia pela posição
        order by created_at desc, protocol limit 20000`;
  if (comPessoal) {
    await sql`insert into moderation_log ${sql({ action: 'exportar_pessoal', admin_id: auth.admin.id, reason: `${linhas.length} relatos` })}`;
  }

  const campos = comPessoal ? [...CAMPOS_PUBLICOS, ...CAMPOS_INTERNOS] : CAMPOS_PUBLICOS;
  const corpo = [
    campos.join(','),
    ...linhas.map((l) =>
      campos
        .map((c) => {
          // caso sensível com lugar digitado à mão (um sítio): "Outra localidade", como na view (migração 0020)
          const v = c === 'neighborhood' && !comPessoal && l.sensivel && !BAIRROS.some((b) => b.name === l.neighborhood) ? 'Outra localidade' : (l as Record<string, unknown>)[c];
          // a exportação segue a tarja: trecho censurado sai como █████, igual ao mapa
          return celula(c === 'public_summary' && typeof v === 'string' ? paraPublico(v) : v);
        })
        .join(','),
    ),
  ].join('\n');

  const nome = `alerta-cariri-${new Date().toISOString().slice(0, 10)}${comPessoal ? '-com-dados-pessoais' : ''}.csv`;
  return new NextResponse('﻿' + corpo, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nome}"`,
      'cache-control': 'private, no-store',
    },
  });
}
