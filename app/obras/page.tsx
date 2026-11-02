import type { Metadata } from 'next';
import PaginaObras from '@/components/servicos/PaginaObras';

export const metadata: Metadata = {
  title: 'Obras públicas',
  description: 'Obras paradas, atrasadas, abandonadas ou sem placa no Crato, relatadas por moradores.',
};

export default function Page() {
  return <PaginaObras />;
}
