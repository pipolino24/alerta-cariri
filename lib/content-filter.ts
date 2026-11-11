// Filtro automático do texto do relato (publicação sem revisão prévia exige isso).
// 'block' = não aceita e pede para reescrever; 'hold' = publica só depois de um admin olhar.
// ponytail: regras por regex e dicionário; trocar por classificador quando houver volume e dados rotulados.
import { BAIRROS } from './bairros.ts';
import { descreveAparencia } from './aparencia.ts';
import { ESCOLAS, semSigla } from './escolas.ts';
import { ENTRE_CIDADES } from './padroes.ts';

export type Severity = 'block' | 'hold';
export type Issue = { kind: string; label: string; match: string; severity: Severity };
export type FilterResult = { severity: 'ok' | Severity; issues: Issue[]; sanitized: string };

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const norm = (s: string) => strip(s).toLowerCase();

// Nomes próprios comuns no Brasil (e no Cariri). Usados com ou sem maiúscula.
export const FIRST_NAMES = new Set(
  `joao jose maria ana antonio francisco francisca carlos paulo pedro lucas luiz luis marcos rafael daniel marcelo bruno eduardo felipe
raimundo raimunda sebastiao manoel manuel geraldo adriana juliana marcia fernanda patricia aline sandra camila amanda bruna jessica leticia
julia luciana vanessa mariana gabriel gabriela mateus matheus thiago tiago rodrigo roberto ricardo fabio alexandre edson cicero cicera expedito
damiao cosme socorro fatima conceicao lourdes antonia severino erivan erivania edvaldo josefa rita rosa vera regina celia lucia marcio mario
sergio jorge wellington wesley washington kaique kaua kevin davi david miguel arthur artur heitor bernardo samuel enzo nicolas benjamin sofia
alice laura valentina helena isabela isabella manuela livia yasmin larissa natalia tatiane cristiane simone elaine renata priscila michele
debora karina carla claudia denise eliane rosangela marlene neide vanderlei valdir valmir josue jonas elias isaque ezequiel moises abraao jairo
jair gilberto gilmar gilson edilson edmilson everton erick italo igor iago ian yuri alan alex anderson andre diego douglas fabricio flavio
gustavo henrique hugo jefferson jonathan leandro leonardo mauricio murilo nathan otavio renan robson rogerio vinicius vitor victor wagner
willian william chico toinho zezinho mariazinha ze dudu cida nazare auxiliadora aparecida terezinha teresa tereza irene ivone ivonete ivan
ivanildo ivanilda francineide francinete gerlane gerlania geane geovana giovana giovanna joana joelma jocelia josiane josefina
kelly keila karla katia leila lidiane lindomar luan luana lurdes magno marciel maricelia marinalva mirela mirian natan nilson nilton ozias
otacilio raquel regiane rogeria rosilene rosimeire samara silvana silvio solange sueli suelen talita tamires tania valeria valdemar
valdenor valdete vicente wilson zilda zuleide zeca tonho tiao bira biu cico zefa zefinha zezim chiquinho chiquim
monica veronica patricia cristina cristiane adriano alessandra alessandro beatriz bianca caio carolina cassia cesar cintia
clara cleber cleide daniela danilo diana edna elisangela elton emerson erika estela fabiana fabiano fernando gisele gleide
helio hilda inacio iracema isabel ivete janaina jandira joelson juliano kassia leticia lilian lorena luciano madalena marcela
marcos mauro michel milena nadia neuza nivaldo noemia osmar paula pamela rafaela reginaldo rejane renato roseane rosane rosilda
sabrina sidney silvana simoes sonia tarcisio telma valdeci valeriano vilma viviane wanderson wendel`.split(/\s+/),
);

// Nomes que também são palavras comuns: só contam quando vêm com maiúscula.
// ("a água não está clara")
const AMBIGUOUS = new Set(['socorro', 'rosa', 'vera', 'gloria', 'aparecida', 'conceicao', 'fatima', 'graca', 'luz', 'neves', 'clara', 'caio']);

// Contexto de lugar: nome após estas palavras é rua/escola/igreja, não pessoa.
// Palavra que indica lugar, comércio ou patente: desarma a suspeita de nome de pessoa.
// Sem a lista cheia, "Banco do Brasil" e "Padaria Pao Dourado" retinham o relato,
// e citar um ponto de referência é justamente como se diz onde o crime foi.
const PLACE_WORDS = new Set(
  ('policlinica chapada flona floresta riacho acude cascata nascente encosta coordenadoria vapt linha meio causa rua avenida travessa praca alameda rodovia bairro sitio distrito escola colegio creche igreja capela hospital posto upa clinica loja mercado mercadinho bar lanchonete farmacia academia quadra estadio ginasio parque conjunto vila residencial condominio edificio galeria shopping terminal rodoviaria sao santa santo padre frei dom senador coronel capitao presidente governador prefeito deputado '
    + 'banco caixa casa lar supermercado mercearia padaria panificadora acougue restaurante pizzaria lanchonete sorveteria agencia correios cartorio delegacia batalhao quartel prefeitura camara forum tribunal secretaria ubs usf psf eef eefm emef emeif eem eemti eeep eeief emeief emei cei ceja caic caps maternidade laboratorio otica joalheria papelaria livraria grafica oficina borracharia mecanica autopecas distribuidora deposito armazem atacado magazine salao barbearia hotel pousada motel clube gremio associacao sindicato cooperativa fundacao instituto faculdade universidade campus biblioteca museu teatro cinema feira banca galpao fabrica usina fazenda chacara granja lagoa acude riacho rio serra morro cruzeiro cemiterio ponte viaduto trevo rotatoria estrada beco ladeira largo patio estacionamento garagem aeroporto centro zona setor nucleo loteamento jardim horto bosque recanto mirante balneario consultorio pronto abrigo asilo seminario convento santuario paroquia catedral matriz templo ').trim().split(/\s+/),
);
// "casa da Maria", "bar do Ze", "sitio do Antonio" apontam uma PESSOA, não um lugar:
// essas palavras valem como nome de estabelecimento ("Casa Loterica"), mas não podem
// desarmar a checagem quando vêm antes do nome.
const PLACE_BEFORE_SKIP = new Set(
  // (as siglas em minúsculas também: "a cei maria me bateu". Em maiúsculas, valem: ver SIGLA_ANTES)
  'caixa linha meio causa casa lar bar sitio fazenda chacara granja oficina borracharia mercearia padaria banca salao barbearia loja ubs usf psf upa caps eef eefm emef emeif eem eemti eeep eeief emeief emei cei ceja caic'.split(' '),
);
// Montado a partir de PLACE_WORDS para as duas listas nunca saírem de sincronia.
const PLACE_BEFORE = new RegExp(
  `(?:\\b(?:${[...PLACE_WORDS].filter((w) => !PLACE_BEFORE_SKIP.has(w)).join('|')}|r\\.|av\\.?|tv\\.|nossa senhora)\\s+(?:dona\\s+)?(?:(?:doutora?|dra?\\.?)\\s+)?(?:d[aeo]s?\\s+)?)$`,
  'i',
);
// ponytail: nomes de posto com nome de gente, à mão (lib/unidades-saude.json); confere em scripts/check-servicos se a lista mudar
const POSTOS = 'alcides peixoto|amelia pinheiro|ailton esmeraldo|edite mariano|fabio pinheiro|gizelia pinheiro|joaquim ferreira|jose pinheiro|jose augusto siebra|maria duarte|maria menino|marta nascimento|madre feitosa|paulo nertand|pedro simao|tarciso pinheiro|veronica maria|vicencia garrido|sinobilina peixoto|aderson tavares|tavares bezerra'.split('|');
const PLACES = new Set([...BAIRROS.map((b) => norm(b.name)), ...POSTOS]);
// Nome próprio que não é de gente: instituição, marca e modelo de veículo, dia e
// mês, festa. Sem esta lista "Chamei a Polícia Militar", "uma moto Honda Titan" e
// "o Corpo de Bombeiros" eram retidos, e "A Guarda Municipal" era RECUSADO porque
// "guarda" também é tratamento ("guarda Fulano").
const NAO_PESSOA = new Set(
  `alto conectado publicos servicos urbana agua social pipa aberto tratamento demutran companhia empresa ouvidoria transparente cata treco vigilancia sanitaria policia militar civil federal rodoviaria guarda municipal estadual nacional corpo bombeiros samu defesa conselho tutelar
ministerio publico defensoria justica tribunal prefeitura secretaria detran enel cagece correios receita caixa banco central
brasil nordeste ceara cariri honda yamaha suzuki kawasaki shineray dafra fiat chevrolet volkswagen toyota hyundai renault ford
jeep nissan peugeot citroen titan biz fan bros pop start factor lander crosser gol uno palio celta onix strada hilux saveiro
corsa fox sandero kwid argo mobi ranger pix whats whatsapp instagram facebook mercado livre shopee olx nubank iphone samsung
motorola xiaomi segunda terca quarta quinta sexta sabado domingo feira janeiro fevereiro abril maio junho julho agosto
setembro outubro novembro dezembro natal carnaval semana santa pascoa pediatra cardiologista clinico geral obstetra
escolar saude lei decreto ensino educacao infantil fundamental medio lingua portuguesa religioso transporte alimentacao sala obra publica governo estado placa comunidade rota fisica ginecologista ortopedista psiquiatra dermatologista oftalmologista neurologista plantonista enfermagem chefe ambiental crato juazeiro barbalha saaec seinfra aegea carro exercito servico precos novo substituta substituto temporaria temporario efetiva efetivo titular responsavel obras matematica portugues historia geografia ciencias ingles artes quimica biologia filosofia sociologia espanhol redacao`.split(/\s+/),
);
const naoEhPessoa = (w: string) => NAO_PESSOA.has(norm(w));

const isPlaceWord = (w: string) => PLACE_WORDS.has(norm(w));
// Nomes próprios conhecidos como palavra solta, sem depender de maiúscula.
// Os ambíguos (socorro, rosa, fátima…) ficam de fora: são palavra comum também.
const NOME_SOLTO = new RegExp(
  `\\b(${[...FIRST_NAMES].filter((n) => !AMBIGUOUS.has(n) && n.length >= 4).join('|')})\\b`,
  'g',
);
const isPlaceName = (name: string) => PLACES.has(norm(name));
// normaliza antes de comparar: a lista de lugares é toda sem acento
// O nome casado com a palavra de antes ou de depois forma um bairro conhecido?
// "no José Araújo" é endereço; "jose me agrediu" é pessoa.
function ehParteDeBairro(plano: string, inicio: number, fim: number) {
  const antes = plano.slice(Math.max(0, inicio - 30), inicio).trim().split(/\s+/).slice(-2);
  const depois = plano.slice(fim, fim + 30).trim().split(/\s+/).slice(0, 2);
  const nome = plano.slice(inicio, fim);
  const janelas = [
    `${antes.at(-1) ?? ''} ${nome}`,
    `${antes.slice(-2).join(' ')} ${nome}`,
    `${nome} ${depois[0] ?? ''}`,
    `${nome} ${depois.slice(0, 2).join(' ')}`,
  ];
  return janelas.some((j) => isPlaceName(j.trim()));
}

// A sigla em maiúsculas é o nome da unidade: "EEF Pedro Felício", "USF Maria Menino". Conferida no texto cru.
const SIGLA_ANTES = /(?<![A-Za-zÀ-ÿ])(?:EEIEFTI|EEFTI|UBS|USF|PSF|UPA|CAPS|EEF|EEFM|EMEF|EMEIF|EEM|EEMTI|EEEP|EEIEF|EMEIEF|EMEI|CEI|CEJA|CAIC)\.?\s+(?:(?:Doutora?|Dra?\.?)\s+)?(?:d[aeo]s?\s+)?$/;
const SIGLA_E_NOME = /(?<![A-Za-zÀ-ÿ])(?:ubs|usf|psf|upa|caps|eef|eefm|emef|emeif|eem|eemti|eeep|eeief|emeief|emei|cei|ceja|caic)\s+([A-Za-zÀ-ÿ]{3,})/g;
// Nome de rua tem mais de uma palavra: "Rua Maria Letícia", "Rua Coronel Antônio Luiz". Só com maiúscula, no texto
// cru: "na rua o joao bateu" continua sendo gente.
const RUA_ANTES = /(?<![A-Za-zÀ-ÿ])(?:[Pp]olicl[ií]nica|[Ee]scola|[Cc]reche|[Cc]ol[eé]gio|EEF|EEFM|EEFTI|EEIEF|EEIEFTI|EEM|EEMTI|EEEP|EMEF|EMEIF|EMEI|CEI|CEJA|[Rr]ua|[Aa]venida|[Aa]v\.?|[Tt]ravessa|[Tt]v\.|[Pp]ra[cç]a|[Aa]lameda)\s+(?:(?:[A-ZÀ-Ú][A-Za-zÀ-ÿ.'-]*|d[aeo]s?)\s+){1,4}$/;
const placeContext = (text: string, index: number) => {
  const antes = text.slice(Math.max(0, index - 40), index);
  return PLACE_BEFORE.test(norm(antes)) || SIGLA_ANTES.test(antes) || RUA_ANTES.test(antes);
};

// Tratamentos ("seu João", "dona maria"): o que vem depois é quase sempre nome, com ou sem maiúscula.
// "Zé" tem duas letras: com maiúscula também conta.
// (bordas de palavra com acento: \b do JS não vê "é" como letra, e "Sítio" virava "tio")
const HONORIFIC = /(?<![A-Za-zÀ-ÿ])(?:sr|sra|srta|seu|dona)\.?\s+(?!d[aeo]s?\s)([A-Za-zÀ-ÿ]{3,}|[A-ZÀ-Ú][a-zà-ÿ])(?![A-Za-zÀ-ÿ])/gi;
// Cargos ("professora", "policial", "tia" da escola, "motorista"): o que vem depois muitas vezes é verbo
// ("a professora faltou", "o policial chegou"), então só conta como nome com maiúscula ou se for um
// nome conhecido. Antes, qualquer palavra depois do cargo recusava o relato.
const CARGO =
  /(?<![A-Za-zÀ-ÿ])(?:(?:dr|dra|prof|profa|eng|enga)(?:[.ªº°:]\s*|\s)|(?:engenheir[oa]|empreiteir[oa]|mestre de obras?|mestre|pedreiro|servente|encarregad[oa]|vigia|porteir[oa]|zelador[a]?|faxineir[oa]|auxiliar|alun[oa]|secret[aá]rio|secretária|professorinh[ao]|agente de sa[uú]de|agente comunit[aá]ri[oa]|acs|t[eé]cnic[oa] de enfermagem|vacinador[a]?|cobrador[a]?|agente de tr[aâ]nsito|professor|professora|pastor|pastora|padre|vereador|vereadora|prefeito|prefeita|delegado|delegada|sargento|cabo|tenente|soldado|major|capitao|capitão|policial|guarda|inspetor|tia|tio|motorista|monitor|monitora|diretor|diretora|coordenador|coordenadora|merendeira|cuidador|cuidadora|doutor|doutora|m[eé]dic[oa]|enfermeir[oa]|t[eé]cnic[oa]|gari|lixeir[oa]|coletor[a]?|varredor[a]?|eletricista|fiscal|dentista|recepcionista|atendente|farmac[eê]utic[oa]|paciente)\s)\s*([A-Za-zÀ-ÿ]{2,})(?![A-Za-zÀ-ÿ])/gi;
// (maiúscula e depois minúscula: quem escreve tudo em maiúsculas, "O TECNICO DA SAAEC VEIO", não está dando nome)
const pareceNome = (w: string) => /^[A-ZÀ-Ú][a-zà-ÿ]/.test(w) || FIRST_NAMES.has(norm(w));
// Turma ou sala pelo nome de quem dá aula: "turma do Kleber", "sala da Zefinha" (com maiúscula).
const TURMA_DE = /(?<![A-Za-zÀ-ÿ])(?:turma|sala|classe)\s+d[aeo]s?\s+([A-ZÀ-Ú][a-zà-ÿ]+)/g;
const LUGAR_DE = /(?<![A-Za-zÀ-ÿ])(?:[Tt]erreno(?:\s+baldio)?|[Ll]ote|[Qq]uintal|[Mm]uro|[Pp]orta|[Pp]ort[aã]o|[Ff]rente|[Cc]al[cç]ada|[Ee]ntulho|[Ll]ixo|[Mm]ato|[Bb]ar)\s+d[aeo]s?\s+([A-ZÀ-Ú][a-zà-ÿ]+)/g;
const DEPOIS_DR = new Set('nao nem faltou falta veio vem atende atendeu atendia chegou chega foi esta estava tem tinha disse ainda so sempre hoje aqui de da do para pra que quando saiu marcou pediu mandou marcada marcado receitou encaminhou passou'.split(' '));
const SEU_COMUM = new Set('dia dias horario hora turno carro filho filha marido esposa pai mae irmao irma vizinho relato problema protocolo bairro'.split(' '));
const NICKNAME = /\b(?:vulgo|apelidad[oa]\s+de|apelido\s+(?:de|dele\s+[eé])|conhecid[oa]\s+como|de\s+nome|(?:o|a|um|uma)\s+tal\s+d[eoa]|(?:gangue|bonde|galera|bando|quadrilha)\s+d[oa]|chamad[oa](?:\s+de)?)\s+([A-Za-zÀ-ÿ]{3,})/gi;
// Marcador pessoal antes do nome: pega "o joão", "do cicero", "com a maria".
const PERSONAL_MARKER = /\b(?:o|a|os|as|do|da|dos|das|no|na|pelo|pela|ao|aos|com|pro|pra|para|de)\s+([A-Za-zÀ-ÿ]{3,})\b/gi;

// Palavrões. Os curtos/ambíguos só valem na forma exata; os longos aceitam ofuscação.
// 'pica' e 'rola' saíram: são verbos comuns ("a bola rola na rua", "rola tráfico ali")
// e recusavam relatos legítimos com uma mensagem que ninguém entenderia.
const EXACT_PROFANITY = ['cu', 'cuzao', 'bosta', 'merda', 'fdp', 'fdps', 'foda', 'fode', 'rapariga', 'raparigas', 'quenga', 'quengas', 'cracudo', 'cracuda', 'maloqueiro', 'sapatona'];
const FUZZY_PROFANITY = [
  'porra', 'caralho', 'cacete', 'puta', 'puto', 'putaria', 'foder', 'fodido', 'fodida', 'fudido', 'fudida',
  'buceta', 'boceta', 'xoxota', 'piroca', 'vagabunda', 'vagabundo',
  'desgraca', 'desgracado', 'corno', 'corna', 'otario', 'babaca', 'idiota', 'imbecil',
  'viado', 'viadinho', 'bicha', 'bichona', 'boiola', 'sapatao', 'traveco', 'macaco', 'macaca',
  'crioulo', 'criolo', 'favelado', 'favelada', 'retardado', 'retardada', 'mongoloide', 'escoria',
];
const BICHO_MACACO = /\bmacac[oa]s?[\s-]+(?:(?:ta|esta|tava|estava)\s+(?:pres|solt|ferid|mort|machucad)\w*|solt[oa]s?|com filhote|cai\w*|ferid[oa]s?|mort[oa]s?|atropelad[oa]s?|prego|pres[oa]s?|hidraulico|do carro|de carro|na\s+(?:fiacao|arvore|pista|rua|estrada|gaiola)|numa\s+gaiola|no\s+(?:fio|poste|quintal|telhado))\b|\bfilhote\s+de\s+macaco\b|\b(?:estepe|chave de roda|ca[cç]\w+|mat\w+)\b.{0,20}\bmacac[oa]s?\b/;
const SLURS = new Set(['viado', 'viadinho', 'bicha', 'bichona', 'boiola', 'sapatao', 'traveco', 'macaco', 'macaca', 'crioulo', 'criolo', 'mongoloide', 'retardado', 'retardada']);
// Ofensas que só existem na combinação: "preto" e "nego" sozinhos são palavras comuns.
const COMPOUND_SLURS =
  /\b(?:(?:preto|preta|negro|negra|pretinh[oa]|nego|nega|neguinh[oa]|macac[oa]|crioul[oa])\s+(?:fedid[oa]|imund[oa]|safad[oa]|nojent[oa]|ladr\w+|do\s+cao)|lixo\s+humano|escoria\s+humana|volta\s+pra\s+senzala)\b/gi;

// Cada letra aceita variações (leet) e até dois separadores depois: pega "v*gabundo" e "v a g a b u n d o".
const LEET: Record<string, string> = { a: '[a4@*]', e: '[e3*]', i: '[i1!*]', o: '[o0*]', u: '[u*]', s: '[s5$]', c: '[c(]' };
const fuzzyPattern = (w: string) => w.split('').map((ch) => `${LEET[ch] ?? ch}[^a-z0-9]{0,2}`).join('');
const FUZZY_RE = new RegExp(`(?<![a-z0-9])(?:${FUZZY_PROFANITY.map(fuzzyPattern).join('|')})(?![a-z0-9])`, 'gi');
const EXACT_RE = new RegExp(`(?<![a-z0-9])(?:${EXACT_PROFANITY.join('|')})(?![a-z0-9])`, 'gi');

const THREATS =
  /\b(vou|vamos|vamo|bora|tem que|tem q|temos que|precisa)\s+(matar|mata|linchar|queimar(?! (?:o |os |a )?(?:mato|lixo))|pegar(?! (?:meu|minha) | (?:o |a |um |uma )?(?:onibus|[oô]nibus|topic|van|moto|carro|senha|fila|cachorro|gato|animal|bicho)| eles\b| esse animal)|pega ele|quebrar|acabar com(?! (?:o |a |os |as )?(?:isso|tr[aá]fico|viol[eê]ncia|crime|criminalidade|assaltos?))|dar um jeito n[oa]|fazer justi[cç]a|tocar fogo|invadir|juntar (?:a galera|o povo)|meter bala|dar (?:uma? )?(?:pisa|surra|pau|sova|tiro))\b|\b(?:merece|precisa de|vai levar)\s+(?:morrer|apanhar|bala|tiro|(?:uma? )?(?:pisa|surra|pau|sova))\b|\btem (?:que|q) morrer\b|\bmete bala\b|\bcpf cancelado\b|\bcancelar o cpf\b|\bbandido bom [eé] bandido morto\b|\btoca fogo n[ao] casa\b|\bjusti[cç]a com as pr[oó]prias m[aã]os\b|\blinchamento\b|\bvai se ver comigo\b|\bvai pagar caro\b/i;

// Sequências de dígitos com separadores (telefone, CEP, CPF). Exclui datas.
const DIGIT_RUN = /(?<![\d/])(?:\+?55[\s.\-]?)?\(?\d[\d\s.\-()]{5,16}\d(?![\d/])/g;
const DATE_SHAPE = /^\d{1,2}[\s.\-]\d{1,2}[\s.\-]\d{2,4}$|^\d{4}[\s.\-]\d{1,2}[\s.\-]\d{1,2}$/;

// ---- Limpeza antes de qualquer checagem -------------------------------------
// Sem isto o filtro era contornável sem esforço: "mo​nica" (caractere
// invisível), "mоnica" com o cirílico, "８８９９…" em largura total. A limpeza
// também vale para o texto publicado, que sai sem o caractere invisível.
const CONFUNDIVEIS: Record<string, string> = {
  // cirílico
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w', к: 'k', м: 'm', т: 't', в: 'b', н: 'h',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', У: 'Y', І: 'I', Ј: 'J', Ѕ: 'S',
  // grego
  α: 'a', ο: 'o', ρ: 'p', ε: 'e', ι: 'i', κ: 'k', ν: 'v', υ: 'u', τ: 't', χ: 'x', ϲ: 'c',
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
};
export function limparEntrada(input: string) {
  return input
    .replace(/[ºª]/g, (c) => (c === 'º' ? '\uE000' : '\uE001')) // "5º" e "nº" não viram "5o" e "no" no texto público
    .normalize('NFKC') // largura total e compatíveis viram a forma comum
    .replace(/[\uE000\uE001]/g, (c) => (c === '\uE000' ? 'º' : 'ª'))
    .replace(/\p{Cf}/gu, '') // invisíveis: largura zero, hífen suave, marcas de direção
    .replace(/[Ͱ-ϿЀ-ӿԀ-ԯ]/g, (c) => CONFUNDIVEIS[c] ?? c)
    .replace(/\s+/g, ' ')
    .trim();
}

// "m.o.n.i.c.a", "m o n i c a", "A B C 1 D 2 3": letras soltas separadas viram uma
// palavra numa visão extra, só para checagem. O texto publicado não muda.
const SOLTAS = /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}][ .\-_·•*|/]){3,}[\p{L}\p{N}](?![\p{L}\p{N}])/gu;
const colapsar = (t: string) => t.replace(SOLTAS, (m) => m.replace(/[^\p{L}\p{N}]/gu, ''));

// Visão de números: letra O e I no meio de dígitos ("9O9O") e separadores
// estranhos ("88/99999/1234", "123_456_789_00") viram a forma comum.
function visaoDeNumeros(t: string) {
  let v = t;
  for (let i = 0; i < 2; i++) v = v.replace(/(\d)[Oo]/g, '$10').replace(/[Oo](\d)/g, '0$1').replace(/(\d)[Il]/g, '$11').replace(/[Il](\d)/g, '1$1');
  return v.replace(/(\d)\s*[/_|\;]\s*(?=\d)/g, '$1-');
}

const PALAVRA_NUMERO = 'zero|um|uma|dois|duas|tres|quatro|cinco|seis|meia|sete|oito|nove';
// oito palavras-número seguidas é telefone ditado ("oito oito nove nove…")
const NUMERO_POR_EXTENSO = new RegExp(`(?:\\b(?:${PALAVRA_NUMERO})\\b[\\s,.\\-]*){8,}`, 'g');
// "fulano arroba gmail ponto com", "fulano(at)gmail(dot)com"
const EMAIL_OFUSCADO = /\b[a-z0-9._%+-]{2,}\s*(?:arroba|\(at\)|\[at\]|\bat\b)\s*[a-z0-9-]{2,}\s*(?:ponto|\(dot\)|\[dot\]|\.|\bdot\b)\s*(?:com|net|org|br|gov|edu)\b/g;
// "insta zezinho_crato": rede social seguida de algo com cara de usuário
const PERFIL_SOCIAL = /\b(?:insta|instagram|ig|tiktok|kwai|twitter|telegram|facebook|fb|face|whats|whatsapp|zap)\b\s*[:\-]?\s*@?([a-z0-9][a-z0-9._]{2,})/g;
// endereço com o número escrito por extenso
const ENDERECO_EXTENSO = /\b(?:rua|avenida|travessa|alameda)\b[^,.]{3,40}\b(?:numero|n)\b\s+(?:(?:cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|mil|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|um|dois|tres|quatro|cinco|seis|sete|oito|nove)\b\s*(?:e\s+)?){1,4}/g;

// Sobrenomes comuns: palavra solta assim, fora de endereço e de bairro, quase
// sempre aponta uma pessoa. Os que também são palavra comum (dias, campos, leite,
// rocha, lima, costa, correia) ficam de fora para não reter relato à toa.
const SOBRENOMES = new Set(
  `silva santos oliveira souza sousa ferreira pereira rodrigues alves gomes ribeiro carvalho almeida araujo nascimento
barbosa martins moreira cardoso teixeira mendes freitas cavalcante cavalcanti batista bezerra vieira monteiro castro
nunes moura pinheiro sampaio brito macedo farias feitosa tavares siqueira holanda lacerda coelho magalhaes peixoto
queiroz rangel goncalves fernandes lopes marques medeiros andrade melo mello xavier guimaraes figueiredo bastos`.split(/\s+/),
);

// Telefones que a própria página mostra (os 8 últimos dígitos); scripts/check-servicos.ts confere contra os órgãos
export const TELEFONES_PUBLICOS = new Set('84390429 31258612 33154000 82293093 94396745 81853996 88613672 35232018 40421754 96019608 99280974 20181891 20181892 31021243 31082894 31258335 35212698 35216425 35217082 35219600 35231050 35231692 35232044 35238268 35868000 82366073 93091769 93524212 93729281 21130540 31021250 35212875 81288071 31063145 94415122 94405478 20181891 35212698 35868000 81989132 88777175 91469583 92764235 93048119 93049960 93063898 93069631 93071618 93075183 93075898 93076008 93076063 93076418 93078398 93078561 93078611 93078655 93079598 93080643 93080857 93081078 93085064 93089126 93090744 93090853 93091469 93093573 93093889 93095838 93096770 93101328 93103785 93104688 96080461 96105853 96105883 96421416 99309101 99310685'.split(' '));
// Avenidas e ruas do Crato com nome de gente, escritas sem "Rua" (as avenidas estão na programação da coleta da Prefeitura)
const sem = (s: string) => s.replace(/[aeiouc]/g, (c) => ({ a: '[aáàâã]', e: '[eéê]', i: '[ií]', o: '[oóôõ]', u: '[uúü]', c: '[cç]' })[c] ?? c);
const RUA_CONHECIDA = new RegExp(
  `(?<=\\b(?:na|pela|da|ate a|até a|com a|e a|entre a)\\s)(?:${['pedro felicio cavalcante', 'carolino sucupira', 'duque de caxias', 'perimetral dom francisco', 'teodorico teles', 'george teles sampaio', 'jose alves de figueiredo', 'jose alves de figueredo', 'manoel almino', 'padre lemos', 'jpb de menezes', 'thomaz osterne de alencar', 'thomaz osterne', 'presidente kennedy', 'jose horacio pequeno', 'coronel antonio luiz', 'barbara de alencar', 'nelson alencar', 'santos dumont', 'joao pessoa', 'tristao goncalves', 'monsenhor esmeraldo', 'jose marrocos', 'andre cartaxo', 'miguel limaverde', 'jose carvalho'].map(sem).join('|')})(?![A-Za-zÀ-ÿ])`,
  'gi',
);
const TEMPO_NO_MEIO = /(?<![A-Za-zÀ-ÿ])(?:há|ha|tem|faz|com|sem|desde|está|esta|estão|estao|são|sao|foi|ficou|fica|virou|mais|menos|quase|uns|umas|cerca|já|ja|por|para|pra|que|às|as|até|ate|em|km|dias?|meses|anos?|semanas?|horas?|buracos?|postes?|de baixo|de cima)(?![A-Za-zÀ-ÿ])/i;
const UNIDADE_DEPOIS = /^\s*(?:[:/]\d|noites?|l[aâ]mpadas?|sacos?|lixeiras?|pontos?|dias?|m[eê]s(?:es)?|anos?|semanas?|horas?|h\b|min|buracos?|vezes|metros?|m\b|km|postes?|casas?|carros?|pessoas?|canos?|bueiros?|litros?|quarteir|ruas?|fam[ií]lias?|fossas?)/i;

// quem abre a frase de um relato sem ser nome de ninguém
const QUEM_COMUM = new Set('ele ela eles elas alguem ninguem quem dois duas tres um uma homem mulher rapaz moca moco menino menina jovem adolescente bandido bandidos ladrao ladroes assaltante assaltantes motoqueiro motoqueiros criminoso criminosos suspeito suspeitos vizinho vizinha policial cara sujeito individuo marido esposa namorado namorada ex'.split(' '));

export function filterText(input: string): FilterResult {
  const original = limparEntrada(input);
  // "na José Horácio Pequeno": avenida, com nome de gente. Para a análise, é como se tivesse escrito "Rua"
  const text = original.replace(/\b(?:seinfra|servicospublicos|protocolo\.meioambiente)@crato\.ce\.gov\.br\b/gi, 'a secretaria').replace(/\blei maria da penha\b/gi, 'Lei').replace(/\bfala\.br\b/gi, 'Fala BR').replace(RUA_CONHECIDA, 'rua $&');
  const flat = norm(text);
  const colapsado = colapsar(text);
  const flatColapsado = norm(colapsado);
  const issues: Issue[] = [];
  const push = (kind: string, label: string, match: string, severity: Severity) => {
    if (!issues.some((i) => i.kind === kind && i.match === match)) issues.push({ kind, label, match, severity });
  };
  const scan = (re: RegExp, kind: string, label: string, severity: Severity, group = 0) => {
    for (const m of text.matchAll(re)) push(kind, label, (m[group] ?? m[0]).trim(), severity);
  };

  // Dados que identificam alguém: bloqueio.
  scan(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, 'email', 'e-mail', 'block');
  scan(/\b(?:https?:\/\/|www\.)\S+|\b(?!(?:agua|rua|casa|esgoto|aqui|dias?|hoje|ontem|noite|bairro)\.)(?!saaeccrato\.com\.br|ambientalcrato\.com\.br|\w+\.crato\.ce\.gov\.br|crato\.ce\.gov\.br)\S+\.(?:com|br|net|org|app|io)(?:\/\S*)?\b/gi, 'url', 'link', 'block');
  // "das 6h30" e "ano 2025" têm a forma de placa, e recusavam "a topic das 6h30 não passou"
  scan(/(?<![A-Za-zÀ-ÿ0-9])(?<!\b(?:poste|plaqueta)(?: d[aoe])?\s)(?![a-z]{3}\s+\d[hmx:]\d{2}\b)(?!(?:nro|luz|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|cxa|vlr|diz|pac|ldb|tce|ano|das|dos|dia|mes|rua|via|lei|ate|por|sao|num|nas|nos|pra|faz|sem|com|uma|que|seg|ter|qua|qui|sex|sab|dom|tem|foi|deu|dei|vem|vai|uns|era|mas|nem|mil|sei|vou|ver|dar|ser|bem|mal|meu|seu|teu|sua|ela|ele|ali|aos|sim)\s+\d)[A-Z]{3}[\s.\-]?\d[\s.\-]?[A-Z0-9][\s.\-]?\d{2}\b/gi, 'placa', 'placa de veículo', 'block');
  if (colapsado !== text) {
    for (const m of colapsado.matchAll(/\b[A-Z]{3}\d[A-Z0-9]\d{2}\b/gi)) push('placa', 'placa de veículo', m[0], 'block');
  }
  // "dia 1D23": letra no meio não é ano nem hora. "placa sem 1234", "placa A.B.C 1234", "ABC/1234": a palavra placa manda
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ0-9])[A-Z]{3}[\s.\-]?\d[A-GI-LN-WYZ]\d{2}\b/gi)) push('placa', 'placa de veículo', m[0], 'block');
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ0-9])[A-Z]{3}[/_,:;](?!(?:19|20)\d{2}\b)\d{4}\b/gi)) push('placa', 'placa de veículo', m[0], 'block');
  for (const m of text.matchAll(/\bplaca\b[\s:]*(?:(?:é|e|era|do|da|dele|dela|n[ºo°.]?)\s+)*(?!diz\b)((?:[\p{L}\p{N}][^\p{L}\p{N}]{0,2}){7})/giu)) {
    if (/^[A-Z]{3}\d[A-Z0-9]\d{2}$/i.test(m[1].replace(/[^\p{L}\p{N}]/gu, ''))) push('placa', 'placa de veículo', m[1].trim(), 'block');
  }
  // formas escritas por extenso ou disfarçadas
  for (const m of flat.matchAll(EMAIL_OFUSCADO)) push('email', 'e-mail', m[0].trim(), 'block');
  for (const m of flat.matchAll(NUMERO_POR_EXTENSO)) push('telefone', 'número de telefone', m[0].trim(), 'block');
  for (const m of flat.matchAll(ENDERECO_EXTENSO)) push('endereco', 'endereço com número', m[0].trim(), 'block');
  for (const m of flat.matchAll(PERFIL_SOCIAL)) {
    if (/[._\d]/.test(m[1]) && !/^\d+$/.test(m[1])) push('perfil', 'perfil de rede social', m[0].trim(), 'block');
  }
  scan(/(?<![\w.])@[\w.]{3,}/g, 'perfil', 'perfil de rede social', 'block');
  // "minha rua há 2 meses", "a rua tem 3 buracos": tempo e quantidade não são o número da casa. Rodovia tem km, não casa
  // "Rua A, 45" e "Rua 12, 45": conjunto habitacional. "Minha rua" nunca é o nome de uma rua
  for (const m of text.matchAll(/\b(?:rua|r\.|av\.?|avenida|travessa|tv\.|alameda)\s+(?:[^,\d\n]{1,40},?|\d{1,3},)\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/gi)) {
    const inicio = m.index ?? 0;
    if (UNIDADE_DEPOIS.test(text.slice(inicio + m[0].length)) || /(?<![A-Za-zÀ-ÿ])(?:às|as|até|ate)\s+\d{1,2}$/i.test(m[0])) continue;
    if (!/^s[aã]o$/i.test(m[0].split(/\s+/)[1] ?? '') && TEMPO_NO_MEIO.test(m[0].split(/\s+/)[1] ?? '')) continue;
    if (/(?<![A-Za-zÀ-ÿ])(?:dias?|desde)\s+\d{1,4}$/i.test(m[0])) continue; // "a rua não tem água desde o dia 3": data, não número da casa
    const minha = /\b(?:minha|nossa|essa|esta|aquela|sua|tua|mesma|toda|toda a)\s+$/i.test(text.slice(Math.max(0, inicio - 8), inicio));
    push('endereco', 'endereço com número', m[0].trim(), minha || TEMPO_NO_MEIO.test(m[0]) ? 'hold' : 'block');
  }

  for (const m of text.matchAll(/\b(?:minha|nossa|essa|aquela|mesma)\s+rua,?\s+\d{1,5}\b|\bmor[ao]\b[^.,\d]{0,40}?\s\d{1,5}\b/gi)) {
    // "moro com 3 filhos", "moro aqui desde 2010", "moro aqui e paguei 150": o número não é da casa
    if (/^mor/i.test(m[0]) && /\s(?:e|com|desde|às|as|até|ate)\s/i.test(m[0])) continue;
    if (!UNIDADE_DEPOIS.test(text.slice((m.index ?? 0) + m[0].length))) push('endereco', 'endereço com número', m[0], 'hold');
  }
  for (const m of text.matchAll(/(?<![\p{L}])(?:casa|n[uú]mero|n[º°]|apto|apartamento|lote)\s*(?:de\s+n[uú]mero\s*)?(?!(?:19\d|18[01]|100|136|153|156|167|0800)\b)\d{1,5}\b(?![.\-]\d{4}\b)(?!\s+\d{4}[\s.\-]?\d{4}\b)/giu)) {
    const antes = text.slice(0, m.index ?? 0);
    if (!/(?:pre[cç]os|preg[aã]o|concorr[eê]ncia|conv[eê]nio|contrato|lei|decreto|portaria|processo|licita[cç][aã]o|edital|of[ií]cio|termo|linha|[oô]nibus|(?:plaqueta|poste)(?:\s+(?:de|do|da|com|e|tem))?|protocolo(?:\s+de)?|chamado|hidr[oô]metro|matr[ií]cula|conta)\s*$/i.test(antes)) push('endereco', 'endereço com número', m[0], 'hold');
  }

  // Números longos: separa CPF, CEP e telefone depois de tirar os separadores.
  // Roda também na visão que desfaz "9O9O", "88/99999/1234" e dígitos espaçados.
  const visoes = [...new Set([text, visaoDeNumeros(text), visaoDeNumeros(colapsado)])];
  for (const m of visoes.flatMap((v) => [...v.matchAll(DIGIT_RUN)])) {
    const raw = m[0].trim();
    if (DATE_SHAPE.test(raw)) continue;
    const digits = raw.replace(/\D/g, '');
    const partes = raw.split(/\s+/);
    // "12 13 14 15 16" e "12/10 13/10": dias em ordem e datas, sem vírgula
    if (partes.length >= 3 && partes.every((n, i) => /^\d{1,2}$/.test(n) && +n >= 1 && +n <= 31 && (!i || +n > +partes[i - 1]))) continue;
    if (partes.length >= 2 && partes.every((p) => { const [d, me] = p.split('-'); return /^\d{1,2}-\d{1,2}$/.test(p) && +d >= 1 && +d <= 31 && +me >= 1 && +me <= 12; })) continue;
    const antes = (m.input ?? '').slice(0, m.index ?? 0);
    // "protocolo da Enel 123456789": a página manda guardar esse número (no texto público, sai mascarado). "dias 12 14 16 19" não é CEP
    if ((/^\d+$/.test(raw) || /^(?:19|20)\d{2}[-.]\d{5,}$/.test(raw)) && (/(?:protocolo|chamado|atendimento|manifesta[cç][aã]o)\D{0,25}$/i.test(antes) || /\b(?:OS|ordem de servi[cç]o)\s*(?:n[ºo°.]*\s*)?$/.test(antes))) continue;
    if (/\b(?:dias?|noites?)\s*$/i.test(antes) && raw.split(/\D+/).every((n) => +n >= 1 && +n <= 31)) continue;
    // valor e número de contrato vêm na placa da obra: "R$ 12.009.410,98" não é CEP, "Contrato 0045/2024" não é telefone
    if (!/\s/.test(raw) && (/^\d+$/.test(raw) || (digits.length < 10 && !/^\d{4}[.-](?!(?:19|20)\d{2}$)\d{4}$/.test(raw)) || digits.length > 11 || /^(?:19|20)\d{2}\D/.test(raw)) && /(?:R\$|\b(?:lei|decreto|portaria|contrato|licita[cç][aã]o|preg[aã]o|edital|processo|licitat[oó]rio|concorr[eê]ncia|pre[cç]os|conv[eê]nio|termo|of[ií]cio|servi[cç]o|art|rrt))\s*(?:n[ºo°.]*\s*)?$/i.test(antes)) continue;
    if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(raw) && /^,\d{2}(?!\d)/.test((m.input ?? '').slice((m.index ?? 0) + m[0].length)) && !/^(?:88|9)/.test(digits)) continue; // "12.009.410,98": valor da placa
    // "liguei no 3521-9600": número do próprio órgão, que a página mostra
    if (TELEFONES_PUBLICOS.has(digits.slice(-8))) continue;
    // 0800 é o telefone público do órgão: "liguei no 0800 da Enel" é o relato pedido
    if (/^(?:0800|800)\d{7}$/.test(digits)) continue;
    // Celular com DDD e CPF têm 11 dígitos; o nono dígito 9 depois de um DDD válido indica telefone.
    const looksPhone = digits.length === 11 && Number(digits.slice(0, 2)) >= 11 && digits[2] === '9';
    // "protocolo da SAAEC 20261234567" não é CPF. Número corrido sai mascarado no texto público de qualquer jeito
    if (digits.length === 11 && !looksPhone) { if (/\D/.test(raw) || !/protocolo/i.test(text)) push('cpf', 'CPF', raw, 'block'); }
    else if (digits.length === 8 && /^\d{5}-?\d{3}$/.test(raw.replace(/[\s.]/g, ''))) push('cep', 'CEP', raw, 'block');
    // a página manda anotar o protocolo: "protocolo 20261105-0034" não é telefone. "Protocolo 8899-9123" tem cara de celular daqui: segue recusado
    else if (!/^(?:88)?[3789]/.test(digits) && /\b(?:protocolo|chamado|ordem de servico)\b\D{0,12}$/i.test(norm(text.slice(Math.max(0, (m.index ?? 0) - 30), m.index ?? 0)))) continue;
    else if (digits.length >= 8 && digits.length <= 13) push('telefone', 'número de telefone', raw, 'block');
    else if (digits.length === 15) push('cns', 'número do cartão do SUS', raw, 'block');
    else if (digits.length === 14) push('cnpj', 'CNPJ', raw, 'hold');
  }

  // "8899,9991,234", "8899:9991:234", "8899 e 9991 e 234": nenhum grupo tem 5 dígitos, e sai inteiro no texto público
  for (const m of text.matchAll(/(?<![\d.])\d{2,5}(?:\s*(?:[,:;+*~=x]|\be\b)\s*\d{1,5}){2,}(?![\d/])/gi)) {
    if (/^\d{1,2}:\d{2}(?:\s*(?:,|\be\b)\s*\d{1,2}:\d{2})+$/.test(m[0])) continue; // "12:40, 13:40 e 14:40": horários do ônibus
    const g = m[0].split(/\D+/);
    const todos = g.join('');
    if (todos.length < 10 || g.every((n) => +n >= 1 && +n <= 31) || g.every((n) => /^(?:19|20)\d{2}$/.test(n))) continue;
    // lista de valores, horas ou casas tem a mesma forma: só com cara de celular do Cariri recusa
    push('telefone', 'número de telefone', m[0], /^(?:55)?(?:88|9)/.test(todos) ? 'block' : 'hold');
  }

  for (const m of flat.matchAll(/\bplaca\b.{0,15}\b(?:final|termin\w*|comec\w*|inicio)\b\D{0,6}[a-z0-9]*\d[a-z0-9]*|\bplaca\s+(?!de\b|do\b|da\b)[a-z]{1,3}\s?\d{2}[\s\d]{0,3}|\b(?:moto|carro|gol|palio|celta|uno|hilux|hb20|onix|strada|saveiro|cg|biz|fiat|branc[oa]|prat[oa]|pret[oa])\b.{0,20}\bfinal\s+\d{1,4}\b|\bchassi\b.{0,4}\w{6,}/g)) push('placa', 'parte da placa ou chassi', m[0], 'hold');
  for (const m of flat.matchAll(/\b(?:r|trav)\s+(?:[a-z]+\s+){1,4}\d{1,5}\b|\bqd\.?\s*\d+\s*lt\.?\s*\d+\b|\bcs\.?\s*\d{1,5}\b|\bap(?:t|to)?\.?\s*\d{1,4}\b/g)) push('endereco', 'endereço abreviado', m[0], 'hold');
  // senha: a Ouvidoria dá protocolo e senha, e quem tem os dois lê a reclamação anônima. "A senha 45 da fila" não entra
  for (const m of flat.matchAll(/\bprotocolo\b\D{0,12}\d[\w.\/-]*.{0,15}\bsenha\b|\bsenha\s*[:=]\s*\S+/g)) push('senha', 'senha ou protocolo com senha', m[0], 'block');
  for (const m of flat.matchAll(/\b(?:minha|meu) senha\b.{0,12}\b(?:gov|inss|banco|caixa|cartao|app|aplicativo)\b/g)) push('senha', 'senha', m[0], 'hold');
  // a matrícula abre a segunda via da conta: nome e endereço de alguém
  for (const m of flat.matchAll(/\bmatricula\b\D{0,20}(?!(?:19|20)\d{2}\b)\d{3,}/g)) push('matricula', 'matrícula da conta', m[0], 'block');
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ])(?:ao|no|do|n|nr|num|n[º°])\.?\s+\d{1,5}\s+(?:d[aeo]\s+)?(?:rua|av\.?|avenida|travessa)\b/gi)) push('endereco', 'endereço com número', m[0], 'hold');
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ])[OoAa]\s+([A-ZÀ-Ú][a-zà-ÿ]+)(?:\s+d[aeo]\s+\S+)?\s+(?:jog\w*|quebr\w*|fur\w*|cort\w*|fez|faz|pux\w*|desvi\w*|roub\w*|entup\w*|vend\w*|mand\w*|assalt\w*|mat\w*|amea[cç]\w*|bat\w*)\b/g)) {
    if (!QUEM_COMUM.has(norm(m[1])) && !naoEhPessoa(m[1]) && !isPlaceWord(m[1]) && !isPlaceName(m[1])) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  }
  // Nomes de pessoas: tratamento, apelido, marcador pessoal e par de palavras capitalizadas.
  for (const m of [...text.matchAll(HONORIFIC), ...[...text.matchAll(CARGO)].filter((c) => pareceNome(c[1]))]) {
    if (naoEhPessoa(m[1]) || /^padre\s+c[ií]cero$/i.test(m[0].trim())) continue; // a avenida e o santo do Cariri, não uma pessoa do bairro
    // "seu" também é "seu dia", "seu carro": sem maiúscula e sem ser nome conhecido, não recusa. Vai para a moderação
    if (/^seu\s/i.test(m[0]) && !pareceNome(m[1])) {
      if (!SEU_COMUM.has(norm(m[1])) && !placeContext(text, m.index ?? 0) && !isPlaceWord(m[1])) push('nome_possivel', 'possível nome de pessoa', m[0].trim(), 'hold');
      continue;
    }
    if (!placeContext(text, m.index ?? 0) && !isPlaceName(m[1]) && !isPlaceWord(m[1])) push('nome', 'nome de pessoa', m[0].trim(), 'block');
  }
  // sigla em minúsculas seguida de nome conhecido: "a cei maria me bateu". Sem marcador antes do nome, nada mais pega
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ])(?:dr|dra|doutor|doutora)[.ªº°:]*\s+([a-zà-ÿ]{3,})/g)) if (!DEPOIS_DR.has(norm(m[1])) && !placeContext(text, m.index ?? 0)) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  for (const m of text.matchAll(SIGLA_E_NOME)) if (FIRST_NAMES.has(norm(m[1])) && !AMBIGUOUS.has(norm(m[1]))) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  for (const m of text.matchAll(TURMA_DE)) if (!naoEhPessoa(m[1]) && !isPlaceName(m[1])) push('nome', 'nome de pessoa', m[0].trim(), 'hold');
  for (const m of text.matchAll(LUGAR_DE)) if (!naoEhPessoa(m[1]) && !isPlaceName(m[1]) && !isPlaceWord(m[1]) && !ehParteDeBairro(flat, (m.index ?? 0) + m[0].length - m[1].length, (m.index ?? 0) + m[0].length)) push('nome_possivel', 'possível nome de pessoa', m[0].trim(), 'hold');
  for (const m of text.matchAll(NICKNAME)) {
    if (/^chamad/i.test(m[0]) && !pareceNome(m[1]) && !/\b(?:cara|homem|rapaz|mulher|mo[cç]a|sujeito|menin[oa]|senhor|senhora)\s+$/i.test(text.slice(0, m.index ?? 0))) continue;
    if (!isPlaceName(m[1]) && !isPlaceWord(m[1])) push('nome', 'apelido de pessoa', m[0].trim(), 'block');
  }
  for (const m of flat.matchAll(/\b(?:(?:ele|ela|que|cara|homem|mulher|moca|rapaz)\s+se\s+chama|chama-se|nome\s+d[ea]l[ea]\s+e)\s+[a-z]{3,}/g)) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  for (const m of text.matchAll(PERSONAL_MARKER)) {
    const word = m[1];
    const key = norm(word);
    const at = (m.index ?? 0) + m[0].indexOf(word);
    const dim = /^(.+?)(?:zinh|inh)([oa])s?$/.exec(key);
    if (dim && !placeContext(text, at) && [dim[1], dim[1] + dim[2], `${dim[1]}${dim[2]}s`].some((x) => FIRST_NAMES.has(x) && !AMBIGUOUS.has(x))) { push('nome_possivel', 'possível nome de pessoa', word, 'hold'); continue; }
    if (!FIRST_NAMES.has(key) || AMBIGUOUS.has(key)) continue;
    if (placeContext(text, at) || isPlaceName(word) || isPlaceWord(word)) continue;
    // "no José Araújo" é bairro, não pessoa: metade dos bairros do Crato começa
    // com nome de gente, e sem isto o bairro inteiro ficava impossível de citar.
    if (ehParteDeBairro(flat, at, at + word.length)) continue;
    push('nome', 'nome de pessoa', word, 'block');
  }
  // Nome conhecido solto, em qualquer caixa. Muita gente escreve tudo em minúscula,
  // e a varredura abaixo só enxerga palavra com maiúscula: "joao quebrou meu carro"
  // e "monica me agrediu" publicavam o nome de uma pessoa. Achado num relato real.
  if (flatColapsado !== flat) {
    for (const m of flatColapsado.matchAll(NOME_SOLTO)) {
      if (!ehParteDeBairro(flatColapsado, m.index ?? 0, (m.index ?? 0) + m[1].length)) push('nome', 'nome de pessoa', m[1], 'block');
    }
  }
  for (const m of flat.matchAll(NOME_SOLTO)) {
    const at = m.index ?? 0;
    // (no texto cru: a sigla só vale em maiúsculas)
    if (placeContext(text, at) || isPlaceName(m[1]) || isPlaceWord(m[1])) continue;
    // Metade dos bairros do Crato tem nome de gente: José Araújo, Zacarias Gonçalves,
    // São Miguel. Tirar esses nomes da lista deixaria "jose me agrediu" passar, então
    // a checagem é pelo contexto: o nome com a palavra vizinha forma um bairro?
    if (ehParteDeBairro(flat, at, at + m[1].length)) continue;
    // "na rua coronel antonio luiz" e "usf francisco das chagas", tudo em minúsculas: recusar mandava "escrever Rua antes", e a pessoa já escreveu. "Na rua o joao bateu" segue recusado
    const naRua = /\b(?:rua|avenida|av\.?|travessa)\s+(?!(?:o|a|os|as|um|uma|e|que|com|do|da|de|pra)\s)(?:[a-z.]+\s+){1,3}$|\b(?:usf|ponto de apoio|posto(?: de saude)?)\s+(?!(?:o|a|os|as|um|uma|e|que|com|do|da|de|pra)\s)(?:[a-z.]+\s+){0,4}$/.test(flat.slice(Math.max(0, at - 50), at));
    push(naRua ? 'nome_possivel' : 'nome', naRua ? 'possível nome de pessoa' : 'nome de pessoa', m[1], naRua ? 'hold' : 'block');
  }

  const capWords = /\b([A-ZÀ-Ú][a-zà-ÿ]{2,})(?:\s+(?:d[aeo]s?\s+)?([A-ZÀ-Ú][a-zà-ÿ]{2,}))?/g;
  for (const m of text.matchAll(capWords)) {
    const first = norm(m[1]);
    const idx = m.index ?? 0;
    const sentenceStart = idx === 0 || /[.!?]\s*$/.test(text.slice(0, idx));
    if (placeContext(text, idx) || isPlaceName(m[0]) || isPlaceWord(m[1]) || (m[2] && isPlaceWord(m[2]))) continue;
    if ((naoEhPessoa(m[1]) && !m[2]) || (m[2] && naoEhPessoa(m[2]))) continue;
    // "Falta Losartana 50mg", "Sem Paracetamol": o remédio, não um nome. "Falta Kleber Diniz" (duas maiúsculas depois) segue retido
    if (m[2] && !m[0].includes(' d') && /^(?:falta|faltou|faltam|faltando|sem|acabou)$/.test(first) && !FIRST_NAMES.has(norm(m[2])) && !/^\s+[A-ZÀ-Ú]/.test(text.slice(idx + m[0].length))) continue;
    if (FIRST_NAMES.has(first)) {
      if (m[2]) push('nome', 'nome de pessoa', m[0], 'block');
      else if (!sentenceStart) push('nome', 'nome de pessoa', m[0], 'block');
      else push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    } else if (m[2] && !isPlaceName(m[2])) {
      // Inclusive no começo da frase: "Josenildo Ferreira me agrediu" passava porque
      // a primeira palavra da frase sempre tem maiúscula. Retém, não recusa.
      push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    }
  }

  // "Escola Maria da Silva me bateu", "Senador João me bateu", "o Kleber me bateu": lugar não bate em ninguém
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ])([A-ZÀ-Ú][a-zà-ÿ]{2,})\s+(?:(?:me|nos|lhe|te|a|o)\s+)?(?:bateu|agrediu|roubou|furtou|assaltou|amea[cç]ou|matou|esfaqueou|atirou|abusou|estuprou|assediou|espancou|xingou|vendeu|foi quem)\b/g)) {
    if (!QUEM_COMUM.has(norm(m[1])) && !naoEhPessoa(m[1]) && !isPlaceWord(m[1]) && !isPlaceName(m[1])) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  }
  for (const m of text.matchAll(/(?<![A-Za-zÀ-ÿ])(?:[Ff]oi\s+(?:o|a)|é\s+(?:o|a|d[oae]))\s+([A-ZÀ-Ú][a-zà-ÿ]{2,})\b/g)) {
    if (!QUEM_COMUM.has(norm(m[1])) && !naoEhPessoa(m[1]) && !isPlaceWord(m[1]) && !isPlaceName(m[1])) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  }

  for (const m of flat.matchAll(/\bze\b/g)) push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
  // Sobrenome comum solto ("o josenildo ferreira bateu"): retém para o admin olhar.
  for (const m of flat.matchAll(/\b([a-z]+)\b/g)) {
    if (!SOBRENOMES.has(m[1])) continue;
    const at = m.index ?? 0;
    if (placeContext(text, at) || ehParteDeBairro(flat, at, at + m[1].length)) continue;
    push('nome_possivel', 'possível nome de pessoa', m[1], 'hold');
  }

  // Palavrões e ofensas, tolerando ofuscação.
  for (const m of flat.matchAll(COMPOUND_SLURS)) push('ofensa', 'termo ofensivo', m[0], 'block');
  for (const re of [EXACT_RE, FUZZY_RE]) {
    for (const m of flat.matchAll(re)) {
      const hit = m[0];
      const letters = hit.replace(/[^a-z]/g, '');
      // na Chapada, macaco é bicho: "macaco caído na fiação" é o relato pedido. Xingamento continua barrado
      if (/^macac[oa]s?$/.test(letters) && BICHO_MACACO.test(flat)) continue;
      if (letters === 'bosta' && /\bbosta d[ea] (?:cavalo|boi|vaca|gado|jumento|burro|bode|cachorro|animal|bicho)\b/.test(flat)) continue;
      if ((letters === 'merda' || letters === 'bosta') && /\b(?:cheiro|fedor|catinga|fed\w+|correndo|boiando|saindo|voltando|escorrendo)\b.{0,15}\b(?:merda|bosta)\b|\b(?:merda|bosta)\b.{0,15}\b(?:correndo|boiando|saindo|voltando|escorrendo|n[ao] (?:rua|ralo|banheiro|calcada|porta))\b/.test(flat)) continue;
      if (letters === 'bicha' && ((/\b(?:da|com|pega\w*|tem)\s+bicha\b/.test(flat) && /\bagua\b/.test(flat)) || /\ba bicha\b.{0,25}\b(?:morrendo|com fome|magra|ferida|doente|presa|solta|machucada|parida)\b/.test(flat))) continue; // no Cariri, verme, e o bicho
      const slur = SLURS.has(letters) || FUZZY_PROFANITY.some((w) => SLURS.has(w) && letters.startsWith(w.slice(0, 5)));
      push(slur ? 'ofensa' : 'palavrao', slur ? 'termo ofensivo' : 'palavrão', hit, 'block');
    }
  }

  // Sinais que pedem olhar humano: retenção.
  if (THREATS.test(text)) push('ameaca', 'incitação ou ameaça', text.match(THREATS)?.[0] ?? '', 'hold');
  const letters = text.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length > 40 && letters.replace(/[^A-ZÀ-Ú]/g, '').length / letters.length > 0.6) push('caps', 'texto todo em maiúsculas', text.slice(0, 30), 'hold');
  if (/(.)\1{5,}/.test(text)) push('repeticao', 'caracteres repetidos', text.match(/(.)\1{5,}/)?.[0] ?? '', 'hold');
  if (/\b(menor|crian[cç]a|adolescente)\b.*\b(nome|chama|mora)\b/i.test(text)) push('menor', 'menção a menor com identificação', '', 'hold');
  const aparencia = descreveAparencia(text);
  if (aparencia) push('aparencia', 'descrição da cor da pele de alguém', aparencia, 'hold');

  const severity: FilterResult['severity'] = issues.some((i) => i.severity === 'block') ? 'block' : issues.some((i) => i.severity === 'hold') ? 'hold' : 'ok';

  // Texto público: tira marcação HTML e mascara sobras mesmo quando aprovado.
  const sanitized = original
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    // ⟦ ⟧ marcam trecho censurado; quem relata não pode forjar uma marca
    .replace(/[⟦⟧]/g, '')
    .replace(/\d{5,}(?!\d|\s*(?:l\b|litros))/g, (d) => '•'.repeat(d.length))
    .replace(/(?<![\w.])@[\w.]{3,}/g, '@•••')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removido]')
    .trim();

  return { severity, issues, sanitized };
}

// Nome de lugar público escrito à mão (escola, repartição, linha ou rota). Escola costuma homenagear
// alguém ("EEF Pedro Felício"), e quem relata não tem como tirar o nome dela: aqui, nome de pessoa
// não recusa, segura para a moderação, que vê se é o nome da escola ou o da professora. O começo
// que é nome de instituição ("Escola…", "EEF…", "Creche…") passa direto. Telefone, CPF e palavrão
// continuam recusando.
// O prefixo de instituição ("Escola", "EEF", "Creche"…) e, depois dele, só palavras com MAIÚSCULA (e os
// conectivos "de/da/do/e"): "EEF Pedro Felício", "Escola Municipal Tia Zélia". A primeira palavra minúscula,
// número ou vírgula encerra o nome: "EEF Pedro Felício meu filho Davi" isenta só "EEF Pedro Felício", e
// "Davi" continua indo para a moderação. Antes o trecho isento ia até o fim do texto.
const INSTITUICAO = /^\s*(?:eeiefti|eefti|escola|e\.\s?e\.\s?f(?:\.\s?m)?\.?|eef|eefm|emef|emeif|eem|eemti|eeep|eeief|emeief|emei|cei|ceja|creche|col[eé]gio|centro\s+de\s+educa[cç][aã]o(?:\s+infantil)?|liceu|instituto|cras|creas|caps|upa)(?:\b\.?|(?<=\.))/i;
const NOME_PROPRIO = /^(?:\s+(?:d[aeo]s?|e|[A-ZÀ-Ú][A-Za-zÀ-ÿ.'-]*))*/; // sem /i: a maiúscula é o que conta
const nomeDaInstituicao = (t: string) => {
  const p = t.match(INSTITUICAO);
  return p ? p[0] + (t.slice(p[0].length).match(NOME_PROPRIO)?.[0] ?? '') : '';
};
// Rota, van ou motorista pelo nome de gente, tudo em minúsculas ("rota do kleber", "motorista bel"): a maiúscula
// não ajuda aqui, e o nome vai para o gráfico público. Lugar ("rota do baixio") passa.
// distritos da lista oficial de escolas e bairros: "rota do monte alverne" é lugar
const comecaLugar = (w: string, resto: string) => [...BAIRROS.map((b) => norm(b.name)), 'monte alverne', 'ponta da serra', 'santa fe', 'baixio'].some((n) => resto.startsWith(n) || (n.startsWith(`${w} `) && w.length > 4));
const TRANSPORTE_DE = /\b(?:motorista|(?:van|topic|kombi|carro|onibus|transporte|rota|cras|creas|cartorio|forum)\s+d[aeo])\s+([a-z]{2,})/g;
const TURMA_NO_NOME = /\b(?:turma|sala|classe|casa\s+d[ao]\s+(?!cidadao\b|mulher\b)[a-z]{2,}|\d{1,2}\s*[ºªo°]?\s*(?:ano|serie)|\d{1,2}\s*[a-e])\b/;
export function filtrarNomeDeLugar(input: string): FilterResult {
  // "Crato x Nova Olinda" é uma linha, não o nome de alguém: o relato do ônibus de hoje ficava preso na moderação
  if (ENTRE_CIDADES.test(input.trim())) return { severity: 'ok', issues: [], sanitized: input };
  // o nome da lista oficial não vai para a moderação; exato, para "Pedro Felício, a professora bateu" não passar
  if (ESCOLAS.has(semSigla(input))) return { severity: 'ok', issues: [], sanitized: input };
  const r = filterText(input);
  for (const m of norm(input).matchAll(TRANSPORTE_DE)) {
    if (!isPlaceWord(m[1]) && !isPlaceName(m[1]) && !comecaLugar(m[1], norm(input).slice((m.index ?? 0) + m[0].length - m[1].length)) && !r.issues.some((i) => norm(i.match).includes(m[1]))) r.issues.push({ kind: 'nome_possivel', label: 'possível nome de pessoa', match: m[0], severity: 'hold' });
  }
  if (/\b(?:meu|minha|nosso|nossa|me|pediu|cobrou|roub\w+|vend\w+|xing\w+|bateu|propina|ladr\w+|grosso|grossa|ruim)\b/.test(norm(input))) r.issues.push({ kind: 'nome_possivel', label: 'frase no lugar do nome do lugar', match: input, severity: 'hold' });
  if (TURMA_NO_NOME.test(norm(input))) r.issues.push({ kind: 'crianca', label: 'turma ou sala que dá para reconhecer', match: input, severity: 'hold' });
  // isento só o nome que é palavra inteira do nome da escola e não volta no resto do texto: "Escola
  // Santana, filha da Ana" (ana dentro de santana) e "EEF Maria José, a Maria saiu" vão para a moderação
  const limpo = input.replace(/(?<![A-Za-zÀ-ÿ])(?:[A-Za-z]\. ?){2,}/g, (x) => `${x.replace(/[. ]/g, '')} `);
  const bruto = nomeDaInstituicao(limpo);
  const palavras = (t: string) => ` ${norm(t).replace(/[^a-z0-9]+/g, ' ')} `;
  const inst = palavras(bruto), resto = palavras(limpo.slice(bruto.length));
  const isento = (m: string) => bruto && inst.includes(palavras(m)) && !resto.includes(palavras(m));
  const issues = r.issues
    .filter((i) => !(i.kind.startsWith('nome') && isento(i.match)))
    .map((i): Issue => (i.kind.startsWith('nome') ? { ...i, severity: 'hold' } : i));
  // "Escola X a professora bateu", "Escola da Tia Rosa", "Escola da Prof Ana": vira título de cartão público. "Creche Tia Ana" pode ser o nome dela
  if (new RegExp(String.raw`\b${CARGO_ESCOLA}\b`).test(resto) || /\bd[ao] (?:tia|tio|dona|seu|prof\w*|diretor[a]?|coordenador[a]?)\b/.test(palavras(limpo))) issues.push({ kind: 'crianca', label: 'cargo junto do nome da escola', match: input, severity: 'hold' });
  const severity: FilterResult['severity'] = issues.some((i) => i.severity === 'block') ? 'block' : issues.length ? 'hold' : 'ok';
  return { severity, issues, sanitized: r.sanitized };
}

// Doença ou diagnóstico no relato de saúde: dado sensível de alguém (LGPD), e a página promete que nunca
// aparece. Só na área de saúde: "depressão" na rua é outra coisa. Diabetes e pressão ficam de fora:
// "falta remédio de pressão" é o relato comum, e não diz quem é.
// ponytail: tabela de erros vistos no celular; cresce com o que a moderação achar
const GRAFIA: [RegExp, string][] = [[/\bfunsionari/g, 'funcionari'], [/\basistent/g, 'assistent'], [/\bsosial\b/g, 'social'], [/\brecep(?:s|ic)ionista/g, 'recepcionista'], [/\bcordenador/g, 'coordenador'], [/\bgerenti\b/g, 'gerente'], [/\bestajiari/g, 'estagiari'], [/\bmuie\b/g, 'mulher'], [/\bhomi\b/g, 'homem'], [/\balzaimer\b/g, 'alzheimer'], [/\bestrup/g, 'estupr'], [/\bpadastro\b/g, 'padrasto'], [/\badolecente/g, 'adolescente'], [/\bdonu d/g, 'dono d'], [/\bmeu fi\b/g, 'meu filho'], [/\bminha fia\b/g, 'minha filha'], [/\bdot(or|ora)\b/g, 'dout$1'], [/\benfermer/g, 'enfermeir'], [/\batendenti\b/g, 'atendente'], [/\bmotora\b/g, 'motorista'], [/\bcanser\b/g, 'cancer'], [/\btuberculoz/g, 'tuberculos'], [/\bdepres?[sc]?ao\b/g, 'depressao'], [/\bdialize\b/g, 'dialise'], [/\bhemodialize\b/g, 'hemodialise'], [/\besquisofren/g, 'esquizofren'], [/\balcolatra\b/g, 'alcoolatra'], [/\bsoro positiv/g, 'soropositiv'],
  [/\bprofa\b/g, 'professora'], [/\b(?:fessor|pofessor|profesor)/g, 'professor'], [/\bmerendera\b/g, 'merendeira'], [/\bpedrer([oa])/g, 'pedreir$1'], [/\bpe(?:ao|oes)\b/g, 'pedreiro'], [/\brob(ou|aram|aro)\b/g, 'roub$1'], [/\brobo (?=[oa] (?:dinheiro|verba|merenda|material|cimento))/g, 'roubou '], [/\bdisvi/g, 'desvi'], [/\bminin([oa])/g, 'menin$1'], [/\b(meus?|minhas?) fi[oa]?s?\b/g, '$1 filho']];
const falado = (t: string) => GRAFIA.reduce((x, [de, para]) => x.replace(de, para), norm(t));
// o nome do remédio diz a doença: antirretroviral, tuberculose, hanseníase e câncer
const CONDICAO = /\b(?:tdah|tea|microcefalia|sindrome de \w+|tarv|prep|antirretrovira\w*|coquetel|tenofovir|lamivudina|zidovudina|efavirenz|dolutegravir|atazanavir|ritonavir|darunavir|raltegravir|nevirapina|lopinavir|rifampicina|isoniazida|pirazinamida|etambutol|dapsona|clofazimina|tamoxifeno|anastrozol|letrozol|hiv|aids|soropositiv\w*|cancer|tumor|quimioterapia|radioterapia|tuberculose|hanseniase|lepra|depress\w*|esquizofreni\w*|bipolar|autis\w*|demencia|alzheimer|parkinson|epilep\w*|sifilis|gonorreia|abort\w*|dependente quimic\w*|mastectomi\w*|infarto|amput\w*)\b/;
export const condicaoDeSaude = (t: string) => CONDICAO.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora
// remédio de saúde mental ou de epilepsia: pode ser só o nome de um remédio em falta, então passa pela moderadora em vez de ser recusado
const REMEDIO_QUE_APONTA = /\b(?:clozapina|haloperidol|risperidona|olanzapina|quetiapina|clorpromazina|litio|metadona|biperideno|fenobarbital|carbamazepina|valproato|acido valproico)\b/;
export const remedioQueAponta = (t: string) => REMEDIO_QUE_APONTA.exec(falado(t))?.[0] ?? '';

// Numa escola pequena, "minha filha do 3º ano" ou "a professora de licença" já diz quem é: fica para a moderação ler.
const PESSOA_NA_ESCOLA = /\b(?:menin[oa]|crianca|alun[oa]|garot[oa])\b.{0,25}\b(?:cadeira de rodas|cadeirante|deficiente|deficiencia|surd[oa]|ceg[oa])\b|\bcuidador[a]? d[ao] (?:crianca|menin\w+|alun\w+)\b|\btenho (?:um|uma|dois|duas)\s+(?:filh|net)\w*|\bsou (?:mae|pai|avo|responsavel)\b|\bconselho tutelar\b.{0,30}\b(?:levou|foi|veio|tirou|buscou|casa)\b|\balun[oa]\b.{0,20}\b(?:levou|trouxe)\b.{0,12}\b(?:faca|arma|droga)\b|\b(?:meus?|minhas?|noss[oa]s?)\s+(?:filh[oa]s?|net[oa]s?|sobrinh[oa]s?|entead[oa]s?|afilhad[oa]s?|menin[oa]s?|criancas?|garot[oa]s?)\b|\b(?:primeir|segund|terceir|quart|quint|sext|setim|oitav|non)[oa]\s+(?:ano|serie)\b|\binfantil\s*(?:[1-5]|i{1,3}|iv|v)\b|\bmaternal\b|\bpre\s*(?:[12]|i{1,2})\b|\b(?:sou|fui)\s+(?:(?:o|a|um|uma)\s+)?(?:professor[a]?|merendeir[a]|diretor[a]?|coordenador[a]?|monitor[a]?|motorista|vigia|porteir[oa]|zelador[a]?|cuidador[a]?|auxiliar|secretari[oa]|funcionari[oa]|faxineir[oa])\b|\b(?:trabalho|trabalhei|trabalhava|dou aula) (?:n[ao]|nessa|nesta) (?:escola|creche|colegio)\b|\b(?:professor[a]?|diretor[a]?|coordenador[a]?|merendeir[a]|funcionari[oa]|motorista|monitor[a]?)\b.{0,40}\b(?:doente|operad[oa]|cirurgia|internad[oa]|luto|viuv[oa]|perdeu (?:o|a) (?:marido|esposa|pai|mae|filh[oa]))\b|\bso (?:\w+ )?uma? (?:crianca|alun[oa]|menin[oa])\b|\b(?:criancas?|menin[oa]s?|alun[oa]s?|filh[oa]s?)\b.{0,30}\bsozinh[oa]s?\b|\b\d{1,2}\s*[ºªo°]\s*(?:ano|serie)\b|\b\d{1,2}\s+serie\b|\b(?:o|do|da|no|na|turma|sala)\s+\d{1,2}\s*ano\b|\b(?:turma|sala|classe)\s+(?:d[oa]\s+)?\d{1,2}\s*[a-e]?\b|\bo\s+\d{1,2}[a-e]\b|\b(?:turma|sala)\s+[b-d]\b|\b(?:primeir|segund|terceir|quart|quint|sext|setim|oitav|non)o\s+[b-d]\b|\b(?:alun[oa]|menin[oa]|crianca|garot[oa])\s+(?:\w+\s+){0,2}(?:cadeirante|especial|com deficiencia|surd[oa]|ceg[oa]|com down|com laudo)\b|\b(?:abusad[oa]|estuprad[oa]|molestad[oa]|assediad[oa]|espancad[oa]|bullying|apanh(?:ou|aram|ando)\s+(?:d[aeo]s?|na|no|muito|em))\b|\b(?:tia|tio|prof)\s+(?!(?:da|de|do|nao|ta|tava|ja|foi|vem|vai|que|so|e|me|nos|la|sem|tem|ha|faz)\b)[a-z]{2,4}\b|\blicenca(?! de funcionamento)\b|\b(?:professor[a]?|diretor[a]?|funcionari[oa])\b.{0,40}\bafastad[oa]\b|\bafastad[oa]\b.{0,40}\b(?:professor[a]?|diretor[a]?|funcionari[oa])\b|\bunic[oa]\s+(?:crianca|alun[oa]|cadeirante|professor[a]?|merendeir[a]|diretor[a]?|motorista)\b|\b(?:crianca|menin[oa]|alun[oa]|garot[oa])\s+de\s+\d{1,2}\s+anos\b|\bsozinh[oa]s?\b.{0,30}\b(?:ponto|parada|estrada|km)\b|\bgravid[ao]\b|\bengravid\w*/;
// a letra da turma só em maiúscula, no texto como veio: "a turma e os professores" não é a turma E
export const apontaPessoaNaEscola = (t: string) => PESSOA_NA_ESCOLA.test(falado(t)) || /\b[Tt](?:urma|URMA) [A-Z]\b/.test(t);
// Crime atribuído a um cargo: num lugar pequeno o cargo é o nome da pessoa, e o relato não prova nada.
const ACUSACAO = /\b(?:superfatur\w*|propinas?\b|cartas? marcadas?|licitacao (?:foi )?(?:fraud\w*|combinad\w*|direcionad\w*)|fraud\w* (?:n?a )?licitacao|desvi\w+ (?:o |a |d[oa] )?(?:dinheiro|verba|recursos?|merenda)|(?:dinheiro|verba|merenda) (?:\w+ ){0,2}desviad\w*|(?:empresa|firma|construtora)\b.{0,40}\b(?:roubou|roubaram|sumiu com|sumiram com)|(?:empresa|firma|construtora) (?:e |esta )?d[oa] (?:prefeit[oa]|vereador[a]?|secretari[oa]|deputad[oa]))\b|\b(?:presidente|superintendente|gerente|chefe|prefeit[oa]|vereador[a]?|secretari[oa]|engenheir[oa]|gestor[a]?|diretor[a]?|(?<!nota )fiscal|empreiteir[oa])\b.{0,60}\b(?:ladr\w*|sum\w+ com|comeu (?:o |a )?(?:dinheiro|verba)|levou (?:o |a )?(?:cimento|material)|recebeu dinheiro|desviou|desviaram|desvio de (?:verba|dinheiro|recurso\w*|merenda)|roubou|roubaram (?:o dinheiro|a verba)|embols\w*|superfatur\w*|propina\w*|corrup\w*|ficou com (?:o dinheiro|a verba)|(?:pegou|levou|leva) (?:o |a )?(?:dinheiro|verba)|(?:recebe\w*|ganh\w*|cobr\w*|pag\w*|dinheiro) (?:\S+ ){0,2}por fora|ganh\w* comiss\w*)\b|\b(?:delegad[oa]|juiz[a]?|promotor[a]?|sargento|tenente|capitao|soldado|policia(?:l|is)|vereador[a]?)\b.{0,40}\b(?:propina\w*|por fora|dinheiro d[oa] trafico|(?:me|nos) (?:bateu|agrediu|espancou|bateram|agrediram)|espancou|extorqui\w*|manda n[oa]s? (?:trafic|bandid|faccao))|\b(?:filh[oa]|cunhad[oa]|irma[o]?|espos[oa]|genro|sobrinh[oa]|parente|prim[oa]) d[oa] (?:prefeit[oa]|vereador[a]?|secretari[oa])\b/;
export const acusaCargo = (t: string) => ACUSACAO.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora
const SERVIDOR = /\b(?:(?:moc[ao]|menin[ao]|rapaz|senhora?|mulher|homem|cara|doutora?|responsavel|galeg[ao]|careca|gord\w+|baixinh[ao]|loir\w+|moren[ao]|vei[ao]|negr?[ao]) (?:d[ao]|pel[ao]) (?:balcao|guiche|portaria|recepcao|cadastro|pericia|setor|atendimento|triagem|cadunico|cad unico|protocolo|cras|creas|inss|detran|cartorio|forum|sine|junta|caixa|prefeitura|secretaria|bolsa familia)|delegad[oa]|tabeli\w*|oficial d[oe] \w+|(?:moc[ao]|senhora|homem|mulher|rapaz)(?: que atende\w*)? (?:ficou|estava|ta|esta) (?:no celular|bebad\w*)|perit[oa]|psicolog[oa]|pedagog[oa]|conselheir[oa]|vigia|porteir[oa]|(?<!(?:problema|erro|falha|sem|nao tem|suporte) )tecnic[oa]|escriva[o]?|escrevente|assistente social|coordenador[a]?|diretor[a]?|secretario(?! d[aeo]\b)|secretaria(?= .{0,30}\b(?:me|nos|tratou|destratou|xingou|gritou|humilhou|nao veio|nao vem|faltou)\b)|(?<!(?:sem|tinha|tem|falta de|nenhuma?|so tinha uma?|so uma?|apenas uma?) )atendente|recepcionista|guarda(?!-)(?! municipal(?! me\b))|(?<!(?:nenhum|sem|tinha|tem|faltou|faltam?|falta de|poucos|so tinha um|so um|apenas um) )funcionari[oa]s?|servidor[a]?(?! do sistema)|estagiari[oa]|escrivao|tabeliao|gerente|chefe(?! de familia))\b/;
// "sou mulher trans", "saí da cadeia", "moro na rua": com a repartição e o dia, é a pessoa
export const pessoaExposta = (t: string) => /\bsou (?:mulher |homem )?trans\b|\bsai da (?:cadeia|prisao)\b|\bmorador[a]? de rua\b|\bex.?presidiari\w*/.exec(falado(t))?.[0] ?? '';
// "minha mãe pegou dengue", "meu neto foi picado": no ambiente, o ponto fica a ~110 m da casa
export const doenteEmCasa = (t: string) => /\b(?:meu|minha)\s+\w+\s+(?:foi picad[oa]|pegou (?:dengue|chikungunya|zika|leishmaniose)|esta com (?:dengue|chikungunya|zika|leishmaniose))\b/.exec(falado(t))?.[0] ?? '';
export const citaServidor = (t: string) => SERVIDOR.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora
// Água e esgoto: "o vizinho fez ligação clandestina", "minha casa é a de portão azul", "moro sozinha": a casa de alguém.
const CASA = /\b(?:(?:frente|defronte|lado|perto) (?:a|ao|a o|d[ao]) (?:n[ro.]? ?)?\d{1,5}\b(?! (?:casas?|postes?|lampadas?|metros?|m|km)\b)|(?:chego|saio|volto|chegamos|saimos|voltamos)\b.{0,25}\b(?:as \d|\d{1,2} ?h\b|\d{1,2} da )|ando sozinh[oa]|acamad\w*|respirador|cpap|oxigenio|nebulizador\w*|marca ?passo|aparelho (?:de|para) respirar|insulina|(?:fico|durmo|estou|to) (?:sozinh[oa]|so em casa)|(?:ta|esta|fica|vive) de cama|bebe de \d|chego (?:em casa )?as\b|(?:meu|minha) \w+ (?:chega|volta|sai)\b|trabalho (?:a|de) (?:noite|madrugada)|cadeirante|hemodialise|dialise|gravida|autis\w*|(?:meu|minha) (?:pai|mae|filh[oa]|avo|marido|esposa)\b.{0,40}\b(?:diarreia|doente|vomit\w*|hepatite|leptospirose|internad\w*)|mor[ao] so\b|casa (?:fica |esta |ta )?vazia|(?:fez|faz) (?:um )?gato\b|clandestin\w*|gato d(?:[aeo] | )?(?:agua|esgoto)|ligac\w+ irregular|(?<!\bos )(?<!\bas )(?<!\b(?:perguntei|falei|conversei) (?:ao|pro|pra|a um|com o|com um|com a|com uma) )vi[sz]inh[oa]s?\b(?!(?: do lado)? (?:tambem|tb|tbm|tmb|tbem|disse|falou|ta|to|tao|esta|estao|ja|sem|todos?|reclam\w*|ligou|ligaram)\b)|(?:primeira|segunda|terceira|quarta|quinta|ultima) casa|mor[ao] sozinh[oa]|meu quarto|minha sala|portao (?:azul|verde|branco|preto|cinza|amarelo|vermelho|marrom|roxo|laranja|rosa|de (?:madeira|aluminio|grade)|do vizinho|da vizinha)|(?<!(?:cair|caindo|caiu)(?: \w+){0,3} )casa (?:\d+|(?:de|do|da)\b(?! (?:todo|toda|todos|muita|muitos|varios|varias|gente|cultura|saude|farinha|estudante|apoio|cidadao|idoso|bomba|bombas|maquinas|material|materiais|construcao|carnes?|racao|racoes|ferragens|tintas|shows?|festas?|eventos|oracao|recuperacao|repouso)\b)|n[ro.]{0,2} ?\d+|azul|verde|amarela|branca|rosa|vermelha|laranja|cinza|marrom|bege|roxa|preta)|(?<!(?:onibus|linha|poste|plaqueta|topic)(?: (?:de|do|da|com|e|tem))? )numero (?!(?:19\d|18[01]|100|136|153|156|167|0800)\b)\d{1,5}\b(?![-\s.]?\d{4}))/;
// "a vizinha da frente também está sem água": é o que a página pede para contar, e não aponta casa. "O vizinho joga esgoto" segue indo à moderação
const MESMA_FALTA = /\b(?:eu e )?(?:(?:na )?casa d[oa] |meus? |minhas? |[oa]s? )?vi[sz]inh[oa]s?(?: d[ao] (?:frente|lado))?(?: (?:tambem|tbm|tb))? (?:(?:estamos|estao|esta|ta|tao|tambem|tbm) )*(?:sem (?:agua|luz|energia)|nao tem (?:agua|luz|energia)|agua fraca)\b|\b(?:aqui|(?:na )?minha casa) e (?:n[ao]s?|na d[ao]s?) vi[sz]inh[oa]s?(?: (?:tambem|tbm|tb))?\b|\bna casa d[oa]s? vi[sz]inh[oa]s? (?:tambem|tbm|tb)\b|\b(?:esgoto|agua)(?: (?:tambem|tbm|tb))? (?:voltou|entrou|nao chega) n[ao] (?:casa d[oa] )?vi[sz]inh[oa]s?(?: (?:tambem|tbm|tb))?\b/;
export const apontaCasa = (t: string) => CASA.exec(norm(t).replace(MESMA_FALTA, '').replace(/\bksa\b/g, 'casa').replace(/\bvi[sz]i[mn]\b/g, 'vizinho').replace(/\bvzinh/g, 'vizinh'))?.[0] ?? ''; // o trecho vai para a moderadora
// na calçada, "cadeirante não passa" é o relato pedido. "Sou cadeirante" e "minha mãe é cadeirante" seguem indo à moderação
export const apontaCasaNaRua = (t: string) => apontaCasa(norm(t).replace(/(?<!\b(?:sou|e|meu \w+|minha \w+) )\b(?:cadeirantes?|gravidas?)\b/g, ''));
const VITIMA = /\b(?:(?:bateu|bate|espancou) n[ao] (?:mulher|esposa|namorada|companheira|filh[oa]) dele|(?:espancaram|bateram (?:em|n[ao])|agrediram) (?:um|uma|o|a) \w+ (?:gay|lesbica|trans|travesti)|atropelaram (?:meu|minha)|denunciar (?:meu|minha) (?:marido|esposa|ex|namorad[oa]|companheir[oa])|apanhei|apanho|(?:lev[oe]i?) \w+ d[oa] (?:meu|minha)|pai d[oe]s? meus? filhos? me|abus\w+ d[ae] (?:mim|minha|meu)|me (?:estupr|abus)\w*|(?:ele|ela) me (?:bat\w*|espanc\w*|agred\w*|empurr\w*|amea[cç]\w*|persegu\w*)|fui (?:agredid[oa]|espancad[oa]|esfaquead[oa]|balead[oa]|estuprad[oa]|abusad[oa])|(?:meu|minha) (?:pai|mae|filh[oa]|irma[o]?|avo|espos[oa]|marido|mulher|tio|tia|sobrinh[oa]|net[oa]|prim[oa]|sogr[oa]|cunhad[oa]|namorad[oa]|companheir[oa]|ex|ex-\w+|padrasto|madrasta|noiv[oa]|chefe|patr[aã]o|patroa|genro|nora|amig[oa])\b.{0,60}\b(?:me (?:deu|bat\w*|espanc\w*|agred\w*|empurr\w*|enforc\w*|esfaque\w*|estupr\w*|abus\w*|amea[cç]\w*|persegu\w*|segu\w*)|ta me \w+|agrediu|espancou|bateu|balead\w*|esfaquead\w*|facada|abusad\w*|estuprad\w*|assassinad\w*|morto|morta)\b|(?:mataram|atiraram n[ao]s?|balearam|esfaquearam|espancaram) (?:(?:o|a) )?(?:meu|minha)\b|\b(?:dono|dona|gerente|vigia|porteir[oa]|mototaxista)\b d[aeo] \w+.{0,40}\b(?:balead\w*|esfaquead\w*|assassinad\w*|morto|morta|apanhou|agredid\w*)\b)/;
export const apontaVitima = (t: string) => VITIMA.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora
// "meu pai caiu nesse buraco e quebrou o braço": com o dia e o ponto, todo mundo da rua sabe quem é
const FERIDO = /\b(?:(?:mainha|painho|voinha)\b.{0,60}\b(?:caiu|quebrou|machucou|feriu|bateu|tropec\w*)|(?:idos[oa]|senhora?|crianca|menin[oa]|homem|mulher|rapaz|moca)\b.{0,25}\b(?:\d{1,2} anos\b.{0,40}\b(?:caiu|quebrou|internad\w*|machucou)|d[ao] \w+ caiu)|(?:levei|tomei) uma? (?:queda|tombo)|\bme (?:arrebentei|lasquei|ralei)\b|\bralei\b|\bpe quebrado\b|(?:meu|minha|nosso|nossa) (?:vo|vozinh[ao]|menin[oa]|pai|mae|filh[oa]|irma[o]?|avo|espos[oa]|marido|tio|tia|sobrinh[oa]|net[oa]|prim[oa]|sogr[oa]|cunhad[oa]|namorad[oa]|genro|nora|vizinh[oa]|amig[oa])\b.{0,60}\b(?:caiu|quebrou|machucou|feriu|bateu|arrebent\w*|lasc\w*|atropelad\w*|acidentou|internad\w*|morreu|faleceu|tropec\w*|escorreg\w*|torceu)|(?:quebrei|fraturei) (?:o|a|os|as|meu|minha) (?:brac|pern|pe\b|mao|dedo|dente|nariz|clavicula|costela|tornozelo|joelho|ombro|punho|bacia|femur|quadril)|\btropecei\b|\bescorreguei\b|\btorci\b|\bmachuquei\b|\bme feri\b|\beu cai\b|\bcai de (?:moto|bicicleta|bike)\b)/;
export const apontaFerido = (t: string) => (FERIDO.exec(norm(t)) ?? /(?:^|[.!?,]\s*)cai (?:aqui|ali|nesse|nessa|neste|nesta|no|na|de)\b/.exec(norm(t)))?.[0] ?? ''; // o trecho vai para a moderadora
// "a enfermeira me tratou mal": no posto pequeno, é uma pessoa só, e o texto é uma acusação. "O médico faltou" é o relato pedido
const CARGO_SAUDE = String.raw`(?:(?:moc[ao]|menin[ao]|rapaz|mulher|homem|senhora?) d[ao] (?:recepcao|farmacia|triagem|balcao|portaria)|ginecologista|pediatra|clinico geral|cardiologista|ortopedista|psiquiatra|obstetra|oftalmologista|neurologista|dermatologista|gerente|diretor[a]?|medic[oa]|doutor[a]?|dr\.?|dra\.?|enfermeir[oa]|tecnic[oa] de enfermagem|atendente|recepcionista|dentista|farmaceutic[oa]|agente de saude|agente comunitari[oa]|psicolog[oa]|assistente social|coordenador[a]?|(?<!falta de |falta |sem )seguranca|vigia|porteir[oa]|motorista)`;
const CONDUTA = String.raw`(?:destrat\w*|mal criad\w*|mal humorad\w*|estupid\w*|nao presta|persegu\w*|bebo|beba|bebum|passou a mao|mex\w* com|deu em cima|calar a boca|espalh\w*|conta a vida|fala da vida|no celular|no zap|grosseir\w*|grosso|grossa|ignorante|mal educad\w*|maltrat\w*|me tratou|tratou mal|xing\w*|gritou|gritando|humilh\w*|bebad\w*|embriagad\w*|assedi\w*|ameac\w*|mentiu|debochou|zombou|incompetente|negligen\w*|pessim\w*|ruim|mal atendid\w*|atendeu mal|vend\w*|roub\w*|desvi\w*|cobr\w*|atestado|empurr\w*|bateu|agred\w*|abus\w*|err\w*)`;
// a queixa antes do cargo: "ruim", "atestado" e "vendo" são da frase, não da pessoa ("o posto tá ruim sem médico")
const ANTES_DO_CARGO = String.raw`(?:destrat\w*|maltrat\w*|mal educad\w*|mal atendid\w*|ignorante|incompetente|negligen\w*|grosseir\w*|grosso|grossa|xing\w*|humilh\w*|bebad\w*|embriagad\w*|assedi\w*|ameac\w*|empurr\w*|agred\w*|abus\w*)`;
// a frase seguinte não fala do cargo: "a médica é ótima, mas a estrutura é péssima"
const PROFISSIONAL = new RegExp(String.raw`\b${CARGO_SAUDE}\b(?!\s+(?:d[aeo]s?\s+\S+\s+)?(?:disse|avisou|falou|informou|explicou)\b)(?:(?!\bmas\b)[^.;]){0,60}\b${CONDUTA}|\b${ANTES_DO_CARGO}\b.{0,40}\b${CARGO_SAUDE}\b`);
// "a situação está péssima", "vamos cobrar da Secretaria": queixa do serviço, não de quem atende. A frase acaba ali
const SOBRE_O_SERVICO = /\b(?:a situacao|o atendimento|o posto|a estrutura|a fila|a espera|o servico|a saude|a unidade)\s+(?:esta|ta|e|fica|continua|segue)\s+\w+|\b(?:vamos|vou|vamo|temos que|tem que|precisamos|precisa) cobrar\b/g;
export const apontaProfissional = (t: string) => PROFISSIONAL.exec(falado(t).replace(SOBRE_O_SERVICO, '.'))?.[0] ?? ''; // o trecho vai para a moderadora
const CARGO_RUA = String.raw`(?:equipe|encarregad[oa]|gari|lixe(?:i)?r[oa]|coletor[a]?|varredor[a]?|tecnic[oa]|e?le?tr[ie]cista|leiturista|fiscal|motorista|pipeiro|encanador|funcionari[oa]|atendente|operador[a]?|(?:rapaz|moco|moca|menin[oa]|homem|homi|home|mulher|cara)(?: q\w* \w+)? d[ao] (?:saaec|ambiental|enel|pipa|carro pipa|prourbi|prefeitura|lixo|coleta|limpeza|caminhao(?: d[eo] lixo)?))`;
const CONDUTA_RUA = String.raw`(?:ladr\w*|corrupt\w*|grosse(?:i)?r\w*|destrat\w*|malcriad\w*|mal criad\w*|bebo|beba|bebum|cachaceir\w*|chapad\w*|drogad\w*|grosso|grossa|ignorante|mal educad\w*|maltrat\w*|me tratou|tratou mal|xing\w*|gritou|gritando|humilh\w*|bebad\w*|embriagad\w*|assedi\w*|ameac\w*|mentiu|debochou|zombou|incompetente|mal atendid\w*|atendeu mal|vend(?!o\b)\w*|roub\w*|desvi\w*\b(?! d[oae]s? | e bateu)|cobr\w*|ped\w* (?:dinheiro|caixinha|\d+ (?:reais|real|conto)|propina)|de proposito|mand\w* pular|empurr\w*|bateu(?! n[oa] (?:poste|carro|moto|muro|portao|calcada|fio))|agred\w*|abus\w*)`;
const CONDUTA_ANTES = String.raw`(?:grosseir\w*|grosso|grossa|xing\w*|humilh\w*|bebad\w*|embriagad\w*|assedi\w*|ameac\w*|empurr\w*|agred\w*|abus\w*)`;
const RUA_CONDUTA = new RegExp(String.raw`\b${CARGO_RUA}\b(?:(?!\bconta\b).){0,60}\b${CONDUTA_RUA}|\b${CONDUTA_ANTES}\b.{0,40}\b${CARGO_RUA}\b`);
export const apontaTrabalhador = (t: string) => RUA_CONDUTA.exec(norm(t))?.[0] ?? '';
// "a professora bateu na criança", "o motorista do ônibus estava bêbado": na escola pequena, o cargo é a pessoa. "O professor faltou" é o relato pedido
const CARGO_ESCOLA = String.raw`(?:professor[a]?|fiscal|agente de transito|guarda de transito|prof\.?|diretor[a]?|coordenador[a]?|merendeir[a]|cozinheir[oa]|motorista|cobrador[a]?|monitor[a]?|cuidador[a]?|porteir[oa]|vigia|tia|tio|zelador[a]?|faxineir[oa]|auxiliar|secretari[oa] da escola)`;
const SO_REPETE = String.raw`(?!\s+(?:d[aeo]s?\s+\S+\s+)?(?:disse|avisou|reclamou|falou|informou|explicou|contou|pediu|cobrou (?:d?[ao] )?(?:secretaria|prefeitura|crede))\b)`;
const ESCOLA_CONDUTA = new RegExp(String.raw`\b${CARGO_ESCOLA}\b${SO_REPETE}.{0,60}\b(?:${CONDUTA}|grit\w*|celular|nao gosta\w*|us\w+ a verba|som\w+ com|sum\w+ com|bateu|batia|bate\b|agred\w*|abus\w*|roub\w*|vend\w*|bebeu|bebe\b|pass\w* a mao|mex\w* com|peg\w* n[ao]s?\b|olh\w* (?:para )?(?:as|os) (?:menin|alun)\w*|engravid\w*|molest\w*|pux\w*|belisc\w*|ped\w* dinheiro|no telefone|lev\w* (?:\S+ ){0,3}(?:pra|para) casa|drog\w*|sem carteira|deix\w* a crianca)`);
// na rua, "o motorista desvia do buraco" e "bateu o carro" são o relato, não a queixa
const CARGO_TRANSITO = String.raw`(?:mototaxista|motorista|topiqueir[oa]|cobrador[a]?|fiscal|agente (?:de transito|do demutran)|guarda(?: de transito| do demutran| municipal)?)`;
const CONDUTA_TRANSITO = String.raw`(?:corrupt\w*|ladr\w*|quase atropel\w*|destrat\w*|grosseir\w*|grosso|grossa|ignorante|mal educad\w*|maltrat\w*|me tratou|tratou mal|xing\w*|gritou|gritando|humilh\w*|bebad\w*|bebo|beba|bebum|embriagad\w*|assedi\w*|ameac\w*|mentiu|debochou|ped\w* (?:dinheiro|propina|caixinha|\d+ reais)|sem carteira|celular|drog\w*|corr(?:e|endo) (?:demais|feito|que nem|muito)|empurr\w*|agred\w*|abus\w*|mex\w* com|pass\w* a mao|roub\w*|me bateu)`;
const CONDUTOR = new RegExp(String.raw`\b${CARGO_TRANSITO}\b(?!\s+(?:d[aeo]s?\s+\S+\s+)?(?:disse|avisou|falou|informou|explicou|contou)\b)(?:(?!\bmas\b)[^.;]){0,60}\b${CONDUTA_TRANSITO}`);
export const apontaCondutor = (t: string) => CONDUTOR.exec(falado(t))?.[0] ?? '';
export const apontaProfissionalNaEscola = (t: string) => ESCOLA_CONDUTA.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora
// "sou pedreiro da obra e não recebo": com o dia, o mestre de obras sabe quem é
const CARGO_OBRA = String.raw`(?:pedreiros?|servente|mestre de obras?|operario|ajudante|vigia|eletricista|encanador|pintor|armador|carpinteiro|engenheir[oa]|encarregad[oa]|fiscal)`;
const TRABALHA_NA_OBRA = new RegExp(String.raw`\b(?:sou|fui)\s+(?:(?:o|a|um|uma)\s+)?${CARGO_OBRA}\b|\b(?:trabalho|trabalhei|trabalhava)\b.{0,30}\b(?:${CARGO_OBRA}|(?:na|nessa|nesta) obra)\b|\b(?:meu|minha)\s+\w+\s+(?:e|trabalha|trabalhava)\b.{0,20}\b(?:${CARGO_OBRA}|na obra|nessa obra)\b|(?<!(?:sem|nao tem|nao vi|falta|faltou|faltam|nem|nenhum|so tem um|so um) )\b${CARGO_OBRA}\b${SO_REPETE}.{0,60}\b(?:${CONDUTA}|bebendo|dorm\w*|ladr\w*|sum\w+ com)|\b(?:trabalho|trabalhei|trabalhava|trabalhamos)\s+(?:la|ali|nela)\b|\b(?:meu|minha)\s+\w+\s+(?:trabalha|trabalhava)\s+la\b|\ba gente trabalhou\b|\bnao recebi (?:meu |o )?(?:pagamento|salario|dinheiro)\b`);
const DE_ALGUEM = /\b(?:van|topic|kombi|transporte|rota|empresa|firma|construtora|empreiteira)\s+d[ao]\s+([a-z]{3,})/g;
const NAO_E_DONO = new Set('prefeitura escola estado governo obra asfalto calcamento manha tarde noite sitio comunidade creche colegio municipio cidade secretaria bairro rua ano mes dia semana merenda ponte praca quadra'.split(' '));
export const apontaDeAlguem = (t: string) => { const p = falado(t); for (const m of p.matchAll(DE_ALGUEM)) if (!NAO_E_DONO.has(m[1]) && !isPlaceWord(m[1]) && !isPlaceName(m[1]) && !comecaLugar(m[1], p.slice((m.index ?? 0) + m[0].length - m[1].length))) return m[0]; return ''; };
export const trabalhaNaObra = (t: string) => TRABALHA_NA_OBRA.exec(falado(t))?.[0] ?? ''; // o trecho vai para a moderadora

// "Losartana Potássica", "Insulina Regular": no campo do remédio, duas maiúsculas seguidas são o nome dele.
// ponytail: "Kleber Diniz" nesse campo também passa; o cartão só mostra remédio citado 2 vezes no mesmo lugar.
export function filtrarRemedio(input: string): FilterResult {
  const r = filterText(input);
  const issues = r.issues.filter((i) => !(i.kind === 'nome_possivel' && /^\S+(?:\s+d[aeo]s?)?\s+\S+$/.test(i.match) && !/^(?:dr|dra|doutora?)\b/i.test(i.match)));
  if (/\b(?:meu|minha|nosso|nossa)\b/.test(norm(input))) issues.push({ kind: 'paciente', label: 'remédio de alguém que dá para reconhecer', match: input, severity: 'hold' });
  return { severity: issues.some((i) => i.severity === 'block') ? 'block' : issues.length ? 'hold' : 'ok', issues, sanitized: r.sanitized };
}

// Mensagem amigável para o formulário.
export function describeIssues(issues: Issue[]) {
  const blocks = issues.filter((i) => i.severity === 'block');
  if (blocks.length === 0) return '';
  const labels = [...new Set(blocks.map((i) => i.label))];
  const examples = blocks.slice(0, 3).map((i) => `"${i.match}"`).join(', ');
  const dica = blocks.some((i) => i.kind === 'nome') ? ' Se for nome de rua, escreva "Rua" antes.' : '';
  return `Remova ${labels.join(', ')} do texto (${examples}). O relato é público e não pode identificar pessoas.${dica}`;
}

// A plaqueta do poste tem formato próprio e não passa pelo filtro: "JOAO 12", "CASA 12" e a placa de um carro cabem nele, e o campo é público
export const plaquetaSuspeita = (t: string) => {
  const limpo = norm(t).replace(/[\s.\-/]/g, '');
  const letras = limpo.replace(/\d/g, '');
  return /^[a-z]{3}\d[a-z0-9]\d{2}$/.test(limpo) || /^(?:casa|cs|lote|lt|rua|apt|ap|av|qd)$/.test(letras) || FIRST_NAMES.has(letras) ? t : '';
};

// Saúde: "minha mãe faz hemodiálise", "estou grávida", "tentei me matar". Com o posto e o dia, é a pessoa
const PACIENTE = /\b(?:sou diabetic\w*|sou hipertens\w*|tenho (?:diabetes|pressao alta|\d{2,3} anos)|estou (?:gravida )?de \d{1,2} (?:meses|semanas)|(?:mainha|painho|voinha)\b.{0,40}\b(?:\d{1,3} anos|cama|cirurgia|internad\w*|doente)|(?:ta|esta|fica|vive) de cama|(?:meu|minha) (?:bb|nenem|menin[oa]|vozinh[ao]) (?:de|tem) \d|gestante|to de resguardo|(?:to|estou) no pre natal|quero morrer|perdi o bebe|alcoolatra|hemodialise|dialise|quimio\w*|acamad\w*|gravida|transplantad\w*|lupus|avc|derrame|crack|alcoolatra|suicid\w*|(?:me|se) matar|em surto|sindrome do panico|sou cadeirante|e cadeirante|unic[oa] (?:cadeirante|paciente|medic[oa]|enfermeir[oa]|dentista)|licenca|(?:tenho|estou com|sou|tem|com) hepatite|(?:meu|minha|nosso|nossa) (?:pai|mae|vo|avo|filh[oa]|net[oa]|irma[o]?|espos[oa]|marido|sobrinh[oa]|bebe) de \d{1,3} (?:anos?|mes(?:es)?|dias?)|(?:meu|minha) (?:doenca|diagnostico|prontuario)|(?:contou|falou|espalhou)\b.{0,30}\b(?:todo mundo|todos))\b/;
export const apontaPaciente = (t: string) => PACIENTE.exec(falado(t))?.[0] ?? '';
// Ruas: "a dona da farmácia", "o carro do vereador"
const DONO = /\bo dono e (?:vereador|prefeito|policial|sargento|delegado)\b|\b(?:sargento|tenente|capitao|delegad[oa]|vereador[a]?|juiz[a]?|promotor[a]?) d[ao] (?:rua|esquina|bairro)\b|\bterreno (?:e|eh|ta|esta)? ?(?:d[aeo]|no nome d[aeo]) (?:familia|seu|dona?|sr|sra)\b|\bmoro (?:ao lado|do lado|na frente|em frente|perto) d[oa] terreno\b|\bdon[oau] d[aeo] \w+|\b(?:proprietari[oa]|fazende(?:i)?r[oa]|caseir[oa]|herdeir[oa]|patrao|patroa|carroceir[oa]|coron[eé])\b|\b(?:cara|homem|homi|home|muie|mulher|rapaz|moc[ao]|sujeito|cabra|crente|policial) d[aeo] (?:esquina|oficina|bar|mercadinho|mercearia|padaria|borracharia|igreja|sitio|fazenda)\b|\b(?:cara|homem|mulher|morador[a]?|rapaz) d[oa] \d{1,5}\b|\bmorador[a]? d[aeo] esquina\b|\b(?:carro|moto|caminhonete|caminhao|gol|uno|palio|celta|terreno|lote|cachorro|cao|gato|cavalo|burro|jumento|paredao|som) [^.]{0,20}\bd[oa] (?:meu |minha )?(?:vereador[a]?|prefeit[oa]|secretari[oa]|delegad[oa]|vizinh[oa]|policial|pastor[a]?|sargento|pm)\b/;
export const apontaDono = (t: string) => DONO.exec(norm(t))?.[0] ?? '';

// Descarte: quem joga, e a hora em que alguém olhava. A hora já sai dos detalhes; no texto, seguia pública.
const QUEM_JOGA = /\b(?:o|a|um|uma|ele|ela|eles|elas|esse|essa|aquele|aquela)\b(?! (?:povo|pessoal|populacao|gente|galera|lixo|mato|rua|terreno|escola|chuva|enxurrada|vento|prefeitura|caminhao|coleta|bairro|cidade)\b)[^.]{0,40}\b(?:jog(?:a|ou|am|aram|aro|ando)|(?<=\bel[ae]s? )jogo|despej\w*|descarreg\w*|queim(?:a|ou|am|aram|ando)|bot(?:a|ou|am|aram|ando)|deix(?:a|ou|am|aram|ando)|larg(?:ou|am|aram|ando)|larga (?:lixo|entulho|sac\w*|caix\w*|mov\w*|pneu\w*|rest\w*)|sacod\w*|sacudi\w*|tac(?:a|ou|am|aram|ando)|coloc(?:a|ou|am|aram|ando))\b/;
export const apontaQuemJoga = (t: string) => QUEM_JOGA.exec(norm(t))?.[0] ?? '';
const HORA_NO_TEXTO = /\b\d{1,2}\s*(?:h\b|h\d{2}\b|:\d{2}\b|horas?\b|da (?:manha|tarde|noite|madrugada)\b)|\bas \d{1,2}(?: \d{2})?\b(?! (?:lixeiras?|casas?|ruas?|sacos?|pessoas?|familias?|vezes|postes?|lampadas?|fotos?|dias?|semanas?)\b)/;
export const horaNoTexto = (t: string) => HORA_NO_TEXTO.exec(norm(t))?.[0] ?? '';
// "pego a topic às 5h40 todo dia na porteira", "minha mãe espera sozinha às 5h": a hora com a rotina de alguém, no ponto.
// "A topic das 6h não passou" é o relato pedido: sem a rotina, a hora passa
// "o caminhão passa todo dia às 6h" é o serviço, não a rotina de alguém: "todo dia" só conta com quem vai e vem (pego, saio, volto, espero)
const ROTINA = /\b(?:sozinh[oa]s?|porteira)\b|\b(?:pego|saio|volto|chego|espero|atravesso|levo|busco)\b.{0,50}\b(?:todo dia|todos os dias|toda (?:manha|tarde|noite))\b|\b(?:todo dia|todos os dias|toda (?:manha|tarde|noite))\b.{0,50}\b(?:pego|saio|volto|chego|espero|atravesso|levo|busco)\b/;
export const rotinaDeAlguem = (t: string) => (ROTINA.test(norm(t)) ? horaNoTexto(t) : '');

export const apontaCrianca = (t: string) => /\b(?:menin[oa]|crianca|garot[oa]|adolescente|filh[oa]|net[oa]|sobrinh[oa]|alun[oa]|menor)\b.{0,20}\b(?:\d{1,2} anos|escola|colegio|creche)\b|\b(?:menin[oa]|crianca|garot[oa]|filh[oa]|net[oa]|sobrinh[oa]|alun[oa])\b.{0,30}\b(?:caiu|quebrou|machucou|se feriu)\b|\b(?:menin[oa]|crianca|garot[oa]|adolescente|filh[oa]|net[oa]|sobrinh[oa]|alun[oa]|menor(?: de idade)?)\b.{0,40}\b(?:assaltad[oa]|agredid[oa]|roubad[oa]|atropelad[oa]|ferid[oa]|abusad[oa]|estuprad[oa]|apanh\w*|engravid\w*)\b|\b(?:mae|pai|padrasto|madrasta|avo|tia?o?)\b.{0,15}\b(?:bate|espanca|bateu|espancou)\b.{0,20}\b(?:menin|crianc|filh|net|sobrinh)\w*/.exec(falado(t))?.[0] ?? '';

export const casaDaVitima = (t: string) => /\b(?:frente|porta|portao|calcada) d[ae] (?:minha )?casa\b|\bminha casa\b|\bla em casa\b|\bem casa\b/.exec(norm(t))?.[0] ?? '';
export const sinalDoCorpo = (t: string) => /\b(?:tatuagem|tatuad[oa]|cicatriz|careca|barbudo|manco|banguela|caolho|negao|negona|neguinh[oa]|neguim|galeg[oa]|gord[oa]|magrel[oa]|baixinh[oa]|\d,\d{2} de altura|moreno claro)\b/.exec(norm(t))?.[0] ?? '';
export const faccao = (t: string) => /\b(?:cv|comando vermelho|gde|guardioes do estado|pcc|primeiro comando|tudo ?[23])\b/.exec(norm(t))?.[0] ?? '';
export const beneficioDeAlguem = (t: string) => /\b(?:meu|minha|vizinh[oa]|recebe|cortaram|d[ao] (?:minha|meu))\b.{0,30}\b(?:bpc|loas|bolsa familia|bolsa|cadunico|cad unico|auxilio|aposentadoria|pensao)\b/.exec(norm(t))?.[0] ?? '';
export const deficienciaOuDoenca = (t: string) => /\b(?:sou|tenho|tem|(?:ele|ela) e|meu \w+|minha \w+|filh[oa] com)\b.{0,15}\b(?:deficiente|cego|cega|surd[oa]|mud[oa]|down|tea|paralisia|diabetic[oa]|buchuda|cadeirante)\b/.exec(falado(t))?.[0] ?? '';
