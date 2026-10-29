import { NextResponse } from 'next/server';
import { isCepError, lookupCep } from '@/lib/cep-lookup';

export async function GET(req: Request) {
  const r = await lookupCep(new URL(req.url).searchParams.get('cep') ?? '');
  if (isCepError(r)) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r, { headers: { 'Cache-Control': 'public, max-age=86400' } });
}
