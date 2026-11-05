import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { MAX_BYTES, MAX_POR_DIA, MAX_POR_RELATO, TETO_BANCO, TIPOS_ACEITOS, reprocessar, sha256Texto } from '@/lib/fotos';
import { clientIp, clientKey, ipHash, limited } from '@/lib/rate-limit';
import { FORMATO_PROTOCOLO } from '@/lib/uuid';

const erro = (error: string, status: number) => NextResponse.json({ error }, { status });

// Uma foto por pedido, com a chave que o envio do relato devolveu (vale 30 minutos).
// A foto nasce escondida: só aparece depois de um moderador aprovar.
export async function POST(req: Request) {
  if (limited(`fotos:${clientKey(req)}`, 20, 60 * 60 * 1000)) return erro('Muitas fotos em pouco tempo.', 429);
  const protocolo = (req.headers.get('x-protocolo') ?? '').toUpperCase();
  const token = req.headers.get('x-fotos-token') ?? '';
  if (!FORMATO_PROTOCOLO.test(protocolo) || token.length < 20) return erro('Pedido inválido.', 400);
  if (!TIPOS_ACEITOS.has((req.headers.get('content-type') ?? '').split(';')[0])) return erro('Envie a foto em JPG, PNG ou WEBP.', 415);
  // tamanho declarado é só um aviso antecipado; a conta que vale é a dos bytes lidos, abaixo
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return erro('Foto grande demais.', 413);

  // disjuntor: as fotos dividem o banco com os relatos e não podem derrubá-los
  // bytes guardados de verdade (o tamanho da tabela não encolhe quando uma foto é recusada)
  const [{ tamanho }] = await sql`select coalesce(sum(bytes), 0)::bigint as tamanho from report_photos where dados is not null`;
  if (Number(tamanho) > TETO_BANCO) return erro('O envio de fotos está pausado. O relato foi recebido sem elas.', 507);

  const [r] = await sql`select id from reports where protocol = ${protocolo} and fotos_token = ${await sha256Texto(token)} and fotos_token_ate > now()`;
  if (!r) return erro('O prazo para mandar fotos deste relato acabou.', 403);
  const hash = await ipHash(clientIp(req));
  const [{ ja, hoje }] = await sql`select
      (select count(*)::int from report_photos where report_id = ${r.id}) as ja,
      (select count(*)::int from report_photos where ip_hash = ${hash} and created_at > now() - interval '1 day') as hoje`;
  if (ja >= MAX_POR_RELATO) return erro(`No máximo ${MAX_POR_RELATO} fotos por relato.`, 409);
  if (hoje >= MAX_POR_DIA) return erro('Limite de fotos do dia atingido.', 429);

  // conta os bytes de verdade: o cabeçalho pode mentir
  const bruto = Buffer.from(await req.arrayBuffer());
  if (bruto.length > MAX_BYTES) return erro('Foto grande demais.', 413);
  let foto;
  try {
    foto = await reprocessar(bruto);
  } catch {
    return erro('Não deu para abrir essa imagem. Tente outra foto, em JPG.', 415);
  }
  const [bloqueada] = await sql`select 1 from fotos_bloqueadas where hash = ${foto.hash}`;
  if (bloqueada) return erro('Esta foto não pode ser enviada.', 422);
  // A ordem é contada na hora de gravar. Pedidos em paralelo com a mesma chave calculam a
  // mesma ordem: o índice único (relato, ordem) recusa o segundo, e o check 0–3 impede a
  // quinta foto (migração 0018). Sem transação: no pooler em modo transação, transação
  // com pedidos em paralelo travava a conexão (ver lib/db.ts).
  // resposta perdida no 3G: repetir o envio não grava a mesma foto duas vezes
  const [repetida] = await sql`select ordem from report_photos where report_id = ${r.id} and hash = ${foto.hash}`;
  if (repetida) return NextResponse.json({ ok: true, ordem: repetida.ordem }, { status: 200, headers: { 'Cache-Control': 'private, no-store' } });
  const [d] = await sql`select count(*)::int as ja from report_photos where report_id = ${r.id}`;
  if (d.ja >= MAX_POR_RELATO) return erro(`No máximo ${MAX_POR_RELATO} fotos por relato.`, 409);
  try {
    await sql`insert into report_photos ${sql({ report_id: r.id, ordem: d.ja, ip_hash: hash, ...foto })}`;
  } catch (e) {
    const codigo = (e as { code?: string }).code;
    if (codigo === '23505' || codigo === '23514') return erro('Outra foto chegou junto. Mande esta de novo.', 409);
    throw e;
  }
  return NextResponse.json({ ok: true, ordem: d.ja }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}
