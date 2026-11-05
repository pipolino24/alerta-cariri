import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { ehUuid } from '@/lib/uuid';
import { MAX_BYTES, TIPOS_ACEITOS, reprocessar } from '@/lib/fotos';
import { lerJson } from '@/lib/corpo';

// A imagem para o moderador (qualquer status que ainda tenha bytes).
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return new Response('Não encontrada', { status: 404 });
  const [f] = await sql`select dados from report_photos where id = ${id} and dados is not null`;
  if (!f) return new Response('Não encontrada', { status: 404 });
  return new Response(new Uint8Array(f.dados), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

const acao = z.object({ acao: z.enum(['aprovar', 'recusar', 'quarentena']), motivo: z.string().trim().max(300).optional() });

// aprovar: aparece na ficha. recusar: apaga os bytes e bloqueia o mesmo arquivo.
// quarentena: material ilegal. Some de tudo, os bytes ficam guardados sob sigilo para a
// comunicação às autoridades (ECA Digital) e o expurgo apaga depois de 6 meses.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Foto inválida' }, { status: 400 });
  const d = acao.safeParse(await lerJson(req));
  if (!d.success) return NextResponse.json({ error: 'Ação inválida' }, { status: 400 });
  const status = { aprovar: 'aprovada', recusar: 'recusada', quarentena: 'quarentena' }[d.data.acao];
  const [f] = await sql`
    update report_photos set status = ${status}, motivo = ${d.data.motivo ?? null}, moderado_em = now(), moderado_por = ${auth.admin.id},
      dados = case when ${status} = 'recusada' then null else dados end
    where id = ${id} and status <> 'quarentena' and (dados is not null or ${status} <> 'aprovada')
    returning report_id, hash`;
  if (!f) return NextResponse.json({ error: 'Foto não encontrada, em quarentena ou já apagada' }, { status: 404 });
  if (status !== 'aprovada') {
    await sql`insert into fotos_bloqueadas ${sql({ hash: f.hash, motivo: d.data.motivo ?? status })} on conflict do nothing`;
  }
  await sql`insert into moderation_log ${sql({ report_id: f.report_id, action: `foto_${d.data.acao}`, reason: d.data.motivo ?? null, admin_id: auth.admin.id })}`;
  return NextResponse.json({ ok: true });
}

// Versão corrigida pelo moderador (rosto, placa ou documento borrado no painel, ou um
// arquivo editado fora). Regravada no servidor como qualquer foto; ?aprovar=1 já publica.
// O arquivo de antes (com o rosto) entra na lista de bloqueio: não volta pelo envio comum.
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!ehUuid(id)) return NextResponse.json({ error: 'Foto inválida' }, { status: 400 });
  if (!TIPOS_ACEITOS.has((req.headers.get('content-type') ?? '').split(';')[0])) return NextResponse.json({ error: 'Envie JPG, PNG ou WEBP.' }, { status: 415 });
  const bruto = Buffer.from(await req.arrayBuffer());
  if (!bruto.length || bruto.length > MAX_BYTES) return NextResponse.json({ error: 'Imagem vazia ou grande demais (máximo 2 MB).' }, { status: 413 });
  let foto;
  try {
    foto = await reprocessar(bruto);
  } catch {
    return NextResponse.json({ error: 'Não deu para abrir essa imagem.' }, { status: 415 });
  }
  const aprovar = new URL(req.url).searchParams.get('aprovar') === '1';
  const [antes] = await sql`select hash, report_id, status from report_photos where id = ${id}`;
  if (!antes) return NextResponse.json({ error: 'Foto não encontrada' }, { status: 404 });
  // Só foto pendente ou aprovada é editada. A condição vai no próprio UPDATE: se outro moderador
  // recusou ou pôs em quarentena enquanto este editava, nada muda (antes a recusada voltava ao ar).
  const [feito] = await sql`
    update report_photos set dados = ${foto.dados}, largura = ${foto.largura}, altura = ${foto.altura}, bytes = ${foto.bytes}, hash = ${foto.hash},
      status = case when ${aprovar} then 'aprovada' else status end, moderado_em = now(), moderado_por = ${auth.admin.id}
    where id = ${id} and status in ('pendente', 'aprovada') returning id`;
  if (!feito) return NextResponse.json({ error: 'Esta foto foi recusada ou posta em quarentena por outra pessoa enquanto você editava.' }, { status: 409 });
  if (antes.hash !== foto.hash) {
    await sql`insert into fotos_bloqueadas ${sql({ hash: antes.hash, motivo: 'substituída por versão editada' })} on conflict do nothing`;
  }
  await sql`insert into moderation_log ${sql({ report_id: antes.report_id, action: aprovar ? 'foto_editada_aprovada' : 'foto_editada', admin_id: auth.admin.id })}`;
  return NextResponse.json({ ok: true, largura: foto.largura, altura: foto.altura });
}
