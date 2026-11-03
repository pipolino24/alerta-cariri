import { imagemDaArea } from '@/lib/og';

export const alt = 'Iluminação e energia no Crato, relatadas por quem mora aqui';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('iluminacao');
}
