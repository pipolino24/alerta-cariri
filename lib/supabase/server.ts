import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { OPCOES_SESSAO, marcaPara } from './cookies';

export const supabaseConfigured = () => !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: OPCOES_SESSAO,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
          const marca = marcaPara(list);
          if (marca) store.set(marca.name, marca.value, marca.options);
        } catch {
          // Em componentes de servidor não dá para gravar cookies; o refresh acontece nas rotas de API.
        }
      },
    },
  });
}
