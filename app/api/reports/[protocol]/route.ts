import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { clientKey, limited } from '@/lib/rate-limit';

// Consulta de andamento por protocolo (relato sem conta).
export async function GET(req: Request, { params }: { params: Promise<{ protocol: string }> }) {
  // Limite contra varredura de protocolos.
  if (limited(`protocolo:${clientKey(req)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const { protocol } = await params;
  const [r] = await sql`select protocol, status, created_at, moderated_at from reports where protocol = ${protocol.toUpperCase()}`;
  if (!r) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json(r);
}
