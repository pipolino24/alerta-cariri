import { imagemDaArea } from '@/lib/og';

export const alt = 'Ruas e trânsito no Crato: buraco, calçada e sinalização, relatados por quem passa';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('ruas');
}
