import type { Metadata } from 'next';
import PaginaLimpeza from '@/components/servicos/PaginaLimpeza';

export const metadata: Metadata = {
  title: 'Limpeza e lixo',
  description: 'Coleta que não passou, entulho e descarte irregular no Crato, com a semana da coleta por bairro.',
};

export default function Page() {
  return <PaginaLimpeza />;
}
