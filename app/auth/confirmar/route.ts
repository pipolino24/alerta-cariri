import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseServer } from '@/lib/supabase/server';

// Destinos aceitos depois do link: nada de "next" livre, que viraria redirecionamento aberto.
const DESTINOS = new Set(['/nova-senha', '/conta']);
const TIPOS = new Set<EmailOtpType>(['recovery', 'signup', 'email', 'email_change', 'invite', 'magiclink']);

// Onde caem os links dos e-mails do Supabase (senha nova, confirmação de cadastro).
// Troca o que veio no link por uma sessão e segue para a página certa.
//   ?code=…              link padrão (PKCE): só funciona no navegador que pediu o e-mail
//   ?token_hash=…&type=… modelo de e-mail com {{ .TokenHash }}: funciona em qualquer aparelho
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const next = q.get('next') ?? '';
  const destino = DESTINOS.has(next) ? next : q.get('type') === 'recovery' ? '/nova-senha' : '/conta';
  const sb = await supabaseServer();
  const code = q.get('code');
  const tokenHash = q.get('token_hash');
  const type = q.get('type') as EmailOtpType | null;

  let ok = false;
  if (tokenHash && type && TIPOS.has(type)) ok = !(await sb.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  else if (code) ok = !(await sb.auth.exchangeCodeForSession(code)).error;

  const url = req.nextUrl.clone();
  url.search = '';
  if (ok) url.pathname = destino;
  else if (destino === '/nova-senha') {
    url.pathname = '/entrar/recuperar';
    url.searchParams.set('link', 'invalido');
  } else url.pathname = '/entrar';
  return NextResponse.redirect(url);
}
