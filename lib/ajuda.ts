// Rede de apoio: a quem recorrer em cada situação. Serve à página /ajuda e ao
// "próximo passo" que aparece depois de enviar um relato.
//
// Contatos conferidos em 31/10/2026 em fontes públicas: Ministério das Mulheres (180),
// Ministério dos Direitos Humanos (100), SSPDS (181), MPCE e Senado Federal (rede de
// atendimento do Ceará), gov.br (BO eletrônico), MJSP (Celular Seguro), CVV (188) e
// imprensa local (O Povo: 153 da Prefeitura do Crato e Delegacia Regional).
// O Ceará não usa o 197 da Polícia Civil de outros estados: não pôr.
// ponytail: lista manual; revisar a cada trimestre e mudar CONFERIDO_EM.
export const CONFERIDO_EM = '31 de outubro de 2026';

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
    nota: 'Gratuito, 24 horas. O mesmo número atende Defesa Civil, trânsito (Demutran) e ambulâncias da Prefeitura.',
  },
  delegaciaCrato: {
    nome: 'Polícia Civil · Delegacia Regional do Crato',
    contato: '(88) 3102-1285',
    href: 'tel:+558831021285',
    nota: 'Para registrar ocorrência e acompanhar investigação. Ligue antes para confirmar horário.',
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
    nota: 'Rua Coronel Segundo, 216, Centro. Ligue antes para confirmar o endereço.',
  },
  casaMulher: {
    nome: 'Casa da Mulher Cearense',
    contato: 'Juazeiro do Norte',
    nota: 'Av. Padre Cícero, bairro São José. Funciona 24 horas e atende o Cariri, com delegacia, Defensoria, Ministério Público e Judiciário no mesmo lugar.',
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
    nota: 'Anônimo. Aceita texto, áudio, foto e vídeo pelo WhatsApp.',
  },
  boOnline: {
    nome: 'Delegacia Eletrônica do Ceará',
    contato: 'BO pela internet',
    href: 'https://www.delegaciaeletronica.ce.gov.br/',
    nota: 'Aceita, entre outros: furto, roubo sem lesão, dano, ameaça, injúria, estelionato (golpe), maus-tratos a animais, preconceito, crime contra pessoa idosa, desaparecimento e acidente de trânsito sem vítima. O registro é analisado antes de ser aprovado.',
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
    id: 'mulher',
    titulo: 'Violência contra a mulher',
    quando: 'Violência doméstica, ameaça ou perseguição por companheiro ou ex, descumprimento de medida protetiva.',
    canais: ['mulher', 'ddmCrato', 'casaMulher', 'pm'],
    passos: [
      'Na delegacia, dá para pedir medida protetiva de urgência. Não precisa de advogado.',
      'Se a medida protetiva for descumprida, ligue 190 na hora: descumprir é crime.',
    ],
  },
  {
    id: 'sexual',
    titulo: 'Violência sexual',
    quando: 'Estupro, abuso, importunação ou assédio sexual, contra qualquer pessoa.',
    canais: ['mulher', 'ddmCrato', 'direitos', 'pm'],
    passos: [
      'Procure um serviço de saúde o quanto antes, de preferência em até 72 horas: há remédios que previnem HIV e gravidez.',
      'O atendimento de saúde é obrigatório e não depende de boletim de ocorrência.',
      'Contra criança ou adolescente, o Disque 100 recebe a denúncia, inclusive anônima.',
    ],
  },
  {
    id: 'direitos',
    titulo: 'Racismo, LGBTfobia e pessoas vulneráveis',
    quando: 'Racismo, injúria racial, LGBTfobia, violência contra crianças, pessoas idosas ou com deficiência.',
    canais: ['direitos', 'boOnline', 'pm'],
  },
  {
    id: 'bo',
    titulo: 'Registrar boletim pela internet',
    quando: 'Furto, roubo sem ferimento, golpe, ameaça, dano, injúria, maus-tratos a animais.',
    canais: ['boOnline', 'delegacia'],
    passos: ['Guarde o que puder servir de prova: prints de conversa, fotos, nota fiscal, nomes de quem viu.'],
  },
  {
    id: 'celular',
    titulo: 'Celular roubado ou furtado',
    quando: 'Para bloquear o aparelho, a linha e os aplicativos de banco antes que usem.',
    canais: ['celular', 'boOnline'],
    passos: ['Com o boletim em mãos, a operadora também bloqueia o aparelho pelo IMEI.'],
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
  },
  {
    id: 'transito',
    titulo: 'Trânsito',
    quando: 'Motorista embriagado ou racha agora; atropelamento; fuga depois de acidente.',
    canais: ['pm', 'samu', 'boOnline'],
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
  Extorsão: 'presencial',
  Homicídio: 'presencial',
  'Tentativa de homicídio': 'presencial',
  Agressão: 'presencial',
  'Cárcere privado': 'presencial',
  Perseguição: 'presencial',
  Ameaça: 'bo',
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
