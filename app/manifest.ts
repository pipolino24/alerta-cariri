import type { MetadataRoute } from 'next';

// Instalar como app: no Android o navegador oferece "Instalar"; no iPhone, "Adicionar à
// Tela de Início". Abre direto no mapa, sem a barra do navegador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Alerta Cariri',
    short_name: 'Alerta Cariri',
    description: 'Mapa colaborativo do Crato: segurança e serviços públicos, relatados por quem mora aqui. Não são ocorrências policiais.',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0B0E12',
    theme_color: '#0B0E12',
    categories: ['news', 'utilities'],
    icons: [
      { src: '/pwa-icone/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icone/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icone/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Relatar', short_name: 'Relatar', url: '/relatar' },
      { name: 'Consultar protocolo', short_name: 'Protocolo', url: '/protocolo' },
    ],
  };
}
