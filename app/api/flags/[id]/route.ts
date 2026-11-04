import { lerJson } from '@/lib/corpo';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql, transacao } from '@/lib/db';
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
  const parsed = input.safeParse(await lerJson(req));
  if (!parsed.success) return NextResponse.json({ error: 'Escolha um motivo.' }, { status: 400 });

  const [report] = await sql`select id, status from reports where id = ${id}`;
  if (!report || report.status !== 'publicado') return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });

  // Limite que vale entre instâncias: denúncias deste IP na última hora, contadas no banco.
  // Quem derruba relatos verdadeiros em série faz isso denunciando muitos de uma vez.
  const hash = await ipHash(ip);
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_flags where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  if (recentes >= 10) return NextResponse.json({ error: 'Muitas denúncias em pouco tempo. Tente mais tarde.' }, { status: 429 });

  // Quem já denunciou este relato e teve a denúncia decidida (mantido, ou acatado e depois restaurado)
  // não conta de novo: senão as mesmas três pessoas derrubavam o relato toda vez que ele voltava.
  const [jaDecidida] = await sql`select 1 from report_flags where report_id = ${id} and ip_hash = ${hash} and resolved_at is not null limit 1`;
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
  const abertas = await sql`select ip, device_hash, device->>'paisIp' as pais from report_flags where report_id = ${id} and resolved_at is null`;
  const doBrasil = abertas.filter((f) => f.ip && (!f.pais || f.pais === 'BR'));
  const redes = new Set(doBrasil.map((f) => redeIp(f.ip)));
  // e de aparelhos diferentes: uma pessoa no Wi-Fi, no IPv6 e no 4G soma três redes, mas é um aparelho só
  const aparelhos = new Set(doBrasil.map((f) => f.device_hash).filter(Boolean)).size;
  let held = false;
  if (redes.size >= AUTO_HIDE_AFTER && aparelhos >= AUTO_HIDE_AFTER) {
    // teto no site todo: uma enxurrada de denúncias não esvazia o mapa sozinha
    // só as retiradas por denúncia (o envio de relato também grava auto_retido)
    // contar e retirar sob a mesma trava: denúncias simultâneas liam o mesmo total e furavam o teto
    held = await transacao(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('auto-retido-denuncia'))`;
      const [{ recentes: tirados }] = await tx`select count(*)::int as recentes from moderation_log
        where action = 'auto_retido' and reason like '%denunci%' and created_at > now() - interval '1 hour'`;
      if (tirados >= TETO_POR_HORA) return false;
      // o que a moderação já publicou não cai sozinho: a denúncia vai para a fila e uma pessoa decide
      const r = await tx`update reports set status = 'retido' where id = ${id} and status = 'publicado' and moderated_at is null returning id`;
      if (!r.length) return false;
      await tx`insert into moderation_log ${tx({ report_id: id, action: 'auto_retido', reason: `${redes.size} redes distintas denunciaram` })}`;
      return true;
    });
  }
  return NextResponse.json({ ok: true, held });
}
