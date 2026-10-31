import { iconePng } from '@/lib/icone-png';

// Ícones do app instalado (manifesto). Gerados no build, servidos como arquivo estático.
const TAMANHOS = ['192', '512'] as const;
export const generateStaticParams = () => TAMANHOS.map((tamanho) => ({ tamanho }));

export async function GET(_: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const { tamanho } = await params;
  if (!(TAMANHOS as readonly string[]).includes(tamanho)) return new Response('Não encontrado', { status: 404 });
  return iconePng(Number(tamanho));
}
