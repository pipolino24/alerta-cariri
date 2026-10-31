import { supabaseServer } from './supabase/server';

// A sessão aberta veio de um link de e-mail (recuperação, cadastro) há pouco? Aí a
// troca de senha dispensa a senha atual; senão, quem pegou o celular desbloqueado
// trocava a senha e trancava a dona do lado de fora.
const RECENTE_S = 15 * 60;
export async function veioDoLinkDoEmail() {
  const { data } = await (await supabaseServer()).auth.getSession();
  const token = data.session?.access_token;
  if (!token) return false;
  try {
    const p = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const agora = Date.now() / 1000;
    return (p.amr ?? []).some((a: { method?: string; timestamp?: number }) =>
      ['recovery', 'otp', 'magiclink', 'email/signup', 'invite'].includes(a.method ?? '') && agora - (a.timestamp ?? 0) < RECENTE_S);
  } catch {
    return false;
  }
}
