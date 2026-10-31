import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { sql } from '@/lib/db';

// Comparação em tempo constante: `!==` para no primeiro caractere diferente.
const igual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const MESES = 12; // prazo prometido na política de privacidade

// Apaga IP e dados do aparelho depois do prazo de guarda. O relato em si fica:
// só os dados técnicos, que existem para apurar abuso, têm prazo.
// Roda pelo cron da Vercel (ver vercel.json), autenticado por CRON_SECRET.
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  // Sem segredo configurado a rota fica fechada: melhor não rodar do que rodar aberta.
  if (!segredo || !igual(req.headers.get('authorization') ?? '', `Bearer ${segredo}`)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const corte = sql`now() - (${MESES} || ' months')::interval`;
  const relatos = await sql`
    update reports set ip = null, ip_hash = null, device = '{}'::jsonb, device_hash = null
    where created_at < ${corte} and (ip is not null or ip_hash is not null or device <> '{}'::jsonb or device_hash is not null)
    returning 1`;
  const denuncias = await sql`
    update report_flags set ip = null, ip_hash = null, device = '{}'::jsonb, device_hash = null
    where created_at < ${corte} and (ip is not null or ip_hash is not null or device <> '{}'::jsonb or device_hash is not null)
    returning 1`;
  // confirmação: o código do IP vira um valor aleatório, para a contagem do relato ficar igual
  const confirmacoes = await sql`
    update report_confirmations set ip_hash = 'expurgado:' || gen_random_uuid()
    where created_at < ${corte} and ip_hash not like 'expurgado:%'
    returning 1`;
  const pedidos = await sql`
    update privacy_requests set ip = null where created_at < ${corte} and ip is not null returning 1`;

  return NextResponse.json({
    meses: MESES, relatos: relatos.length, denuncias: denuncias.length, confirmacoes: confirmacoes.length, pedidos: pedidos.length,
  });
}
