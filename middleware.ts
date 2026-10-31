import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const ESCRITA = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SESSAO_INVALIDA = new Set(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'bad_jwt']);
const LIMITE_CORPO = 64 * 1024; // nenhum pedido legítimo do site passa de alguns KB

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
  const tamanho = Number(req.headers.get('content-length') ?? 0);
  if (tamanho > LIMITE_CORPO) return NextResponse.json({ error: 'Pedido grande demais.' }, { status: 413 });
  const tipo = req.headers.get('content-type') ?? '';
  if (tamanho > 0 && !tipo.toLowerCase().startsWith('application/json')) {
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
async function renovarSessao(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  const res = NextResponse.next({ request: req });
  const supabase = createServerClient(url, key, {
    cookieOptions: { secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) res.cookies.set(name, value, options);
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
    for (const c of req.cookies.getAll()) if (/^sb-.+-auth-token(\.\d+)?$/.test(c.name)) res.cookies.delete(c.name);
  }
  return res;
}

// Boletim de mês que não existe (formato errado, antes de 2020, ainda no futuro): 404 de
// verdade. A página checa dentro do <Suspense>, onde o status já saiu como 200.
function boletimInexistente(req: NextRequest) {
  const m = req.nextUrl.pathname.match(/^\/boletim\/([^/]+)\/?$/);
  if (!m) return null;
  const mes = m[1];
  const agora = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7); // Crato: UTC−3, sem horário de verão
  if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes) && mes >= '2020-01' && mes <= agora) return NextResponse.next();
  return NextResponse.rewrite(new URL('/_mes-inexistente', req.url), { status: 404 });
}

export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/boletim/')) return boletimInexistente(req) ?? NextResponse.next();
  if (req.nextUrl.pathname.startsWith('/api/')) {
    if (ESCRITA.has(req.method)) return barrarEscritaDeFora(req) ?? NextResponse.next();
    return NextResponse.next();
  }
  return renovarSessao(req);
}

// Páginas que dependem da sessão no servidor, mais as rotas de API (só para a
// barreira de escrita: lá não há ida ao Supabase).
// /boletim/:mes só para o 404 do mês inexistente (sem ida ao Supabase).
export const config = { matcher: ['/conta/:path*', '/admin/:path*', '/nova-senha', '/api/:path*', '/boletim/:mes'] };
