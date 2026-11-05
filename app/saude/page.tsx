import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import PaginaSaude from '@/components/servicos/PaginaSaude';
import { unidadePorId } from '@/lib/unidades-saude';

const descricao = 'Postos de saúde, centros e hospitais do Crato: falta de médico, consulta desmarcada e falta de remédio relatados por moradores, unidade por unidade.';

// O link da ficha (/saude?u=id#id) mostra o nome da unidade na prévia do WhatsApp, sem número que fica velho.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ u?: string }> }): Promise<Metadata> {
  const { u } = await searchParams;
  const unidade = typeof u === 'string' ? unidadePorId(u) : undefined;
  return unidade
    ? { title: unidade.nome, description: `O que moradores relataram sobre ${unidade.nome}, e a quem cobrar.`, alternates: { canonical: `/saude?u=${unidade.id}` } }
    : { title: 'Saúde', description: descricao };
}

// A prévia lê a URL a cada pedido: o marcador diz isso ao Next sem tirar a página do pré-render
async function PorPedido() {
  await connection();
  return null;
}

export default function Page() {
  return (
    <>
      <PaginaSaude />
      <Suspense><PorPedido /></Suspense>
    </>
  );
}
