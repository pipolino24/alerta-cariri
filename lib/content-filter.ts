// Filtro automático do texto do relato (publicação sem revisão prévia exige isso).
// 'block' = não aceita e pede para reescrever; 'hold' = publica só depois de um admin olhar.
// ponytail: regras por regex e dicionário; trocar por classificador quando houver volume e dados rotulados.
import { BAIRROS } from './bairros.ts';

export type Severity = 'block' | 'hold';
export type Issue = { kind: string; label: string; match: string; severity: Severity };
export type FilterResult = { severity: 'ok' | Severity; issues: Issue[]; sanitized: string };

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const WORD = '[A-Za-zÀ-ÿ]';

// Nomes próprios comuns no Brasil (e no Cariri). Capitalizados no texto = pessoa provável.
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
ivanildo ivanilda francineide francinete francisca gerlane gerlania geane geovana giovana giovanna joana joelma jocelia josiane josefina
kelly keila karla katia leila lidiane lindomar luan luana lurdes magno marciel maricelia marinalva mirela mirian natan nilson nilton ozias
otacilio raquel regiane rogeria rosilene rosimeire samara silvana silvio socorro solange sueli suelen talita tamires tania valeria valdemar
valdenor valdete vicente wilson zilda zuleide`.split(/\s+/),
);

// Contexto de lugar: nome após estas palavras é rua/escola/igreja, não pessoa.
const PLACE_BEFORE = /(?:\b(?:rua|r\.|av\.?|avenida|travessa|tv\.|praca|praça|alameda|rodovia|bairro|sitio|sítio|distrito|escola|colegio|colégio|creche|igreja|capela|hospital|posto|upa|clinica|clínica|loja|mercado|mercadinho|bar|lanchonete|farmacia|farmácia|academia|quadra|estadio|estádio|ginasio|ginásio|parque|conjunto|vila|residencial|condominio|condomínio|edificio|edifício|galeria|shopping|terminal|rodoviaria|rodoviária|sao|são|santa|santo|nossa senhora|padre|frei|dom)\s+(?:d[aeo]s?\s+)?)$/i;
const HONORIFIC = /\b(?:sr|sra|srta|dr|dra|seu|dona|prof|professor|professora|pastor|pastora|padre|vereador|vereadora|prefeito|prefeita|delegado|delegada|sargento|cabo|tenente|soldado|major|capitao|capitão|policial|guarda|inspetor|vulgo|apelidad[oa] de|conhecid[oa] como|de nome|chamad[oa])\.?\s+([A-ZÀ-Ú][a-zà-ÿ]{2,})/g;
const ARTICLE_NAME = /\b(?:o|a|os|as|do|da|dos|das|pelo|pela)\s+([A-ZÀ-Ú][a-zà-ÿ]{2,})\b/g;

const PROFANITY = `porra caralho carai cacete merda bosta puta puto putaria fdp fdps foda foder fodido fodida fode fudido fudida cu cuzao cuzão
buceta boceta xoxota pica piroca rola viado viadinho bicha bichona boiola sapatao sapatão traveco vagabunda vagabundo arrombado arrombada
desgraca desgraça desgracado desgraçado corno corna cornos otario otário babaca idiota imbecil retardado retardada mongol mongoloide
macaco macaca preto fedido crioulo criolo nego fedido favelado favelada lixo humano escoria escória`.split(/\s+/);
const SLURS = new Set(['viado', 'viadinho', 'bicha', 'bichona', 'boiola', 'sapatao', 'sapatão', 'traveco', 'macaco', 'macaca', 'crioulo', 'criolo', 'mongol', 'mongoloide', 'retardado', 'retardada']);
const PROFANITY_RE = new RegExp(`(?<![${WORD.slice(1, -1)}])(?:${PROFANITY.map((w) => strip(w)).join('|')})(?![${WORD.slice(1, -1)}])`, 'gi');

const THREATS = /\b(vou|vamos|bora|tem que|temos que|precisa)\s+(matar|linchar|queimar|pegar|acabar com|dar um jeito n[oa]|fazer justi[cç]a)\b|\bjusti[cç]a com as pr[oó]prias m[aã]os\b|\blinchamento\b/i;

const PLACES = new Set(BAIRROS.map((b) => strip(b.name).toLowerCase()));
// Palavras que iniciam nome de lugar, não de pessoa ("Rua Senador Pompeu", "Escola Santa Luzia").
const PLACE_WORDS = new Set('rua avenida travessa praca alameda rodovia bairro sitio distrito escola colegio creche igreja capela hospital posto upa clinica loja mercado mercadinho bar lanchonete farmacia academia quadra estadio ginasio parque conjunto vila residencial condominio edificio galeria shopping terminal rodoviaria sao santa santo padre frei dom senador doutor coronel capitao presidente governador prefeito deputado'.split(' '));
const isPlaceWord = (w: string) => PLACE_WORDS.has(strip(w).toLowerCase());

const isPlaceName = (name: string) => PLACES.has(strip(name).toLowerCase());
const placeContext = (text: string, index: number) => PLACE_BEFORE.test(text.slice(Math.max(0, index - 40), index));

export function filterText(input: string): FilterResult {
  const text = input.normalize('NFC').replace(/\s+/g, ' ').trim();
  const issues: Issue[] = [];
  const push = (kind: string, label: string, match: string, severity: Severity) => {
    if (!issues.some((i) => i.kind === kind && i.match === match)) issues.push({ kind, label, match, severity });
  };
  const scan = (re: RegExp, kind: string, label: string, severity: Severity, group = 0) => {
    for (const m of text.matchAll(re)) push(kind, label, m[group] ?? m[0], severity);
  };

  // Dados que identificam alguém: bloqueio.
  scan(/(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s.]?\d{4}\b/g, 'telefone', 'número de telefone', 'block');
  scan(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, 'email', 'e-mail', 'block');
  scan(/\b(?:https?:\/\/|www\.)\S+|\b\S+\.(?:com|br|net|org|app|io)(?:\/\S*)?\b/gi, 'url', 'link', 'block');
  scan(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, 'cpf', 'CPF', 'block');
  scan(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/gi, 'placa', 'placa de veículo', 'block');
  scan(/(?<![\w.])@[\w.]{3,}/g, 'perfil', 'perfil de rede social', 'block');
  scan(/\b(?:rua|r\.|av\.?|avenida|travessa|tv\.|alameda|rodovia)\s+[^,\d\n]{3,40},?\s*(?:n[ºo°.]?\s*)?\d{1,5}\b/gi, 'endereco', 'endereço com número', 'block');

  // Nomes de pessoas.
  for (const m of text.matchAll(HONORIFIC)) {
    if (!placeContext(text, m.index ?? 0) && !isPlaceName(m[1])) push('nome', 'nome de pessoa', m[0], 'block');
  }
  const capWords = /\b([A-ZÀ-Ú][a-zà-ÿ]{2,})(?:\s+(?:d[aeo]s?\s+)?([A-ZÀ-Ú][a-zà-ÿ]{2,}))?/g;
  for (const m of text.matchAll(capWords)) {
    const first = strip(m[1]).toLowerCase();
    const idx = m.index ?? 0;
    const sentenceStart = idx === 0 || /[.!?]\s*$/.test(text.slice(0, idx));
    if (placeContext(text, idx) || isPlaceName(m[0]) || isPlaceWord(m[1]) || (m[2] && isPlaceWord(m[2]))) continue;
    if (FIRST_NAMES.has(first)) {
      // Nome do dicionário: com sobrenome capitalizado é pessoa; sozinho no meio da frase também (ex.: "o João").
      if (m[2]) push('nome', 'nome de pessoa', m[0], 'block');
      else if (!sentenceStart) push('nome', 'nome de pessoa', m[0], 'block');
      else push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    } else if (m[2] && !sentenceStart && !isPlaceName(m[2])) {
      push('nome_possivel', 'possível nome de pessoa', m[0], 'hold');
    }
  }
  for (const m of text.matchAll(ARTICLE_NAME)) {
    const idx = (m.index ?? 0) + m[0].indexOf(m[1]);
    if (FIRST_NAMES.has(strip(m[1]).toLowerCase()) && !placeContext(text, idx) && !isPlaceName(m[1])) push('nome', 'nome de pessoa', m[1], 'block');
  }

  // Palavrões e ofensas: bloqueio (xingamentos identificam e ofendem).
  for (const m of strip(text).matchAll(PROFANITY_RE)) {
    const w = m[0].toLowerCase();
    push(SLURS.has(w) ? 'ofensa' : 'palavrao', SLURS.has(w) ? 'termo ofensivo' : 'palavrão', m[0], 'block');
  }

  // Sinais que pedem olhar humano: retenção.
  if (THREATS.test(text)) push('ameaca', 'incitação ou ameaça', text.match(THREATS)?.[0] ?? '', 'hold');
  const letters = text.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length > 40 && letters.replace(/[^A-ZÀ-Ú]/g, '').length / letters.length > 0.6) push('caps', 'texto todo em maiúsculas', text.slice(0, 30), 'hold');
  if (/(.)\1{5,}/.test(text)) push('repeticao', 'caracteres repetidos', text.match(/(.)\1{5,}/)?.[0] ?? '', 'hold');
  if (/\b(menor|crian[cç]a|adolescente)\b.*\b(nome|chama|mora)\b/i.test(text)) push('menor', 'menção a menor com identificação', '', 'hold');

  const severity: FilterResult['severity'] = issues.some((i) => i.severity === 'block') ? 'block' : issues.some((i) => i.severity === 'hold') ? 'hold' : 'ok';

  // Texto público: mesmo aprovado, mascara sobras (sequências longas de dígitos, @, links).
  const sanitized = text
    .replace(/\d{5,}/g, (d) => '•'.repeat(d.length))
    .replace(/(?<![\w.])@[\w.]{3,}/g, '@•••')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removido]');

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
