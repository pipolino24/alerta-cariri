import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { FLAG_REASON_IDS } from '@/lib/flags';
import { aparelhoHash, montarDispositivo } from '@/lib/device';
import { clientSignals } from '@/lib/device-schema';
import { chaveIp, clientIp, ipHash, limited, redeIp } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';

const AUTO_HIDE_AFTER = 3; // redes distintas que tiram o relato do ar até um admin olhar
const TETO_POR_HORA = 5; // relatos tirados do ar sozinhos, no site todo, por hora

const input = z.object({
  reason: z.enum(FLAG_REASON_IDS),
  details: z.string().trim().max(500).optional().default(''),
  device: clientSignals,
});

// Denúncia pública de um relato publicado (botão "Reportar" no popup do mapa).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const ip = clientIp(req);
  if (limited(`flag:${chaveIp(ip)}`, 10, 60 * 60 * 1000)) return NextResponse.json({ error: 'Muitas denúncias em pouco tempo.' }, { status: 429 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Escolha um motivo.' }, { status: 400 });

  const [report] = await sql`select id, status from reports where id = ${id}`;
  if (!report || report.status !== 'publicado') return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });

  // Limite que vale entre instâncias: denúncias deste IP na última hora, contadas no banco.
  // Quem derruba relatos verdadeiros em série faz isso denunciando muitos de uma vez.
  const hash = await ipHash(ip);
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_flags where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  if (recentes >= 10) return NextResponse.json({ error: 'Muitas denúncias em pouco tempo. Tente mais tarde.' }, { status: 429 });

  // Quem já denunciou este relato e viu o admin decidir mantê-lo não conta de novo:
  // senão as mesmas três pessoas derrubavam o relato toda vez que ele voltava.
  const [jaDecidida] = await sql`select 1 from report_flags where report_id = ${id} and ip_hash = ${hash} and resolution = 'mantido' limit 1`;
  if (jaDecidida) return NextResponse.json({ ok: true, held: false });

  // Inserção atômica: o índice único garante uma denúncia aberta por IP, mesmo com pedidos simultâneos.
  const aparelhoDenuncia = montarDispositivo(req, parsed.data.device);
  await sql`
    insert into report_flags ${sql({ report_id: id, reason: parsed.data.reason, details: parsed.data.details || null, ip, ip_hash: hash, device: sql.json(aparelhoDenuncia), device_hash: await aparelhoHash(aparelhoDenuncia) })}
    on conflict do nothing`;

  // Quantas PESSOAS diferentes: conta redes (IPv4 /24, IPv6 /48), não endereços, e só
  // conexões do Brasil. Sem isso, trocar de IP pelo celular ou por VPN bastava para
  // derrubar qualquer relato, inclusive o de uma vítima. Toda denúncia vai para a fila;
  // isto só decide se o relato sai do ar antes de alguém da moderação olhar.
  const abertas = await sql`select ip, device->>'paisIp' as pais from report_flags where report_id = ${id} and resolved_at is null`;
  const redes = new Set(abertas.filter((f) => f.ip && (!f.pais || f.pais === 'BR')).map((f) => redeIp(f.ip)));
  let held = false;
  if (redes.size >= AUTO_HIDE_AFTER) {
    // teto no site todo: uma enxurrada de denúncias não esvazia o mapa sozinha
    // só as retiradas por denúncia (o envio de relato também grava auto_retido)
    const [{ recentes: tirados }] = await sql`select count(*)::int as recentes from moderation_log
      where action = 'auto_retido' and reason like '%denunci%' and created_at > now() - interval '1 hour'`;
    if (tirados < TETO_POR_HORA) {
      const r = await sql`update reports set status = 'retido' where id = ${id} and status = 'publicado' returning id`;
      if (r.length) {
        await sql`insert into moderation_log ${sql({ report_id: id, action: 'auto_retido', reason: `${redes.size} redes distintas denunciaram` })}`;
        held = true;
      }
    }
  }
  return NextResponse.json({ ok: true, held });
}
