import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { FLAG_REASON_IDS } from '@/lib/flags';
import { clientIp, ipHash, limited } from '@/lib/rate-limit';

const AUTO_HIDE_AFTER = 3; // denúncias abertas que tiram o relato do ar até um admin olhar

const input = z.object({
  reason: z.enum(FLAG_REASON_IDS),
  details: z.string().trim().max(500).optional().default(''),
});

// Denúncia pública de um relato publicado (botão "Reportar" no popup do mapa).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const ip = clientIp(req);
  if (limited(`flag:${ip}`, 10, 60 * 60 * 1000)) return NextResponse.json({ error: 'Muitas denúncias em pouco tempo.' }, { status: 429 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Escolha um motivo.' }, { status: 400 });

  const [report] = await sql`select id, status from reports where id = ${id}`;
  if (!report || report.status !== 'publicado') return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });

  const hash = await ipHash(ip);
  const [dup] = await sql`select 1 from report_flags where report_id = ${id} and ip_hash = ${hash} and resolved_at is null`;
  if (!dup) await sql`insert into report_flags ${sql({ report_id: id, reason: parsed.data.reason, details: parsed.data.details || null, ip_hash: hash })}`;

  const [{ n }] = await sql`select count(*)::int as n from report_flags where report_id = ${id} and resolved_at is null`;
  let held = false;
  if (n >= AUTO_HIDE_AFTER) {
    await sql`update reports set status = 'retido' where id = ${id} and status = 'publicado'`;
    await sql`insert into moderation_log ${sql({ report_id: id, action: 'auto_retido', reason: `${n} denúncias abertas` })}`;
    held = true;
  }
  return NextResponse.json({ ok: true, held });
}
