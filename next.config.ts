import type { NextConfig } from "next";

// A política de conteúdo (CSP) das páginas sai do middleware, com nonce novo a cada
// pedido. Aqui ficam os outros cabeçalhos, que valem para tudo.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // A localização do aparelho é usada no formulário de relato; o resto fica bloqueado.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), interest-cohort=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Outro site não consegue embutir nossas respostas (imagem, JSON) na página dele.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // Dois anos, valendo também para subdomínios deste endereço. O "preload" exigiria
  // o domínio raiz dumbledore.com.br, que tem outros sites: fica de fora de propósito.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  // Chaves públicas do Supabase vêm das variáveis de ambiente (Vercel / .env.local).
  // Segredos ficam em .env.local e nunca entram no código.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // navegador antigo e robô pedem /favicon.ico sozinhos: cada pedido devolvia a página de erro inteira, com 65 KB
  async redirects() {
    return [{ source: '/favicon.ico', destination: '/icon.svg', permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // O painel e a conta nunca devem ficar em cache de proxy nem em buscador.
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "private, no-store" }] },
      { source: "/conta/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "private, no-store" }] },
      // respostas com dado de alguém: nenhum cache no meio do caminho, nem por engano
      // resposta de API é dado, nunca página: nada roda nem carrega a partir dela
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }] },
      { source: "/api/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/api/account/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/auth/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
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
