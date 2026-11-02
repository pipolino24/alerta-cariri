import type { Metadata } from 'next';
import PaginaIluminacao from '@/components/servicos/PaginaIluminacao';

export const metadata: Metadata = {
  title: 'Iluminação',
  description: 'Ruas apagadas, postes e falta de energia no Crato: onde a cidade apagou e há quantas noites.',
};

export default function Page() {
  return <PaginaIluminacao />;
}
