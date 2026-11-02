import type { Metadata } from 'next';
import PaginaAmbiente from '@/components/servicos/PaginaAmbiente';

export const metadata: Metadata = {
  title: 'Meio ambiente e animais',
  description: 'Árvores, queimadas, poluição, som alto e animais no Crato, relatados por moradores.',
};

export default function Page() {
  return <PaginaAmbiente />;
}
