import { imagemDaArea } from '@/lib/og';

export const alt = 'Meio ambiente e animais no Crato, relatados por quem mora aqui';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('ambiente');
}
