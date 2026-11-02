import type { Metadata } from 'next';
import PaginaAgua from '@/components/servicos/PaginaAgua';

export const metadata: Metadata = {
  title: 'Água',
  description: 'Falta d’água, água fraca, vazamento e qualidade no Crato, relatados por quem mora aqui. Quadro por bairro e a quem reclamar.',
};

export default function Page() {
  return <PaginaAgua />;
}
