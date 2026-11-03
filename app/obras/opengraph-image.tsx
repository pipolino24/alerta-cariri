import { imagemDaArea } from '@/lib/og';

export const alt = 'Obras públicas no Crato: paradas, atrasadas e sem placa';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('obras');
}
