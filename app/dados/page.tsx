import { DEMONSTRACAO_NO_AR } from '@/lib/demonstracao';
import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';
import BaixarDados from '@/components/BaixarDados';
import { COLUNAS, K } from '@/lib/exportar';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Dados abertos',
  description: 'Contagens dos relatos publicados no Alerta Cariri por mês, bairro e categoria, em CSV, com o dicionário das colunas, as proteções aplicadas e como citar.',
};

const EM_VIGOR = '31 de outubro de 2026';

const SECOES: Secao[] = [
  {
    id: 'o-que-e',
    titulo: 'O que você está baixando',
    corpo: (
      <>
        <p>
          <strong>Contagens</strong> dos relatos publicados no mapa: quantos houve em cada mês, em cada bairro e em cada
          categoria. São relatos da comunidade, não ocorrências policiais confirmadas: ninguém conferiu se cada fato
          aconteceu como foi contado.
        </p>
        <p>
          Servem para pesquisa, extensão universitária, imprensa e discussão de políticas públicas. Não servem para
          apontar pessoas, nem para dizer que um bairro é perigoso.
        </p>
      </>
    ),
  },
  {
    id: 'baixar',
    titulo: 'Baixar',
    corpo: (
      <>
        <p>
          O último ano do Crato sai aqui. Para um recorte (bairro, tipo, categoria ou período), monte o filtro no{' '}
          <Link href="/#mapa">mapa</Link> e use <strong>Baixar contagens (CSV)</strong> na seção de números.
        </p>
        <BaixarDados />
        <p>O arquivo usa ponto e vírgula e abre direto no Excel ou no LibreOffice em português.</p>
      </>
    ),
  },
  {
    id: 'colunas',
    titulo: 'O que cada coluna significa',
    corpo: (
      <div className="relative overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-ink">
            <tr><th scope="col" className="px-4 py-3 font-semibold">Coluna</th><th scope="col" className="px-4 py-3 font-semibold">Conteúdo</th></tr>
          </thead>
          <tbody>
            {COLUNAS.map(([c, d]) => (
              <tr key={c} className="border-t border-white/5">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-ink">{c}</td>
                <td className="px-4 py-2.5">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: 'protecoes',
    titulo: 'Por que só contagens',
    corpo: (
      <>
        <p>
          Planilha relato por relato, com ponto no mapa e texto, circula fácil e, cruzada com o que a vizinhança já sabe,
          pode levar a quem relatou ou a quem sofreu o crime. Pesquisas sobre mapas de crime mostram que poucos pontos
          conhecidos já bastam para isso. Por isso o arquivo:
        </p>
        <Lista
          itens={[
            <>não tem ponto no mapa, dia, período do dia nem o texto do relato;</>,
            <>esconde atrás de <strong>&quot;&lt;{K}&quot;</strong> toda combinação de mês, bairro e categoria com menos de {K} relatos;</>,
            <>conta os casos sensíveis (violência sexual ou doméstica, ameaça, extorsão, discriminação, tráfico, arma, homicídio e outros em que dia e lugar apontam alguém) só pelo mês, como o mapa;</>,
            <>não tem IP, conta, CEP, aparelho nem a resposta de cada relato sobre o boletim de ocorrência.</>,
          ]}
        />
        <p>
          A taxa de subnotificação só aparece no site, agregada, arredondada e com pelo menos 30 respostas: assim nenhum
          relato pode ser identificado por ela.
        </p>
      </>
    ),
  },
  {
    id: 'cuidados',
    titulo: 'Cuidados na análise',
    corpo: (
      <Lista
        itens={[
          <>Mais relatos num lugar pode ser mais <strong>participação</strong>, não mais crime. Não é taxa de criminalidade.</>,
          'Números pequenos oscilam muito: um mês com 3 relatos e outro com 6 não é "o dobro de crimes".',
          'Não some estes dados com os da SSPDS ou da polícia: um mesmo fato pode estar nas duas bases.',
          `Somar as linhas "<${K}" como zero subestima o total. Para totais, use os números do próprio site.`,
          'Não publique ranking de bairros. O próprio site não faz, pelo motivo do primeiro item.',
        ]}
      />
    ),
  },
  {
    id: 'citar',
    titulo: 'Como citar',
    corpo: (
      <>
        {DEMONSTRACAO_NO_AR && <p className="font-semibold">Versão de teste: por enquanto, quase todos os relatos são de demonstração. Não cite estes números como reais.</p>}
        <p>{DEMONSTRACAO_NO_AR ? 'Depois do lançamento, use' : 'Use'} os dados para pesquisa, ensino, imprensa e políticas públicas, citando a fonte:</p>
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 font-mono text-xs leading-relaxed text-ink">
          ALERTA CARIRI. Relatos comunitários de ocorrências no Crato (CE). Projeto de extensão em Direito Penal.
          Disponível em: {SITE_URL}/dados. Acesso em: [data].
        </p>
        <p>Diga também o recorte (período, categorias) e o dia em que baixou: o mapa muda a cada relato novo ou removido.</p>
      </>
    ),
  },
];

export default function Page() {
  return (
    <Documento
      sobretitulo="Dados abertos"
      titulo="Os dados do mapa, para quem quiser estudar."
      atualizadoEm={EM_VIGOR}
      rotuloData="Atualizado em"
      resumo={<>Quantos relatos houve por mês, bairro e categoria, em planilha, com o que cada campo quer dizer e o que foi protegido antes.</>}
      secoes={SECOES}
    />
  );
}
