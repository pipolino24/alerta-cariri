// Padrões que se repetem nos relatos: o mesmo problema, no mesmo lugar, no mesmo horário
// ou no mesmo dia da semana. "Vila Alta fica sem água por volta das 13h em 5 dos últimos
// 30 dias"; "no posto X falta médico às segundas, em 4 das últimas 8".
// Conta DIAS distintos, não relatos: dez pessoas relatando o mesmo dia contam como um dia.
// ponytail: janela fixa, mínimo de 3 dias e conta binomial simples (ver acimaDoAcaso); ainda erra cerca de 1 vez em 10 com relatos ao acaso.

import { semSigla } from './escolas.ts';
import { ehFeriado } from './feriados.ts';

export type RelatoPadrao = { occurred_on: string; detalhes: Record<string, string> };
export type Padrao = {
  chave: string; // bairro, unidade, escola…
  tipo: 'hora' | 'semana';
  quando: string; // "por volta das 13h", "às segundas"
  hora?: string; // média dos horários do padrão, "13h10"
  vezes: number; // dias com relato no padrão
  de: number; // dias (ou semanas) observados
  ultimo: string; // AAAA-MM-DD
  marcas: boolean[]; // do mais antigo ao mais recente: aquele dia/semana teve relato?
  dias: string[]; // os dias que formam o padrão
};

const DIA = 86400_000;
const SEMANA = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const menosDias = (iso: string, n: number) => new Date(Date.parse(iso) - n * DIA).toISOString().slice(0, 10);
const diaDaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
const minutos = (hora: string) => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
// distância em minutos no relógio: 23h50 e 0h10 estão a 20 minutos, não a 23h40
const distMin = (a: number, b: number) => { const d = Math.abs(a - b) % 1440; return Math.min(d, 1440 - d); };
// hora média no relógio (média circular): 23h50 e 0h10 dão 0h, não meio-dia; arredonda a 5 min
const mediaCircular = (mins: number[]) => {
  const ang = (m: number) => (m / 1440) * 2 * Math.PI;
  const a = Math.atan2(mins.reduce((s, m) => s + Math.sin(ang(m)), 0), mins.reduce((s, m) => s + Math.cos(ang(m)), 0));
  return (Math.round(((((a / (2 * Math.PI)) * 1440) % 1440 + 1440) % 1440) / 5) * 5) % 1440;
};
// "por volta da 1h", "por volta das 13h"
// "à 01:30" e "às 14:00": 0h e 1h pedem o singular
export const aHora = (hora: string) => `${parseInt(hora, 10) <= 1 ? 'à' : 'às'} ${hora}`;
export const porVolta = (hora: string) => `por volta ${parseInt(hora, 10) <= 1 ? 'da' : 'das'} ${hora}`;
// O mínimo de 3 dias sozinho não bastava: com 20 dias de relato espalhados, todo dia da semana junta 3, e o site dizia
// "padrão às terças" em 100% dos casos. Precisa passar do que o acaso daria, em desvios acima.
export const acimaDoAcaso = (vezes: number, total: number, chance: number, z = 2.3) => vezes >= total * chance + z * Math.sqrt(total * chance * (1 - chance));
// Dia da semana: são 7 chances de acertar por acaso, e 2,3 desvios davam falso em até 22% dos bairros com 6 a 10 dias de falta. Com 2,6, cerca de 2%.
// Em 5 das 8 semanas ou mais, 2,3 bastam: o rodízio de segunda, quarta e sexta divide os dias entre os três e não passaria de 2,6.
const umDiaDaSemana = (vezes: number, total: number, semanas: number) => acimaDoAcaso(vezes, total, 1 / 7, 2.6) || (vezes >= 0.6 * semanas && acimaDoAcaso(vezes, total, 1 / 7));
// Dias seguidos são uma vez só: devolve o primeiro dia de cada vez.
export const inicios = (dias: Iterable<string>) => { const d = new Set(dias); return [...d].filter((x) => !d.has(menosDias(x, 1))).sort(); };
const hhmm = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;

// Agrupa sem diferença de acento e maiúscula ("São José" e "sao jose" são o mesmo lugar) e
// devolve o grupo com o primeiro nome escrito.
export const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// a chave de uma escola, com ou sem a sigla na frente
// sem a sigla, "Creche do bairro" e "Escola municipal do bairro" viravam "do bairro": uma escola só, e o voto de uma fechava a outra
const GENERICO = /^(?:d[aoe]s?|n[ao]s?)\b/;
export const chaveEscola = (t: string) => { const s = semSigla(t); return s && !GENERICO.test(s) ? s : semAcento(t); };
function agrupar<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined, normal: (k: string) => string = semAcento) {
  const m = new Map<string, { nome: string; rs: R[] }>();
  for (const r of relatos) {
    const k = chave(r)?.trim();
    if (!k) continue;
    const g = m.get(normal(k)) ?? { nome: k, rs: [] };
    g.rs.push(r);
    m.set(normal(k), g);
  }
  return new Map([...m.values()].map((g) => [g.nome, g.rs] as const));
}

// Mesmo horário (até 1 hora antes ou depois) em dias diferentes, nos últimos `dias` dias.
export function padroesPorHora<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined, hoje: string, { dias = 30, minimo = 3, separados = false } = {}): Padrao[] {
  const desde = menosDias(hoje, dias - 1);
  const out: Padrao[] = [];
  // separados: a falta de 3 dias, notada ao acordar, não é "três dias às 7h". Dias seguidos contam uma vez
  const conta = (d: Set<string>) => (separados ? inicios(d).length : d.size);
  for (const [k, rs] of agrupar(relatos.filter((r) => r.occurred_on >= desde && r.occurred_on <= hoje && /^\d{2}:\d{2}$/.test(r.detalhes.hora ?? '')), chave)) {
    // janelas de 2 horas (centro ±1h, em minutos), a cada meia hora: 12h e 14h59 não são "a mesma hora"
    let melhor: { grupo: R[]; dias: Set<string> } | null = null;
    for (let c = 0; c < 1440; c += 30) {
      const grupo = rs.filter((r) => distMin(minutos(r.detalhes.hora), c) <= 60);
      const d = new Set(grupo.map((r) => r.occurred_on));
      if (!melhor || conta(d) > conta(melhor.dias) || (conta(d) === conta(melhor.dias) && grupo.length > melhor.grupo.length)) melhor = { grupo, dias: d };
    }
    // a janela de 2 horas tem de juntar 60% dos dias: com 20 dias em horas espalhadas, alguma janela sempre junta 3
    if (!melhor || conta(melhor.dias) < minimo || conta(melhor.dias) < 0.6 * conta(new Set(rs.map((r) => r.occurred_on)))) continue;
    const media = mediaCircular(melhor.grupo.map((r) => minutos(r.detalhes.hora)));
    const lista = Array.from({ length: dias }, (_, i) => menosDias(hoje, dias - 1 - i));
    out.push({
      chave: k, tipo: 'hora', quando: porVolta(hhmm(media)), hora: hhmm(media),
      vezes: melhor.dias.size, de: dias, ultimo: [...melhor.dias].sort().at(-1)!, marcas: lista.map((d) => melhor!.dias.has(d)), dias: [...melhor.dias].sort(),
    });
  }
  return out.sort((a, b) => b.vezes - a.vezes || b.ultimo.localeCompare(a.ultimo));
}

// Mesmo dia da semana, nas últimas `semanas` semanas (conta em quantas daquelas segundas houve relato).
export function padroesPorDiaDaSemana<R extends RelatoPadrao>(relatos: R[], chave: (r: R) => string | undefined, hoje: string, { semanas = 8, minimo = 3, normal, comFeriado = false }: { semanas?: number; minimo?: number; normal?: (k: string) => string; comFeriado?: boolean } = {}): Padrao[] {
  const desde = menosDias(hoje, semanas * 7 - 1);
  const out: Padrao[] = [];
  for (const [k, rs] of agrupar(relatos.filter((r) => r.occurred_on >= desde && r.occurred_on <= hoje), chave, normal)) {
    const totalDias = new Set(rs.map((r) => r.occurred_on)).size;
    // dois dias da semana que juntam quase todos os dias não são acaso: coleta que falha às segundas e às quintas, 3 + 3 em 6
    const fortes = Array.from({ length: 7 }, (_, w) => new Set(rs.filter((r) => diaDaSemana(r.occurred_on) === w).map((r) => r.occurred_on)).size).filter((n) => n >= minimo);
    const juntos = fortes.length >= 2 && fortes.reduce((x, y) => x + y, 0) >= 0.8 * totalDias;
    // cada dia da semana que passa do mínimo é um padrão (coleta falha às segundas E às quintas)
    for (let w = 0; w < 7; w++) {
      const grupo = rs.filter((r) => diaDaSemana(r.occurred_on) === w);
      const dias = new Set(grupo.map((r) => r.occurred_on));
      if (dias.size < minimo || !(umDiaDaSemana(dias.size, totalDias, semanas) || (juntos && acimaDoAcaso(dias.size, totalDias, 1 / 7)))) continue;
      // as últimas `semanas` ocorrências daquele dia da semana, da mais antiga à mais recente
      const ultimoDia = (() => { let d = hoje; while (diaDaSemana(d) !== w) d = menosDias(d, 1); return d; })();
      // o feriado sem relato não entra: "4 das últimas 8 segundas" tinha duas segundas de feriado. Só onde feriado é folga do serviço: a água não folga (comFeriado)
      const lista = Array.from({ length: semanas }, (_, i) => menosDias(ultimoDia, (semanas - 1 - i) * 7)).filter((d) => comFeriado || !ehFeriado(d) || dias.has(d));
      const comHora = grupo.filter((r) => /^\d{2}:\d{2}$/.test(r.detalhes.hora ?? ''));
      // faltas às 6h, às 13h e às 20h não são "quase sempre por volta das 13h": a hora só sai se 70% dos relatos ficam perto dela
      const media = comHora.length >= minimo ? mediaCircular(comHora.map((r) => minutos(r.detalhes.hora))) : null;
      const hora = media !== null && comHora.filter((r) => distMin(minutos(r.detalhes.hora), media) <= 60).length / comHora.length >= 0.7 ? hhmm(media) : undefined;
      out.push({
        chave: k, tipo: 'semana', quando: `${w === 0 || w === 6 ? 'aos' : 'às'} ${SEMANA[w]}`, hora,
        vezes: dias.size, de: lista.length, ultimo: [...dias].sort().at(-1)!, marcas: lista.map((d) => dias.has(d)), dias: [...dias].sort(),
      });
    }
  }
  return out.sort((a, b) => b.vezes - a.vezes || b.ultimo.localeCompare(a.ultimo));
}

// Distância em metros entre dois pontos próximos (aproximação plana; serve para algumas centenas de metros).
export const metros = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180));

// Conserto que não durou: um relato novo a até `raio` metros de um relato já resolvido antes dele.
// Pareia cada conserto uma vez só, com a primeira vez que voltou (várias pessoas relatando o mesmo
// buraco reaberto não viram várias linhas). Mais curto primeiro.
type RelatoConserto = { id: string; occurred_on: string; resolvido_em: string | null; lat: number; lng: number };
// raio 160 m: o mapa público arredonda o ponto a 3 casas (uma grade de ~110 m); com 100 m, dois relatos
// do mesmo buraco em lados opostos de uma linha da grade nunca se encontravam (a diagonal tem ~157 m)
export const RAIO_MESMO_LUGAR = 160;
// jaVinha: quantos dias, no mínimo, quem relatou disse que o problema já tinha. "Mais de um mês", dois dias depois
// do conserto, não é conserto que durou 2 dias: é outro buraco, ou o conserto nunca chegou àquele ponto.
// Grade de ~1 km: compara só com o que está na célula e nas vizinhas, em vez de com tudo. Com milhares de relatos, medir cada
// distância travava a página por segundos num celular barato. Vale para raio de até 1 km.
export function gradeDePontos<G>() {
  const celulas = new Map<string, G[]>();
  const celula = (p: { lat: number; lng: number }, dx = 0, dy = 0) => `${Math.floor(p.lat * 100) + dy}|${Math.floor(p.lng * 100) + dx}`;
  return {
    guarda(p: { lat: number; lng: number }, g: G) { const c = celula(p); const l = celulas.get(c); if (l) l.push(g); else celulas.set(c, [g]); },
    perto(p: { lat: number; lng: number }) {
      const out: G[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const l = celulas.get(celula(p, dx, dy)); if (l) out.push(...l); }
      return out;
    },
  };
}

// mesmo: o par só vale entre problemas iguais. Filtrar depois perdia o par certo: o calçamento no meio já tinha "gastado" o conserto do buraco
export function consertosQueVoltaram<R extends RelatoConserto>(relatos: R[], raio = RAIO_MESMO_LUGAR, jaVinha?: (r: R) => number, mesmo?: (antes: R, novo: R) => boolean) {
  const ordem = [...relatos].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
  // só os consertados podem ser o "antes": comparar cada relato com eles, não com todos (era n² por voto)
  // depois do dia do conserto, nunca no mesmo: resolvido_em é só a data, e o relato da manhã pode ser de antes do
  // voto da noite que fechou. "Durou 0 dias" era uma acusação sem prova
  const consertados = gradeDePontos<R>();
  for (const v of ordem) if (v.resolvido_em) consertados.guarda(v, v);
  const vistos = new Set<string>();
  return ordem.flatMap((novo) => {
    const antes = consertados.perto(novo).filter((v) => v.id !== novo.id && v.resolvido_em! < novo.occurred_on && metros(v, novo) <= raio && (!mesmo || mesmo(v, novo)))
      .sort((a, b) => b.resolvido_em!.localeCompare(a.resolvido_em!))[0];
    if (!antes || vistos.has(antes.id)) return [];
    const dias = Math.round((Date.parse(novo.occurred_on) - Date.parse(antes.resolvido_em!)) / DIA);
    if (jaVinha && jaVinha(novo) > dias) return [];
    vistos.add(antes.id);
    return [{ novo, antes, dias, m: Math.round(metros(antes, novo)) }];
  }).sort((a, b) => a.dias - b.dias);
}

// Nome de escola ou repartição escrito à mão: espaços, siglas e maiúsculas no lugar, para
// "escola x", "ESCOLA X" e "Escola X " caírem juntas (na página e nos padrões).
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const SIGLA = /^(eeiefti|eefti|eef|eefm|emef|emeif|eem|eemti|eeep|eeief|eeif|emeief|emei|cei|ceja|caic|cras|creas|inss|sine|detran|procon|upa|caps|saaec|enel|ifce|urca|ufca|i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;
export const nomeLugar = (t?: string) => {
  // "E. E. F. Pedro" e "E.E.F. Pedro" são a "EEF Pedro": sem isso viravam duas escolas, com duas fichas
  // "E.E.F Pedro", sem o último ponto, virava "Ee F Pedro"
  const s = t?.trim().replace(/\s+/g, ' ').replace(/(?<![A-Za-zÀ-ÿ])(?:(?:[A-Za-z]\.)+[A-Za-z](?=\s|$) ?|(?:[A-Za-z]\. ?){2,})/g, (m) => `${m.replace(/[. ]/g, '')} `).trim();
  if (!s) return undefined;
  return s.split(' ').map((p, i) => {
    const limpa = p.replace(/\./g, '');
    if (SIGLA.test(limpa)) return limpa.toUpperCase();
    const m = p.toLowerCase();
    return i > 0 && MINUSCULAS.has(m) ? m : m[0].toUpperCase() + m.slice(1);
  }).join(' ');
};

// Nome de remédio ou vacina escrito à mão: só os espaços e a primeira letra maiúscula; o resto fica como
// veio (sigla como HPV, BCG, NPH não vira "Hpv", "Vitamina E" não vira "Vitamina e", como em nomeLugar).
// Para agrupar, compare com semAcento.
export const nomeRemedio = (t?: string) => {
  const s = t?.trim().replace(/\s+/g, ' ');
  return s ? s[0].toUpperCase() + s.slice(1) : undefined;
};

// Para agrupar: "Losartana", "Losartana 50mg" e "Losartana 50 mg." são o mesmo remédio; "HPV" e "Vacina HPV", a
// mesma vacina. A dose e o "vacina da…" saem da chave, nunca do nome mostrado. Marca e genérico não se juntam:
// isso pediria um dicionário.
// Na saúde, o remédio, a especialidade e o que a pessoa buscava, junto com a unidade e o dia, apontam quem foi lá, e
// a equipe do posto pode ler. Na escola, a etapa e a rota de um relato só apontam uma criança. A tela já esconde (`discreto`),
// mas a API pública entregava: só sai quando ao menos dois relatos do mesmo lugar disseram o mesmo. A rota vale em qualquer
// bairro: passa por vários. Quem avisou, a qual órgão e o que responderam não saem na saúde.
// Repartição pequena tem um servidor só: "Junta Militar, demora no atendimento, 03/11" é essa pessoa. O nome só sai com dois
// relatos. "Fechada no horário" fala do prédio, e o aviso de hoje precisa do nome.
// "Foi encaminhado", de um relato só, com o dia: o livro de encaminhamentos do posto diz quem é.
const DISCRETOS: Record<string, string[]> = { saude: ['remedio', 'especialidade', 'buscava', 'agendado', 'espera', 'atendido', 'aviso_desmarcou'], educacao: ['etapa', 'rota'], outros: ['espera', 'reparticao'], ambiente: ['quando_som'] };
// Resposta de escala: conta quem respondeu, não quem disse o mesmo. Por valor, 6 "menos de 1 hora" e 1 "mais de um dia" davam "0 de 6"
const POR_CAMPO = new Set(['espera', 'atendido', 'aviso_desmarcou', 'quando_som']);
const minimoDe = (campo: string) => (POR_CAMPO.has(campo) ? 5 : 2);
// Caso sensível sozinho no mês, no bairro e no tipo: o CSV dizia "<3", e o mapa dizia "1 caso, Seminário, em agosto". A conta é por
// tipo: a tela mostra o tipo, e "Ameaça, Violência doméstica e Homicídio" no mesmo bairro eram três casos sozinhos que passavam por categoria.
// Abaixo de 3 ele perde o bairro e vai para a zona da cidade (~11 km). A conta é sobre o que a própria resposta traz: um filtro mais
// estreito só esconde mais. Só o caso sensível não tem período.
export function juntarRaros<T extends { period?: unknown; occurred_on?: unknown; neighborhood?: unknown; category?: unknown; subtype?: unknown; lat?: unknown; lng?: unknown }>(linhas: T[]): T[] {
  const chave = (l: T) => `${String(l.occurred_on).slice(0, 7)}|${String(l.neighborhood)}|${String(l.category)}|${String(l.subtype)}`;
  const n = new Map<string, number>();
  for (const l of linhas) if (!l.period) n.set(chave(l), (n.get(chave(l)) ?? 0) + 1);
  return linhas.map((l) => (!l.period && (n.get(chave(l)) ?? 0) < 3
    ? { ...l, neighborhood: 'Outra localidade', lat: Math.round(Number(l.lat) * 10) / 10, lng: Math.round(Number(l.lng) * 10) / 10 }
    : l));
}

// "Foi atendido" e "quanto esperou", relato a relato e com o dia, dizem quem foi: o livro do posto mostra. Saem só somados.
// Por posto, com 5 respostas ou mais; a cidade, com a mesma conta. A API não entrega mais a resposta de cada um.
export type TotaisDaSaude = { cidade: Record<string, Record<string, number>>; unidades: Record<string, Record<string, Record<string, number>>> };
// nome: a grafia oficial da unidade ("USF Seminario" e "USF Seminário" somam juntas)
export function totaisDaSaude(linhas: { detalhes?: unknown; occurred_on?: unknown }[], desde: string, nome: (u: string) => string = (u) => u): TotaisDaSaude {
  const cidade: TotaisDaSaude['cidade'] = {}, unidades: TotaisDaSaude['unidades'] = {};
  for (const l of linhas) {
    const d = (l.detalhes ?? {}) as Record<string, string>;
    if (String(l.occurred_on) < desde) continue;
    for (const c of ['atendido', 'espera']) {
      if (!d[c]) continue;
      (cidade[c] ??= {})[d[c]] = (cidade[c][d[c]] ?? 0) + 1;
      if (d.unidade) { const u = ((unidades[nome(d.unidade)] ??= {})[c] ??= {}); u[d[c]] = (u[d[c]] ?? 0) + 1; }
    }
  }
  const soma = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  for (const c of Object.keys(cidade)) if (soma(cidade[c]) < 5) delete cidade[c];
  for (const u of Object.keys(unidades)) { for (const c of Object.keys(unidades[u])) if (soma(unidades[u][c]) < 5) delete unidades[u][c]; if (!Object.keys(unidades[u]).length) delete unidades[u]; }
  return { cidade, unidades };
}

export function tirarSozinhos<T extends { area?: unknown; neighborhood?: unknown; detalhes?: unknown; subtype?: unknown; category?: unknown; ainda_acontece?: unknown }>(linhas: T[]): T[] {
  const det = (l: T) => (l.detalhes ?? {}) as Record<string, string>;
  const chave = (l: T, campo: string) => {
    const v = det(l)[campo];
    const lugar = campo === 'rota' ? '' : semAcento(det(l).unidade ?? det(l).escola ?? det(l).reparticao ?? String(l.neighborhood));
    return `${lugar}|${campo}|${POR_CAMPO.has(campo) ? '' : campo === 'remedio' ? chaveRemedio(v) : semAcento(v.trim())}`;
  };
  const n = new Map<string, number>();
  for (const l of linhas) for (const c of DISCRETOS[String(l.area)] ?? []) if (det(l)[c]) n.set(chave(l, c), (n.get(chave(l, c)) ?? 0) + 1);
  // Com menos de 5 relatos no posto ou no bairro, a folha já esconde o texto e o "já avisado"; a ficha e a lista mostravam, e quem
  // é apontado lê as duas: a equipe do posto, o dono do terreno ("Já avisaram? Sim, Meio Ambiente")
  // Na escola, a direção. "Outra localidade" junta sítios: somados passariam de 5, e cada um é a família de lá
  const discreta = (l: T) => l.area === 'saude' || l.area === 'educacao' || l.category === 'limpeza_descarte';
  const lugarDe = (l: T) => semAcento(det(l).unidade ?? det(l).escola ?? String(l.neighborhood));
  const noLugar = new Map<string, number>();
  for (const l of linhas) if (discreta(l)) noLugar.set(lugarDe(l), (noLugar.get(lugarDe(l)) ?? 0) + 1);
  return linhas.map((l) => {
    const campos = DISCRETOS[String(l.area)];
    const poucos = discreta(l) && (l.neighborhood === 'Outra localidade' || (noLugar.get(lugarDe(l)) ?? 0) < 5);
    if (!campos && !poucos) return l;
    const detalhes = { ...det(l) };
    // a resposta sai, o fechamento fica: "Resolveram" era o que dizia que o relato terminou, e sem ela ele voltava a ficar aberto
    const fechou = (l.area === 'saude' || poucos) && detalhes.resposta === 'Resolveram' && l.ainda_acontece !== 'sim';
    if (l.area === 'saude' || poucos) { delete detalhes.canal; delete detalhes.resposta; }
    if (l.area === 'saude') { delete detalhes.atendido; delete detalhes.espera; delete detalhes.aviso_desmarcou; }
    for (const c of campos ?? []) if (detalhes[c] && (n.get(chave(l, c)) ?? 0) < minimoDe(c) && !(c === 'reparticao' && (l.subtype === 'Repartição fechada no horário' || l.subtype === 'Falta de acessibilidade em prédio público')) && !(c === 'etapa' && detalhes[c] === 'Ensino médio')) delete detalhes[c]; // ensino médio escolhe a CREDE na folha, e não aponta criança pequena
    return { ...l, detalhes, ...(poucos ? { public_summary: null, comunicado: null } : {}), ...(fechou ? { ainda_acontece: 'nao' } : {}) };
  });
}

export const chaveRemedio = (t?: string) => {
  const s = t && semAcento(t.trim().replace(/\s+/g, ' ')).replace(/[.,;:!]+$/, '');
  if (!s) return undefined;
  return s.replace(/^vacinas? (?:(?:d[aeo]s?|contra(?: [ao])?|pra|para|p\/?) )?/, '').replace(/ ?\d+([.,]\d+)? ?(?:mg|mcg|g|ml|ui)\b.*$/, '').replace(/ (?:de )?\d+([.,]\d+)?$/, '') || s;
};

// A linha de ônibus escrita à mão: "3", "03", "Linha 03", "Ônibus 3" e "nº 3." são a mesma; "3A", "03a" e "Linha 3A"
// também. O que não diz linha nenhuma ("Topic", "não sei") vira nada, e o padrão fica pelo bairro: quatro relatos
// de quatro bairros com "Topic" não são uma linha que falha.
const LINHA_GENERICA = /^(?:n[aã]o sei|sei l[aá]|n[aã]o lembro|qualquer|todas?|topic|[oô]nibus|transporte|linha|rota|van|alternativo)$/i;
// "Crato x Juazeiro", "crato-juazeiro", "Juazeiro/Crato" e "crato juazeiro do norte": a mesma linha, nos dois sentidos.
// as do Cariri e as de linha que sai do Crato: "Crato x Assaré" virava linha de dentro da cidade, e o pedido ia ao Demutran
const CIDADE = 'crato|juazeiro(?: do norte)?|barbalha|miss[aã]o velha|cariria[cç]u|farias brito|nova olinda|santana do cariri|assar[eé]|araripe|jardim|potengi|altaneira|antonina do norte|aurora|brejo santo|campos sales|milagres|mauriti|porteiras|abaiara|jati|penaforte|salitre|tarrafas|granjeiro|v[aá]rzea alegre|lavras da mangabeira|iguatu|fortaleza';
export const ENTRE_CIDADES = new RegExp(`^(${CIDADE})(?:\\s*[-–—/]\\s*|\\s+(?:x|e|para|pra|at[eé]|a)\\s+|\\s+)(${CIDADE})$`, 'i');
export const nomeLinha = (t?: string) => {
  const s = t?.trim().replace(/\s+/g, ' ').replace(/[.,;:!]+$/, '');
  if (!s || LINHA_GENERICA.test(s)) return undefined;
  const entre = ENTRE_CIDADES.exec(s);
  if (entre) return [entre[1], entre[2]].map((c) => nomeLugar(c.replace(/ do norte$/i, ''))).sort().join(' x ');
  const n = /^(?:(?:linha|[oô]nibus|n[º°o]\.?)[\s-]*)?0*(\d+)[\s-]*([a-z])?$/i.exec(s);
  // "topic ponta da serra" e "Topic Ponta da Serra" eram duas linhas
  return n ? `Linha ${n[1]}${n[2]?.toUpperCase() ?? ''}` : nomeLugar(s);
};

// O número do poste: só os dígitos e sem zero à esquerda ("Nº 10.432", "10432" e "010432" são o mesmo).
export const numeroPoste = (t?: string) => t?.replace(/\D/g, '').replace(/^0+/, '') ?? '';
// O que deixa a rua no escuro. Poste torto com a lâmpada acesa é problema, mas não conta noite no escuro.
export const NO_ESCURO = new Set(['Lâmpada apagada à noite', 'Rua sem iluminação']);

const FALTAS_DAGUA = new Set(['Falta d’água', 'Água fraca', 'Rodízio sem aviso']);
// Vários vizinhos relatando a mesma coisa são vários relatos: esta chave diz quando é a mesma (o mesmo poste, a
// mesma turma), para o voto que fecha um fechar os outros. Sem chave, cada relato fecha sozinho.
export function chaveDoMesmoProblema(r: { area: string; subtype: string; neighborhood: string; occurred_on?: string; detalhes: Record<string, string | undefined> }) {
  if (r.area === 'iluminacao') {
    // a queda do bairro naquele dia é uma só: com 5 relatos, fechar um deixava "a energia caiu aqui, dizem 4 pessoas", e seriam 15 pessoas para zerar
    if ((r.subtype === 'Falta de energia' || r.subtype === 'Energia oscilando') && r.occurred_on && r.detalhes.alcance !== 'Só a minha casa') return `energia|${r.neighborhood}|${r.occurred_on}`;
    // "AB-1043" e "CD-1043" são dois postes: com letra, sem o número só não dá para dizer que é o mesmo, e cada relato fecha sozinho
    const n = numeroPoste(r.detalhes.plaqueta);
    return n.length >= 3 && !/[A-Za-z]/.test(r.detalhes.plaqueta ?? '') ? `${n}|${r.neighborhood}|${NO_ESCURO.has(r.subtype) ? 'escuro' : r.subtype}` : null;
  }
  // a falta do bairro naquele dia, também: cinco vizinhos pediam 15 votos de "voltou"
  // ponytail: só o mesmo dia. A falta de 3 dias relatada em 3 dias pede um "voltou" por dia, até o quadro zerar
  if (r.area === 'agua' && FALTAS_DAGUA.has(r.subtype) && r.occurred_on && r.detalhes.alcance !== 'Só a minha casa') return `agua|${r.neighborhood}|${r.occurred_on}`;
  // "Já chegou" de três pessoas fechava só o relato mais novo do remédio: o cartão seguia dizendo que faltava
  if (r.area === 'saude' && (r.subtype === 'Falta de remédio' || r.subtype === 'Falta de vacina')) {
    const k = chaveRemedio(r.detalhes.remedio);
    return k && r.detalhes.unidade ? `${semAcento(r.detalhes.unidade)}|${k}` : null;
  }
  if (r.area === 'educacao' && r.subtype === 'Turma sem professor') {
    // sem a etapa, "a turma" pode ser qualquer uma da escola: o voto do infantil fecharia a do fundamental
    const e = nomeLugar(r.detalhes.escola);
    return e && r.detalhes.etapa ? `${chaveEscola(e)}|${r.detalhes.etapa}` : null;
  }
  // o prédio é o mesmo para quem relatou em março e para quem relatou em outubro: "Já adaptaram" fechava só um e o cartão seguia lá
  if (r.area === 'outros' && r.subtype === 'Falta de acessibilidade em prédio público') {
    const n = nomeLugar(r.detalhes.reparticao);
    return n ? `${semAcento(n)}|acessibilidade` : null;
  }
  return null;
}

// A rede de uma escola é a que a maioria respondeu; empate não decide. (A resposta mais recente virava a folha inteira:
// cinco "Municipal" e um "Estadual" mandavam tudo à CREDE.)
export function redeDaEscola(rs: { detalhes: Record<string, string | undefined> }[]) {
  const m = new Map<string, number>();
  for (const r of rs) if (r.detalhes.rede && r.detalhes.rede !== 'Não sei') m.set(r.detalhes.rede, (m.get(r.detalhes.rede) ?? 0) + 1);
  const [a, b] = [...m.entries()].sort((x, y) => y[1] - x[1]);
  return a && (!b || a[1] > b[1]) ? a[0] : undefined;
}
