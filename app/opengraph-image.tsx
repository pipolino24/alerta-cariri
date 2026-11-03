import { imagemDoSite } from '@/lib/og';

export const alt = 'Alerta Cariri: o que acontece no Crato, relatado por quem mora aqui';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Imagem de compartilhamento das páginas sem imagem própria (as áreas têm a sua, em app/<área>).
export default function Image() {
  return imagemDoSite();
}
