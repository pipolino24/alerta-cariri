import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Chaves PÚBLICAS do Supabase (a publishable key é feita para ir ao navegador). Segredos ficam em .env.local.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://azsjyutszaibhpkvhocz.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'sb_publishable_o8RCYjEXQ0UDSE7y923CTQ_jqJg3mhF',
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
