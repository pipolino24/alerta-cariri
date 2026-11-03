import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { hojeNoCrato } from '@/lib/report-schema';
import { chaveIp, clientIp, foraDoBrasil, limited, redeHash } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';

const pedido = z.object({ voto: z.enum(['aberto', 'resolvido']) });

// "Ainda está assim" / "Já foi resolvido": quem passa pelo lugar atualiza o relato de
// serviço público. Um voto por rede (IPv4 /24, IPv6 /48; trocar de ideia substitui o voto). Com três
// "resolvido" e dois a mais que "aberto", o ponto passa a resolvido (uma pessoa sozinha, no Wi-Fi e
// no 4G, não fecha a reclamação de ninguém); a maioria virando de novo reabre. A palavra de quem relatou (pelo protocolo) e a da moderação não são desfeitas aqui.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = pedido.safeParse(await req.json().catch(() => null));
  if (!ehUuid(id) || !d.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });
  const ip = clientIp(req);
  if (limited(`situacao:${chaveIp(ip)}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos votos em pouco tempo.' }, { status: 429 });
  }
  // VPN e servidor fora do país não votam sobre a rua de ninguém aqui
  if (foraDoBrasil(req)) return NextResponse.json({ error: 'Só dá para atualizar de uma conexão do Brasil.' }, { status: 403 });
  const [r] = await sql`select area from public_reports where id = ${id}`;
  if (!r || r.area === 'seguranca') return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
  const hash = await redeHash(ip);
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_status_votes where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  if (recentes >= 60) return NextResponse.json({ error: 'Muitos votos em pouco tempo.' }, { status: 429 });
  await sql`
    insert into report_status_votes ${sql({ report_id: id, ip_hash: hash, voto: d.data.voto })}
    on conflict (report_id, ip_hash) do update set voto = excluded.voto, created_at = now()`;
  // Contagem e estado no mesmo comando: dois votos ao mesmo tempo não gravam um estado
  // calculado com a contagem de antes. Sem transação (ver lib/db.ts).
  // Com margem: fecha quando "resolvido" tem 3 votos e 2 de vantagem; reabre só quando
  // "continua" passa à frente. Entre os dois, fica como estava (um voto não desfaz o fechamento).
  await sql`
    update reports r set
      resolvido_em = case when x.fecha or (not x.reabre and r.resolvido_por = 'comunidade') then coalesce(r.resolvido_em, ${hojeNoCrato()}::date) else null end,
      resolvido_por = case when x.fecha or (not x.reabre and r.resolvido_por = 'comunidade') then 'comunidade' else null end
    from (
      select c.res >= 3 and c.res - c.ab >= 2 as fecha, c.ab > c.res as reabre
      from (select count(*) filter (where voto = 'resolvido') as res, count(*) filter (where voto = 'aberto') as ab
            from report_status_votes where report_id = ${id}) c
    ) x
    where r.id = ${id} and (r.resolvido_por is null or r.resolvido_por = 'comunidade')`;
  const [v] = await sql`
    select count(*) filter (where voto = 'resolvido')::int as resolvido, count(*) filter (where voto = 'aberto')::int as aberto
    from report_status_votes where report_id = ${id}`;
  const [atual] = await sql`select resolvido_em::text from reports where id = ${id}`;
  return NextResponse.json(
    { votos_resolvido: v.resolvido, votos_aberto: v.aberto, resolvido_em: atual.resolvido_em },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
