import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Fila de fotos do painel. Sem os bytes: a imagem vem por /api/admin/fotos/[id].
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const status = new URL(req.url).searchParams.get('status') ?? 'pendente';
  if (!['pendente', 'aprovada', 'recusada', 'quarentena'].includes(status)) return NextResponse.json({ error: 'Status inválido' }, { status: 400 });
  const itens = await sql`
    select p.id, p.report_id, p.ordem, p.status, p.largura, p.altura, p.bytes, p.created_at, p.motivo,
           r.protocol, r.area, r.subtype, r.neighborhood, r.public_summary, r.status as status_relato
    from report_photos p join reports r on r.id = p.report_id
    where p.status = ${status}
    order by p.created_at ${status === 'pendente' ? sql`asc` : sql`desc`}
    limit 100`;
  const [{ pendentes }] = await sql`select count(*)::int as pendentes from report_photos where status = 'pendente'`;
  return NextResponse.json({ itens, pendentes });
}
