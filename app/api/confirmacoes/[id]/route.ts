import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { chaveIp, clientIp, ipHash, limited } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';

// "Eu também vi ou soube disso": confirmação anônima de um relato publicado.
// Uma por conexão; caso sensível não recebe (um número ali chamaria atenção justo
// para o que o mapa mais protege).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  const ip = clientIp(req);
  if (limited(`confirma:${chaveIp(ip)}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas confirmações em pouco tempo.' }, { status: 429 });
  }
  const [r] = await sql`
    select p.sensitive from public_reports p where p.id = ${id}`;
  if (!r || r.sensitive) return NextResponse.json({ error: 'Relato não encontrado' }, { status: 404 });
  // Não há exceção para "o próprio relato": qualquer diferença (resposta, contagem que
  // não sobe) dizia a quem divide o Wi-Fi ou o celular quem enviou. O custo é uma
  // confirmação a mais, no máximo, por relato.
  const hash = await ipHash(ip);
  // mesmo limite entre instâncias da Vercel, contado no banco
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_confirmations where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  if (recentes >= 20) return NextResponse.json({ error: 'Muitas confirmações em pouco tempo.' }, { status: 429 });
  await sql`insert into report_confirmations ${sql({ report_id: id, ip_hash: hash })} on conflict do nothing`;
  const [{ n }] = await sql`select count(*)::int as n from report_confirmations where report_id = ${id}`;
  return NextResponse.json({ n }, { headers: { 'Cache-Control': 'private, no-store' } });
}
