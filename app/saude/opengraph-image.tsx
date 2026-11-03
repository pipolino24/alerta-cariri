import { imagemDaArea } from '@/lib/og';

export const alt = 'Saúde no Crato: postos e unidades, relatados por quem é atendido';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('saude');
}
