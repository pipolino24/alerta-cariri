import type { Metadata } from 'next';
import PaginaSaude from '@/components/servicos/PaginaSaude';

export const metadata: Metadata = {
  title: 'Saúde',
  description: 'Postos de saúde, centros e hospitais do Crato: falta de médico, consulta desmarcada e falta de remédio relatados por moradores, unidade por unidade.',
};

export default function Page() {
  return <PaginaSaude />;
}
