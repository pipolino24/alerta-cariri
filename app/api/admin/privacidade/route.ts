import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

// Pedidos de privacidade (LGPD art. 18) feitos pelo formulário público.
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const q = new URL(req.url).searchParams;
  const abertos = q.get('abertos') !== '0';
  const limit = Math.min(50, Math.max(5, Number(q.get('limit')) || 20));
  const offset = Math.max(0, Number(q.get('offset')) || 0);
  const onde = abertos ? sql`where answered_at is null` : sql``;

  const [{ total }] = await sql`select count(*)::int as total from privacy_requests ${onde}`;
  const itens = await sql`
    select id, kind, email, protocol, message, ip, created_at::text, answered_at::text, answer_note
    from privacy_requests ${onde}
    order by created_at desc
    limit ${limit} offset ${offset}`;
  return NextResponse.json({ total, itens });
}
