import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Páginas com dado de alguém ficam fora dos buscadores. O resto pode ser encontrado.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/conta', '/api/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
