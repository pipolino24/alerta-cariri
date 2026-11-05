import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Busca de relatos para o painel: texto, protocolo, bairro, e-mail do autor; filtro por status e por autor.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const text = (q.get('q') ?? '').trim().slice(0, 80);
  const status = q.get('status') ?? '';
  const user = q.get('user') ?? '';
  const categoria = q.get('category') ?? '';
  const area = q.get('area') ?? '';
  // por que está retido: só os valores conhecidos entram na consulta
  const motivo = q.get('motivo') ?? '';
  const porMotivo = motivo === 'sensivel' ? sql`and r.sensitive_lock`
    : motivo === 'nome' ? sql`and (r.filter_issues @> ${sql.json([{ kind: 'nome' }])} or r.filter_issues @> ${sql.json([{ kind: 'nome_possivel' }])})`
    : motivo === 'sem' ? sql`and r.filter_issues = '[]'::jsonb and not r.sensitive_lock`
    : ['cep', 'saude', 'ferido', 'casa', 'servidor', 'crianca', 'acusacao', 'endereco', 'telefone'].includes(motivo) ? sql`and r.filter_issues @> ${sql.json([{ kind: motivo }])}`
    : sql``;
  const limit = Math.min(50, Math.max(5, Number(q.get('limit')) || 20));
  const offset = Math.max(0, Number(q.get('offset')) || 0);
  const like = `%${text}%`;
  const onde = sql`
    where (${text} = '' or r.description ilike ${like} or r.protocol ilike ${like} or r.neighborhood ilike ${like} or p.email ilike ${like} or r.ip = ${text} or r.device_hash = ${text})
      and (${status} = '' or r.status = ${status})
      and (${categoria} = '' or r.category = ${categoria})
      and (${area} = '' or r.area = ${area})
      and (${user} = '' or r.user_id::text = ${user})
      ${porMotivo}`;
  const [{ total }] = await sql`select count(*)::int as total from reports r left join profiles p on p.user_id = r.user_id ${onde}`;
  const rows = await sql`
    select r.id, r.protocol, r.cep, r.category, r.subtype, r.neighborhood, r.status, r.description, r.public_summary, r.filter_issues,
           r.occurred_on::text, r.period, r.created_at, r.ip, r.device, r.user_id, r.removed_reason, r.edited_at,
           r.relation, r.lat, r.lng, r.sensitive_lock, r.removed_at, r.city, r.police_report, r.redactions, r.device_hash,
           r.area, r.detalhes, r.detalhes_privados, r.comunicado, r.ainda_acontece, r.resolvido_em::text, r.resolvido_por,
           (select json_agg(json_build_object('id', f.id, 'status', f.status) order by f.ordem)
            from report_photos f where f.report_id = r.id) as fotos,
           (select count(*)::int from reports x where r.device_hash is not null and x.device_hash = r.device_hash) as mesmo_aparelho,
           (select count(*)::int from report_confirmations c where c.report_id = r.id) as confirmacoes,
           -- possível duplicado: mesmo tipo, a uns 300 m e com um dia de diferença no máximo
           (select json_agg(d.protocol) from (
              select x.protocol from reports x
              where x.id <> r.id and x.status <> 'removido' and x.subtype = r.subtype
                and abs(x.occurred_on - r.occurred_on) <= 1
                and abs(x.lat - r.lat) < 0.003 and abs(x.lng - r.lng) < 0.003
              order by x.created_at limit 3) d) as parecidos,
           (select json_agg(json_build_object('action', m.action, 'reason', m.reason, 'created_at', m.created_at, 'admin_id', m.admin_id) order by m.created_at desc)
            from (select * from moderation_log where report_id = r.id order by created_at desc limit 10) m) as historico,
           p.email as author_email, p.name as author_name,
           (select count(*)::int from report_flags f where f.report_id = r.id and f.resolved_at is null) as open_flags
    from reports r left join profiles p on p.user_id = r.user_id
    ${onde}
    -- a fila anda do mais antigo: mais novo primeiro, os de sempre ficavam na página 2 e ninguém via
    order by r.created_at ${status === 'retido' ? sql`asc` : sql`desc`}
    limit ${limit} offset ${offset}`;
  return NextResponse.json({ total, itens: rows });
}
