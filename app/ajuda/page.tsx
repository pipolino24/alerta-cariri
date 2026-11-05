import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';
import CanalCartao from '@/components/CanalCartao';
import SaidaRapida from '@/components/SaidaRapida';
import { CONFERIDO_EM, SITUACOES } from '@/lib/ajuda';
import OrgaoCartao from '@/components/relato/OrgaoCartao';
import { AREAS, AREA_IDS, rotaDaArea } from '@/lib/areas';

export const metadata: Metadata = {
  title: 'Onde buscar ajuda',
  description: 'A quem recorrer no Crato e no Cariri em cada situação: emergência, violência, boletim pela internet, orientação jurídica gratuita e, para cada serviço público, o órgão certo para reclamar.',
};

const SECOES: Secao[] = [
  ...SITUACOES.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    corpo: (
      <>
        <p>{s.quando}</p>
        {/* o que fazer vem antes dos telefones: os cartões empurravam os passos para 760 px abaixo do título */}
        {'passos' in s && <Lista itens={[...s.passos]} />}
        <div className="grid gap-3 sm:grid-cols-2">
          {s.canais.map((c) => <CanalCartao key={c} id={c} />)}
        </div>
      </>
    ),
  })),
  {
    id: 'servicos',
    titulo: 'Serviço público: com quem reclamar',
    corpo: (
      <>
        <p>
          Cada serviço tem um dono, e reclamar no lugar certo encurta o caminho. Nos cartões abaixo, o primeiro de cada
          área é quem responde direto; os seguintes são os degraus acima quando ele não resolve.
        </p>
        <Lista
          itens={[
            <><strong>Prefeitura do Crato</strong>: posto de saúde, escola municipal, rua, iluminação, coleta de lixo, obras do município. A Ouvidoria recebe tudo e tem 30 dias para responder, prorrogáveis uma vez por mais 30.</>,
            <><strong>Empresa que presta o serviço ao município</strong>: a SAAEC (água e conta) e a Ambiental Crato (rede de esgoto, empresa privada com concessão do município).</>,
            <><strong>Governo do Ceará</strong>: escolas de ensino médio, rodovias CE. A Policlínica é do Consórcio de Saúde da microrregião.</>,
            <><strong>Governo Federal</strong>: o SUS é nacional; a Ouvidoria 136 recebe e encaminha ao município, que cuida do posto. Rodovias BR são do DNIT.</>,
          ]}
        />
      </>
    ),
  },
  ...AREA_IDS.filter((a) => a !== 'seguranca').map((a) => ({
    id: a,
    titulo: AREAS[a].rotulo,
    corpo: (
      <>
        <p>{AREAS[a].frase} <Link href={rotaDaArea(a)} className="text-amber underline underline-offset-4">Ver o que foi relatado</Link>.</p>
        <div className="grid gap-3 sm:grid-cols-2" style={{ '--area': AREAS[a].cor } as React.CSSProperties}>
          {AREAS[a].orgaos.map((o, i) => <OrgaoCartao key={o} id={o} destaque={i === 0} />)}
        </div>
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
          'Abra o site numa aba anônima: ao fechar, nada fica no histórico. O Sair rápido troca só a página da tela: as que você abriu antes seguem no histórico do navegador. Se precisar, apague.',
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
          órgão público muda: em emergência, se um número não atender, ligue <strong>190</strong> ou <strong>180</strong>.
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
            mapa, <Link href="/relatar" className="text-amber underline underline-offset-4">relate aqui</Link>.
          </>
        }
        secoes={SECOES}
      />
      <SaidaRapida />
    </>
  );
}
