import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { hojeNoCrato } from '@/lib/report-schema';
import { chaveIp, clientIp, foraDoBrasil, limited, redeHash } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';
import { chaveDoMesmoProblema } from '@/lib/padroes';
import { lerJson } from '@/lib/corpo';

const pedido = z.object({ voto: z.enum(['aberto', 'resolvido']) });

// "Ainda está assim" / "Já foi resolvido": quem passa pelo lugar atualiza o relato de
// serviço público. Um voto por rede (IPv4 /24, IPv6 /48; trocar de ideia substitui o voto). Com três
// "resolvido" e dois a mais que "aberto", o ponto passa a resolvido (uma pessoa sozinha, no Wi-Fi e
// no 4G, não fecha a reclamação de ninguém); a maioria virando de novo reabre. A palavra de quem relatou (pelo protocolo) e a da moderação não são desfeitas aqui.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = pedido.safeParse(await lerJson(req));
  if (!ehUuid(id) || !d.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });
  const ip = clientIp(req);
  if (limited(`situacao:${chaveIp(ip)}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos votos em pouco tempo.' }, { status: 429 });
  }
  // VPN e servidor fora do país não votam sobre a rua de ninguém aqui
  if (foraDoBrasil(req)) return NextResponse.json({ error: 'Só dá para atualizar de uma conexão do Brasil.' }, { status: 403 });
  // caso sensível também não recebe voto: "passou por lá?" é perguntar a estranhos sobre a casa de um paciente
  const [r] = await sql`select area, sensitive from public_reports where id = ${id}`;
  if (!r || r.area === 'seguranca' || r.sensitive) return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
  const hash = await redeHash(ip);
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_status_votes where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  if (recentes >= 60) return NextResponse.json({ error: 'Muitos votos em pouco tempo.' }, { status: 429 });
  await sql`
    insert into report_status_votes ${sql({ report_id: id, ip_hash: hash, voto: d.data.voto })}
    on conflict (report_id, ip_hash) do update set voto = excluded.voto, created_at = now()`;
  const [antes] = await sql`select resolvido_por from reports where id = ${id}`;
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
  // O mesmo poste (ou a mesma turma) relatado por três vizinhos são três relatos: o voto fecha um só, e a conta
  // seguia pelos outros, sem ninguém para fechar. Fechado pela comunidade, fecha os do mesmo problema relatados
  // até a data do conserto (ver chaveDoMesmoProblema). Quem relatou e a moderação não entram nisso.
  // Só no voto que FECHA: rodando a cada voto, refechava o relato que o próprio autor tinha acabado de reabrir.
  const [este] = await sql`select area, subtype, neighborhood, occurred_on::text, detalhes, protocol, resolvido_em::text, resolvido_por from reports where id = ${id}`;
  const fechouAgora = antes?.resolvido_por !== 'comunidade' && este.resolvido_por === 'comunidade' && este.resolvido_em;
  const chave = fechouAgora ? chaveDoMesmoProblema(este as never) : null;
  let tambem: string[] = [];
  if (chave) {
    const outros = await sql`
      select id, area, subtype, neighborhood, occurred_on::text, detalhes from reports
      where area = ${este.area} and status = 'publicado' and resolvido_em is null and id <> ${id} and occurred_on <= ${este.resolvido_em}::date`;
    tambem = outros.filter((o) => chaveDoMesmoProblema(o as never) === chave).map((o) => o.id as string);
    if (tambem.length) {
      await sql`update reports set resolvido_em = ${este.resolvido_em}::date, resolvido_por = 'comunidade' where id in ${sql(tambem)}`;
      // sem voto próprio, estes fecharam por tabela: o painel precisa dizer por quê
      await sql`insert into moderation_log ${sql(tambem.map((report_id) => ({ report_id, action: 'fechado_junto', reason: `mesmo problema de ${este.protocol}` })))}`;
    }
  }
  const [v] = await sql`
    select count(*) filter (where voto = 'resolvido')::int as resolvido, count(*) filter (where voto = 'aberto')::int as aberto
    from report_status_votes where report_id = ${id}`;
  const [atual] = await sql`select resolvido_em::text from reports where id = ${id}`;
  return NextResponse.json(
    { votos_resolvido: v.resolvido, votos_aberto: v.aberto, resolvido_em: atual.resolvido_em, tambem },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
