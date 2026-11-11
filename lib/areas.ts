// Áreas do Alerta Cariri: a segurança pública (o mapa original) e os serviços públicos.
// Tudo o que muda de uma área para outra mora aqui, como dado: tipos, perguntas,
// órgãos responsáveis, avisos de emergência. Formulário, mapa, números e painel leem
// daqui (no espírito do Open311: área → tipo → perguntas).
import { CATEGORIES } from './categories.ts';

export type Esfera = 'municipal' | 'concessionaria' | 'consorcio' | 'estadual' | 'federal' | 'regulador' | 'controle';
export const ESFERAS: Record<Esfera, string> = {
  municipal: 'Prefeitura do Crato',
  concessionaria: 'Empresa que presta o serviço ao município',
  consorcio: 'Consórcio de saúde da região',
  estadual: 'Governo do Ceará',
  federal: 'Governo Federal',
  regulador: 'Agência reguladora',
  controle: 'Fiscalização e defesa de direitos',
};

// Órgão a quem comunicar. A ordem importa: o responsável direto vem primeiro.
// Contatos conferidos em 02/11/2026 nos sites dos próprios órgãos; água e esgoto de novo em 04/11/2026 (ver o vault).
export type Orgao = { id: string; nome: string; esfera: Esfera; contato: string; href?: string; extra?: { rotulo: string; href: string }; nota?: string };

const O = {
  ouvidoria: { id: 'ouvidoria', nome: 'Ouvidoria da Prefeitura do Crato', esfera: 'municipal', contato: '(88) 3521-7082', href: 'tel:+558835217082', extra: { rotulo: 'ouvidoria.crato.ce.gov.br', href: 'https://ouvidoria.crato.ce.gov.br/' }, nota: 'Recebe reclamação sobre qualquer serviço municipal; o portal aceita manifestação anônima, com protocolo e senha. Pela Lei 13.460/2017, a manifestação identificada não pode ser recusada e tem resposta em até 30 dias, prorrogáveis uma vez.' },
  saaec: { id: 'saaec', nome: 'SAAEC · água do Crato', esfera: 'concessionaria', contato: '(88) 3523-2044', href: 'tel:+558835232044', extra: { rotulo: 'WhatsApp (88) 99928-0974', href: 'https://wa.me/5588999280974' }, nota: 'Serviço de água do município. A conta de água e esgoto, a segunda via e o hidrômetro também são com ela (Lei municipal 4.217/2024). Ouvidoria em saaeccrato.com.br.' },
  ambiental: { id: 'ambiental', nome: 'Ambiental Crato · esgoto', esfera: 'concessionaria', contato: '0800 195 0300', href: 'tel:08001950300', extra: { rotulo: 'ambientalcrato.com.br', href: 'https://www.ambientalcrato.com.br/contato' }, nota: 'Empresa privada (grupo Aegea) que cuida da rede de esgoto por concessão do município, na sede e nos distritos de Dom Quintino e Ponta da Serra. 24 horas, gratuito, também por WhatsApp no mesmo número.' },
  arce: { id: 'arce', nome: 'ARCE · agência reguladora do Ceará', esfera: 'regulador', contato: '0800 275 3838', href: 'tel:08002753838', extra: { rotulo: 'Ouvidoria no WhatsApp, (85) 98229-3093', href: 'https://wa.me/5585982293093' }, nota: 'Quando a empresa não resolve: procure ela primeiro e anote o protocolo; depois da reclamação, ela tem 10 dias para responder. Regula a água e o esgoto do Crato, fiscaliza a Enel por convênio com a ANEEL e recebe reclamação do transporte entre cidades.' },
  arceEnergia: { id: 'arceEnergia', nome: 'ANEEL · reclamação contra a distribuidora', esfera: 'regulador', contato: 'consumidor.gov.br', href: 'https://www.consumidor.gov.br/', nota: 'O último passo, com os protocolos da Enel e da ARCE: a ANEEL recebe a reclamação pelo Consumidor.gov.br.' },
  iluminacaoPublica: { id: 'iluminacaoPublica', nome: 'Iluminação pública · abrir chamado', esfera: 'municipal', contato: 'WhatsApp (85) 4042-1754', href: 'https://wa.me/558540421754', extra: { rotulo: '0800 799 8550', href: 'tel:08007998550' }, nota: 'Serviço da Prefeitura, feito por empresa contratada. A Carta de Serviços traz este 0800 e o aplicativo Cidade Iluminada; a notícia de 2025, o 0800 799 8580 e o aplicativo IP Crato. Um não atendeu? Tente o outro ou o WhatsApp. Também no guichê do CAC, Rua José Carvalho, s/n, Centro, onde se pede luminária ou braço novo. Guarde o número do chamado: o prazo é de até 5 dias úteis, e rua inteira no escuro tem urgência.' },
  seinfra: { id: 'seinfra', nome: 'Secretaria de Infraestrutura (Seinfra)', esfera: 'municipal', contato: '(88) 3521-9600', href: 'tel:+558835219600', extra: { rotulo: 'seinfra@crato.ce.gov.br', href: 'mailto:seinfra@crato.ce.gov.br' }, nota: 'O telefone é a linha geral da Prefeitura: peça a Seinfra. Conserto de buraco, obras públicas e iluminação das ruas. No Crato a iluminação é da Prefeitura, não da Enel.' },
  controleUrbano: { id: 'controleUrbano', nome: 'Controle Urbano · fiscalização da Prefeitura', esfera: 'municipal', contato: 'controleurbano@crato.ce.gov.br', href: 'mailto:controleurbano@crato.ce.gov.br', nota: 'Fiscaliza calçada, muro de terreno baldio, banca e barraca na rua. No CAC, Rua José Carvalho, 348, Centro. Em torno de 15 a 20 dias úteis.' },
  servicos: { id: 'servicos', nome: 'Secretaria de Serviços Públicos e Conservação', esfera: 'municipal', contato: '(88) 3523-1692', href: 'tel:+558835231692', extra: { rotulo: 'servicospublicos@crato.ce.gov.br', href: 'mailto:servicospublicos@crato.ce.gov.br' }, nota: 'Conservação das ruas, coleta de lixo, varrição e capina. Seg a sex, 8h às 17h.' },
  demutran: { id: 'demutran', nome: 'Demutran · trânsito', esfera: 'municipal', contato: '(88) 99372-9281', href: 'tel:+5588993729281', extra: { rotulo: 'demutran@crato.ce.gov.br', href: 'mailto:demutran@crato.ce.gov.br' }, nota: 'Departamento Municipal de Trânsito. Na urgência (semáforo apagado em cruzamento, acidente), o 153 é da Guarda Municipal, que tem a patrulha do trânsito.' },
  defesaCivil: { id: 'defesaCivil', nome: 'Defesa Civil do Crato', esfera: 'municipal', contato: '153', href: 'tel:153', nota: 'Alagamento, desabamento, risco. Gratuito, 24 horas.' },
  saudeMunicipal: { id: 'saudeMunicipal', nome: 'Secretaria Municipal de Saúde', esfera: 'municipal', contato: '(88) 3586-8000', href: 'tel:+558835868000', extra: { rotulo: 'saude@crato.ce.gov.br', href: 'mailto:saude@crato.ce.gov.br' }, nota: 'Responsável pelos postos de saúde (USF), CAPS, centros de especialidades e Zoonoses do Crato.' },
  sesa: { id: 'sesa', nome: 'Ouvidoria da Saúde do Ceará (SESA)', esfera: 'estadual', contato: '(85) 98439-0429', href: 'tel:+5585984390429', extra: { rotulo: 'ouvidoriasesa@saude.ce.gov.br', href: 'mailto:ouvidoriasesa@saude.ce.gov.br' }, nota: 'Ouvidoria da Secretaria da Saúde do Estado. O 0800 dela está fora do ar, diz a própria SESA.' },
  consorcio: { id: 'consorcio', nome: 'Ouvidoria da Policlínica do Crato', esfera: 'consorcio', contato: '(88) 2018-1892', href: 'tel:+558820181892', extra: { rotulo: 'ouvidoriapolicrato@saude.ce.gov.br', href: 'mailto:ouvidoriapolicrato@saude.ce.gov.br' }, nota: 'A Policlínica Aderson Tavares Bezerra é administrada pelo Consórcio Público de Saúde da Microrregião do Crato.' },
  sus136: { id: 'sus136', nome: 'Ouvidoria do SUS', esfera: 'federal', contato: '136', href: 'tel:136', nota: 'Canal federal. Recebe reclamação sobre qualquer unidade do SUS e encaminha ao gestor (no posto, a Secretaria Municipal). Seg a sex, 8h às 20h; sáb, 8h às 18h.' },
  educacao: { id: 'educacao', nome: 'Secretaria Municipal de Educação', esfera: 'municipal', contato: '(88) 3523-1050', href: 'tel:+558835231050', extra: { rotulo: 'gabinete@sme.crato.ce.gov.br', href: 'mailto:gabinete@sme.crato.ce.gov.br' }, nota: 'Escolas e creches municipais, merenda e transporte escolar do município.' },
  crede: { id: 'crede', nome: 'CREDE 18 · escolas estaduais', esfera: 'estadual', contato: '(88) 3102-1243', href: 'tel:+558831021243', nota: 'Escolas de ensino médio do Estado. Rua André Cartaxo, 07, Centro; das 8h às 12h e das 13h às 17h.' },
  meioAmbiente: { id: 'meioAmbiente', nome: 'Secretaria de Meio Ambiente e Mudança do Clima', esfera: 'municipal', contato: '(88) 9.8236-6073', href: 'tel:+5588982366073', extra: { rotulo: 'protocolo.meioambiente@crato.ce.gov.br', href: 'mailto:protocolo.meioambiente@crato.ce.gov.br' }, nota: 'Árvores, queimadas, poluição, fiscalização ambiental. Rua Coronel Secundo Chaves, 255, Centro. Protocolo presencial ou por e-mail.' },
  zoonoses: { id: 'zoonoses', nome: 'Centro de Zoonoses', esfera: 'municipal', contato: '(88) 99309-1769', href: 'tel:+5588993091769', nota: 'Raiva, leishmaniose e outras doenças transmitidas por animais (ligado à Secretaria de Saúde).' },
  endemias: { id: 'endemias', nome: 'Núcleo de Controle de Endemias', esfera: 'municipal', contato: '(88) 3521-2698', href: 'tel:+558835212698', nota: 'Foco de mosquito e escorpião. Av. Thomaz Osterne de Alencar, s/n, Palmeiral. Depois do pedido, a visita é em até 2 dias úteis.' },
  causaAnimal: { id: 'causaAnimal', nome: 'Causa Animal · Secretaria de Meio Ambiente', esfera: 'municipal', contato: '(88) 99352-4212', href: 'tel:+5588993524212', extra: { rotulo: 'bemestaranimal.crato@gmail.com', href: 'mailto:bemestaranimal.crato@gmail.com' }, nota: 'Animal abandonado, maltratado ou solto na via.' },
  // telefone da lista do ICMBio de 2021: ninguém discou
  icmbio: { id: 'icmbio', nome: 'ICMBio · Flona e APA do Araripe', esfera: 'federal', contato: '(88) 3523-2018', href: 'tel:+558835232018', extra: { rotulo: 'Fala.BR', href: 'https://falabr.cgu.gov.br/' }, nota: 'Dentro de unidade de conservação federal, a denúncia é com o ICMBio. O telefone é de uma lista de 2021: se não atender, use o Fala.BR.' },
  semace: { id: 'semace', nome: 'Semace · órgão ambiental do Ceará', esfera: 'estadual', contato: '(85) 3125-8612', href: 'tel:+558531258612', extra: { rotulo: 'Denúncia pela internet', href: 'https://denuncia.semace.ce.gov.br/' }, nota: 'Órgão ambiental do Ceará, para o que não é impacto só local: desmatamento, poluição, empreendimento.' },
  linhaVerde: { id: 'linhaVerde', nome: 'Ibama · central de atendimento', esfera: 'federal', contato: '0800 061 8080', href: 'tel:08000618080', nota: 'Denúncia ambiental. Segunda a sexta, das 7h às 19h, exceto feriados.' },
  enel: { id: 'enel', nome: 'Enel Ceará · energia', esfera: 'concessionaria', contato: '0800 285 0196', href: 'tel:08002850196', extra: { rotulo: 'WhatsApp (21) 99601-9608', href: 'https://wa.me/5521996019608' }, nota: 'Falta de luz e fio da rede elétrica. A lâmpada do poste é com a Prefeitura. Pessoa com deficiência auditiva: 0800 280 1887.' },
  enelOuvidoria: { id: 'enelOuvidoria', nome: 'Ouvidoria da Enel Ceará', esfera: 'concessionaria', contato: '0800 280 4100', href: 'tel:08002804100', nota: 'Quando a central não resolve. Leve o protocolo do atendimento.' },
  bombeiros: { id: 'bombeiros', nome: 'Corpo de Bombeiros', esfera: 'estadual', contato: '193', href: 'tel:193', nota: 'Incêndio, queimada, árvore caída com risco, resgate.' },
  sop: { id: 'sop', nome: 'SOP · rodovias estaduais (CE)', esfera: 'estadual', contato: '(85) 3108-2894', href: 'tel:+558531082894', nota: 'Distrito Operacional do Crato. Estrada com placa "CE" (ex.: CE-292, Crato–Juazeiro). Ouvidoria da SOP: (85) 3108-2847.' },
  dnit: { id: 'dnit', nome: 'DNIT · rodovias federais (BR)', esfera: 'federal', contato: '(61) 3315-4000', href: 'tel:+556133154000', extra: { rotulo: 'ouvidoria@dnit.gov.br', href: 'mailto:ouvidoria@dnit.gov.br' }, nota: 'Estrada com placa "BR". Telefone das 9h às 17h. Também recebe pelo Fala.BR. Numa BR, quem atende acidente é a Polícia Rodoviária Federal.' },
  ceara155: { id: 'ceara155', nome: 'Ceará Transparente', esfera: 'estadual', contato: '155', href: 'tel:155', nota: 'Ouvidoria de qualquer órgão do Governo do Estado.' },
  tce: { id: 'tce', nome: 'Tribunal de Contas do Ceará · Ouvidoria', esfera: 'controle', contato: '0800 079 6660', href: 'tel:08000796660', extra: { rotulo: '(85) 3125-8335', href: 'tel:+558531258335' }, nota: 'Fiscaliza o uso do dinheiro público. Responde em até 20 dias corridos.' },
  conselhoTutelar: { id: 'conselhoTutelar', nome: 'Conselho Tutelar do Crato', esfera: 'municipal', contato: '(88) 3521-6425', href: 'tel:+558835216425', extra: { rotulo: 'Plantão 24 horas: (88) 99439-6745', href: 'tel:+5588994396745' }, nota: 'Criança fora da escola ou com direito ameaçado. Rua Coronel Secundo, 687, Centro. A Carta de Serviços também traz o (88) 98185-3996.' },
  falabr: { id: 'falabr', nome: 'Fala.BR · ouvidoria federal', esfera: 'federal', contato: 'Fala.BR', href: 'https://falabr.cgu.gov.br/', nota: 'Órgãos e obras do Governo Federal, como o INSS e o IFCE.' },
  mpce: { id: 'mpce', nome: 'Ministério Público · Promotorias do Crato', esfera: 'controle', contato: '(88) 3523-8268', href: 'tel:+558835238268', nota: 'Quando o poder público não resolve um problema que afeta muita gente (omissão).' },
  defensoria: { id: 'defensoria', nome: 'Defensoria Pública do Crato', esfera: 'controle', contato: '129', href: 'tel:129', nota: 'Orientação jurídica gratuita para cobrar um direito (ex.: tratamento de saúde negado).' },
  policia190: { id: 'policia190', nome: 'Polícia Militar', esfera: 'estadual', contato: '190', href: 'tel:190', nota: 'Emergência.' },
} satisfies Record<string, Orgao>;
export const ORGAOS = O;
export type OrgaoId = keyof typeof O;

// Pergunta da área. As respostas vão para `detalhes` (públicas) ou `detalhes_privados`.
export type Pergunta = {
  id: string;
  rotulo: string;
  tipo: 'opcao' | 'texto';
  opcoes?: readonly string[];
  tipos?: readonly string[]; // só aparece para estes tipos
  ajuda?: string;
  privado?: boolean;
  // conta nos totais, mas não sai na ficha do mapa nem na folha com poucos relatos: num posto pequeno, com o dia, diz quem foi
  discreto?: boolean;
  // texto curto de formato conhecido (número de plaqueta): validado por este padrão e guardado
  // como veio, sem passar pelo filtro de dados pessoais (que mascara 5+ dígitos como telefone)
  formato?: { padrao: RegExp; erro: string };
  // nome de lugar público (escola, repartição, linha): nome de pessoa nele segura para a moderação em vez de recusar
  lugar?: boolean;
};

// `orgao`: quando a categoria tem responsável próprio, diferente do primeiro da área (bueiro é da
// Prefeitura, não da concessionária de esgoto; falta de energia é da Enel, não da Seinfra).
export type Categoria = { label: string; color: string; subtypes: readonly { label: string; legal?: string; tela?: string }[]; orgao?: OrgaoId };
export type Aviso = { tipos: readonly string[]; texto: string; ligar: string; rotulo?: string };

export type Area = {
  rotulo: string;
  curto: string; // na aba
  frase: string; // o que cabe aqui
  cor: string;
  icone: string; // pictograma CHEIO 24×24 (fill, evenodd): o mesmo desenho em todas as áreas, ver IconeArea
  fotos: boolean;
  categorias: Record<string, Categoria>;
  perguntas: readonly Pergunta[];
  orgaos: readonly OrgaoId[];
  avisos?: readonly Aviso[];
  saude?: boolean; // escolhe a unidade de saúde na lista
};

const SIM_NAO = ['Sim', 'Não', 'Não sei'] as const;
const FALTA_TIPOS = ['Falta d’água', 'Água fraca', 'Rodízio sem aviso'];
export const FALTA_DAGUA = new Set(FALTA_TIPOS);
// avisar a Defesa Civil não é avisar a Ambiental. Sem órgão dito ("prefiro não dizer"), conta
export const CANAL_DE_OUTRO: Record<string, string[]> = { esgoto_esgoto: ['servicos', 'defesaCivil'], esgoto_drenagem: ['ambiental', 'arce'] };
// Ruas: o que fica num lugar da rua (o ônibus que não passou não tem tamanho, ponto nem idade)
const NO_ATENDIMENTO = ['Falta de médico', 'Falta de especialista', 'Consulta ou exame desmarcado', 'Não conseguiu ficha ou vaga', 'Demora no atendimento', 'Unidade fechada no horário'];
const NO_LUGAR = ['Buraco', 'Calçamento solto ou afundado', 'Estrada de terra intransitável', 'Asfalto ou calçamento mal refeito', 'Placa caída ou faltando', 'Placa irregular', 'Semáforo com defeito', 'Faixa de pedestre apagada', 'Lombada irregular ou sem pintura', 'Calçada quebrada', 'Calçada obstruída', 'Falta de rampa', 'Ponto sem abrigo ou danificado', 'Veículo abandonado'] as const;

export const AREAS = {
  seguranca: {
    rotulo: 'Segurança pública', curto: 'Segurança', cor: '#FF5A3D',
    frase: 'O que as pessoas contam: assalto, furto, golpe, violência, trânsito perigoso.',
    icone: 'M12 2 4 5v6.2c0 5 3.4 9.3 8 10.8 4.6-1.5 8-5.8 8-10.8V5l-8-3Z',
    fotos: false, categorias: CATEGORIES, perguntas: [], orgaos: ['policia190'],
  },
  agua: {
    rotulo: 'Água', curto: 'Água', cor: '#38BDF8',
    frase: 'Falta d’água, água fraca ou suja, vazamento, carro-pipa.',
    icone: 'M12 2.5c-.4 0-.7.2-.9.5C8.6 6.6 5 11.3 5 15a7 7 0 0 0 14 0c0-3.7-3.6-8.4-6.1-12-.2-.3-.5-.5-.9-.5Zm-3.4 12.7c.4 0 .7.3.8.7.3 1.4 1.3 2.4 2.7 2.7a.8.8 0 1 1-.3 1.6 5 5 0 0 1-4-4 .8.8 0 0 1 .8-1Z',
    fotos: true,
    categorias: {
      agua_falta: { label: 'Falta e pressão', color: '#38BDF8', subtypes: [{ label: 'Falta d’água' }, { label: 'Água fraca' }, { label: 'Rodízio sem aviso' }] },
      agua_qualidade: { label: 'Qualidade', color: '#A3E635', subtypes: [{ label: 'Água suja ou barrenta' }, { label: 'Cheiro ou gosto ruim' }] },
      agua_rede: { label: 'Rede e ligação', color: '#818CF8', subtypes: [{ label: 'Vazamento na rua' }, { label: 'Vazamento no hidrômetro', tela: 'Vazamento no relógio da água (hidrômetro)' }, { label: 'Buraco deixado pela companhia' }, { label: 'Carro-pipa não veio' }, { label: 'Problema na cisterna ou poço comunitário' }] },
    },
    perguntas: [
      // "quem está sem água?" num vazamento na rua não fazia sentido, e a resposta tirava o vazamento das listas
      { id: 'alcance', rotulo: 'Quem está sem água ou é afetado?', tipo: 'opcao', opcoes: ['Só a minha casa', 'A rua', 'O bairro todo', 'Não sei'], tipos: [...FALTA_TIPOS, 'Água suja ou barrenta', 'Cheiro ou gosto ruim', 'Carro-pipa não veio', 'Problema na cisterna ou poço comunitário'] },
      // a data do relato é o dia em que a pessoa viu; sem esta pergunta, quem está há 5 dias sem água marcava o primeiro dia, e o quadro dizia "faltou"
      { id: 'dias', rotulo: 'Há quantos dias?', tipo: 'opcao', opcoes: ['Começou hoje', '1 a 2 dias', '3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'], tipos: FALTA_TIPOS },
      { id: 'avisado', rotulo: 'A companhia avisou antes?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Falta d’água', 'Água fraca'] },
      { id: 'motivo', rotulo: 'Sabe o motivo?', tipo: 'opcao', opcoes: ['Manutenção avisada', 'Cano rompido', 'Rodízio', 'Falta de energia', 'Não sei'], tipos: FALTA_TIPOS },
      { id: 'intensidade', rotulo: 'Como está o vazamento?', tipo: 'opcao', opcoes: ['Pingando', 'Correndo', 'Jorrando'], tipos: ['Vazamento na rua', 'Vazamento no hidrômetro'] },
    ],
    orgaos: ['saaec', 'ouvidoria', 'arce', 'mpce', 'defesaCivil'],
  },
  esgoto: {
    rotulo: 'Esgoto e drenagem', curto: 'Esgoto', cor: '#B08968',
    frase: 'Esgoto a céu aberto, mau cheiro, bueiro, alagamento.',
    icone: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM7.3 8.6h9.4v1.6H7.3Zm-1 3.2h11.4v1.6H6.3Zm1 3.2h9.4v1.6H7.3Z',
    fotos: true,
    categorias: {
      esgoto_esgoto: { label: 'Esgoto', color: '#B08968', subtypes: [{ label: 'Esgoto a céu aberto' }, { label: 'Esgoto transbordando ou voltando' }, { label: 'Mau cheiro' }, { label: 'Rua sem rede de esgoto' }, { label: 'Esgoto em rio ou riacho' }] },
      esgoto_drenagem: { label: 'Chuva e drenagem', color: '#5EEAD4', orgao: 'servicos', subtypes: [{ label: 'Bueiro entupido' }, { label: 'Bueiro sem tampa' }, { label: 'Alagamento' }, { label: 'Cratera ou erosão depois da chuva' }] },
    },
    perguntas: [
      // cada pergunta só onde faz sentido: "mau cheiro, risco de queda: não" diluía as porcentagens
      { id: 'chuva', rotulo: 'Só acontece quando chove?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Esgoto a céu aberto', 'Esgoto transbordando ou voltando', 'Mau cheiro', 'Bueiro entupido', 'Alagamento'] },
      { id: 'dentro', rotulo: 'Chega a entrar nas casas?', tipo: 'opcao', discreto: true, opcoes: SIM_NAO, tipos: ['Esgoto a céu aberto', 'Esgoto transbordando ou voltando', 'Bueiro entupido', 'Alagamento'] },
      // só na casa, em geral é a instalação de dentro, por conta do morador (Res. ARIS-CE 13/2022, art. 20); com os vizinhos, pode ser a rede
      { id: 'vizinhos', rotulo: 'Os vizinhos também têm o problema?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Esgoto transbordando ou voltando'] },
      { id: 'risco', rotulo: 'Tem risco de queda ou acidente?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Esgoto a céu aberto', 'Bueiro entupido', 'Bueiro sem tampa', 'Alagamento', 'Cratera ou erosão depois da chuva'] },
    ],
    orgaos: ['ambiental', 'servicos', 'defesaCivil', 'ouvidoria', 'arce'],
    avisos: [
      { tipos: ['Alagamento', 'Bueiro sem tampa', 'Cratera ou erosão depois da chuva'], texto: 'Se há risco para alguém agora, ligue para a Defesa Civil.', ligar: '153' },
      { tipos: ['Esgoto transbordando ou voltando'], texto: 'Esgoto voltando para dentro de casa? A Ambiental atende 24 horas.', ligar: '08001950300', rotulo: '0800' },
    ],
  },
  saude: {
    rotulo: 'Saúde', curto: 'Saúde', cor: '#F472B6',
    frase: 'Posto sem médico, consulta desmarcada, falta de remédio ou vacina.',
    icone: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z',
    fotos: true, saude: true,
    categorias: {
      saude_atendimento: { label: 'Atendimento', color: '#F472B6', subtypes: [{ label: 'Falta de médico' }, { label: 'Falta de especialista' }, { label: 'Consulta ou exame desmarcado' }, { label: 'Não conseguiu ficha ou vaga' }, { label: 'Demora no atendimento' }, { label: 'Unidade fechada no horário' }] },
      saude_insumos: { label: 'Remédio, vacina e exame', color: '#C084FC', subtypes: [{ label: 'Falta de remédio' }, { label: 'Falta de vacina' }, { label: 'Falta de exame ou material' }] },
      saude_estrutura: { label: 'Estrutura', color: '#FB7185', subtypes: [{ label: 'Estrutura precária' }, { label: 'Falta de acessibilidade' }, { label: 'Transporte de paciente não veio' }] },
    },
    perguntas: [
      { id: 'remedio', rotulo: 'Qual remédio ou vacina faltou?', tipo: 'texto', ajuda: 'Só o nome do remédio ou da vacina. Nada sobre doença ou diagnóstico.', discreto: true, tipos: ['Falta de remédio', 'Falta de vacina'] },
      // só onde a pergunta faz sentido: "tinha consulta agendada?" antes de "qual remédio faltou?" cansava à toa
      { id: 'buscava', rotulo: 'O que você (ou a pessoa) buscava?', tipo: 'opcao', discreto: true, opcoes: ['Consulta', 'Retorno', 'Exame', 'Vacina', 'Remédio', 'Urgência', 'Outro'], tipos: NO_ATENDIMENTO },
      { id: 'especialidade', rotulo: 'Qual especialidade?', tipo: 'opcao', discreto: true, opcoes: ['Clínico geral', 'Médico da família', 'Pediatria', 'Ginecologia', 'Pré-natal', 'Cardiologia', 'Ortopedia', 'Psiquiatria', 'Dermatologia', 'Oftalmologia', 'Dentista', 'Enfermagem', 'Outra'], tipos: ['Falta de médico', 'Falta de especialista', 'Consulta ou exame desmarcado', 'Não conseguiu ficha ou vaga'] },
      { id: 'agendado', rotulo: 'Tinha consulta ou exame agendado?', tipo: 'opcao', discreto: true, opcoes: SIM_NAO, tipos: NO_ATENDIMENTO },
      { id: 'aviso_desmarcou', rotulo: 'Avisaram antes que não ia ter?', tipo: 'opcao', discreto: true, opcoes: SIM_NAO, tipos: ['Falta de médico', 'Falta de especialista', 'Consulta ou exame desmarcado', 'Unidade fechada no horário'] },
      { id: 'atendido', rotulo: 'No fim, foi atendido?', tipo: 'opcao', discreto: true, opcoes: ['Sim, no mesmo dia', 'Sim, em outro dia', 'Foi encaminhado', 'Não'], tipos: [...NO_ATENDIMENTO, 'Falta de remédio', 'Falta de vacina', 'Falta de exame ou material', 'Transporte de paciente não veio'] },
      { id: 'espera', rotulo: 'Quanto tempo esperou?', tipo: 'opcao', discreto: true, opcoes: ['Menos de 1 hora', '1 a 3 horas', 'Mais de 3 horas', 'Mais de um dia'], tipos: ['Demora no atendimento', 'Não conseguiu ficha ou vaga'] },
    ],
    orgaos: ['saudeMunicipal', 'ouvidoria', 'consorcio', 'sesa', 'sus136', 'defensoria', 'mpce'],
    avisos: [{ tipos: ['Transporte de paciente não veio'], texto: 'Se é urgência, não espere o relato: ligue para o SAMU.', ligar: '192' }],
  },
  ruas: {
    rotulo: 'Ruas e trânsito', curto: 'Ruas', cor: '#FBBF24',
    frase: 'Buraco, calçamento, calçada, placa irregular, semáforo.',
    icone: 'M9.3 3h5.4l5.1 18H4.2L9.3 3Zm1.9 3v2.8h1.6V6Zm-.2 5v3.4h2V11Zm-.3 5.6V20h2.6v-3.4Z',
    fotos: true,
    categorias: {
      ruas_pavimento: { label: 'Buraco e calçamento', color: '#FBBF24', orgao: 'seinfra', subtypes: [{ label: 'Buraco' }, { label: 'Calçamento solto ou afundado' }, { label: 'Estrada de terra intransitável' }, { label: 'Asfalto ou calçamento mal refeito' }] },
      ruas_sinalizacao: { label: 'Sinalização', color: '#60A5FA', orgao: 'demutran', subtypes: [{ label: 'Placa caída ou faltando' }, { label: 'Placa irregular' }, { label: 'Semáforo com defeito' }, { label: 'Faixa de pedestre apagada' }, { label: 'Lombada irregular ou sem pintura' }] },
      ruas_calcada: { label: 'Calçada e acessibilidade', color: '#34D399', orgao: 'controleUrbano', subtypes: [{ label: 'Calçada quebrada' }, { label: 'Calçada obstruída' }, { label: 'Falta de rampa' }] },
      ruas_transporte: { label: 'Transporte e veículos', color: '#F97316', orgao: 'demutran', subtypes: [{ label: 'Ônibus ou topic não passou' }, { label: 'Ponto sem abrigo ou danificado' }, { label: 'Ponto sem horário ou itinerário' }, { label: 'Veículo abandonado' }] },
    },
    perguntas: [
      { id: 'tamanho', rotulo: 'Qual o tamanho?', tipo: 'opcao', opcoes: ['Cabe um pé', 'Cabe um pneu', 'Maior que um carro'], tipos: ['Buraco', 'Calçamento solto ou afundado', 'Asfalto ou calçamento mal refeito'] },
      { id: 'onde', rotulo: 'Onde fica?', tipo: 'opcao', opcoes: ['No meio da pista', 'Na faixa de pedestre', 'Na calçada', 'No acostamento'], tipos: NO_LUGAR },
      { id: 'acidente', rotulo: 'Já causou acidente ou queda?', tipo: 'opcao', opcoes: SIM_NAO, tipos: NO_LUGAR },
      // buraco que já vinha de meses conta desde então em "Abertos há mais tempo" (diasAcumulados)
      { id: 'dias', rotulo: 'Há quanto tempo está assim?', tipo: 'opcao', opcoes: ['1 a 2 dias', '3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'], tipos: NO_LUGAR },
      { id: 'semaforo', rotulo: 'Como está o semáforo?', tipo: 'opcao', opcoes: ['Apagado', 'Piscando', 'Tempo errado', 'Danificado'], tipos: ['Semáforo com defeito'] },
      { id: 'linha', rotulo: 'Qual linha ou rota?', tipo: 'texto', lugar: true, tipos: ['Ônibus ou topic não passou'] },
      { id: 'abrangencia', rotulo: 'A linha fica onde?', tipo: 'opcao', opcoes: ['Dentro do Crato', 'Entre cidades (Juazeiro, Barbalha…)', 'Não sei'], tipos: ['Ônibus ou topic não passou'] },
      { id: 'rodovia', rotulo: 'É numa rodovia?', tipo: 'opcao', opcoes: ['Não, rua ou estrada do município', 'Rodovia CE', 'Rodovia BR', 'Não sei'], tipos: NO_LUGAR },
    ],
    orgaos: ['servicos', 'seinfra', 'demutran', 'controleUrbano', 'ouvidoria', 'sop', 'dnit'],
    // quem relata um buraco logo depois da queda precisa de socorro antes do mapa
    avisos: [{ tipos: ['Buraco', 'Calçamento solto ou afundado', 'Estrada de terra intransitável', 'Semáforo com defeito'], texto: 'Alguém se feriu? Não espere o relato: ligue para o SAMU.', ligar: '192' }],
  },
  iluminacao: {
    rotulo: 'Iluminação e energia', curto: 'Iluminação', cor: '#FDE68A',
    frase: 'Lâmpada do poste apagada, rua escura, fio caído, falta de luz.',
    icone: 'M5.6 21V6.8A3 3 0 0 1 8.6 3.8H16v2.8H8.8a.4.4 0 0 0-.4.4V21H5.6Zm-2.1-1.4h7.4V22H3.5Zm8.6-12.3h9.2L19.4 12h-5.4Z',
    fotos: true,
    categorias: {
      iluminacao_publica: { label: 'Iluminação das ruas', color: '#FDE68A', subtypes: [{ label: 'Lâmpada apagada à noite' }, { label: 'Lâmpada acesa de dia' }, { label: 'Rua sem iluminação' }, { label: 'Luminária ou poste danificado', tela: 'Luminária ou braço danificado' }] },
      iluminacao_energia: { label: 'Energia elétrica', color: '#F59E0B', orgao: 'enel', subtypes: [{ label: 'Falta de energia' }, { label: 'Energia oscilando', tela: 'Energia fraca ou indo e voltando' }, { label: 'Fio caído ou baixo' }, { label: 'Poste batido ou torto' }] },
    },
    perguntas: [
      { id: 'postes', rotulo: 'Quantos postes?', tipo: 'opcao', opcoes: ['1', '2 a 5', 'A rua toda'], tipos: ['Lâmpada apagada à noite', 'Lâmpada acesa de dia', 'Rua sem iluminação', 'Luminária ou poste danificado'] },
      // até 7 dígitos no total: plaqueta de poste cabe; telefone (8 ou mais) não
      { id: 'plaqueta', rotulo: 'Número da plaqueta do poste', tipo: 'texto', ajuda: 'Se o poste tiver uma placa com números. O número fica público e mostra o poste exato: se for o da sua porta, pode deixar em branco.', tipos: ['Lâmpada apagada à noite', 'Lâmpada acesa de dia', 'Luminária ou poste danificado'],
        formato: { padrao: /^(?=(?:\D*\d){1,7}\D*$)(?=(?:[^A-Za-z]*[A-Za-z]){0,4}[^A-Za-z]*$)[A-Za-z0-9 .\-/]{1,15}$/, erro: 'Use só o número da plaqueta: até 7 números e até 4 letras (ponto e traço podem).' } },
      { id: 'alcance', rotulo: 'Quem está sem energia?', tipo: 'opcao', opcoes: ['Só a minha casa', 'A rua', 'O bairro todo', 'Não sei'], tipos: ['Falta de energia', 'Energia oscilando'] },
      // energia fraca de meses não é queda de um dia: sem esta resposta, o relato saía do "em aberto" em 2 dias
      { id: 'dias', rotulo: 'Há quantos dias?', tipo: 'opcao', opcoes: ['1 a 2 dias', '3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'], tipos: ['Energia oscilando'] },
    ],
    orgaos: ['seinfra', 'iluminacaoPublica', 'ouvidoria', 'enel', 'enelOuvidoria', 'arce', 'arceEnergia'],
    avisos: [{ tipos: ['Fio caído ou baixo', 'Poste batido ou torto', 'Luminária ou poste danificado'], texto: 'Pode dar choque. Não chegue perto e ligue para a Enel, 0800 285 0196. Alguém levou choque ou há fogo: 193.', ligar: '08002850196', rotulo: '0800' }],
  },
  limpeza: {
    rotulo: 'Limpeza e lixo', curto: 'Lixo', cor: '#4ADE80',
    frase: 'Coleta que não passou, lixo e entulho na rua, terreno sujo.',
    icone: 'M9 2.5h6V4h5v2.5H4V4h5V2.5ZM5.5 8h13l-1.1 13.5H6.6L5.5 8Zm3.7 3v7.5h1.6V11Zm4 0v7.5h1.6V11Z',
    fotos: true,
    categorias: {
      limpeza_coleta: { label: 'Coleta', color: '#4ADE80', subtypes: [{ label: 'Coleta não passou' }, { label: 'Lixeira ou contêiner quebrado' }] },
      limpeza_descarte: { label: 'Descarte irregular', color: '#A78BFA', orgao: 'meioAmbiente', subtypes: [{ label: 'Lixo jogado em local irregular' }, { label: 'Entulho' }, { label: 'Terreno baldio sujo ou com mato' }, { label: 'Animal morto na via' }] },
      limpeza_varricao: { label: 'Varrição e capina', color: '#2DD4BF', subtypes: [{ label: 'Rua sem varrição' }, { label: 'Mato alto na rua ou praça' }] },
    },
    perguntas: [
      { id: 'dias', rotulo: 'Há quantos dias?', tipo: 'opcao', opcoes: ['1 a 2 dias', '3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'] },
      { id: 'material', rotulo: 'Que material?', tipo: 'opcao', opcoes: ['Lixo de casa', 'Entulho de obra', 'Galhos e mato', 'Móveis', 'Pneus', 'Outro'], tipos: ['Lixo jogado em local irregular', 'Entulho', 'Terreno baldio sujo ou com mato'] },
      { id: 'recorrente', rotulo: 'Acontece sempre nesse lugar?', tipo: 'opcao', opcoes: SIM_NAO },
    ],
    orgaos: ['servicos', 'meioAmbiente', 'controleUrbano', 'ouvidoria'],
  },
  obras: {
    rotulo: 'Obras públicas', curto: 'Obras', cor: '#D97706',
    frase: 'Obra parada, atrasada, abandonada, sem placa ou sem sinalização.',
    icone: 'M10.2 3h3.6l4.4 15H5.8L10.2 3Zm-1.3 5.5-.6 2h7.4l-.6-2Zm-1.3 4.5-.6 2h10l-.6-2ZM3 18.5h18V21H3Z',
    fotos: true,
    categorias: {
      obras_andamento: { label: 'Andamento', color: '#D97706', subtypes: [{ label: 'Obra parada' }, { label: 'Obra atrasada' }, { label: 'Obra abandonada' }] },
      obras_irregular: { label: 'Placa, segurança e entrega', color: '#F87171', subtypes: [{ label: 'Obra sem placa' }, { label: 'Obra sem sinalização ou cercamento' }, { label: 'Defeito logo depois de entregue' }] },
    },
    perguntas: [
      { id: 'obra', rotulo: 'Que obra é?', tipo: 'opcao', opcoes: ['Escola ou creche', 'Posto de saúde', 'Praça ou quadra', 'Pavimentação', 'Saneamento', 'Ponte ou passagem', 'Prédio público', 'Outra'] },
      // "Obra sem placa" já responde: perguntar deixava "sem placa, tem placa: Sim" contar como obra com placa
      // (a placa vale "enquanto durar a execução": em obra entregue, "não" não diz nada)
      { id: 'placa', rotulo: 'Tem placa da obra?', tipo: 'opcao', opcoes: ['Sim', 'Não'], tipos: ['Obra parada', 'Obra atrasada', 'Obra abandonada', 'Obra sem sinalização ou cercamento'], ajuda: 'A placa costuma trazer valor, empresa e prazo. Anote o prazo. Não envie foto da placa aqui: ela traz nomes de pessoas, e a foto é recusada.' },
      { id: 'parada', rotulo: 'Há quanto tempo está assim?', tipo: 'opcao', opcoes: ['Menos de um mês', '1 a 6 meses', '6 meses a 1 ano', 'Mais de um ano', 'Não sei'] },
      { id: 'trabalhadores', rotulo: 'Havia trabalhadores quando você passou?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Obra parada', 'Obra atrasada', 'Obra abandonada', 'Obra sem placa', 'Obra sem sinalização ou cercamento'] },
      // a lista da Prefeitura traz valor, empresa e medição: obra pública que não aparece nela é o que mais vale cobrar
      { id: 'na_lista', rotulo: 'Achou esta obra na lista da Prefeitura?', tipo: 'opcao', opcoes: ['Sim', 'Não', 'Não procurei'], ajuda: 'A lista fica em crato.ce.gov.br/obras.php. Obra do Estado ou do Governo Federal não aparece nela.' },
    ],
    avisos: [{ tipos: ['Obra sem sinalização ou cercamento'], texto: 'Buraco sem cerca ou muro caindo, com risco agora? Ligue para a Defesa Civil.', ligar: '153' }],
    orgaos: ['seinfra', 'ouvidoria', 'tce', 'mpce'],
  },
  educacao: {
    rotulo: 'Educação', curto: 'Educação', cor: '#A78BFA',
    frase: 'Turma sem professor, merenda, transporte escolar, estrutura da escola.',
    icone: 'M2.5 5.2c3.2-.9 6.4-.5 8.7 1.4v14c-2.3-1.6-5.5-2-8.7-1.1V5.2Zm19 0c-3.2-.9-6.4-.5-8.7 1.4v14c2.3-1.6 5.5-2 8.7-1.1V5.2Z',
    fotos: true,
    categorias: {
      educacao_ensino: { label: 'Aulas e vagas', color: '#A78BFA', subtypes: [{ label: 'Turma sem professor' }, { label: 'Escola fechada sem aviso' }, { label: 'Falta de vaga em creche ou escola' }] },
      educacao_alimentacao: { label: 'Merenda', color: '#F472B6', subtypes: [{ label: 'Falta de merenda' }, { label: 'Merenda ruim' }] },
      educacao_transporte: { label: 'Transporte escolar', color: '#FBBF24', subtypes: [{ label: 'Transporte escolar não passou' }, { label: 'Transporte escolar em mau estado' }] },
      educacao_estrutura: { label: 'Estrutura', color: '#38BDF8', subtypes: [{ label: 'Estrutura precária' }, { label: 'Falta de material ou fardamento' }, { label: 'Falta de acessibilidade' }] },
    },
    perguntas: [
      { id: 'escola', rotulo: 'Qual escola ou creche?', tipo: 'texto', lugar: true, ajuda: 'O nome da escola. Nunca o nome de aluno, professor ou funcionário.' },
      { id: 'rede', rotulo: 'Quem cuida da escola?', tipo: 'opcao', opcoes: ['Municipal (creche e fundamental)', 'Estadual (ensino médio)', 'Federal (IFCE)', 'Não sei'] },
      { id: 'etapa', rotulo: 'Creche, fundamental ou ensino médio?', tipo: 'opcao', discreto: true, opcoes: ['Creche', 'Educação infantil', 'Fundamental', 'Ensino médio', 'EJA'], tipos: ['Turma sem professor', 'Falta de vaga em creche ou escola', 'Falta de merenda', 'Transporte escolar não passou', 'Falta de material ou fardamento'] },
      { id: 'dias', rotulo: 'Há quantos dias?', tipo: 'opcao', opcoes: ['1 a 2 dias', '3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'] },
      { id: 'rota', discreto: true, ajuda: 'O nome da rota ou da comunidade. Nunca o nome do motorista.', rotulo: 'Qual rota ou comunidade?', tipo: 'texto', lugar: true, tipos: ['Transporte escolar não passou', 'Transporte escolar em mau estado'] },
    ],
    orgaos: ['educacao', 'crede', 'ouvidoria', 'mpce', 'conselhoTutelar', 'falabr'],
  },
  ambiente: {
    rotulo: 'Meio ambiente e animais', curto: 'Ambiente', cor: '#2DD4BF',
    frase: 'Árvore com risco, queimada, som alto, lixo em rio, escorpião, animal abandonado.',
    icone: 'M20.5 3.5C11 3.5 4.6 8 4.6 14.6c0 1.4.3 2.6.8 3.7L3.3 20.4l1.4 1.4 2.1-2.1c1.1.6 2.3.9 3.7.9C17 20.6 21.4 14 20.5 3.5Zm-4 4.4-1.3.8C12.6 10.4 10.5 13 9.3 16l-1.4-.6c1.3-3.3 3.6-6.1 6.5-7.9l1.3-.8.8 1.3Z',
    fotos: true,
    categorias: {
      ambiente_vegetacao: { label: 'Árvores e vegetação', color: '#2DD4BF', subtypes: [{ label: 'Árvore caída' }, { label: 'Árvore com risco de cair' }, { label: 'Poda perto da fiação' }, { label: 'Corte de árvore irregular' }, { label: 'Queimada' }] },
      ambiente_poluicao: { label: 'Poluição', color: '#94A3B8', subtypes: [{ label: 'Som alto recorrente' }, { label: 'Lixo em rio, riacho ou encosta' }, { label: 'Fumaça ou cheiro forte' }, { label: 'Ocupação de área protegida' }] },
      ambiente_animais: { label: 'Animais e pragas', color: '#FB923C', orgao: 'causaAnimal', subtypes: [{ label: 'Animal abandonado' }, { label: 'Animal solto na via' }, { label: 'Escorpião ou animal peçonhento' }, { label: 'Foco de mosquito' }] },
    },
    perguntas: [
      { id: 'agora', rotulo: 'Está acontecendo agora?', tipo: 'opcao', opcoes: SIM_NAO },
      { id: 'risco', rotulo: 'Há risco para casas, fiação ou pessoas?', tipo: 'opcao', opcoes: SIM_NAO, tipos: ['Árvore caída', 'Árvore com risco de cair', 'Poda perto da fiação', 'Queimada'] },
      { id: 'quando_som', rotulo: 'Quando acontece?', tipo: 'opcao', discreto: true, opcoes: ['Dias de semana', 'Fins de semana', 'Todos os dias', 'De madrugada'], tipos: ['Som alto recorrente'] },
    ],
    // Enel: a poda perto da fiação é dela (e quem ligou para ela pode dizer isso no relato). No fim: o
    // "próximo passo" depois do relato mostra os 4 primeiros, e a Enel só vale para a poda
    orgaos: ['meioAmbiente', 'endemias', 'causaAnimal', 'bombeiros', 'zoonoses', 'servicos', 'ouvidoria', 'mpce', 'linhaVerde', 'enel'],
    avisos: [
      { tipos: ['Queimada'], texto: 'Fogo agora? Ligue para os Bombeiros antes de relatar.', ligar: '193' },
      { tipos: ['Som alto recorrente'], texto: 'Som alto agora? Quem atende na hora é a polícia.', ligar: '190' },
      { tipos: ['Escorpião ou animal peçonhento'], texto: 'Alguém foi picado? Ligue para o SAMU antes de relatar.', ligar: '192' },
      { tipos: ['Árvore caída', 'Árvore com risco de cair'], texto: 'Árvore caindo, ou caída na fiação ou na rua: não chegue perto e ligue para os Bombeiros. Sem urgência, peça a vistoria ao Meio Ambiente.', ligar: '193' },
    ],
  },
  outros: {
    rotulo: 'Outros serviços públicos', curto: 'Outros', cor: '#94A3B8',
    frase: 'Atendimento em repartição pública e qualquer serviço que não está nas outras abas.',
    icone: 'M12 2.2 2.8 7v2.2h18.4V7L12 2.2ZM5 10.5h2.6v7.2H5Zm5.7 0h2.6v7.2h-2.6Zm5.7 0H19v7.2h-2.6ZM2.8 19h18.4v2.8H2.8Z',
    fotos: true,
    categorias: {
      outros_atendimento: { label: 'Atendimento público', color: '#94A3B8', subtypes: [{ label: 'Repartição fechada no horário' }, { label: 'Demora ou descaso no atendimento' }, { label: 'Falta de acessibilidade em prédio público' }] },
      outros_outro: { label: 'Outro', color: '#CBD5E1', subtypes: [{ label: 'Outro serviço público' }] },
    },
    perguntas: [
      { id: 'reparticao', rotulo: 'Qual repartição ou serviço?', tipo: 'texto', lugar: true, ajuda: 'O nome do órgão ou do prédio (CRAS, INSS, cartório, Detran…). Nunca o nome de servidor.' },
      { id: 'espera', rotulo: 'Quanto tempo esperou?', tipo: 'opcao', discreto: true, opcoes: ['Menos de 1 hora', '1 a 3 horas', 'Mais de 3 horas', 'Voltei outro dia'], tipos: ['Demora ou descaso no atendimento'] },
    ],
    orgaos: ['ouvidoria', 'ceara155', 'falabr', 'mpce', 'defensoria'],
  },
} as const satisfies Record<string, Area>;

export type AreaId = keyof typeof AREAS;
export const AREA_IDS = Object.keys(AREAS) as AreaId[];
export const AREA_PADRAO: AreaId = 'seguranca';
export const ehAreaId = (x: unknown): x is AreaId => typeof x === 'string' && (AREA_IDS as string[]).includes(x);
// Cada área tem a sua página: a segurança é o mapa da página inicial, as outras /agua, /saude…
export const rotaDaArea = (a: AreaId) => (a === 'seguranca' ? '/' : `/${a}`);
export const areaDaRota = (caminho: string): AreaId | null => {
  if (caminho === '/') return 'seguranca';
  const a = caminho.split('/')[1];
  return a !== 'seguranca' && ehAreaId(a) ? a : null;
};

// Todas as categorias de todas as áreas (os ids não se repetem entre áreas).
export const CATEGORIAS = Object.fromEntries(
  AREA_IDS.flatMap((a) => Object.entries(AREAS[a].categorias).map(([id, c]) => [id, { ...c, area: a }])),
) as Record<string, Categoria & { area: AreaId }>;
export const areaDaCategoria = (cat: string): AreaId | undefined => CATEGORIAS[cat]?.area;
export const categoriaDoTipo = (area: AreaId, tipo: string) =>
  Object.keys(AREAS[area].categorias).find((id) => (AREAS[area].categorias as Record<string, Categoria>)[id].subtypes.some((s) => s.label === tipo));
// Quem resolve um relato: o responsável da categoria, se ela tiver um, ou o primeiro da área.
export const orgaoDe = (area: AreaId, cat?: string | null): OrgaoId => CATEGORIAS[cat ?? '']?.orgao ?? AREAS[area].orgaos[0];
// Cor de área ou categoria usada como texto: no tema claro escurece até ler bem no papel.
export const tinta = (cor: string) => `color-mix(in oklab, ${cor} var(--tinta), #000)`;

// A escada depois do relato, onde a lista da área misturaria os caminhos: queimada não sobe para Endemias, nem queda de energia para a Seinfra.
// Rodovia e linha entre cidades não são da Prefeitura: Serviços e Seinfra não são "degrau acima" do DNIT
export const DEGRAUS_DE_FORA: Partial<Record<OrgaoId, readonly OrgaoId[]>> = { sop: ['sop', 'ceara155'], arce: ['arce', 'ceara155'], dnit: ['dnit', 'falabr'] };
export const DEGRAUS: Partial<Record<string, readonly OrgaoId[]>> = {
  // depois de relatar bueiro, a tela mostrava a Ambiental em segundo; no esgoto, a ARCE ficava de fora
  ruas_pavimento: ['seinfra', 'servicos', 'ouvidoria'],
  ruas_calcada: ['controleUrbano', 'ouvidoria'],
  esgoto_esgoto: ['ambiental', 'arce', 'ouvidoria', 'mpce'],
  esgoto_drenagem: ['servicos', 'seinfra', 'defesaCivil', 'ouvidoria'],
  iluminacao_publica: ['iluminacaoPublica', 'seinfra', 'ouvidoria', 'mpce'],
  iluminacao_energia: ['enel', 'enelOuvidoria', 'arce', 'arceEnergia'],
  ambiente_vegetacao: ['meioAmbiente', 'servicos', 'bombeiros', 'ouvidoria'],
  ambiente_poluicao: ['meioAmbiente', 'ouvidoria', 'linhaVerde', 'mpce'],
  ambiente_animais: ['causaAnimal', 'endemias', 'zoonoses', 'ouvidoria'],
};
// Quem responde por um relato, pelo que ele diz: a mesma resposta na folha de cobrança e na tela do "relato enviado".
// Repartição que diz o que a pessoa foi buscar: quem vai ao CREAS, à delegacia da mulher ou ao CAPS. Nem o nome fica guardado no aparelho, e o relato passa pela moderação
export const REPARTICAO_SENSIVEL = /creas|caps|conselho tutelar|delegacia|mulher|ddm|deam|\bcrm\b|defensoria|juizado|hospital/i;
export const orgaoDoRelato = (area: AreaId, r: { subtype: string; category?: string | null; detalhes: Record<string, string | undefined> }): OrgaoId => {
  // o pedido da Operação Carro-Pipa só pode ser feito pela Defesa Civil municipal (MIDR); a folha ia para a SAAEC
  if (area === 'agua' && r.subtype === 'Carro-pipa não veio') return 'defesaCivil';
  // cisterna ou poço comunitário não é da rede da SAAEC: sem fonte de quem responde, a Ouvidoria recebe e encaminha
  if (area === 'agua' && r.subtype === 'Problema na cisterna ou poço comunitário') return 'ouvidoria';
  // linha entre cidades é do Estado: a ouvidoria da ARCE recebe (a do Demutran é a de dentro do Crato)
  if (area === 'ruas' && r.subtype === 'Ônibus ou topic não passou' && r.detalhes.abrangencia?.startsWith('Entre')) return 'arce';
  // quem fiscaliza terreno baldio é o Controle Urbano (Carta de Serviços, cod=230): ia para o protocolo do Meio Ambiente
  if (area === 'limpeza' && r.subtype === 'Terreno baldio sujo ou com mato') return 'controleUrbano';
  if (area === 'ambiente' && (r.subtype === 'Foco de mosquito' || r.subtype === 'Escorpião ou animal peçonhento')) return 'endemias';
  // a poda perto da fiação é da Enel (a página do Ambiente diz isso), não do Meio Ambiente
  if (area === 'ambiente' && r.subtype === 'Poda perto da fiação') return 'enel';
  // escola estadual é da CREDE; rede não informada: ensino médio é do Estado, como diz a página da Educação
  if (area === 'educacao' && r.detalhes.rede?.startsWith('Federal')) return 'falabr';
  // a sigla diz a rede: EEM, EEMTI e EEEP são do Estado (lista da CREDE 18)
  if (area === 'educacao') return r.detalhes.rede?.startsWith('Estadual') || (!r.detalhes.rede?.startsWith('Municipal') && (r.detalhes.etapa === 'Ensino médio' || /^\s*(?:EEMTI|EEEP|EEM)\b/i.test(r.detalhes.escola ?? ''))) ? 'crede' : 'educacao';
  // a escola e a creche são da Educação, o posto da Saúde, na lista de obras da Prefeitura: "a secretaria que contratou"
  if (area === 'obras' && r.detalhes.obra === 'Escola ou creche') return 'educacao';
  if (area === 'obras' && r.detalhes.obra === 'Posto de saúde') return 'saudeMunicipal';
  // (a pergunta da rodovia é só de quem aponta um lugar: ônibus que não passou numa CE segue com o Demutran)
  const noLugar = area === 'ruas' && (NO_LUGAR as readonly string[]).includes(r.subtype);
  if (noLugar && r.detalhes.rodovia === 'Rodovia CE') return 'sop';
  if (noLugar && r.detalhes.rodovia === 'Rodovia BR') return 'dnit';
  return orgaoDe(area, r.category);
};
export const corDaCategoria = (cat: string) => CATEGORIAS[cat]?.color ?? '#C9D1D9';

// Perguntas que valem para um tipo.
export const perguntasDe = (area: AreaId, tipo: string) =>
  (AREAS[area].perguntas as readonly Pergunta[]).filter((p) => !p.tipos || p.tipos.includes(tipo));

// "Você comunicou ao órgão?": o mesmo bloco em todas as áreas de serviço. Na segurança,
// a pergunta continua sendo a do boletim de ocorrência.
export const COMUNICADO = {
  sim: 'Sim, comuniquei',
  nao: 'Não comuniquei',
  nao_sei: 'Não sei se alguém comunicou',
} as const;
export type ComunicadoId = keyof typeof COMUNICADO;
export const COMUNICADO_IDS = Object.keys(COMUNICADO) as ComunicadoId[];
export const RESPOSTAS_ORGAO = ['Ainda não', 'Sim, mas não resolveu', 'Sim, deram prazo', 'Resolveram'] as const;
export const MOTIVOS_NAO = ['Não sabia onde comunicar', 'Acho que não adianta', 'Já comuniquei antes e nada mudou', 'Medo de represália', 'Dá muito trabalho', 'Outro motivo'] as const;

// Relação com o fato, nas palavras de cada caso (os valores no banco são os mesmos).
// relato de serviço: até quantos dias atrás (Segurança aceita desde 2020)
export const DIAS_SERVICO = 60;
export const RELACAO_SERVICO = { vitima: 'Me afeta', testemunha: 'Vi ou presenciei', terceiro: 'Soube por outras pessoas' } as const;

// Onde a hora só diria quem relatou, o formulário nem pergunta e o servidor apaga (ver app/api/reports): perguntar e jogar fora só cansava.
const COM_HORA: Record<string, string[]> = { agua: [...FALTA_TIPOS, 'Água suja ou barrenta', 'Cheiro ou gosto ruim'], esgoto: ['Mau cheiro', 'Alagamento', 'Esgoto transbordando ou voltando'], ambiente: ['Queimada', 'Fumaça ou cheiro forte'], ruas: ['Ônibus ou topic não passou'], iluminacao: ['Falta de energia', 'Energia oscilando'] };
export const soPeriodoNoRelato = (area: string, subtype: string) => ['saude', 'limpeza', 'educacao', 'outros', 'obras'].includes(area) || (!!COM_HORA[area] && !COM_HORA[area].includes(subtype));

// Período do dia a partir da hora (o banco guarda o período em todas as áreas).
export const periodoDaHora = (hora: string) => {
  const h = Number(hora.slice(0, 2));
  return h < 6 ? 'madrugada' : h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite';
};
