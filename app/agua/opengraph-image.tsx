import { imagemDaArea } from '@/lib/og';

export const alt = 'Água no Crato: falta, água fraca e vazamento, relatados por quem mora aqui';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('agua');
}
