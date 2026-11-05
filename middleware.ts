import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { COOKIE_MARCA, OPCOES_SESSAO, ehCookieDeSessao, marcaPara } from '@/lib/supabase/cookies';

const ESCRITA = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SESSAO_INVALIDA = new Set(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'bad_jwt']);
const LIMITE_CORPO = 64 * 1024; // nenhum pedido legítimo do site passa de alguns KB
const LIMITE_FOTO = 2_000_000; // igual a MAX_BYTES de lib/fotos.ts

// Barreira de entrada das rotas /api que gravam alguma coisa.
//
// Sem ela, qualquer site na internet podia fazer o navegador de quem o visitava
// enviar relato e denúncia para cá (pedido "simples" com corpo text/plain não
// passa pela checagem de CORS do navegador). Cada visitante contava como um IP
// diferente: três visitas bastavam para tirar do ar qualquer relato do mapa, e um
// relato falso saía com o IP e o aparelho de um inocente.
function barrarEscritaDeFora(req: NextRequest) {
  // Navegadores modernos dizem de onde veio o pedido. Só aceita do próprio site
  // (ou digitado direto, "none").
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') {
    return NextResponse.json({ error: 'Pedido de outro site recusado.' }, { status: 403 });
  }
  // Navegadores antigos não mandam Sec-Fetch-Site, mas mandam Origin.
  const origem = req.headers.get('origin');
  if (origem) {
    let host = '';
    try {
      host = new URL(origem).host;
    } catch {
      host = '';
    }
    if (host !== req.nextUrl.host) return NextResponse.json({ error: 'Pedido de outro site recusado.' }, { status: 403 });
  }
  // Corpo só em JSON: text/plain e formulário são justamente o que escapa do CORS.
  // A única exceção é a foto do relato, que vai crua (image/*) e com teto próprio.
  // a foto do relato e a versão corrigida pelo moderador (rosto borrado, só no PUT) vão como
  // imagem crua. Aprovar, recusar e quarentena na mesma rota (POST) seguem em JSON: a regra
  // antiga pegava a rota toda e esses botões davam 415.
  const caminho = req.nextUrl.pathname;
  const foto = caminho === '/api/fotos' || (req.method === 'PUT' && /^\/api\/admin\/fotos\/[0-9a-f-]{36}$/.test(caminho));
  const tamanho = Number(req.headers.get('content-length') ?? 0);
  if (tamanho > (foto ? LIMITE_FOTO : LIMITE_CORPO)) return NextResponse.json({ error: 'Pedido grande demais.' }, { status: 413 });
  const tipo = (req.headers.get('content-type') ?? '').toLowerCase();
  // Corpo sem tamanho declarado (chunked, ou HTTP/2 sem content-length) também tem o tipo
  // checado: antes ele passava por baixo desta regra. O tamanho, nesse caso, a rota mede.
  const temCorpo = tamanho > 0 || !!tipo || req.headers.has('transfer-encoding');
  if (temCorpo && !(foto ? tipo.startsWith('image/') : tipo.startsWith('application/json'))) {
    return NextResponse.json({ error: 'Formato de pedido não aceito.' }, { status: 415 });
  }
  return null;
}

// Renova a sessão do Supabase nas páginas que leem o login no servidor.
//
// Sem isto, quando o token expira é o Server Component que dispara a renovação —
// e ali não dá para gravar cookie. O refresh token é consumido e o novo se perde,
// então a pessoa é jogada para a tela de entrar sem ter feito nada. Aqui o cookie
// é gravado na resposta, que é o único lugar onde isso funciona.
async function renovarSessao(req: NextRequest, headers: Headers) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const res = NextResponse.next({ request: { headers } });
  if (!url || !key) return res;

  const supabase = createServerClient(url, key, {
    cookieOptions: OPCOES_SESSAO, // httpOnly: o JavaScript da página não lê a sessão
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) res.cookies.set(name, value, options);
        const marca = marcaPara(cookies);
        if (marca) res.cookies.set(marca.name, marca.value, marca.options);
      },
    },
  });
  // A chamada em si é o que renova.
  const r = await supabase.auth.getUser().catch(() => null);
  // Sessão recusada pelo Supabase (4xx: token vencido, refresh já usado): apaga o cookie
  // velho. Sem isso o cabeçalho, que só olha se o cookie existe, seguia mostrando
  // "Minha conta" para quem já estava deslogado. Falha de rede (sem status) não desloga.
  // Só erros que dizem "esta sessão não vale mais"; 429 e afins não deslogam ninguém.
  const status = r?.error?.status;
  const codigo = r?.error?.code ?? '';
  const invalida = status === 401 || status === 403 || SESSAO_INVALIDA.has(codigo);
  if (!r?.data.user && invalida) {
    for (const c of req.cookies.getAll()) if (ehCookieDeSessao(c.name)) res.cookies.delete(c.name);
    res.cookies.delete(COOKIE_MARCA);
  }
  return res;
}

// Boletim de mês que não existe (formato errado, antes de 2020, ainda no futuro): 404 de
// verdade. A página checa dentro do <Suspense>, onde o status já saiu como 200.
function mesInexistente(caminho: string) {
  const m = caminho.match(/^\/boletim\/([^/]+)\/?$/);
  if (!m) return false;
  const agora = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7); // Crato: UTC−3, sem horário de verão
  return !(/^20\d{2}-(0[1-9]|1[0-2])$/.test(m[1]) && m[1] >= '2020-01' && m[1] <= agora);
}

// Política de conteúdo com nonce: só roda script que o próprio servidor marcou neste
// pedido. Sem 'unsafe-inline', um texto que escapasse do filtro e virasse <script> na
// página não executa. Exige página renderizada a cada pedido (ver app/layout.tsx).
// style-src segue com 'unsafe-inline': o React e o MapLibre usam o atributo style.
const TILES = 'https://tiles.openfreemap.org';
function politica(nonce: string) {
  const dev = process.env.NODE_ENV === 'development';
  return [
    `default-src 'self'`,
    `base-uri 'self'`,
    `object-src 'none'`,
    `frame-ancestors 'none'`,
    `form-action 'self'`,
    `img-src 'self' data: blob: ${TILES}`,
    `font-src 'self' data:`,
    `style-src 'self' 'unsafe-inline'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `worker-src 'self' blob:`,
    // o navegador só fala com o próprio site e com os mapas; o Supabase fica no servidor
    `connect-src 'self' ${TILES}${dev ? ' ws: http://localhost:*' : ''}`,
    `manifest-src 'self'`,
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

const PRECISA_SESSAO = /^\/(conta|admin|nova-senha)(\/|$)/;

export async function middleware(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  if (caminho.startsWith('/api/')) {
    if (ESCRITA.has(req.method)) return barrarEscritaDeFora(req) ?? NextResponse.next();
    return NextResponse.next();
  }
  // nonce novo a cada pedido; o Next lê o cabeçalho do pedido e marca os scripts dele
  const nonce = btoa(crypto.randomUUID());
  const csp = politica(nonce);
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);
  const res = mesInexistente(caminho)
    ? NextResponse.rewrite(new URL('/_mes-inexistente', req.url), { request: { headers }, status: 404 })
    : PRECISA_SESSAO.test(caminho)
      ? await renovarSessao(req, headers)
      : NextResponse.next({ request: { headers } });
  res.headers.set('content-security-policy', csp);
  return res;
}

// Todas as páginas (para o nonce), menos arquivos estáticos e pré-carregamentos de link.
// A ida ao Supabase só acontece em /conta, /admin e /nova-senha.
export const config = {
  matcher: [
    '/api/:path*',
    {
      source: '/((?!api/|_next/static|_next/image|maplibre/|favicon.ico|icon.svg|apple-icon|opengraph-image|pwa-icone|manifest.webmanifest|sw.js|robots.txt|sitemap.xml).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
