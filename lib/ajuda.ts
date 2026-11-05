// Rede de apoio: a quem recorrer em cada situação. Serve à página /ajuda e ao
// "próximo passo" que aparece depois de enviar um relato.
//
// Contatos conferidos em 31/10/2026 em fontes públicas: Ministério das Mulheres (180),
// Ministério dos Direitos Humanos (100), SSPDS (181), MPCE e Senado Federal (rede de
// atendimento do Ceará), gov.br (BO eletrônico), MJSP (Celular Seguro), CVV (188) e
// imprensa local (O Povo: 153 da Prefeitura do Crato e Delegacia Regional).
// O Ceará não usa o 197 da Polícia Civil de outros estados: não pôr.
// ponytail: lista manual; revisar a cada trimestre e mudar CONFERIDO_EM.
export const CONFERIDO_EM = '5 de novembro de 2026';

export type Canal = {
  nome: string;
  contato: string; // o que aparece escrito
  href?: string; // tel:, https://wa.me/ ou site
  extra?: { rotulo: string; href: string }; // segundo meio (WhatsApp, site)
  nota?: string;
};

const wa = (n: string) => `https://wa.me/55${n.replace(/\D/g, '')}`;

export const CANAIS = {
  pm: { nome: 'Polícia Militar', contato: '190', href: 'tel:190', nota: 'Emergência, 24 horas.' },
  samu: { nome: 'SAMU', contato: '192', href: 'tel:192', nota: 'Socorro médico, 24 horas.' },
  bombeiros: { nome: 'Corpo de Bombeiros', contato: '193', href: 'tel:193', nota: 'Incêndio, resgate e salvamento.' },
  guarda: {
    nome: 'Guarda Municipal do Crato',
    contato: '153',
    href: 'tel:153',
    nota: 'Gratuito, 24 horas. O mesmo número atende Defesa Civil e trânsito (Demutran). Para socorro médico, ligue 192.',
  },
  delegaciaCrato: {
    nome: 'Polícia Civil · Delegacia do Crato',
    contato: '(88) 2113-0540',
    href: 'tel:+558821130540',
    nota: 'Av. Maria Maildes de Siqueira, s/n, Alto da Penha. Para registrar ocorrência e acompanhar investigação. Ligue antes para confirmar horário.',
  },
  cvv: {
    nome: 'CVV · Centro de Valorização da Vida',
    contato: '188',
    href: 'tel:188',
    extra: { rotulo: 'Chat em cvv.org.br', href: 'https://cvv.org.br/' },
    nota: 'Apoio emocional e prevenção do suicídio. Gratuito, sigiloso, 24 horas.',
  },
  mulher: {
    nome: 'Central de Atendimento à Mulher',
    contato: '180',
    href: 'tel:180',
    extra: { rotulo: 'WhatsApp (61) 9610-0180', href: wa('61 9610-0180') },
    nota: 'Gratuito, sigiloso, 24 horas. Orienta e encaminha.',
  },
  ddmCrato: {
    nome: 'Delegacia de Defesa da Mulher do Crato',
    contato: '(88) 3102-1250',
    href: 'tel:+558831021250',
    extra: { rotulo: 'deamcrato@pc.ce.gov.br', href: 'mailto:deamcrato@pc.ce.gov.br' },
    nota: 'Rua Dom Quintino, 704, Centro. Ligue antes para confirmar o horário.',
  },
  casaMulher: {
    nome: 'Casa da Mulher Cearense',
    contato: '(88) 98128-8071',
    href: 'tel:+5588981288071',
    extra: { rotulo: '(85) 3106-3145', href: 'tel:+558531063145' },
    nota: 'Em Juazeiro do Norte: Av. Padre Cícero, 4501, São José. Funciona 24 horas, todos os dias, e atende o Cariri, com delegacia, Defensoria, Ministério Público e Judiciário no mesmo lugar.',
  },
  casaCratense: {
    nome: 'Casa da Mulher Cratense',
    contato: '(88) 99441-5122',
    href: 'tel:+5588994415122',
    nota: 'Da Prefeitura, para mulheres de 19 a 59 anos que moram no Crato. Rua José Carvalho, 378, Centro; segunda a sexta, das 8h às 17h. Fora desse horário: 180 ou a Casa da Mulher Cearense, 24 horas.',
  },
  creas: {
    nome: 'CREAS do Crato',
    contato: '(88) 99440-5478',
    href: 'tel:+5588994405478',
    nota: 'Da Prefeitura, para famílias em situação de risco social. Segunda a sexta, das 8h às 17h.',
  },
  conselhoTutelar: {
    nome: 'Conselho Tutelar do Crato',
    contato: '(88) 3521-6425',
    href: 'tel:+558835216425',
    extra: { rotulo: 'Plantão 24 horas, (88) 99439-6745', href: 'tel:+5588994396745' },
    nota: 'Criança ou adolescente com direito ameaçado. Qualquer pessoa pode procurar.',
  },
  direitos: {
    nome: 'Disque Direitos Humanos',
    contato: '100',
    href: 'tel:100',
    extra: { rotulo: 'WhatsApp (61) 99611-0100', href: wa('61 99611-0100') },
    nota: 'Crianças, adolescentes, pessoas idosas, com deficiência, LGBTQIA+ e vítimas de racismo. 24 horas, aceita denúncia anônima, tem atendimento em Libras pelo site do Ministério.',
  },
  denuncia: {
    nome: 'Disque-Denúncia',
    contato: '181',
    href: 'tel:181',
    extra: { rotulo: 'WhatsApp (85) 3101-0181', href: wa('85 3101-0181') },
    nota: 'Anônimo. Aceita texto, áudio, foto e vídeo pelo WhatsApp. Também pelo site E-Denúncias, disquedenuncia181.sspds.ce.gov.br, com anexo.',
  },
  // portal da Polícia Civil, lido em 05/11/2026: "registre BO e solicite medidas protetivas". O envio não foi testado
  meuCelular: {
    nome: 'Meu Celular · Governo do Ceará',
    contato: 'meu-celular.sspds.ce.gov.br',
    href: 'https://meu-celular.sspds.ce.gov.br/',
    nota: 'Cadastre o aparelho antes, de graça. Em roubo ou furto, crie um alerta: você recebe e-mail se ele for encontrado.',
  },
  desaparecidos: {
    nome: 'Pessoas desaparecidas · Governo do Ceará',
    contato: 'spca.sspds.ce.gov.br',
    href: 'https://spca.sspds.ce.gov.br/web/desaparecidos/',
    nota: 'A lista oficial do Estado. Aqui no site não publicamos nomes.',
  },
  espacoLilas: {
    nome: 'Espaço Lilás · Delegacia Eletrônica',
    contato: 'BO e medida protetiva pela internet',
    href: 'https://delegaciaeletronica.pc.ce.gov.br/espaco-lilas',
    nota: 'Da Polícia Civil do Ceará, para mulheres: registre o boletim e peça medida protetiva sem ir à delegacia.',
  },
  boOnline: {
    nome: 'Delegacia Eletrônica do Ceará',
    contato: 'BO pela internet',
    href: 'https://www.delegaciaeletronica.ce.gov.br/',
    nota: 'Entra com a conta gov.br ou o Acesso Cidadão. Aceita, entre outros: furto, roubo sem lesão, dano, ameaça, injúria, estelionato (golpe), maus-tratos a animais, preconceito, crime contra pessoa idosa, desaparecimento e acidente de trânsito sem vítima. O registro é analisado antes de ser aprovado.',
  },
  delegacia: {
    nome: 'Delegacia de Polícia Civil',
    contato: 'Registro presencial',
    nota: 'Homicídio, sequestro, furto ou roubo de arma de fogo e vítima com lesão grave não podem ser registrados pela internet.',
  },
  celular: {
    nome: 'Celular Seguro',
    contato: 'celularseguro.mj.gov.br',
    href: 'https://celularseguro.mj.gov.br/',
    nota: 'Do Ministério da Justiça. Com a conta gov.br, você avisa o roubo e pede o bloqueio da linha, do aparelho e dos aplicativos de banco.',
  },
  defensoria: {
    nome: 'Defensoria Pública do Ceará',
    contato: '129',
    href: 'tel:129',
    nota: 'Alô Defensoria, orientação jurídica gratuita. No Crato: Rua Álvaro Peixoto de Alencar, s/n, São Miguel, (88) 3521-2875.',
  },
} as const satisfies Record<string, Canal>;

export type CanalId = keyof typeof CANAIS;

export type Situacao = { id: string; titulo: string; quando: string; canais: CanalId[]; passos?: string[] };

export const SITUACOES = [
  {
    id: 'agora',
    titulo: 'Está acontecendo agora',
    quando: 'Alguém está em perigo, ferido, ou o crime ainda está em curso.',
    canais: ['pm', 'samu', 'guarda', 'bombeiros'],
  },
  {
    id: 'roubado',
    titulo: 'Fui roubado agora',
    quando: 'Assalto ou furto de celular, carteira ou cartão. Primeiro, fique em lugar seguro.',
    canais: ['pm', 'celular', 'meuCelular', 'boOnline'],
    passos: [
      'Em perigo ou ferido: 190 ou 192, antes de tudo.',
      'Celular: de outro aparelho, peça à operadora o bloqueio da linha. Basta o número (Anatel).',
      'Banco e cartão: bloqueie pelo aplicativo em outro aparelho ou ligue para o banco. Se o celular tinha biometria, peça a revogação do login por biometria (Ministério da Justiça).',
      'Pix feito pelo ladrão depois do roubo, ou sob ameaça: peça a devolução (MED) ao seu banco, em até 80 dias, pela área do Pix no aplicativo. O banco não deve exigir boletim para abrir o pedido. Guarde o protocolo (Banco Central).',
      'Depois registre o boletim: furto e roubo sem ferimento são aceitos pela internet.',
    ],
  },
  {
    id: 'mulher',
    titulo: 'Violência contra a mulher',
    quando: 'Violência doméstica, ameaça ou perseguição por companheiro ou ex, descumprimento de medida protetiva.',
    canais: ['mulher', 'espacoLilas', 'ddmCrato', 'casaCratense', 'casaMulher', 'pm'],
    passos: [
      'Na delegacia ou no Espaço Lilás, dá para pedir medida protetiva de urgência. Não precisa de advogado nem de boletim de ocorrência.',
      'O juiz tem até 48 horas para decidir, e a medida vale enquanto houver risco.',
      'Se a medida protetiva for descumprida, ligue 190 na hora: descumprir é crime.',
      'Sem poder falar? Um X vermelho na palma da mão, mostrado a quem atende, é pedido de socorro (Sinal Vermelho, Lei 14.188/2021). Depende de o lugar ter aderido, principalmente farmácias.',
    ],
  },
  {
    id: 'ameaca',
    titulo: 'Ameaça ou perseguição',
    quando: 'Alguém ameaça, vigia ou persegue você, por perto ou pelo celular.',
    canais: ['pm', 'boOnline', 'espacoLilas', 'ddmCrato', 'mulher', 'delegaciaCrato'],
    passos: [
      'Para a polícia seguir com a ameaça ou a perseguição, é preciso o seu pedido (representação), em até 6 meses depois de saber quem foi, ou 12 meses em violência doméstica contra a mulher. Ameaça a mulher por ser mulher não depende desse pedido (Código Penal, arts. 103, 147 e 147-A).',
      'Risco agora: 190. Não vá a um encontro para resolver.',
      'Guarde as mensagens, os áudios e os prints, com data. São a sua prova.',
      'Se quem ameaça é companheiro ou ex, conte como violência contra a mulher: dá para pedir medida protetiva.',
    ],
  },
  {
    id: 'desaparecido',
    titulo: 'Pessoa desaparecida',
    quando: 'Alguém sumiu e você não consegue falar com a pessoa.',
    canais: ['pm', 'boOnline', 'conselhoTutelar', 'desaparecidos'],
    passos: [
      'Avise a polícia agora, pelo 190: a lei trata a busca como urgente, e não manda esperar nenhum prazo (Lei 13.812/2019, arts. 3º e 8º).',
      'Criança ou adolescente: a investigação começa logo depois do aviso, e o Conselho Tutelar é informado (ECA, art. 208, § 2º; Lei 13.812/2019, art. 8º, § 3º).',
      'A pessoa voltou? Avise a polícia também (art. 8º, § 4º).',
      'Não relate aqui nem ponha o nome neste site.',
    ],
  },
  {
    id: 'golpe',
    titulo: 'Golpe, Pix ou cartão',
    quando: 'Caiu num golpe, foi enganado num Pix ou o cartão foi usado sem você saber.',
    canais: ['boOnline', 'defensoria'],
    passos: [
      'Pix em golpe: peça a devolução (MED) no aplicativo ou no telefone do banco. O prazo é de até 80 dias, e no mesmo dia a chance é maior. Guarde o protocolo (Procon Ceará, 2026).',
      'Cartão: bloqueie no aplicativo do banco e conteste a compra.',
      'Depois registre o boletim: estelionato é aceito pela internet.',
    ],
  },
  {
    id: 'sexual',
    titulo: 'Violência sexual',
    quando: 'Estupro, abuso, importunação ou assédio sexual, contra qualquer pessoa.',
    canais: ['mulher', 'ddmCrato', 'casaCratense', 'direitos', 'conselhoTutelar', 'pm', 'cvv'],
    passos: [
      'Procure um serviço de saúde o quanto antes, de preferência em até 72 horas: há remédios que previnem HIV e gravidez.',
      'O atendimento de saúde é obrigatório e não depende de boletim de ocorrência.',
      'O atendimento nos hospitais do SUS é de graça. É bom saber antes de ir: o hospital tem de comunicar à polícia, em até 24 horas, os casos de violência sexual, contra qualquer pessoa (Lei 12.845/2013, art. 3º, IX).',
      'Contra criança ou adolescente, o Disque 100 recebe a denúncia, inclusive anônima. Quem sabe de violência contra criança tem o dever de avisar um canal de denúncia, o Conselho Tutelar ou a polícia (Lei 13.431/2017, art. 13).',
    ],
  },
  {
    id: 'direitos',
    titulo: 'Racismo, LGBTfobia e pessoas vulneráveis',
    quando: 'Racismo, injúria racial, LGBTfobia, violência contra crianças, pessoas idosas ou com deficiência.',
    canais: ['direitos', 'conselhoTutelar', 'creas', 'boOnline', 'pm'],
  },
  {
    id: 'bo',
    titulo: 'Registrar boletim pela internet',
    quando: 'Furto, roubo sem ferimento, golpe, ameaça, dano, injúria, maus-tratos a animais.',
    canais: ['boOnline', 'delegacia'],
    passos: [
      'Carro ou moto levados agora: ligue 190 primeiro, com a placa e a direção em que foram. O boletim vem depois.',
      'Guarde o que puder servir de prova: prints de conversa, fotos, nota fiscal, nomes de quem viu.',
    ],
  },
  {
    id: 'celular',
    titulo: 'Celular roubado ou furtado',
    quando: 'Para bloquear o aparelho, a linha e os aplicativos de banco antes que usem.',
    canais: ['celular', 'meuCelular', 'boOnline'],
    passos: [
      'Peça à operadora o bloqueio da linha: basta o número do celular, não precisa do IMEI (Anatel). A polícia também pode bloquear ao registrar a ocorrência.',
      'No Celular Seguro, com a conta gov.br e a linha no seu CPF: o modo recuperação bloqueia a linha e os bancos parceiros; o bloqueio total bloqueia também o aparelho, e aí é mais difícil recuperá-lo. Nada se desfaz pelo aplicativo, e o alerta não substitui o boletim.',
      'Troque as senhas dos bancos, do cartão, do e-mail, das redes e dos aplicativos de mensagem. Se puder, apague os dados à distância: Find My Device no Android, Buscar iPhone no iOS (Ministério da Justiça).',
      'Depois, confira no Registrato, do Banco Central, as contas e os empréstimos no seu CPF.',
      'Vai comprar um usado? O Celular Seguro consulta o IMEI antes.',
    ],
  },
  {
    id: 'presencial',
    titulo: 'Crimes que pedem delegacia',
    quando: 'Homicídio, tentativa, agressão com ferimento, sequestro, cárcere privado, extorsão.',
    canais: ['delegaciaCrato', 'delegacia', 'pm', 'denuncia'],
  },
  {
    id: 'anonimo',
    titulo: 'Passar uma informação sem se identificar',
    quando: 'Tráfico, armas, tiros, facção, corrupção, crime ambiental.',
    canais: ['denuncia'],
    passos: ['Fogo agora: 193. Tiros ou flagrante: 190, sem se expor.'],
  },
  {
    id: 'transito',
    titulo: 'Trânsito',
    quando: 'Motorista embriagado ou racha agora; atropelamento; fuga depois de acidente.',
    canais: ['pm', 'samu', 'delegaciaCrato', 'boOnline'],
    passos: ['Pela internet, só acidente sem vítima. Com alguém ferido, o registro é na delegacia.'],
  },
  {
    id: 'crise',
    titulo: 'Sofrimento emocional ou risco de suicídio',
    quando: 'Depois de uma violência, ou em qualquer momento em que a dor parecer grande demais.',
    canais: ['cvv', 'samu'],
    passos: ['Se a vida estiver em risco agora, ligue 192 ou 190.'],
  },
  {
    id: 'orientacao',
    titulo: 'Orientação jurídica gratuita',
    quando: 'Para entender seus direitos, pedir medida protetiva ou acompanhar um processo sem pagar advogado.',
    canais: ['defensoria'],
  },
] as const satisfies readonly Situacao[];

export type SituacaoId = (typeof SITUACOES)[number]['id'];

// Tipo do relato → situação do "próximo passo". Tipo sem entrada cai na categoria.
const POR_TIPO: Record<string, SituacaoId> = {
  'Furto de celular': 'celular',
  Assalto: 'roubado',
  Furto: 'roubado',
  Extorsão: 'presencial',
  Homicídio: 'presencial',
  'Tentativa de homicídio': 'presencial',
  Agressão: 'presencial',
  'Cárcere privado': 'presencial',
  Perseguição: 'ameaca',
  Ameaça: 'ameaca',
  Golpe: 'golpe',
  Feminicídio: 'mulher',
  'Violência doméstica': 'mulher',
  'Descumprimento de medida protetiva': 'mulher',
  'Maus-tratos a animais': 'bo',
  'Perturbação do sossego': 'agora',
};
const POR_CATEGORIA: Record<string, SituacaoId> = {
  patrimonio: 'bo',
  transito: 'transito',
  pessoa: 'presencial',
  sexual: 'sexual',
  discriminacao: 'direitos',
  ambiental: 'anonimo',
  outros: 'anonimo',
};

export const situacaoDo = (categoria: string, tipo: string) =>
  SITUACOES.find((s) => s.id === (POR_TIPO[tipo] ?? POR_CATEGORIA[categoria] ?? 'bo'))!;
