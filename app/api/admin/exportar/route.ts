import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { NextResponse } from 'next/server';
import { paraPublico } from '@/lib/tarja';

// Exportação em CSV dos relatos, com os mesmos filtros da aba "Todos os relatos".
//
// Serve para três coisas que hoje só dá para fazer abrindo o banco: atender um
// pedido de portabilidade da LGPD, passar o recorte do mês para a prefeitura ou
// para a imprensa, e guardar uma cópia antes de uma ação em lote.
//
// `pessoal=1` inclui IP, aparelho e e-mail do autor. Fica de fora por padrão:
// a maioria das exportações é para fora do projeto e não pode levar isso junto.
const CAMPOS_PUBLICOS = [
  'protocol', 'city', 'status', 'area', 'category', 'subtype', 'neighborhood', 'cep',
  'occurred_on', 'period', 'relation', 'lat', 'lng', 'public_summary', 'created_at',
  'detalhes', 'comunicado', 'ainda_acontece', 'resolvido_em',
] as const;
const CAMPOS_PESSOAIS = ['description', 'ip', 'author_email', 'device', 'detalhes_privados'] as const;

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

  const linhas = await sql`
    select r.*, p.email as author_email
    from reports r left join profiles p on p.user_id = r.user_id
    where (${text} = '' or r.description ilike ${like} or r.protocol ilike ${like} or r.neighborhood ilike ${like} or p.email ilike ${like} or r.ip = ${text})
      and (${status} = '' or r.status = ${status})
      and (${categoria} = '' or r.category = ${categoria})
      and (${area} = '' or r.area = ${area})
      and (${user} = '' or r.user_id::text = ${user})
    order by r.created_at desc
    limit 20000`;

  const campos = comPessoal ? [...CAMPOS_PUBLICOS, ...CAMPOS_PESSOAIS] : CAMPOS_PUBLICOS;
  const corpo = [
    campos.join(','),
    ...linhas.map((l) =>
      campos
        .map((c) => {
          const v = (l as Record<string, unknown>)[c];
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
