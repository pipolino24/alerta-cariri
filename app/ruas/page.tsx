import type { Metadata } from 'next';
import PaginaRuas from '@/components/servicos/PaginaRuas';

export const metadata: Metadata = {
  title: 'Ruas e trânsito',
  description: 'Buracos, calçamento, calçadas e placas irregulares no Crato, com fotos dos moradores e o órgão certo para cada caso.',
};

export default function Page() {
  return <PaginaRuas />;
}
