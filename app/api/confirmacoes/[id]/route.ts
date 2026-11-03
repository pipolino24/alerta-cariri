import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { chaveIp, clientIp, foraDoBrasil, limited, redeHash } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';

// "Eu também vi ou soube disso": confirmação anônima de um relato publicado.
// Uma por rede; caso sensível não recebe (um número ali chamaria atenção justo
// para o que o mapa mais protege).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Relato inválido' }, { status: 400 });
  if (foraDoBrasil(req)) return NextResponse.json({ error: 'Só dá para confirmar de uma conexão do Brasil.' }, { status: 403 });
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
  // por rede (/24 no IPv4, /48 no IPv6), como os votos: trocar de IP no 4G não soma de novo
  const hash = await redeHash(ip);
  // mesmo limite entre instâncias da Vercel, contado no banco
  const [{ recentes }] = await sql`select count(*)::int as recentes from report_confirmations where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  // a conta agora é por rede (várias pessoas no mesmo provedor): o mesmo teto dos votos
  if (recentes >= 60) return NextResponse.json({ error: 'Muitas confirmações em pouco tempo.' }, { status: 429 });
  // `nova`: a confirmação contou agora. Falso quando esta rede já tinha confirmado (vizinhos no mesmo
  // provedor, ou quem já tocou no balão): a tela diz isso, em vez de "soma ao relato"
  const novas = await sql`insert into report_confirmations ${sql({ report_id: id, ip_hash: hash })} on conflict do nothing returning report_id`;
  const [{ n }] = await sql`select count(*)::int as n from report_confirmations where report_id = ${id}`;
  return NextResponse.json({ n, nova: novas.length > 0 }, { headers: { 'Cache-Control': 'private, no-store' } });
}
