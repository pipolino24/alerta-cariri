import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';

// Destinos aceitos depois do link: nada de "next" livre, que viraria redirecionamento aberto.
const DESTINOS = new Set(['/nova-senha', '/conta']);
const TIPOS = new Set<EmailOtpType>(['recovery', 'signup', 'email', 'email_change', 'invite', 'magiclink']);

// Onde caem os links dos e-mails do Supabase (senha nova, confirmação de cadastro).
//   ?code=…              link padrão (PKCE): só funciona no navegador que pediu o e-mail,
//                        então troca direto por uma sessão
//   ?token_hash=…&type=… modelo com {{ .TokenHash }}: funciona em qualquer aparelho. Por
//                        isso NÃO entra no GET: vai para uma página com "Continuar", que
//                        manda um POST daqui mesmo. Sem isso, alguém mandava o link da
//                        PRÓPRIA conta e a vítima relatava logada nela sem perceber; e o
//                        antivírus de e-mail que abre links sozinho gastava o token.
const destinoDe = (next: string | null, type: string | null) =>
  next && DESTINOS.has(next) ? next : type === 'recovery' ? '/nova-senha' : '/conta';
const falhou = (destino: string) => (destino === '/nova-senha' ? '/entrar/recuperar?link=invalido' : '/entrar');

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const type = q.get('type');
  const destino = destinoDe(q.get('next'), type);
  const url = req.nextUrl.clone();
  url.search = '';

  const tokenHash = q.get('token_hash');
  if (tokenHash) {
    url.pathname = '/entrar/confirmar';
    url.searchParams.set('token_hash', tokenHash);
    if (type) url.searchParams.set('type', type);
    url.searchParams.set('next', destino);
    return NextResponse.redirect(url);
  }

  const code = q.get('code');
  const ok = !!code && !(await (await supabaseServer()).auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(new URL(ok ? destino : falhou(destino), req.nextUrl.origin));
}

// O "Continuar" da página /entrar/confirmar. Só aceita pedido do próprio site.
export async function POST(req: NextRequest) {
  const site = req.headers.get('sec-fetch-site');
  const origem = req.headers.get('origin');
  const hostOrigem = (() => { try { return origem ? new URL(origem).host : null; } catch { return ''; } })();
  if ((site && site !== 'same-origin') || (hostOrigem !== null && hostOrigem !== req.nextUrl.host)) {
    return NextResponse.json({ error: 'Pedido de outro site recusado.' }, { status: 403 });
  }
  if (!(req.headers.get('content-type') ?? '').startsWith('application/json')) {
    return NextResponse.json({ error: 'Formato de pedido não aceito.' }, { status: 415 });
  }
  const b = (await req.json().catch(() => null)) as { token_hash?: unknown; type?: unknown; next?: unknown } | null;
  const type = typeof b?.type === 'string' ? (b.type as EmailOtpType) : null;
  const destino = destinoDe(typeof b?.next === 'string' ? b.next : null, type);
  if (typeof b?.token_hash !== 'string' || !b.token_hash || !type || !TIPOS.has(type)) {
    return NextResponse.json({ destino: falhou(destino) }, { status: 400 });
  }
  const { error } = await (await supabaseServer()).auth.verifyOtp({ token_hash: b.token_hash, type });
  return NextResponse.json({ destino: error ? falhou(destino) : destino }, { status: error ? 400 : 200 });
}
