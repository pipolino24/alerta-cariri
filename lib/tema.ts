// Tema claro/escuro escolhido no botão. Fica num cookie (não no localStorage) para o
// servidor já entregar o <html data-theme> certo: sem script no <head> e sem a página
// piscar escura antes de clarear. Sem cookie, o CSS segue o tema do aparelho.
export const CHAVE_TEMA = 'ac-tema';
export const ehTema = (v: unknown): v is 'light' | 'dark' => v === 'light' || v === 'dark';
