import { sql } from '@/lib/db';
import { clientKey, limited } from '@/lib/rate-limit';
import { ehUuid } from '@/lib/uuid';

// Foto pública: só aprovada, e só de relato que está no ar (public_reports). Cache curto
// na CDN para uma foto retirada sumir em minutos.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // cada ?x=1 seria um endereço novo para a CDN: a foto inteira sairia do banco a cada pedido
  if (!ehUuid(id) || new URL(req.url).search) return new Response('Foto não encontrada', { status: 404 });
  if (limited(`foto:${clientKey(req)}`, 120, 60_000)) return new Response('Muitos pedidos', { status: 429 });
  const [f] = await sql`
    select p.dados from report_photos p join public_reports v on v.id = p.report_id
    where p.id = ${id} and p.status = 'aprovada' and p.dados is not null and not v.sensitive`;
  if (!f) return new Response('Foto não encontrada', { status: 404 });
  return new Response(new Uint8Array(f.dados), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=60, s-maxage=120', // retirada ou corrigida, some em até 2 minutos
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
