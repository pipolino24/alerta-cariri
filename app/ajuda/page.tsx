import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';
import CanalCartao from '@/components/CanalCartao';
import SaidaRapida from '@/components/SaidaRapida';
import { CONFERIDO_EM, SITUACOES } from '@/lib/ajuda';

export const metadata: Metadata = {
  title: 'Onde buscar ajuda',
  description: 'A quem recorrer no Crato e no Cariri em cada situação: emergência, violência contra a mulher, violência sexual, racismo, boletim pela internet, celular roubado e orientação jurídica gratuita.',
};

const SECOES: Secao[] = [
  ...SITUACOES.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    corpo: (
      <>
        <p>{s.quando}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {s.canais.map((c) => <CanalCartao key={c} id={c} />)}
        </div>
        {'passos' in s && <Lista itens={[...s.passos]} />}
      </>
    ),
  })),
  {
    id: 'discricao',
    titulo: 'Se alguém mexe no seu celular',
    corpo: (
      <Lista
        itens={[
          <>O botão <strong>Sair rápido</strong>, no canto da tela, troca esta página por uma busca qualquer. Esc duas vezes faz o mesmo.</>,
          'Abra o site numa aba anônima: ao fechar, nada fica no histórico.',
          'Ligações e conversas de WhatsApp ficam no histórico do aparelho. Apague se precisar.',
        ]}
      />
    ),
  },
  {
    id: 'sobre',
    titulo: 'Sobre estes contatos',
    corpo: (
      <>
        <p>
          Conferidos em {CONFERIDO_EM} em fontes públicas: Ministério das Mulheres, Ministério dos Direitos Humanos,
          Secretaria da Segurança Pública do Ceará, Ministério Público do Ceará, Senado Federal e gov.br. Telefone de
          órgão público muda: se um número não atender, ligue <strong>190</strong> ou <strong>180</strong>.
        </p>
        <p>
          O Alerta Cariri não é canal oficial e não encaminha nada à polícia. O relato aqui ajuda a enxergar o que não
          chega aos registros, mas não substitui o boletim de ocorrência.
        </p>
      </>
    ),
  },
];

export default function Page() {
  return (
    <>
      <Documento
        sobretitulo="Rede de apoio · Crato e Cariri"
        titulo="Onde buscar ajuda."
        atualizadoEm={CONFERIDO_EM}
        rotuloData="Contatos conferidos em"
        resumo={
          <>
            A quem recorrer em cada situação, com o telefone que atende. Em emergência, ligue{' '}
            <a href="tel:190" className="font-semibold text-ink hover:underline">190</a>. Para contar o que aconteceu ao
            mapa, <Link href="/relatar" className="text-amber hover:underline">relate aqui</Link>.
          </>
        }
        secoes={SECOES}
      />
      <SaidaRapida />
    </>
  );
}
