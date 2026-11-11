import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';

export const metadata: Metadata = {
  title: 'Termos de uso',
  description: 'As regras do Alerta Cariri: o que você pode relatar, o que não é permitido e como funciona a moderação.',
};

const EM_VIGOR = '2 de novembro de 2026';

const SECOES: Secao[] = [
  {
    id: 'o-que-e',
    titulo: 'O que é o Alerta Cariri',
    corpo: (
      <>
        <p>
          Um mapa colaborativo de relatos de crime, feito a partir de um projeto de extensão em Direito Penal. Está em{' '}
          <strong>fase beta</strong> e funciona apenas no Crato, no Ceará.
        </p>
        <p>
          O que você envia aqui é um <strong>relato público</strong>, escrito por uma pessoa da comunidade e não verificado
          por ninguém. <strong>Não é um boletim de ocorrência</strong> e não substitui a polícia. Todo crime deve ser
          comunicado à Polícia Militar e à Polícia Civil. Em emergência, ligue 190.
        </p>
        <p>
          O projeto é <strong>independente</strong>: não tem vínculo com a Polícia Militar, a Polícia Civil ou qualquer
          outra força de segurança pública, nem com o Governo do Estado do Ceará, a Prefeitura do Crato ou qualquer outra
          prefeitura, nem com o Governo Federal. Nenhum relato é encaminhado a esses órgãos.
        </p>
      </>
    ),
  },
  {
    id: 'quem-pode',
    titulo: 'Quem pode usar',
    corpo: (
      <>
        <p>
          Qualquer pessoa maior de 18 anos. Relatar não exige conta: a conta serve para você acompanhar o histórico dos
          seus próprios relatos.
        </p>
        <p>Ao usar o site, você concorda com estes termos e com a <Link href="/privacidade">política de privacidade</Link>.</p>
      </>
    ),
  },
  {
    id: 'o-que-relatar',
    titulo: 'O que você pode relatar',
    corpo: (
      <>
        <p>Um fato que você viveu, presenciou ou soube, ocorrido no Crato. O relato precisa trazer:</p>
        <Lista
          itens={[
            'A data e o período do dia em que aconteceu.',
            'O CEP e o bairro, para o ponto aproximado no mapa.',
            'Uma descrição objetiva do que aconteceu, sem identificar ninguém.',
          ]}
        />
        <p>Escreva como você contaria para um vizinho: o que houve, onde e quando. Isso basta.</p>
        <p>
          Também pode relatar um problema num <strong>serviço público</strong> do Crato: falta d&apos;água, esgoto, posto
          de saúde, rua, iluminação, lixo, obra, escola, meio ambiente. O relato mostra o problema para a cidade; ele
          <strong> não é enviado</strong> à Prefeitura, à empresa do serviço nem a órgão nenhum.
        </p>
        <p>As <Link href="/regras">regras do relato</Link> explicam isso em detalhe, com exemplo do que funciona e do que não funciona.</p>
      </>
    ),
  },
  {
    id: 'o-que-nao-pode',
    titulo: 'O que não é permitido',
    corpo: (
      <>
        <Lista
          itens={[
            <><strong>Identificar pessoas.</strong> Nome, apelido, endereço, placa de veículo, telefone, CPF, perfil de rede social. Nem de vítima, nem de suspeito, nem de ninguém.</>,
            <><strong>Ofender.</strong> Xingamento, humilhação, discurso de ódio contra pessoa ou grupo.</>,
            <><strong>Inventar.</strong> Relato falso, exagerado de propósito ou sobre fato que não aconteceu.</>,
            <><strong>Usar o site para atingir alguém.</strong> Perseguir, ameaçar, constranger ou se vingar.</>,
            <><strong>Poluir.</strong> Publicidade, corrente, texto repetido, teste em série.</>,
            <><strong>Atacar a plataforma.</strong> Burlar os limites de envio, raspar os dados em massa, tentar invadir ou derrubar o site.</>,
          ]}
        />
        <p>
          Vale lembrar que a lei brasileira já trata disso: comunicar à autoridade crime que você sabe não ter acontecido
          é <strong>comunicação falsa de crime</strong> (art. 340 do Código Penal), e acusar alguém que você sabe ser
          inocente é <strong>denunciação caluniosa</strong> (art. 339).
        </p>
      </>
    ),
  },
  {
    id: 'fotos',
    titulo: 'Fotos',
    corpo: (
      <>
        <p>Nos relatos de serviço público você pode mandar até 4 fotos. Ao enviar, você declara que tirou a foto ou tem o direito de usá-la, e autoriza a publicação na ficha do relato.</p>
        <Lista
          itens={[
            'Fotografe o problema, não as pessoas. Rosto, placa de carro, documento, criança e fachada que identifique a casa de alguém fazem a foto ser recusada.',
            'Toda foto passa por moderação humana antes de aparecer. A administração pode recusar ou retirar qualquer foto sem aviso.',
            'Foto com conteúdo ilegal é guardada sob sigilo e comunicada às autoridades, como manda a lei, e quem enviou pode responder por ela.',
          ]}
        />
      </>
    ),
  },
  {
    id: 'como-publicamos',
    titulo: 'Como seu relato é publicado',
    corpo: (
      <>
        <p>
          Não há revisão prévia: o relato entra no mapa assim que você envia. Antes disso, um filtro automático procura
          dado pessoal e ofensa no texto.
        </p>
        <Lista
          itens={[
            'Se encontra algo claro, o envio é recusado na hora e você recebe o motivo para corrigir.',
            'Se fica em dúvida, o relato é retido e só aparece no mapa depois que um administrador olhar.',
            'Cada conexão publica direto até dois relatos por hora; os seguintes passam por revisão humana, para conter envio em massa.',
          ]}
        />
        <p>Você recebe um protocolo a cada envio e pode consultar a situação dele na <Link href="/protocolo">página de protocolo</Link>.</p>
      </>
    ),
  },
  {
    id: 'moderacao',
    titulo: 'Denúncia e remoção',
    corpo: (
      <>
        <p>
          Todo relato publicado traz um botão para reportar, e todo reporte vai para a fila da moderação. Quando{' '}
          <strong>três pessoas diferentes</strong> reportam o mesmo relato, ele pode sair do ar automaticamente até um
          administrador decidir, dentro de limites que impedem a retirada em série. Casos de violência sexual, violência
          doméstica, feminicídio, perseguição, descumprimento de medida protetiva, cárcere privado, ameaça, extorsão, racismo, discriminação, tráfico, facção, porte de arma e violência contra idoso, criança ou pessoa com deficiência só são publicados depois de revisão humana.
        </p>
        <p>A administração pode publicar um relato retido, censurar um trecho, corrigir a categoria, tirar do ar ou excluir. Toda ação fica registrada com data e autor.</p>
      </>
    ),
  },
  {
    id: 'seu-conteudo',
    titulo: 'Do conteúdo que você envia',
    corpo: (
      <>
        <p>
          O que você escreve continua seu. Ao enviar, você autoriza o Alerta Cariri a exibir o texto no mapa de forma não
          exclusiva, gratuita e por prazo indeterminado, inclusive editado para retirar dado pessoal.
        </p>
        <p>Você pode pedir a remoção do seu relato a qualquer momento, pelo formulário da <Link href="/privacidade#pedido">página de privacidade</Link>.</p>
      </>
    ),
  },
  {
    id: 'limites',
    titulo: 'Limites de responsabilidade',
    corpo: (
      <>
        <p>
          Os relatos são de quem os enviou e <strong>não são verificados</strong>. O Alerta Cariri não garante que sejam
          verdadeiros, exatos ou completos, e não responde por decisão que alguém tome com base no mapa.
        </p>
        <p>
          O serviço é oferecido como está, em fase beta, sem garantia de funcionamento contínuo. Pode sair do ar, mudar de
          forma ou ser encerrado.
        </p>
      </>
    ),
  },
  {
    id: 'suspensao',
    titulo: 'Suspensão',
    corpo: (
      <p>
        Podemos remover relato e encerrar conta de quem descumprir estes termos, sem aviso prévio quando o caso for grave.
        Os registros técnicos do envio ficam guardados pelo prazo da{' '}
        <Link href="/privacidade#quanto-tempo">política de privacidade</Link>, para apurar o ocorrido e atender a
        eventual requisição legal.
      </p>
    ),
  },
  {
    id: 'mudancas',
    titulo: 'Mudanças nestes termos',
    corpo: (
      <p>
        Quando algo mudar, atualizamos esta página e a data no topo. Mudança relevante é anunciada em destaque no site
        antes de passar a valer. Continuar usando o site depois disso significa aceitar os novos termos.
      </p>
    ),
  },
  {
    id: 'lei',
    titulo: 'Lei e foro',
    corpo: (
      <p>
        Estes termos seguem a lei brasileira, em especial o Marco Civil da Internet (Lei 12.965/2014) e a Lei Geral de
        Proteção de Dados (Lei 13.709/2018). Fica eleito o foro da comarca do Crato, no Ceará, para resolver o que não se
        resolver por acordo.
      </p>
    ),
  },
];

export default function Page() {
  return (
    <Documento
      sobretitulo="Termos de uso"
      titulo="As regras do mapa."
      atualizadoEm={EM_VIGOR}
      resumo={
        <>
          O que você pode relatar, o que não é permitido, como a moderação funciona e até onde vai a responsabilidade do
          projeto. Para os dados, veja a{' '}
          <Link href="/privacidade" className="text-amber underline underline-offset-4">política de privacidade</Link>.
        </>
      }
      secoes={SECOES}
    />
  );
}
