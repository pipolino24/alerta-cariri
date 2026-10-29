import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Renova a sessão do Supabase nas páginas que leem o login no servidor.
//
// Sem isto, quando o token expira é o Server Component que dispara a renovação —
// e ali não dá para gravar cookie. O refresh token é consumido e o novo se perde,
// então a pessoa é jogada para a tela de entrar sem ter feito nada. Aqui o cookie
// é gravado na resposta, que é o único lugar onde isso funciona.
export async function middleware(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  const res = NextResponse.next({ request: req });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) res.cookies.set(name, value, options);
      },
    },
  });
  // A chamada em si é o que renova; o resultado não interessa aqui.
  await supabase.auth.getUser().catch(() => null);
  return res;
}

// Só as páginas que dependem da sessão no servidor. Deixar o mapa e as rotas de
// API de fora evita uma ida ao Supabase em cada acesso público.
export const config = { matcher: ['/conta/:path*', '/admin/:path*'] };
