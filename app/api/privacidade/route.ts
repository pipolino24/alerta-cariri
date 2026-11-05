import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { pedidoInput } from '@/lib/privacidade-schema';
import { chaveIp, clientIp, limited } from '@/lib/rate-limit';
import { lerJson } from '@/lib/corpo';

// Pedido de privacidade (LGPD, art. 18). Cai na aba Privacidade do painel.
// O texto não passa pelo filtro de conteúdo: aqui a pessoa precisa poder
// escrever o próprio nome e o próprio e-mail para ser identificada.
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (limited(`privacidade:${chaveIp(ip)}`, 5, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitos pedidos em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }
  const parsed = pedidoInput.safeParse(await lerJson(req));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      { status: 400 },
    );
  }
  const { website: _isca, ...d } = parsed.data;
  void _isca;
  // limite que vale entre instâncias, contado no banco e pela mesma chave do resto do
  // site (no IPv6, o /64 inteiro): trocar de endereço dentro do bloco não zera a conta
  const recentes = await sql`select ip from privacy_requests where created_at > now() - interval '1 hour'`;
  const n = recentes.filter((r) => r.ip && chaveIp(r.ip) === chaveIp(ip)).length;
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
