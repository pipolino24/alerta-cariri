import { imagemDaArea } from '@/lib/og';

export const alt = 'Educação no Crato: escolas, merenda e transporte escolar';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('educacao');
}
