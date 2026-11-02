import type { Metadata } from 'next';
import PaginaEducacao from '@/components/servicos/PaginaEducacao';

export const metadata: Metadata = {
  title: 'Educação',
  description: 'Escolas e creches do Crato: turma sem professor, merenda, transporte escolar e estrutura, escola por escola.',
};

export default function Page() {
  return <PaginaEducacao />;
}
