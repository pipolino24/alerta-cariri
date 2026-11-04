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
  const votos = await sql`
    update report_status_votes set ip_hash = 'expurgado:' || gen_random_uuid()
    where created_at < ${corte} and ip_hash not like 'expurgado:%'
    returning 1`;
  // Fotos: o código do IP segue o prazo de 12 meses. Material ilegal em quarentena fica
  // 6 meses (o necessário para a comunicação às autoridades) e depois some de vez.
  // Foto que ninguém moderou em 60 dias, ou de relato tirado do ar, também sai.
  const fotos = await sql`
    update report_photos set ip_hash = 'expurgado:' || gen_random_uuid()
    where created_at < ${corte} and ip_hash not like 'expurgado:%'
    returning 1`;
  const apagadas = await sql`
    delete from report_photos p
    where (p.status = 'quarentena' and p.moderado_em < now() - interval '6 months')
       or (p.status = 'pendente' and p.created_at < now() - interval '60 days')
       or (p.status <> 'quarentena' and exists (select 1 from reports r where r.id = p.report_id and r.status = 'removido' and r.removed_at < now() - interval '30 days'))
    returning 1`;
  // Relato tirado do ar: o texto ficou para explicar a decisão, e a política promete um prazo. Depois dele sai
  // inteiro (fotos, denúncias e votos em cascata). Com foto em quarentena fica: é prova, e sai quando ela sair.
  const fora = sql`status = 'removido' and removed_at < ${corte} and not exists (select 1 from report_photos p where p.report_id = reports.id and p.status = 'quarentena')`;
  await sql`update moderation_log set reason = null where report_id in (select id from reports where ${fora})`;
  const removidos = await sql`delete from reports where ${fora} returning 1`;

  return NextResponse.json({
    meses: MESES, removidos: removidos.length, relatos: relatos.length, denuncias: denuncias.length, confirmacoes: confirmacoes.length, pedidos: pedidos.length,
    votos: votos.length, fotos: fotos.length, fotos_apagadas: apagadas.length,
  });
}
