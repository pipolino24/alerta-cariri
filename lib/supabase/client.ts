'use client';

import { createBrowserClient } from '@supabase/ssr';

export const supabaseBrowser = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    // Secure fora do localhost: o cookie da sessão nunca viaja por HTTP sem criptografia.
    cookieOptions: { secure: typeof location !== 'undefined' && location.protocol === 'https:', sameSite: 'lax', path: '/' },
  });
