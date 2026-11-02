import type { Metadata } from 'next';
import PaginaOutros from '@/components/servicos/PaginaOutros';

export const metadata: Metadata = {
  title: 'Outros serviços',
  description: 'Atendimento em repartição pública e outros serviços públicos do Crato.',
};

export default function Page() {
  return <PaginaOutros />;
}
