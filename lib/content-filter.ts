// Filtro automático do texto do relato (publicação sem revisão prévia exige isso).
// 'block' = não aceita e pede para reescrever; 'hold' = publica só depois de um admin olhar.
// ponytail: regras por regex e dicionário; trocar por classificador quando houver volume e dados rotulados.
import { BAIRROS } from './bairros.ts';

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
valdenor valdete vicente wilson zilda zuleide
monica veronica patricia cristina cristiane adriano alessandra alessandro beatriz bianca caio carolina cassia cesar cintia
clara cleber cleide daniela danilo diana edna elisangela elton emerson erika estela fabiana fabiano fernando gisele gleide
helio hilda inacio iracema isabel ivete janaina jandira joelson juliano kassia leticia lilian lorena luciano madalena marcela
marcos mauro michel milena nadia neuza nivaldo noemia osmar paula pamela rafaela reginaldo rejane renato roseane rosane rosilda
sabrina sidney silvana simoes sonia tarcisio telma valdeci valeriano vilma viviane wanderson wendel`.split(/\s+/),
);

// Nomes que também são palavras comuns: só contam quando vêm com maiúscula.
const AMBIGUOUS = new Set(['socorro', 'rosa', 'vera', 'gloria', 'aparecida', 'conceicao', 'fatima', 'graca', 'luz', 'neves']);

// Contexto de lugar: nome após estas palavras é rua/escola/igreja, não pessoa.
// Palavra que indica lugar, comércio ou patente: desarma a suspeita de nome de pessoa.
// Sem a lista cheia, "Banco do Brasil" e "Padaria Pao Dourado" retinham o relato,
// e citar um ponto de referência é justamente como se diz onde o crime foi.
const PLACE_WORDS = new Set(
  ('rua avenida travessa praca alameda rodovia bairro sitio distrito escola colegio creche igreja capela hospital posto upa clinica loja mercado mercadinho bar lanchonete farmacia academia quadra estadio ginasio parque conjunto vila residencial condominio edificio galeria shopping terminal rodoviaria sao santa santo padre frei dom senador doutor coronel capitao presidente governador prefeito deputado '
    + 'banco caixa casa lar supermercado mercearia padaria panificadora acougue restaurante pizzaria lanchonete sorveteria agencia correios cartorio delegacia batalhao quartel prefeitura camara forum tribunal secretaria ubs caps maternidade laboratorio otica joalheria papelaria livraria grafica oficina borracharia mecanica autopecas distribuidora deposito armazem atacado magazine salao barbearia hotel pousada motel clube gremio associacao sindicato cooperativa fundacao instituto faculdade universidade campus biblioteca museu teatro cinema feira banca galpao fabrica usina fazenda chacara granja lagoa acude riacho rio serra morro cruzeiro cemiterio ponte viaduto trevo rotatoria estrada beco ladeira largo patio estacionamento garagem aeroporto centro zona setor nucleo loteamento jardim horto bosque recanto mirante balneario consultorio pronto abrigo asilo seminario convento santuario paroquia catedral matriz templo ').trim().split(/\s+/),
);
// "casa da Maria", "bar do Ze", "sitio do Antonio" apontam uma PESSOA, não um lugar:
// essas palavras valem como nome de estabelecimento ("Casa Loterica"), mas não podem
// desarmar a checagem quando vêm antes do nome.
const PLACE_BEFORE_SKIP = new Set(
  'casa lar bar sitio fazenda chacara granja oficina borracharia mercearia padaria banca salao barbearia loja'.split(' '),
);
// Montado a partir de PLACE_WORDS para as duas listas nunca saírem de sincronia.
const PLACE_BEFORE = new RegExp(
  `(?:\\b(?:${[...PLACE_WORDS].filter((w) => !PLACE_BEFORE_SKIP.has(w)).join('|')}|r\\.|av\\.|tv\\.|nossa senhora)\\s+(?:d[aeo]s?\\s+)?)$`,
  'i',
);
const PLACES = new Set(BAIRROS.map((b) => norm(b.name)));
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

const placeContext = (text: string, index: number) => PLACE_BEFORE.test(norm(text.slice(Math.max(0, index - 40), index)));

// Tratamentos ("seu João") e apelidos ("vulgo Galego"), com ou sem maiúscula.
const HONORIFIC =
  /\b(?:sr|sra|srta|dr|dra|seu|dona|prof|professor|professora|pastor|pastora|padre|vereador|vereadora|prefeito|prefeita|delegado|delegada|sargento|cabo|tenente|soldado|major|capitao|capitão|policial|guarda|inspetor)\.?\s+([A-Za-zÀ-ÿ]{3,})/gi;
const NICKNAME = /\b(?:vulgo|apelidad[oa]\s+de|conhecid[oa]\s+como|de\s+nome|chamad[oa])\s+([A-Za-zÀ-ÿ]{3,})/gi;
// Marcador pessoal antes do nome: pega "o joão", "do cicero", "com a maria".
const PERSONAL_MARKER = /\b(?:o|a|os|as|do|da|dos|das|no|na|pelo|pela|ao|aos|com|pro|pra|para|de)\s+([A-Za-zÀ-ÿ]{3,})\b/gi;

// Palavrões. Os curtos/ambíguos só valem na forma exata; os longos aceitam ofuscação.
// 'pica' e 'rola' saíram: são verbos comuns ("a bola rola na rua", "rola tráfico ali")
// e recusavam relatos legítimos com uma mensagem que ninguém entenderia.
const EXACT_PROFANITY = ['cu', 'cuzao', 'bosta', 'merda', 'fdp', 'fdps', 'foda', 'fode'];
const FUZZY_PROFANITY = [
  'porra', 'caralho', 'cacete', 'puta', 'puto', 'putaria', 'foder', 'fodido', 'fodida', 'fudido', 'fudida',
  'buceta', 'boceta', 'xoxota', 'piroca', 'vagabunda', 'vagabundo', 'arrombado', 'arrombada',
  'desgraca', 'desgracado', 'corno', 'corna', 'otario', 'babaca', 'idiota', 'imbecil',
  'viado', 'viadinho', 'bicha', 'bichona', 'boiola', 'sapatao', 'traveco', 'macaco', 'macaca',
  'crioulo', 'criolo', 'favelado', 'favelada', 'retardado', 'retardada', 'mongoloide', 'escoria',
];
const SLURS = new Set(['viado', 'viadinho', 'bicha', 'bichona', 'boiola', 'sapatao', 'traveco', 'macaco', 'macaca', 'crioulo', 'criolo', 'mongoloide', 'retardado', 'retardada']);
// Ofensas que só existem na combinação: "preto" e "nego" sozinhos são palavras comuns.
const COMPOUND_SLURS =
  /\b(?:(?:preto|preta|nego|nega|neguinh[oa]|macac[oa]|crioul[oa])\s+(?:fedid[oa]|imund[oa]|safad[oa]|nojent[oa]|do\s+cao)|lixo\s+humano|escoria\s+humana|volta\s+pra\s+senzala)\b/gi;

// Cada letra aceita variações (leet) e até dois separadores depois: pega "v*gabundo" e "v a g a b u n d o".
const LEET: Record<string, string> = { a: '[a4@*]', e: '[e3*]', i: '[i1!*]', o: '[o0*]', u: '[u*]', s: '[s5$]', c: '[c(]' };
const fuzzyPattern = (w: string) => w.split('').map((ch) => `${LEET[ch] ?? ch}[^a-z0-9]{0,2}`).join('');
const FUZZY_RE = new RegExp(`(?<![a-z0-9])(?:${FUZZY_PROFANITY.map(fuzzyPattern).join('|')})(?![a-z0-9])`, 'gi');
const EXACT_RE = new RegExp(`(?<![a-z0-9])(?:${EXACT_PROFANITY.join('|')})(?![a-z0-9])`, 'gi');

const THREATS =
  /\b(vou|vamos|bora|tem que|temos que|precisa)\s+(matar|linchar|queimar|pegar|acabar com|dar um jeito n[oa]|fazer justi[cç]a)\b|\bjusti[cç]a com as pr[oó]prias m[aã]os\b|\blinchamento\b|\bvai se ver comigo\b|\bvai pagar caro\b/i;

// Sequências de dígitos com separadores (telefone, CEP, CPF). Exclui datas.
const DIGIT_RUN = /(?<![\d/])(?:\+?55[\s.\-]?)?\(?\d[\d\s.\-()]{5,16}\d(?![\d/])/g;
const DATE_SHAPE = /^\d{1,2}[\s.\-]\d{1,2}[\s.\-]\d{2,4}$|^\d{4}[\s.\-]\d{1,2}[\s.\-]\d{1,2}$/;

export function filterText(input: string): FilterResult {
  const text = input.normalize('NFC').replace(/\s+/g, ' ').trim();
  const flat = norm(text);
  const issues: Issue[] = [];
  const push = (kind: string, label: string, match: string, severity: Severity) => {
    if (!issues.some((i) => i.kind === kind && i.match === match)) issues.push({ kind, label, match, severity });
  };
  const scan = (re: RegExp, kind: string, label: string, severity: Severity, group = 0) => {
    for (const m of text.matchAll(re)) push(kind, label, (m[group] ?? m[0]).trim(), severity);
  };

  // Dados que identificam alguém: bloqueio.
  scan(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, 'email', 'e-mail', 'block');
  scan(/\b(?:https?:\/\/|www\.)\S+|\b\S+\.(?:com|br|net|org|app|io)(?:\/\S*)?\b/gi, 'url', 'link', 'block');
  scan(/\b[A-Z]{3}[\s.\-]?\d[\s.\-]?[A-Z0-9][\s.\-]?\d{2}\b/gi, 'placa', 'placa de veículo', 'block');
  scan(/(?<![\w.])@[\w.]{3,}/g, 'perfil', 'perfil de rede social', 'block');
  scan(/\b(?:rua|r\.|av\.?|avenida|travessa|tv\.|alameda|rodovia)\s+[^,\d\n]{3,40},?\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/gi, 'endereco', 'endereço com número', 'block');

  // Números longos: separa CPF, CEP e telefone depois de tirar os separadores.
  for (const m of text.matchAll(DIGIT_RUN)) {
    const raw = m[0].trim();
    if (DATE_SHAPE.test(raw)) continue;
    const digits = raw.replace(/\D/g, '');
    // Celular com DDD e CPF têm 11 dígitos; o nono dígito 9 depois de um DDD válido indica telefone.
    const looksPhone = digits.length === 11 && Number(digits.slice(0, 2)) >= 11 && digits[2] === '9';
    if (digits.length === 11 && !looksPhone) push('cpf', 'CPF', raw, 'block');
    else if (digits.length === 8 && /^\d{5}-?\d{3}$/.test(raw.replace(/[\s.]/g, ''))) push('cep', 'CEP', raw, 'block');
    else if (digits.length >= 8 && digits.length <= 13) push('telefone', 'número de telefone', raw, 'block');
  }

  // Nomes de pessoas: tratamento, apelido, marcador pessoal e par de palavras capitalizadas.
  for (const m of text.matchAll(HONORIFIC)) {
    if (!placeContext(text, m.index ?? 0) && !isPlaceName(m[1]) && !isPlaceWord(m[1])) push('nome', 'nome de pessoa', m[0].trim(), 'block');
  }
  for (const m of text.matchAll(NICKNAME)) {
    if (!isPlaceName(m[1]) && !isPlaceWord(m[1])) push('nome', 'apelido de pessoa', m[0].trim(), 'block');
  }
  for (const m of text.matchAll(PERSONAL_MARKER)) {
    const word = m[1];
    const key = norm(word);
    const at = (m.index ?? 0) + m[0].indexOf(word);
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
  for (const m of flat.matchAll(NOME_SOLTO)) {
    const at = m.index ?? 0;
    if (placeContext(flat, at) || isPlaceName(m[1]) || isPlaceWord(m[1])) continue;
    // Metade dos bairros do Crato tem nome de gente: José Araújo, Zacarias Gonçalves,
    // São Miguel. Tirar esses nomes da lista deixaria "jose me agrediu" passar, então
    // a checagem é pelo contexto: o nome com a palavra vizinha forma um bairro?
    if (ehParteDeBairro(flat, at, at + m[1].length)) continue;
    push('nome', 'nome de pessoa', m[1], 'block');
  }

  const capWords = /\b([A-ZÀ-Ú][a-zà-ÿ]{2,})(?:\s+(?:d[aeo]s?\s+)?([A-ZÀ-Ú][a-zà-ÿ]{2,}))?/g;
  for (const m of text.matchAll(capWords)) {
    const first = norm(m[1]);
    const idx = m.index ?? 0;
    const sentenceStart = idx === 0 || /[.!?]\s*$/.test(text.slice(0, idx));
    if (placeContext(text, idx) || isPlaceName(m[0]) || isPlaceWord(m[1]) || (m[2] && isPlaceWord(m[2]))) continue;
    if (FIRST_NAMES.has(first)) {
      if (m[2]) push('nome', 'nome de pessoa', m[0], 'block');
      else if (!sentenceStart) push('nome', 'nome de pessoa', m[0], 'block');
      else push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    } else if (m[2] && !sentenceStart && !isPlaceName(m[2])) {
      push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    }
  }

  // Palavrões e ofensas, tolerando ofuscação.
  for (const m of flat.matchAll(COMPOUND_SLURS)) push('ofensa', 'termo ofensivo', m[0], 'block');
  for (const re of [EXACT_RE, FUZZY_RE]) {
    for (const m of flat.matchAll(re)) {
      const hit = m[0];
      const letters = hit.replace(/[^a-z]/g, '');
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

  const severity: FilterResult['severity'] = issues.some((i) => i.severity === 'block') ? 'block' : issues.some((i) => i.severity === 'hold') ? 'hold' : 'ok';

  // Texto público: tira marcação HTML e mascara sobras mesmo quando aprovado.
  const sanitized = text
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    // ⟦ ⟧ marcam trecho censurado; quem relata não pode forjar uma marca
    .replace(/[⟦⟧]/g, '')
    .replace(/\d{5,}/g, (d) => '•'.repeat(d.length))
    .replace(/(?<![\w.])@[\w.]{3,}/g, '@•••')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removido]')
    .trim();

  return { severity, issues, sanitized };
}

// Mensagem amigável para o formulário.
export function describeIssues(issues: Issue[]) {
  const blocks = issues.filter((i) => i.severity === 'block');
  if (blocks.length === 0) return '';
  const labels = [...new Set(blocks.map((i) => i.label))];
  const examples = blocks.slice(0, 3).map((i) => `"${i.match}"`).join(', ');
  return `Remova ${labels.join(', ')} do texto (${examples}). O relato é público e não pode identificar pessoas.`;
}
