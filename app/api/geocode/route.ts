import { NextResponse } from 'next/server';
import { isCepError, lookupCep } from '@/lib/cep-lookup';
import { clientIp, limited } from '@/lib/rate-limit';

// Consulta de CEP. Tem limite por IP porque repassa chamadas para serviços externos
// (BrasilAPI e Nominatim), que bloqueiam quem abusa.
export async function GET(req: Request) {
  if (limited(`geocode:${clientIp(req)}`, 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas de CEP em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const r = await lookupCep(new URL(req.url).searchParams.get('cep') ?? '');
  if (isCepError(r)) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r, { headers: { 'Cache-Control': 'public, max-age=86400' } });
}
