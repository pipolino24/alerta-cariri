import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sql } from '@/lib/db';
import { clientKey, limited } from '@/lib/rate-limit';

const FORMATO = /^AC-[0-9A-F]{8}$/;

// Consulta de andamento por protocolo (relato sem conta).
export async function GET(req: Request, { params }: { params: Promise<{ protocol: string }> }) {
  // Limite contra varredura de protocolos.
  if (limited(`protocolo:${clientKey(req)}`, 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const { protocol } = await params;
  // nada sobre boletim aqui: quem achasse um protocolo alheio saberia se a pessoa foi à polícia
  const [r] = await sql`select protocol, status, created_at, moderated_at from reports where protocol = ${protocol.toUpperCase()}`;
  if (!r) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
}

// "Registrei o boletim depois": quem tem o protocolo avisa que foi à polícia. Só vai
// para "sim", nunca volta: quem achasse um protocolo alheio só conseguiria marcar
// como registrado, e a subnotificação passa a acompanhar o que acontece depois do relato.
const pedido = z.object({ police_report: z.literal('sim') });

export async function PATCH(req: Request, { params }: { params: Promise<{ protocol: string }> }) {
  if (limited(`protocoloBo:${clientKey(req)}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const { protocol } = await params;
  const p = protocol.toUpperCase();
  if (!FORMATO.test(p) || !pedido.safeParse(await req.json().catch(() => null)).success) {
    return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });
  }
  const rows = await sql`update reports set police_report = 'sim' where protocol = ${p} returning protocol`;
  if (!rows.length) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
