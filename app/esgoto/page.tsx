import type { Metadata } from 'next';
import PaginaEsgoto from '@/components/servicos/PaginaEsgoto';

export const metadata: Metadata = {
  title: 'Esgoto e drenagem',
  description: 'Esgoto a céu aberto, bueiro entupido e alagamento no Crato, relatados por moradores, com os pontos que se repetem e a quem cobrar.',
};

export default function Page() {
  return <PaginaEsgoto />;
}
