import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { SUBTIPOS_SENSIVEIS_SQL } from '@/lib/categories';
import { clientIp, limited, redeIp } from '@/lib/rate-limit';
import { hojeNoCrato, isIsoDate } from '@/lib/report-schema';
import { FORMATO_PROTOCOLO } from '@/lib/uuid';
import { lerJson } from '@/lib/corpo';

// Consulta de andamento por protocolo (relato sem conta).
export async function GET(req: Request, { params }: { params: Promise<{ protocol: string }> }) {
  // Limite contra varredura de protocolos, pela rede: no IPv6 trocar de endereço é de graça.
  if (limited(`protocolo:${redeIp(clientIp(req))}`, 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const { protocol } = await params;
  // "%00" chegava ao banco e virava erro 500. Mais largo que FORMATO_PROTOCOLO: os de demonstração também têm consulta
  if (!/^AC-[0-9A-Z]{4,20}$/.test(protocol.toUpperCase())) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  // nada sobre boletim aqui: quem achasse um protocolo alheio saberia se a pessoa foi à polícia
  // caso sensível: só o mês, como no mapa. O protocolo vazado não diz em que dia a vítima relatou
  const [r] = await sql`
    select protocol, status, area, s.so_mes,
      case when s.so_mes then date_trunc('month', created_at, 'America/Fortaleza') else created_at end as created_at,
      case when s.so_mes then date_trunc('month', coalesce(moderated_at, removed_at), 'America/Fortaleza') else coalesce(moderated_at, removed_at) end as moderated_at,
      case when area = 'seguranca' then null else resolvido_em::text end as resolvido_em,
      case when area = 'seguranca' then null else resolvido_por end as resolvido_por,
      case when area = 'seguranca' then null else comunicado end as comunicado
    from reports, lateral (select sensitive_lock or category = 'sexual' or subtype = any(${SUBTIPOS_SENSIVEIS_SQL}) as so_mes) s
    where protocol = ${protocol.toUpperCase()}`;
  if (!r) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
}

// Quem tem o protocolo atualiza o próprio relato, sempre num sentido só que não esconde
// nada de ninguém:
// - crime: "registrei o boletim depois". Só vai para "sim": quem achasse um protocolo
//   alheio só conseguiria marcar como registrado, e a subnotificação acompanha o depois.
// - serviço público: "já foi resolvido" (com a data) ou "voltou a acontecer". O ponto
//   continua no mapa nos dois casos, só muda de estado.
// - serviço público: "já avisei o órgão". Só vai para "sim", como o boletim.
const pedido = z.union([
  z.object({ police_report: z.literal('sim') }),
  z.object({ comunicado: z.literal('sim') }),
  z.object({ situacao: z.enum(['resolvido', 'aberto']), resolvido_em: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
]);

export async function PATCH(req: Request, { params }: { params: Promise<{ protocol: string }> }) {
  if (limited(`protocoloBo:${redeIp(clientIp(req))}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const { protocol } = await params;
  const p = protocol.toUpperCase();
  const d = pedido.safeParse(await lerJson(req));
  if (!FORMATO_PROTOCOLO.test(p) || !d.success) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });
  let rows;
  if ('police_report' in d.data) {
    rows = await sql`update reports set police_report = 'sim' where protocol = ${p} and area = 'seguranca' returning protocol`;
  } else if ('comunicado' in d.data) {
    rows = await sql`update reports set comunicado = 'sim' where protocol = ${p} and area <> 'seguranca' returning protocol`;
  } else if ((await sql`select 1 from reports where protocol = ${p} and resolvido_por = 'moderacao'`).length) {
    return NextResponse.json({ error: 'A moderação já marcou este relato como resolvido.' }, { status: 409 });
  } else if (d.data.situacao === 'resolvido') {
    const quando = d.data.resolvido_em ?? hojeNoCrato();
    if (!isIsoDate(quando) || quando > hojeNoCrato()) return NextResponse.json({ error: 'Data inválida' }, { status: 400 });
    rows = await sql`
      update reports set resolvido_em = greatest(${quando}::date, occurred_on), resolvido_por = 'autor', ainda_acontece = 'nao'
      where protocol = ${p} and area <> 'seguranca' returning protocol`;
  } else {
    rows = await sql`
      update reports set resolvido_em = null, resolvido_por = null, ainda_acontece = 'sim'
      where protocol = ${p} and area <> 'seguranca' returning id, protocol`;
    // votos antigos de "resolvido" fechariam de novo o que quem relatou acabou de reabrir
    if (rows.length) await sql`delete from report_status_votes where report_id = ${rows[0].id}`;
  }
  if (!rows.length) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
