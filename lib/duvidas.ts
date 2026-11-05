// Central de dúvidas: as perguntas de quem chega sem saber o que é o site.
// Texto simples com duas marcações: **negrito** e [rótulo](/link). Assim a mesma
// lista serve à página /duvidas, ao painel rápido do cabeçalho e à busca, que
// compara só o texto, sem marcação.
export type Duvida = { id: string; pergunta: string; resposta: string[]; busca?: string };
export type Grupo = { id: string; titulo: string; itens: Duvida[] };

export const GRUPOS: Grupo[] = [
  {
    id: 'o-que-e',
    titulo: 'O que é o Alerta Cariri',
    itens: [
      {
        id: 'o-que-e',
        pergunta: 'O que é o Alerta Cariri?',
        resposta: [
          'Um mapa colaborativo onde quem mora no Crato conta um crime que viveu, viu ou soube, ou um problema num serviço público: falta d’água, esgoto, posto sem médico, buraco, rua apagada, lixo, obra parada. Cada relato vira um ponto aproximado no mapa, para todo mundo enxergar o que acontece, inclusive o que nunca chegou à polícia ou ao órgão responsável.',
          'É um projeto de extensão em Direito Penal. Nesta fase, só o Crato recebe relatos.',
        ],
        busca: 'site para que serve sobre projeto',
      },
      {
        id: 'investigam',
        pergunta: 'Vocês são da polícia? Vocês investigam?',
        resposta: [
          '**Não.** O Alerta Cariri não é polícia, não investiga, não prende ninguém e não repassa relatos para a polícia. A gente só **mapeia**: o relato fica público, com local aproximado, para dar visibilidade ao que acontece no bairro.',
          'Para um caso ser investigado, ele precisa de um boletim de ocorrência. Veja [onde registrar](/ajuda#bo).',
        ],
        busca: 'policia investigacao investigar delegado prender denuncia vai para policia encaminham',
      },
      {
        id: 'vinculo',
        pergunta: 'O site é do governo, da prefeitura ou da polícia?',
        resposta: [
          '**Não.** É um projeto de extensão universitária, independente. Não tem relação com a Polícia Militar, a Polícia Civil ou qualquer força de segurança, nem com o Governo do Estado do Ceará, a Prefeitura do Crato, outras prefeituras ou o Governo Federal.',
          'Em emergência, ligue **190** (Polícia Militar), **192** (SAMU) ou **153** (Guarda Municipal do Crato). Os outros números estão na [rede de apoio](/ajuda).',
        ],
        busca: 'governo prefeitura estado federal oficial vinculo dono quem faz independente guarda',
      },
      {
        id: 'outras-cidades',
        pergunta: 'Por que só o Crato?',
        resposta: ['O projeto começou pelo Crato. Juazeiro do Norte e Barbalha aparecem como "em breve" e entram quando a moderação der conta de mais cidades.'],
        busca: 'juazeiro barbalha cidade cariri',
      },
    ],
  },
  {
    id: 'relatar',
    titulo: 'Relatar',
    itens: [
      {
        id: 'como-relatar',
        pergunta: 'Como faço um relato?',
        resposta: [
          'Toque em **Relatar**, no alto da tela. São quatro etapas curtas: **onde** (CEP e um ponto no mapa), **o que aconteceu** (tipo e descrição, sem nomes), **quando** (data e período do dia) e **você** (se viveu, viu ou soube, e se houve boletim). Leva uns dois minutos e não precisa de conta.',
          'No fim você recebe um **protocolo**, como AC-1A2B3C4D5E6F. Guarde: é com ele que você acompanha o relato.',
        ],
        busca: 'como denunciar relatar enviar passo a passo protocolo conta cadastro',
      },
      {
        id: 'o-que-acontece',
        pergunta: 'O que acontece com o meu relato depois que eu envio?',
        resposta: [
          'Primeiro, uma checagem automática procura nome, telefone, placa, endereço e ofensa. Se estiver tudo certo, o relato entra no mapa **na hora**, com o ponto arredondado para uns 100 metros e o texto sem dados pessoais. Se a checagem ficar em dúvida, ele espera um administrador olhar. Casos de violência sexual, violência doméstica, feminicídio, perseguição, descumprimento de medida protetiva, cárcere privado, ameaça, extorsão, racismo, discriminação, tráfico, facção, porte de arma e violência contra idoso, criança ou pessoa com deficiência **sempre** passam por revisão humana antes de aparecer.',
          'Ele **não vai para a polícia** e ninguém vai procurar você. O relato serve para visibilidade pública e para os números do site, como a taxa de casos que nunca viraram boletim e o [boletim mensal](/boletim).',
          'Você acompanha tudo na [consulta do protocolo](/protocolo).',
        ],
        busca: 'minha denuncia depois envio acontece para onde vai publicado revisao',
      },
      {
        id: 'nao-apareceu',
        pergunta: 'Por que meu relato não apareceu no mapa?',
        resposta: [
          'Três motivos comuns: ele está **em revisão** (a checagem pediu um olhar humano, ou é um caso sensível, que sempre é revisado); o **filtro de período** do mapa não cobre a data do fato (o padrão é "últimos 30 dias"); ou é um **caso sensível**, que aparece numa área maior e só com o mês.',
          'A [consulta do protocolo](/protocolo) diz em que pé ele está.',
        ],
        busca: 'sumiu nao aparece cade nao publicou demora retido',
      },
      {
        id: 'o-que-pode',
        pergunta: 'O que posso e o que não posso relatar?',
        resposta: [
          'Pode: um crime que aconteceu no Crato, que você viveu, presenciou ou soube, contado sem identificar ninguém.',
          'Não entra: suspeita sem fato ("vi uma pessoa estranha"), briga que não é crime, reclamação de serviço público, boato e acusação contra alguém pelo nome. As [regras do relato](/regras) têm exemplos.',
        ],
        busca: 'pode nao pode permitido proibido regras',
      },
      {
        id: 'nomear-alguem',
        pergunta: 'Posso denunciar uma pessoa pelo nome?',
        resposta: [
          '**Não.** Nada de nome, apelido, placa, endereço ou foto, nem de quem fez nem de quem sofreu. Você pode estar enganado, e uma acusação pública não se desfaz.',
          'Se você sabe quem foi, conte à polícia: o [Disque-Denúncia 181](/ajuda#anonimo) é anônimo. Acusar quem você sabe ser inocente é crime (denunciação caluniosa, art. 339 do Código Penal).',
        ],
        busca: 'nome placa suspeito autor apontar acusar identificar',
      },
      {
        id: 'apagar',
        pergunta: 'Posso apagar ou corrigir meu relato?',
        resposta: [
          'Com conta: em **Minha conta**, toque em **Tirar do ar**. Sem conta: peça pelo [formulário da privacidade](/privacidade#pedido), informando o protocolo.',
          'Para corrigir categoria ou um trecho do texto, use o mesmo formulário: a administração pode ajustar.',
        ],
        busca: 'apagar excluir remover corrigir editar arrependi',
      },
    ],
  },
  {
    id: 'policia',
    titulo: 'Polícia e boletim de ocorrência',
    itens: [
      {
        id: 'substitui-bo',
        pergunta: 'O relato aqui substitui o boletim de ocorrência?',
        resposta: [
          '**Não.** O boletim é o registro oficial: é ele que abre investigação e entra nas estatísticas da Secretaria da Segurança. Muitos casos dá para registrar pela internet, na Delegacia Eletrônica.',
          'Veja [onde e como registrar](/ajuda#bo).',
        ],
        busca: 'bo boletim ocorrencia delegacia eletronica oficial registrar',
      },
      {
        id: 'emergencia',
        pergunta: 'E se for uma emergência?',
        resposta: ['Ligue **190** (Polícia Militar) ou **192** (SAMU). O site não aciona ninguém e não é acompanhado em tempo real.'],
        busca: 'urgente agora perigo socorro 190 192',
      },
      {
        id: 'bo-depois',
        pergunta: 'Fiz o boletim depois de relatar. Preciso avisar?',
        resposta: [
          'Não é obrigatório, mas ajuda: na [consulta do protocolo](/protocolo), toque em **Sim, registrei**. Nada muda no mapa, só a conta de quantos relatos viraram boletim.',
        ],
        busca: 'registrei depois avisar protocolo boletim',
      },
      {
        id: 'por-que-bo',
        pergunta: 'Por que vocês perguntam se houve boletim?',
        resposta: [
          'Para medir a **subnotificação**: quantos crimes nunca chegam à polícia. Esse número não existe em nenhuma fonte oficial, porque o que não foi registrado não está no banco da polícia.',
          'A sua resposta nunca aparece sozinha: só somada às outras, arredondada e com pelo menos 30 respostas.',
        ],
        busca: 'subnotificacao pergunta boletim estatistica',
      },
    ],
  },
  {
    id: 'privacidade',
    titulo: 'Privacidade e segurança',
    itens: [
      {
        id: 'anonimo',
        pergunta: 'Sou identificado quando relato?',
        resposta: [
          'O mapa **não mostra quem relatou**, e sem conta não pedimos seu nome. O site guarda dados técnicos do envio (como IP e aparelho) só para combater abuso; só a administração vê, e eles podem ser entregues por ordem judicial.',
          'Por isso não prometemos anonimato absoluto. Detalhes na [política de privacidade](/privacidade).',
        ],
        busca: 'anonimo anonimato identificado sigilo ip quem ve meus dados',
      },
      {
        id: 'local-aproximado',
        pergunta: 'Por que o ponto no mapa não é no lugar exato?',
        resposta: [
          'Para proteger quem sofreu e quem relatou. O ponto público é arredondado para uns **100 metros**. Em violência sexual, violência doméstica, feminicídio, perseguição, descumprimento de medida protetiva, cárcere privado, ameaça, extorsão, racismo, discriminação, tráfico, facção, porte de arma, homicídio e violência contra idoso, criança ou pessoa com deficiência, a área é de **1 km**, só aparece o mês e o texto não sai.',
        ],
        busca: 'exato aproximado localizacao endereco ponto errado',
      },
      {
        id: 'sair-rapido',
        pergunta: 'Alguém mexe no meu celular. Como relato com segurança?',
        resposta: [
          'Use uma aba anônima. No formulário e na rede de apoio há o botão **Sair rápido**: um toque, ou Esc duas vezes, troca a página por uma busca qualquer.',
          'Precisa de apoio agora? Veja a [rede de apoio](/ajuda#mulher).',
        ],
        busca: 'violencia domestica agressor vigiado seguranca sair rapido escondido',
      },
    ],
  },
  {
    id: 'falso',
    titulo: 'Relato falso, errado ou que cita você',
    itens: [
      {
        id: 'relato-falso',
        pergunta: 'Encontrei um relato falso. O que faço?',
        resposta: [
          'Toque no ponto do mapa e, na ficha, em **Reportar**. Escolha o motivo (parece falso, identifica alguém, ofensivo, não é ocorrência, repetido) e envie.',
          'Todo reporte chega à fila de moderação. Quando **três pessoas diferentes** reportam o mesmo relato, ele pode sair do ar sozinho até a administração decidir; para ninguém derrubar relatos em série trocando de internet, essa retirada automática tem limites.',
        ],
        busca: 'falso falsa mentira mentiroso inventado errado denuncia denunciar relato reportar remover',
      },
      {
        id: 'confirmar',
        pergunta: 'O que é "Eu também vi ou soube disso"?',
        resposta: [
          'Na ficha de um relato, quem também viu ou soube do mesmo fato pode confirmar. A ficha mostra quantas pessoas confirmaram: é um sinal de que o relato não está sozinho, não uma prova.',
          'Vale uma confirmação por conexão, e casos sensíveis não recebem confirmação. O número não muda o tamanho nem o destaque do ponto.',
        ],
        busca: 'confirmar confirmacao tambem vi verdade credibilidade',
      },
      {
        id: 'me-cita',
        pergunta: 'Um relato fala de mim, da minha família ou do meu comércio.',
        resposta: [
          'Reporte pelo mapa com o motivo **Identifica alguém**. Se quiser, faça também um pedido pelo [formulário da privacidade](/privacidade#pedido): pela LGPD, você pode pedir correção ou remoção.',
          'A administração pode apagar só o trecho que identifica ou tirar o relato do ar.',
        ],
        busca: 'meu nome minha loja comercio familia citado exposto difamacao',
      },
      {
        id: 'falso-crime',
        pergunta: 'Inventar um relato é crime?',
        resposta: [
          'Pode ser. Levar à polícia ou à Justiça um crime que não aconteceu é **comunicação falsa de crime** (art. 340 do Código Penal), e acusar quem você sabe ser inocente é **denunciação caluniosa** (art. 339). O registro técnico do envio fica guardado e pode ser entregue à Justiça.',
        ],
        busca: 'crime mentir falso lei artigo punicao',
      },
      {
        id: 'removido',
        pergunta: 'Meu relato foi tirado do ar. E agora?',
        resposta: ['Peça explicação pelo [formulário da privacidade](/privacidade#pedido), com o protocolo. Toda decisão da moderação fica registrada com data e autor.'],
        busca: 'removido tirado do ar recusado contestar',
      },
    ],
  },
  {
    id: 'servicos',
    titulo: 'Serviços públicos',
    itens: [
      {
        id: 'areas',
        pergunta: 'O que são as áreas, como Água, Saúde e Ruas?',
        resposta: [
          'Além da segurança, cada serviço público do Crato tem a sua página: água, esgoto, saúde, ruas, iluminação, lixo, obras, educação, meio ambiente e outros. Escolha a área no botão ao lado do logo, no alto da página.',
          'Cada página mostra o problema do jeito que faz sentido para ele: na água, onde faltou na última semana; na saúde, cada posto com a sua ficha; na iluminação, há quantas noites a rua está apagada.',
        ],
        busca: 'agua esgoto saude posto rua buraco iluminacao lixo obra escola abas paginas servico publico',
      },
      {
        id: 'vai-para-prefeitura',
        pergunta: 'O relato vai para a Prefeitura, a SAAEC ou o posto?',
        resposta: [
          '**Não.** Como na segurança, o Alerta Cariri só **mapeia**: o problema fica público, mas ninguém do órgão é avisado por nós. Para entrar na fila de conserto, comunique o órgão responsável e guarde o protocolo dele.',
          'Cada página de área tem o bloco **Quem resolve**, com o telefone de quem responde primeiro e a quem subir se não resolverem. A lista completa está na [rede de apoio](/ajuda#servicos).',
        ],
        busca: 'prefeitura saaec ambiental enel secretaria encaminha envia orgao chamado protocolo reclamacao ouvidoria',
      },
      {
        id: 'quem-e-responsavel',
        pergunta: 'Posto de saúde é do SUS ou da Prefeitura?',
        resposta: [
          'O SUS é um sistema nacional, e município, Estado e União respondem por partes dele. Quem cuida do posto de saúde (USF), do CAPS e dos centros de especialidades do Crato é a **Secretaria Municipal de Saúde**. A Policlínica é do Consórcio de Saúde da microrregião. A Ouvidoria do SUS, no **136**, recebe a reclamação e encaminha a quem cuida da unidade.',
          'Na água e no esgoto também tem dono: a **SAAEC** é o serviço de água do município, e a **Ambiental Crato** é a empresa privada que cuida da rede de esgoto por concessão do município. A conta de água e esgoto é com a SAAEC.',
        ],
        busca: 'sus 136 secretaria municipal saude estado federal policlinica saaec ambiental esfera responsavel dono',
      },
      {
        id: 'fotos',
        pergunta: 'Posso mandar fotos? Quem vê?',
        resposta: [
          'Sim, até 4 fotos nos relatos de serviço público. A foto é reduzida no seu celular e perde a localização e os dados escondidos no arquivo antes de sair dele.',
          'Nenhuma foto aparece sem passar por uma pessoa da moderação. Foto com rosto, placa de carro, documento, criança ou fachada que identifique a casa é recusada. Fotografe o problema, não as pessoas. No relato de crime não há foto.',
        ],
        busca: 'foto imagem camera anexar enviar quem ve moderacao rosto placa',
      },
      {
        id: 'resolvido',
        pergunta: 'Consertaram. Como aviso que foi resolvido?',
        resposta: [
          'Quem relatou avisa pelo [protocolo](/protocolo): o ponto fica marcado como resolvido, com a data. Quem passa pelo lugar também pode tocar no ponto e escolher **Continua assim** ou **Já resolveram**; com pelo menos três votos dizendo que resolveu, dois a mais que os de quem diz que continua, o ponto muda sozinho.',
          'O ponto não some do mapa: resolvido também é informação, e mostra quanto tempo levou.',
        ],
        busca: 'resolvido consertaram arrumaram voltou terminou avisar marcar fechado continua',
      },
    ],
  },
  {
    id: 'mapa',
    titulo: 'Usar o mapa e os números',
    itens: [
      {
        id: 'ler-mapa',
        pergunta: 'Como leio o mapa?',
        resposta: [
          'Cada ponto colorido é um relato; a cor é a categoria. Um círculo com número junta relatos próximos: aproxime para separar. Toque num ponto para ler a ficha.',
          'No modo **Calor**, a cor mostra onde há **mais relatos**, não onde é mais perigoso. Quer um passeio guiado? [Comece o tour](/#tour).',
        ],
        busca: 'ponto cor circulo numero calor tutorial como usar tour',
      },
      {
        id: 'perigoso',
        pergunta: 'O mapa mostra os bairros mais perigosos?',
        resposta: [
          '**Não.** Um bairro onde as pessoas relatam mais aparece mais, aconteça o que acontecer. Por isso o site não faz ranking de bairros e não calcula taxa por habitante.',
        ],
        busca: 'perigoso violento pior bairro ranking seguro',
      },
      {
        id: 'filtros',
        pergunta: 'Como vejo só o meu bairro, um tipo de crime ou outro período?',
        resposta: [
          'No computador, use a barra acima do mapa; no celular, o botão **Filtros**. Dá para escolher período, tipo, categorias e **Meu bairro**, ou buscar uma rua, um bairro ou um CEP no mapa.',
          'O endereço da página guarda o recorte: é só compartilhar o link.',
        ],
        busca: 'filtro bairro tipo periodo buscar cep compartilhar link',
      },
      {
        id: 'usar-numeros',
        pergunta: 'Posso usar os números num trabalho ou numa reportagem?',
        resposta: [
          'Pode, citando a fonte. Há o [boletim mensal](/boletim), com nota de interpretação, e os [dados abertos](/dados), com contagens por mês, bairro e categoria.',
          'Lembre: são relatos da comunidade, não ocorrências confirmadas.',
        ],
        busca: 'pesquisa tcc reportagem imprensa dados csv boletim citar',
      },
      {
        id: 'apoio',
        pergunta: 'Preciso de ajuda, não só de relatar.',
        resposta: ['A [rede de apoio](/ajuda) diz a quem recorrer em cada situação, com telefone: violência contra a mulher, violência sexual, racismo, celular roubado, orientação jurídica gratuita.'],
        busca: 'ajuda apoio telefone 180 100 181 defensoria mulher vitima',
      },
    ],
  },
];

export const TODAS = GRUPOS.flatMap((g) => g.itens.map((d) => ({ ...d, grupo: g.titulo })));

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plano = (s: string) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

// Busca tolerante, para quem escreve como fala: ignora acento, caixa e palavras
// de ligação; compara pelo radical ("falsa" acha "falso", "anônimo" acha
// "anonimato"); basta metade das palavras bater, e o que bate na pergunta vem primeiro.
const VAZIAS = new Set('a o as os e de da do das dos em no na nos nas um uma uns umas que pra para por com sem se eu meu minha meus minhas me vai vou foi ser sou tem ter como qual quais onde quando porque por que isso isto esse essa aqui ai la ja nao sim mas ou ao aos achei encontrei quero saber gostaria preciso'.split(' '));
const radical = (w: string) => (w.length <= 4 ? w : w.slice(0, Math.max(4, w.length - 3)));

export function buscar(termo: string) {
  const palavras = sem(termo).split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !VAZIAS.has(p)).map(radical);
  if (!palavras.length) return [];
  const minimo = Math.max(1, Math.ceil(palavras.length / 2));
  return TODAS.map((d) => {
    const p = sem(d.pergunta);
    const chave = sem(d.busca ?? '');
    const texto = sem(d.resposta.map(plano).join(' '));
    let bate = 0;
    let peso = 0;
    // pergunta vale mais que as palavras-chave, que valem mais que a resposta
    for (const w of palavras) {
      const v = p.includes(w) ? 3 : chave.includes(w) ? 2 : texto.includes(w) ? 1 : 0;
      if (v) { bate++; peso += v; }
    }
    return bate >= minimo ? { d, peso } : null;
  })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.peso - a.peso)
    .map((x) => x.d);
}

// As que mais aparecem na dúvida de quem chega: o painel rápido abre com elas.
export const PRINCIPAIS = ['o-que-acontece', 'investigam', 'como-relatar', 'relato-falso', 'anonimo', 'substitui-bo'];
