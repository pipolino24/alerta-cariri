// Endereço público do site, usado em robots, sitemap e metadados.
// Em pré-visualização da Vercel a URL muda a cada deploy, então ela vem do ambiente.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_ENV === 'production'
    ? 'https://alertacariri.dumbledore.com.br'
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3210');
