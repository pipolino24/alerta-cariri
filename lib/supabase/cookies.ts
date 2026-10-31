// Cookies da sessão do Supabase. A sessão fica em cookie httpOnly: nenhum JavaScript da
// página lê o token, então nem um XSS que escapasse leva a sessão de quem está logado.
// Todo login, cadastro, saída e troca de senha passa pelas rotas /api/auth/*.
export const OPCOES_SESSAO = {
  secure: process.env.NODE_ENV === 'production', // nunca viaja por HTTP sem criptografia
  sameSite: 'lax' as const,
  path: '/',
  httpOnly: true,
};

// Marca sem segredo nenhum ("1"), legível pelo navegador, só para o cabeçalho saber se
// mostra "Entrar" ou "Minha conta". Ela não abre nada: quem decide é o servidor.
export const COOKIE_MARCA = 'ac-sessao';
export const ehCookieDeSessao = (nome: string) => /^sb-.+-auth-token(\.\d+)?$/.test(nome);

// Diante dos cookies que o Supabase está gravando, como fica a marca: acesa se gravou
// sessão, apagada se limpou, null se a lista nem mexe em sessão.
export function marcaPara(lista: { name: string; value: string }[]) {
  const sessao = lista.filter((c) => ehCookieDeSessao(c.name));
  if (!sessao.length) return null;
  const ligada = sessao.some((c) => c.value);
  return {
    name: COOKIE_MARCA,
    value: ligada ? '1' : '',
    options: { path: '/', sameSite: 'lax' as const, secure: OPCOES_SESSAO.secure, httpOnly: false, maxAge: ligada ? 400 * 24 * 60 * 60 : 0 },
  };
}
