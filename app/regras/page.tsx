import type { Metadata } from 'next';
import Link from 'next/link';
import Documento, { Lista, type Secao } from '@/components/legal/Documento';

export const metadata: Metadata = {
  title: 'Regras do relato',
  description: 'O que entra no mapa do Alerta Cariri, o que não entra, e por quê. Em português claro, antes de você escrever.',
};

const EM_VIGOR = '31 de outubro de 2026';

// Contraste do que entra e do que não entra: é a dúvida de quem está com o
// formulário aberto, e responder antes evita o relato recusado.
function EntraOuNao() {
  const entra = [
    'Um crime que aconteceu, com data e lugar',
    'Um fato que você viveu, presenciou ou soube',
    'Algo ocorrido no Crato',
    'Descrição do que houve, sem nome de ninguém',
  ];
  const naoEntra = [
    '"Vi uma pessoa suspeita" sem fato nenhum',
    'Briga de vizinho que não é crime',
    'Reclamação de buraco, lixo ou serviço público',
    'Boato ou "ouvi dizer que vai acontecer"',
    'Acusação contra alguém que você nomeia',
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink">Entra no mapa</p>
        <ul className="mt-4 space-y-2">
          {entra.map((t) => (
            <li key={t} className="flex gap-3 text-sm">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber" />
              <span className="min-w-0 text-ink-muted">{t}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-accent/25 bg-accent/[0.07] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Não entra</p>
        <ul className="mt-4 space-y-2">
          {naoEntra.map((t) => (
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
    id: 'para-que-serve',
    titulo: 'Para que serve este mapa',
    corpo: (
      <>
        <p>
          Para mostrar <strong>onde</strong> o crime acontece no Crato, a partir de quem vive aqui. Boa parte do que
          acontece nunca chega à polícia, e o que não é registrado não existe em estatística nenhuma. Este mapa é uma
          tentativa de enxergar essa parte.
        </p>
        <p>
          Ele <strong>não</strong> é um canal de denúncia à polícia, não aciona ninguém e não investiga nada. Em
          emergência, ligue <strong>190</strong>. Para registrar oficialmente, procure a Polícia Civil ou a delegacia
          eletrônica.
        </p>
      </>
    ),
  },
  {
    id: 'o-que-entra',
    titulo: 'O que entra e o que não entra',
    corpo: (
      <>
        <p>O mapa é de <strong>crime que aconteceu</strong>. Isso deixa de fora várias coisas legítimas que simplesmente não são daqui:</p>
        <EntraOuNao />
        <p>
          <strong>Sobre &quot;pessoa suspeita&quot;.</strong> Este é o único item da lista que merece explicação.
          Relato de gente parada na rua, sem crime nenhum, é como um mapa de segurança vira ferramenta de perseguição,
          quase sempre contra quem é pobre, jovem ou negro. Numa cidade do tamanho do Crato, isso tem nome e endereço.
          Se houve um crime, relate o crime. Se não houve, não há o que relatar aqui.
        </p>
      </>
    ),
  },
  {
    id: 'nao-identifique',
    titulo: 'Não identifique ninguém',
    corpo: (
      <>
        <p>
          A regra mais importante, e a que mais derruba relato: <strong>não escreva nada que identifique uma pessoa</strong>.
          Vale para suspeito, para vítima e para testemunha.
        </p>
        <Lista
          itens={[
            'Nome, sobrenome ou apelido.',
            'Endereço, número da casa ou "a casa da esquina com a padaria".',
            'Placa de veículo.',
            'Telefone, CPF, RG ou perfil de rede social.',
            'Descrição que só serve para apontar uma pessoa específica do bairro.',
          ]}
        />
        <p>
          Dois motivos. O primeiro é que você pode estar errado, e acusar publicamente quem não fez nada causa um dano
          que não se desfaz. O segundo é a lei: comunicar crime que você sabe não ter acontecido é{' '}
          <strong>comunicação falsa de crime</strong> (art. 340 do Código Penal), e acusar quem você sabe ser inocente é{' '}
          <strong>denunciação caluniosa</strong> (art. 339).
        </p>
        <p>
          Uma checagem automática procura esses dados antes de publicar. Ela recusa o que é claro e segura o que fica em
          dúvida para um administrador olhar. Ela não é perfeita: &quot;o filho da dona Maria do mercadinho&quot; passa por
          qualquer filtro, e é por isso que a regra existe escrita aqui.
        </p>
      </>
    ),
  },
  {
    id: 'escreva-assim',
    titulo: 'Como escrever',
    corpo: (
      <>
        <p>Conte como contaria para um vizinho: o que houve, onde e quando. Objetivo, sem adjetivo.</p>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ok">Funciona</p>
          <p className="mt-2 text-sm leading-relaxed">
            &quot;Dois homens em uma moto abordaram um pedestre na avenida e levaram o celular. Era por volta das 20h.&quot;
          </p>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-accent">Não funciona</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            &quot;Foi o rapaz que mora na rua de trás, todo mundo sabe quem é, placa ABC-1234, aquele vagabundo.&quot;
          </p>
        </div>
        <p>
          Descreva o que a pessoa <strong>fez</strong>, não como ela é. Cor da pele não ajuda ninguém a entender o fato e
          acaba recaindo sobre quem não tem nada a ver: relato com esse tipo de descrição passa por revisão humana antes
          de ir ao mapa. Roupa e veículo podem, porque descrevem o fato.
        </p>
        <p>
          Lugar você marca pelo CEP e ajusta no mapa. O ponto publicado é sempre aproximado, nunca o endereço exato.
        </p>
      </>
    ),
  },
  {
    id: 'o-que-acontece',
    titulo: 'O que acontece depois que você envia',
    corpo: (
      <>
        <Lista
          itens={[
            'O relato passa pela checagem automática e, se estiver tudo certo, entra no mapa na hora.',
            'Se a checagem ficar em dúvida, ele espera um administrador olhar. Você acompanha pelo protocolo.',
            'Violência sexual, violência doméstica, feminicídio, perseguição, descumprimento de medida protetiva, cárcere privado e violência contra idoso, criança ou pessoa com deficiência sempre passam por revisão humana antes de aparecer, para conferir que o texto não identifica ninguém.',
            'Qualquer pessoa pode reportar um relato no mapa. Todo reporte vai para a fila da moderação, e com três pessoas diferentes ele pode sair do ar até alguém decidir.',
            'A administração pode publicar, corrigir a categoria, apagar um trecho que identifique alguém, tirar do ar ou excluir.',
            'Toda decisão fica registrada com data e autor.',
          ]}
        />
        <p>
          Cada conexão publica direto até <strong>dois relatos por hora</strong>. Do terceiro em diante, uma pessoa olha antes de
          publicar: muita gente divide a mesma rede, e o vizinho não pode ficar sem relatar. É o que segura envio em massa sem atrapalhar
          quem tem algo real para contar.
        </p>
      </>
    ),
  },
  {
    id: 'consequencias',
    titulo: 'Se as regras forem quebradas',
    corpo: (
      <>
        <Lista
          itens={[
            'Relato fora do escopo ou que identifica alguém sai do ar.',
            'Relato inventado sai do ar e o registro técnico do envio fica guardado.',
            'Uso repetido para atingir alguém leva ao encerramento da conta.',
            'Em caso grave, os registros podem ser entregues mediante ordem judicial.',
          ]}
        />
        <p>
          Se o seu relato saiu do ar e você acha que foi engano, peça explicação pelo{' '}
          <Link href="/privacidade#pedido">formulário da página de privacidade</Link>, com o protocolo em mãos.
        </p>
      </>
    ),
  },
  {
    id: 'boletim',
    titulo: 'Por que perguntamos sobre o boletim de ocorrência',
    corpo: (
      <>
        <p>
          No fim do formulário há uma pergunta: se houve boletim de ocorrência. A resposta{' '}
          <strong>não aparece no mapa</strong> e não é ligada ao seu relato em lugar nenhum público.
        </p>
        <p>
          Ela entra só numa conta: quantos dos relatos daqui nunca viraram registro policial. Esse número não existe em
          nenhuma fonte oficial, por um motivo simples: o que não foi registrado na polícia não está no banco da polícia.
          É a única estatística que um mapa comunitário consegue produzir e um órgão público não.
        </p>
        <p>
          <strong>Não registrar não é problema nenhum aqui.</strong> Muita gente não registra por falta de tempo, por
          medo, por achar que não vai dar em nada. Responder &quot;não&quot; ajuda tanto quanto responder &quot;sim&quot;.
        </p>
        <p>
          Se registrar depois, avise pela <Link href="/protocolo">consulta do protocolo</Link>: a conta passa a mostrar
          também quem foi à polícia depois de relatar aqui. Para saber onde registrar, veja{' '}
          <Link href="/ajuda#bo">onde buscar ajuda</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'bairro',
    titulo: 'Sobre o seu bairro aparecer no mapa',
    corpo: (
      <>
        <p>
          Mais relatos num bairro pode significar mais participação, não mais crime. Um bairro onde as pessoas relatam
          aparece mais que um bairro onde ninguém relata, mesmo que aconteça a mesma coisa nos dois.
        </p>
        <p>
          Por isso o mapa fala em <strong>relatos</strong>, nunca em crimes confirmados, e não publica taxa por habitante:
          sem população confiável por bairro, uma taxa errada é pior que nenhuma.
        </p>
      </>
    ),
  },
];

export default function Page() {
  return (
    <Documento
      sobretitulo="Regras do relato"
      titulo="O que entra neste mapa."
      atualizadoEm={EM_VIGOR}
      resumo={
        <>
          Em português claro, antes de você escrever: o que é um relato daqui, o que fica de fora, e a regra que mais
          derruba relato, que é identificar alguém. Para o texto formal, veja os{' '}
          <Link href="/termos" className="text-amber underline underline-offset-4">termos de uso</Link>.
        </>
      }
      secoes={SECOES}
      rodape={
        <div className="card mt-4 flex flex-wrap items-center justify-between gap-4 p-7">
          <p className="text-sm text-ink-muted">Leu as regras e tem algo para contar?</p>
          <Link href="/relatar" className="btn-primary">Relatar</Link>
        </div>
      }
    />
  );
}
