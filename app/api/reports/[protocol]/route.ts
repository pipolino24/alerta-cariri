import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';

// Consulta de andamento por protocolo (relato sem conta).
export async function GET(_: Request, { params }: { params: Promise<{ protocol: string }> }) {
  const { protocol } = await params;
  const [r] = await sql`select protocol, status, created_at, moderated_at from reports where protocol = ${protocol.toUpperCase()}`;
  if (!r) return NextResponse.json({ error: 'Protocolo não encontrado' }, { status: 404 });
  return NextResponse.json(r);
}
