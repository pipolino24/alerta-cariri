import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';
import PedidoPrivacidade from '@/components/legal/PedidoPrivacidade';
import Esquecer from '@/components/Esquecer';
import SaidaRapida from '@/components/SaidaRapida';

export const metadata: Metadata = {
  title: 'Privacidade',
  description: 'O que o Alerta Cariri guarda sobre você, por quê, por quanto tempo e como pedir para ver ou apagar.',
};

const EM_VIGOR = '2 de novembro de 2026';

// Contraste entre o que o mapa mostra e o que nunca sai do banco.
// É a dúvida real de quem vai relatar, então ganha destaque no meio do texto.
function OQueApareceNoMapa() {
  const aparece = ['Categoria e tipo do fato', 'Bairro', 'Texto público do relato', 'Data e período do dia', 'Um ponto aproximado, de cerca de 100 metros'];
  const nunca = ['Seu endereço IP', 'Os dados do seu aparelho', 'O CEP que você digitou', 'O ponto exato que você marcou', 'Seu e-mail, nome, telefone ou nascimento', 'O texto original, quando um trecho foi censurado'];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink">Aparece no mapa</p>
        <ul className="mt-4 space-y-2">
          {aparece.map((t) => (
            <li key={t} className="flex gap-3 text-sm">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber" />
              <span className="min-w-0 text-ink-muted">{t}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-accent/25 bg-accent/[0.07] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Nunca aparece</p>
        <ul className="mt-4 space-y-2">
          {nunca.map((t) => (
            <li key={t} className="flex gap-3 text-sm">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              <span className="min-w-0 text-ink-muted">{t}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const SECOES: Secao[] = [
  {
    id: 'quem-responde',
    titulo: 'Quem responde pelo site',
    corpo: (
      <>
        <p>
          O <strong>Alerta Cariri</strong> é um mapa colaborativo de relatos de crime, nascido de um projeto de extensão em
          Direito Penal. Está em fase beta e, por enquanto, funciona apenas no Crato, no Ceará.
        </p>
        <p>
          O projeto é o controlador dos seus dados na forma da Lei 13.709/2018, a Lei Geral de Proteção de Dados. Para
          qualquer assunto de privacidade, use o <a href="#pedido">formulário no fim desta página</a>: é o canal oficial e
          fica registrado.
        </p>
      </>
    ),
  },
  {
    id: 'o-que-guardamos',
    titulo: 'O que guardamos',
    corpo: (
      <>
        <p><strong>De quem envia um relato</strong>, com ou sem conta:</p>
        <Lista
          itens={[
            <>O que você escreve: categoria e tipo do fato, data e período, bairro, CEP, o ponto que você marcou no mapa, a descrição e a sua relação com o fato.</>,
            <>O que o site registra sozinho: o <strong>endereço IP</strong> (e a cadeia de endereços, quando o pedido passa por proxy ou VPN), a data e a hora, e os <strong>dados técnicos do aparelho</strong>: tamanho da tela e da janela, fuso horário, idiomas, sistema e versão do sistema, modelo do aparelho (quando o navegador informa), navegador e versão, se é celular, pontos de toque, núcleos do processador, memória, tipo de conexão, se o navegador aceita cookies e se ele está sendo controlado por um programa automático.</>,
            <>Como o relato foi feito: quanto tempo o formulário ficou aberto, de que site você chegou (só o endereço do site, não a página), e se o ponto no mapa veio do CEP, de um toque no mapa ou do GPS.</>,
            <>A localização aproximada que a hospedagem deduz do IP: cidade, estado, país, CEP e fuso da região, e o provedor de internet. É aproximada e não aponta sua casa.</>,
            <><strong>GPS do aparelho, só se você tocar em &quot;Estou no local&quot;</strong> e o navegador pedir permissão. Nesse caso guardamos a leitura e a precisão dela. Sem esse toque, o site nunca pede nem lê sua localização.</>,
            <>Um <strong>identificador do aparelho</strong>, calculado a partir dos dados técnicos acima, que permite saber se dois relatos vieram do mesmo aparelho mesmo por redes diferentes. Não é lido do seu aparelho; é uma conta feita aqui com o que já foi listado.</>,
          ]}
        />
        <p><strong>De quem reporta um relato</strong> pelo botão do mapa: o motivo escolhido, o comentário, o IP e os mesmos dados do aparelho.</p>
        <p>
          <strong>De quem confirma um relato</strong> (&quot;Eu também vi ou soube disso&quot;): só um código calculado a
          partir do IP, sem o IP em si, e a data. Serve para contar uma confirmação por conexão. O mapa mostra só o total.
        </p>
        <p><strong>De quem cria uma conta</strong>: o e-mail e a senha. Nome, data de nascimento e telefone são opcionais, e você escolhe se preenche. A senha fica guardada cifrada pelo Supabase; o projeto nunca enxerga a sua senha.</p>
        <p>
          <strong>O que não coletamos.</strong> Não usamos canvas, áudio ou bateria para montar impressão digital do seu
          aparelho. Não temos rastreador de publicidade nem ferramenta de medição de audiência. Não pedimos CPF, RG ou
          qualquer documento.
        </p>
      </>
    ),
  },
  {
    id: 'servicos-e-fotos',
    titulo: 'Relatos de serviço público e fotos',
    corpo: (
      <>
        <p>
          No relato de água, esgoto, saúde, ruas e demais serviços guardamos também a área, a unidade de saúde escolhida,
          a hora, as respostas às perguntas da área, se o problema ainda acontece e se alguém comunicou o órgão. Se você
          informar o <strong>número de protocolo do órgão</strong> ou o <strong>motivo de não ter comunicado</strong>,
          isso fica só com a administração e nunca aparece no mapa.
        </p>
        <Lista
          itens={[
            <><strong>Fotos são reduzidas no seu aparelho</strong> antes de sair dele, e nisso some o que o arquivo traz escondido: localização do GPS, modelo do celular, data. O servidor regrava a imagem de novo, sem nada disso.</>,
            <><strong>Nenhuma foto aparece sem moderação humana.</strong> Foto com rosto, placa de carro, documento, criança ou casa identificável é recusada; a recusada é apagada na hora e fica só um código do arquivo, para ele não ser enviado de novo.</>,
            <><strong>Material ilegal</strong> (abuso ou exploração de criança e adolescente) não é publicado nem apagado de imediato: fica guardado sob sigilo, sem acesso de ninguém além da administração, para a comunicação às autoridades que a lei exige, e é apagado em até 6 meses.</>,
            <>&quot;Continua assim&quot; e &quot;já resolveram&quot; guardam só um código calculado a partir do IP, como nas confirmações: um voto por conexão.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'o-que-aparece',
    titulo: 'O que aparece no mapa',
    corpo: (
      <>
        <p>
          O mapa é público e qualquer pessoa vê o que está nele. Por isso ele mostra bem menos do que o banco guarda.
        </p>
        <OQueApareceNoMapa />
        <p>
          Relatos de <strong>crimes sexuais, feminicídio, violência doméstica, perseguição, descumprimento de medida protetiva, cárcere privado, ameaça, extorsão, racismo, discriminação, tráfico, facção, porte de arma e violência contra idoso, criança ou pessoa com deficiência</strong> saem com menos precisão ainda: o
          ponto é arredondado para cerca de um quilômetro (mais ainda num sítio, ou quando é um dos poucos no bairro, que então não é citado), aparece só o mês do fato, o período do dia é omitido e o texto do relato não sai. É uma
          proteção contra alguém cruzar as informações e chegar à vítima. O mesmo vale para transporte de paciente e atendimento em casa, na Saúde: ali, o ponto seria a casa de quem está doente.
        </p>
        <p>
          O filtro automático bloqueia nome de pessoa, telefone, CPF, CEP e ofensa antes de publicar. Quando um trecho é
          censurado pela administração, o mapa exibe o texto editado e o original fica apenas no registro interno.
        </p>
      </>
    ),
  },
  {
    id: 'por-que',
    titulo: 'Por que guardamos cada coisa',
    corpo: (
      <>
        <p>A lei exige uma justificativa para cada dado. Estas são as nossas:</p>
        <Lista
          itens={[
            <><strong>O relato e o mapa</strong>: interesse público em segurança comunitária, a finalidade do projeto (art. 7, IX da LGPD).</>,
            <><strong>IP, dados do aparelho e identificador do aparelho</strong>: legítimo interesse em conter relato falso, ofensa e envio em massa (art. 7, IX). São esses dados que permitem aplicar o limite de dois relatos por hora, segurar para revisão o relato enviado por robô ou preenchido rápido demais, e apurar abuso depois.</>,
            <><strong>GPS do aparelho</strong>: consentimento (art. 7, I), dado no toque em &quot;Estou no local&quot; e na permissão do navegador.</>,
            <><strong>Relato de serviço público e fotos</strong>: interesse público na fiscalização dos serviços pela comunidade (art. 7, IX); a moderação das fotos é o que impede a exposição de terceiros.</>,
            <><strong>E-mail e senha da conta</strong>: executar o que você pediu ao se cadastrar (art. 7, V).</>,
            <><strong>Nome, data de nascimento e telefone</strong>: consentimento (art. 7, I). São opcionais e você pode retirar o consentimento quando quiser.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'quanto-tempo',
    titulo: 'Quanto tempo guardamos',
    corpo: (
      <>
        <Lista
          itens={[
            <><strong>IP, dados do aparelho, GPS e identificador do aparelho: 12 meses.</strong> No primeiro dia de cada mês, uma rotina automática apaga esses campos de tudo que passou do prazo. O relato continua no mapa, sem o rastro técnico.</>,
            <><strong>O relato</strong>: enquanto estiver publicado. Se for removido, o texto fica no registro de moderação por 12 meses, para podermos explicar a decisão se você questionar, e depois é apagado.</>,
            <><strong>A conta</strong>: enquanto você quiser. Em Minha conta, &quot;Excluir conta&quot; apaga na hora o login e os dados do perfil; você escolhe se os relatos ficam no mapa ou saem do ar.</>,
            <><strong>Pedidos de privacidade</strong>: guardamos o pedido e a resposta, como prova de que foi atendido.</>,
            <><strong>Fotos</strong>: enquanto o relato estiver publicado. A não moderada em 60 dias e a de relato tirado do ar há mais de 30 dias são apagadas automaticamente.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'com-quem',
    titulo: 'Com quem compartilhamos',
    corpo: (
      <>
        <p>Nunca vendemos nem cedemos dados para publicidade. Para o site funcionar, estes serviços tratam dados em nosso nome:</p>
        <Lista
          itens={[
            <><strong>Vercel</strong> (hospedagem, Estados Unidos): recebe cada acesso ao site, com IP e navegador, e mantém registro técnico.</>,
            <><strong>Supabase</strong> (banco de dados e contas, Estados Unidos): guarda os relatos e as contas.</>,
            <><strong>Resend</strong> (envio de e-mails, Estados Unidos, com envio a partir de São Paulo): recebe o seu e-mail para entregar a confirmação de cadastro e o link de senha nova.</>,
            <><strong>BrasilAPI</strong> (consulta de CEP, Brasil): recebe apenas o CEP digitado.</>,
            <><strong>Nominatim / OpenStreetMap</strong> (Alemanha): recebe o nome da rua e da cidade para devolver a coordenada, quando o CEP sozinho não basta.</>,
            <><strong>OpenFreeMap</strong> (imagens do mapa): o seu navegador busca os blocos do mapa direto nesse serviço, então ele enxerga o seu IP enquanto você navega.</>,
          ]}
        />
        <p>
          Vercel, Supabase e Resend são empresas de fora do Brasil, o que caracteriza transferência internacional de dados (art.
          33 da LGPD). Todos oferecem cláusulas contratuais de proteção para esse tratamento.
        </p>
        <p>
          <strong>Autoridade pública.</strong> Podemos entregar dados mediante ordem judicial ou requisição legal. Quando
          isso acontecer, registramos o pedido e, se a lei permitir, avisamos a pessoa envolvida.
        </p>
      </>
    ),
  },
  {
    id: 'seus-direitos',
    titulo: 'Seus direitos',
    corpo: (
      <>
        <p>A LGPD (art. 18) garante a você, sobre os seus dados:</p>
        <Lista
          itens={[
            <><strong>Ver</strong> o que guardamos e saber com quem compartilhamos.</>,
            <><strong>Corrigir</strong> o que estiver errado, incompleto ou desatualizado.</>,
            <><strong>Apagar</strong> dados tratados com consentimento, e pedir a remoção do seu relato ou da sua conta.</>,
            <><strong>Levar</strong> os dados em arquivo, para usar em outro serviço.</>,
            <><strong>Retirar o consentimento</strong> dos dados opcionais, sem perder o acesso ao site.</>,
            <><strong>Se opor</strong> a um tratamento que você considere indevido, e pedir a revisão de uma decisão automática (no nosso caso, a retenção de um relato pelo filtro).</>,
          ]}
        />
        <p>
          Use o formulário abaixo. Com conta, o perfil e os relatos também podem ser baixados em <Link href="/conta" className="underline underline-offset-4">Minha conta</Link>. Pedidos de acesso e de portabilidade têm prazo de até 15 dias pela lei. Se a resposta
          não satisfizer, você pode reclamar à <strong>ANPD</strong>, a Autoridade Nacional de Proteção de Dados.
        </p>
      </>
    ),
  },
  {
    id: 'menores',
    titulo: 'Crianças e adolescentes',
    corpo: (
      <p>
        O site não é destinado a menores de 18 anos e não perguntamos a idade de quem relata sem conta. Se identificarmos
        conta de menor de 16 anos sem autorização de quem é responsável, apagamos a conta e os dados vinculados a ela.
      </p>
    ),
  },
  {
    id: 'cookies',
    titulo: 'Cookies e o que fica no seu navegador',
    corpo: (
      <>
        <p>
          Guardamos só o indispensável: o <strong>cookie de sessão</strong> que mantém você conectado, e ele só existe se
          você entrar na sua conta. Quem apenas consulta o mapa ou envia um relato sem conta não recebe cookie nenhum.
        </p>
        <p>
          Não há cookie de publicidade, de medição de audiência ou de rede social. É por isso que você não vê neste site
          aquela faixa pedindo para aceitar cookies: não temos o que pedir.
        </p>
      </>
    ),
  },
  {
    id: 'seguranca',
    titulo: 'Como protegemos',
    corpo: (
      <>
        <Lista
          itens={[
            'Todo o site roda em conexão cifrada, com certificado válido.',
            'As senhas ficam cifradas no Supabase e não trafegam nem são exibidas em lugar nenhum.',
            'IP e dados do aparelho vivem em colunas privadas, fora do mapa e de qualquer endereço público do site.',
            'A administração exige conta e lista de administradores; toda ação de moderação fica registrada com data e autor.',
            'O site envia cabeçalhos de segurança e política de conteúdo que limitam o que o navegador pode carregar.',
          ]}
        />
        <p>
          Nenhum sistema é perfeito. Se houver incidente de segurança com risco relevante, comunicamos as pessoas afetadas
          e a ANPD, como manda o art. 48 da LGPD.
        </p>
      </>
    ),
  },
  {
    id: 'mudancas',
    titulo: 'Mudanças nesta política',
    corpo: (
      <p>
        Quando algo mudar, atualizamos esta página e a data no topo. Se a mudança for relevante para você, avisamos em
        destaque no site antes de passar a valer. As versões anteriores ficam no histórico público do projeto.
      </p>
    ),
  },
];

export default function Page() {
  return (
    <Documento
      sobretitulo="Privacidade"
      titulo="O que guardamos sobre você."
      atualizadoEm={EM_VIGOR}
      resumo={
        <>
          Em português claro: o que o site registra quando você relata, o que vai parar no mapa, o que nunca sai do banco,
          por quanto tempo fica e como pedir para ver ou apagar. Para as regras de uso, veja os{' '}
          <Link href="/termos" className="text-amber underline underline-offset-4">termos de uso</Link>.
        </>
      }
      secoes={SECOES}
      rodape={
        <section id="pedido" className=" pt-4">
          <Esquecer><PedidoPrivacidade /></Esquecer>
          <SaidaRapida />
        </section>
      }
    />
  );
}
