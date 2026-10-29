import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';

const MESES = 12; // prazo prometido na política de privacidade

// Apaga IP e dados do aparelho depois do prazo de guarda. O relato em si fica:
// só os dados técnicos, que existem para apurar abuso, têm prazo.
// Roda pelo cron da Vercel (ver vercel.json), autenticado por CRON_SECRET.
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  // Sem segredo configurado a rota fica fechada: melhor não rodar do que rodar aberta.
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const corte = sql`now() - (${MESES} || ' months')::interval`;
  const relatos = await sql`
    update reports set ip = null, ip_hash = null, device = '{}'::jsonb
    where created_at < ${corte} and (ip is not null or ip_hash is not null or device <> '{}'::jsonb)
    returning 1`;
  const denuncias = await sql`
    update report_flags set ip = null, device = '{}'::jsonb
    where created_at < ${corte} and (ip is not null or device <> '{}'::jsonb)
    returning 1`;

  return NextResponse.json({ meses: MESES, relatos: relatos.length, denuncias: denuncias.length });
}
