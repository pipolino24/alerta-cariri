import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { AREA_IDS, rotaDaArea } from '@/lib/areas';

// Só as páginas públicas e estáveis. /admin e /conta ficam de fora de propósito.
const PAGINAS: { caminho: string; prioridade: number; frequencia: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { caminho: '', prioridade: 1, frequencia: 'hourly' },
  ...AREA_IDS.filter((a) => a !== 'seguranca').map((a) => ({ caminho: rotaDaArea(a), prioridade: 0.9, frequencia: 'hourly' as const })),
  { caminho: '/relatar', prioridade: 0.9, frequencia: 'monthly' },
  { caminho: '/regras', prioridade: 0.8, frequencia: 'monthly' },
  { caminho: '/ajuda', prioridade: 0.8, frequencia: 'monthly' },
  { caminho: '/duvidas', prioridade: 0.8, frequencia: 'monthly' },
  { caminho: '/boletim', prioridade: 0.7, frequencia: 'weekly' },
  { caminho: '/dados', prioridade: 0.5, frequencia: 'monthly' },
  { caminho: '/protocolo', prioridade: 0.6, frequencia: 'monthly' },
  { caminho: '/entrar', prioridade: 0.3, frequencia: 'yearly' },
  { caminho: '/cadastro', prioridade: 0.3, frequencia: 'yearly' },
  { caminho: '/termos', prioridade: 0.4, frequencia: 'yearly' },
  { caminho: '/privacidade', prioridade: 0.4, frequencia: 'yearly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const agora = new Date();
  return PAGINAS.map((p) => ({
    url: `${SITE_URL}${p.caminho}`,
    lastModified: agora,
    changeFrequency: p.frequencia,
    priority: p.prioridade,
  }));
}
