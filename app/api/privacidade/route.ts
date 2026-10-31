import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { pedidoInput } from '@/lib/privacidade-schema';
import { chaveIp, clientIp, limited } from '@/lib/rate-limit';

// Pedido de privacidade (LGPD, art. 18). Cai na aba Privacidade do painel.
// O texto não passa pelo filtro de conteúdo: aqui a pessoa precisa poder
// escrever o próprio nome e o próprio e-mail para ser identificada.
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (limited(`privacidade:${chaveIp(ip)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos pedidos em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const parsed = pedidoInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      { status: 400 },
    );
  }
  const { website: _isca, ...d } = parsed.data;
  void _isca;
  // limite que vale entre instâncias, contado no banco
  const [{ n }] = await sql`select count(*)::int as n from privacy_requests where ip = ${ip} and created_at > now() - interval '1 hour'`;
  if (n >= 5) return NextResponse.json({ error: 'Muitos pedidos em pouco tempo. Aguarde um instante.' }, { status: 429 });

  await sql`insert into privacy_requests ${sql({
    kind: d.kind,
    email: d.email,
    protocol: d.protocol || null,
    message: d.message || null,
    ip,
  })}`;
  return NextResponse.json({ ok: true }, { status: 201 });
}
