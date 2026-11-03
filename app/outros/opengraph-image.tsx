import { imagemDaArea } from '@/lib/og';

export const alt = 'Outros serviços públicos no Crato, relatados por quem foi atendido';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return imagemDaArea('outros');
}
