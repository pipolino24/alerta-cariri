import lista from './unidades-saude.json';
import type { OrgaoId } from './areas';
import { semAcento } from './padroes';

// Unidades de saúde do Crato (lista da Prefeitura de 01/06/2026 + hospitais do CNES),
// gerada por scripts/gerar-unidades-saude.py. `ponto` só quando a coordenada é confiável.
export type Unidade = { id: string; nome: string; bairro: string; tipo: string; esfera: string; ponto: [number, number] | null; endereco?: string; horario?: string; telefone?: string };
export const UNIDADES = lista as Unidade[];
export const unidadePorId = (id: string) => UNIDADES.find((u) => u.id === id);
// o relato guarda o nome da unidade (detalhes.unidade), não o id
// (sem diferença de acento: corrigir "Seminario" na lista não pode separar a unidade dos relatos antigos)
// (um mapa, e não um find: chamado por relato, o find refazia o acento das 57 unidades, e com 5.000 relatos a página de Saúde travava)
const POR_NOME = new Map(UNIDADES.map((u) => [semAcento(u.nome), u]));
export const unidadePorNome = (nome?: string) => (nome ? POR_NOME.get(semAcento(nome.trim())) : undefined);
// Busca: cada palavra tem de aparecer no nome ou no bairro, em qualquer ordem. "Posto", "PSF" e "de" não
// filtram: "posto vila alta" tem de achar a "USF Vila Alta". (Antes, a frase inteira tinha de aparecer.)
const NAO_FILTRA = new Set('posto psf ubs usf unidade saude crato de da do das dos'.split(' '));
// "muriti 2" e "Muriti II", "doutor ailton" e "Dr. Ailton", "ponta-da-serra", "grangeiro" e "granjeiro": sem resultado, o formulário mandava ao CEP e o relato perdia a unidade
const ROMANO: Record<string, string> = { 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv', 5: 'v' };
const paraBusca = (t: string) => semAcento(t).replace(/-/g, ' ').replace(/\b(?:doutora?|dra?)\b\.?/g, 'dr').replace(/\bpe\b\.?/g, 'padre').replace(/\b[1-5]\b/g, (n) => ROMANO[n]).replace(/g(?=[ei])/g, 'j').replace(/z/g, 's');
// O que a pessoa procura quando não sabe o nome da unidade.
const HOSPITAL = 'emergencia urgencia pronto socorro upa samu';
const APELIDOS: Record<string, string> = {
  'centro-de-especialidades-odontologicas-do-crato': 'ceo dentista dente',
  'caps-ad': 'mental psicologo psiquiatra alcool drogas', 'caps-iii': 'mental psicologo psiquiatra',
  // sem UPA na lista (o CNES também não tem): quem procura pela urgência chega aos hospitais, e a tela dá o 192
  'hospital-sante-cariri': HOSPITAL, 'hospital-sao-raimundo': HOSPITAL, 'hospital-e-maternidade-sao-francisco-de-assis': HOSPITAL,
  'centro-de-zoonoses': 'raiva leishmaniose', 'nucleo-de-endemias': 'dengue mosquito escorpiao',
  'farmacia-central': 'remedio', 'policlinica-regional-do-crato': 'aderson tavares bezerra',
};
export const buscaUnidade = (texto: string) => {
  const palavras = paraBusca(texto).split(/\s+/).filter((p) => p && !NAO_FILTRA.has(p));
  return (u: Unidade) => { const alvo = paraBusca(`${u.nome} ${u.bairro} ${APELIDOS[u.id] ?? ''}`); return palavras.every((p) => alvo.includes(p)); };
};
// Só o que a lista permite afirmar: fim de semana em quem atende "de segunda a sexta", e o dia errado em quem atende num dia só.
const SO_NUM_DIA: Record<string, [number, string]> = { segunda: [1, 'segundas'], terca: [2, 'terças'], quarta: [3, 'quartas'], quinta: [4, 'quintas'], sexta: [5, 'sextas'] };
export function fechadoHoje(horario: string | null | undefined, diaDaSemana: number) {
  if (!horario) return null;
  if (/^De segunda a sexta/.test(horario) && !/s[áa]bado|domingo/.test(horario)) return diaDaSemana === 0 || diaDaSemana === 6 ? 'de segunda a sexta' : null;
  const so = semAcento(horario).match(/^nas (segunda|terca|quarta|quinta|sexta)/);
  return so && SO_NUM_DIA[so[1]][0] !== diaDaSemana ? `só às ${SO_NUM_DIA[so[1]][1]}` : null;
}
// Aberta ou fechada agora, pela lista. Só para o horário que diz os dias: o que não der para ler fica sem aviso.
const NOMES_DOS_DIAS: [RegExp, number][] = [[/segunda/, 1], [/terca/, 2], [/quarta/, 3], [/quinta/, 4], [/sexta/, 5], [/sabado/, 6], [/domingo/, 0]];
const escreveHora = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;
export function agoraNaUnidade(horario: string | null | undefined, dia: number, minutos: number) {
  if (!horario) return null;
  const t = semAcento(horario);
  if (t.startsWith('24 horas')) return { aberta: true, texto: '' }; // o próprio horário já diz, logo abaixo do aviso
  const hoje = t.split(/[.;]\s*/).flatMap((parte) => {
    const dias = /segunda a sexta/.test(parte) ? [1, 2, 3, 4, 5] : NOMES_DOS_DIAS.filter(([re]) => re.test(parte)).map(([, d]) => d);
    if (!dias.includes(dia)) return [];
    return [...parte.matchAll(/(\d+)h(\d+)? as (\d+)h(\d+)?/g)].map((m) => [+m[1] * 60 + +(m[2] ?? 0), +m[3] * 60 + +(m[4] ?? 0)]);
  }).sort((a, b) => a[0] - b[0]);
  if (!hoje.length) return null;
  // "13h às 17h" e o noturno "17h às 21h" são uma tarde só
  const trechos = hoje.reduce<number[][]>((l, x) => { const u = l[l.length - 1]; if (u && u[1] >= x[0]) u[1] = Math.max(u[1], x[1]); else l.push([...x]); return l; }, []);
  const agora = trechos.find(([a, b]) => minutos >= a && minutos < b);
  if (agora) return { aberta: true, texto: `Pela lista, aberta agora, até as ${escreveHora(agora[1])}.` };
  const depois = trechos.find(([a]) => a > minutos);
  return { aberta: false, texto: depois ? `Pela lista, fechada agora. Abre às ${escreveHora(depois[0])}.` : 'Pela lista, já fechou por hoje.' };
}
// A lista de junho de 2026 e a Carta de Serviços dizem coisas diferentes, e não dá para saber qual é a mais nova: o morador vê as duas.
export const CEO = 'centro-de-especialidades-odontologicas-do-crato';
export const PONTO_DO_LUGAR = new Map(UNIDADES.filter((u) => u.ponto).map((u) => [u.bairro, u.ponto!] as const));
export function outraFonte(u: Pick<Unidade, 'id' | 'tipo' | 'horario'>) {
  if (u.tipo === 'usf' && /8h às 14h/.test(u.horario ?? '')) return 'A Carta de Serviços da Prefeitura cita 7h30 às 17h para os postos.';
  // "Das 7h às 17h", sem dia: a ficha não dizia se está aberta, e o morador não sabia por quê
  if (u.horario && !/segunda|sexta|s[aá]bado|domingo|todos os dias|24 horas|diariamente/i.test(u.horario)) return 'A lista da Prefeitura não diz em que dias atende.';
  if (u.id === CEO) return 'A Carta de Serviços cita a urgência de dentista de segunda a sexta, das 17h às 21h, e no sábado, das 7h30 às 11h30.';
  if (u.id === 'centro-de-zoonoses' || u.id === 'nucleo-de-endemias') return 'A Carta de Serviços cita o endereço no bairro Palmeiral.';
  if (u.id === 'equipe-assistencial-de-cuidados-paliativos-centro-de-especialidades') return 'A Carta de Serviços cita o Ambulatório da Dor e Cuidados Paliativos no (88) 99208-1596.';
  if (u.id === 'caps-iii') return 'A Carta de Serviços cita a farmácia do CAPS na Rua Coronel Antônio Luiz, 1325, (88) 3521-2229.';
  return null;
}
// Quem responde por cada tipo de unidade (a pessoa não precisa saber a estrutura do SUS). Hospital: quem
// administra cada um ainda não foi conferido no CNES, então o primeiro é o 136, que encaminha ao responsável.
export const responsavelDaUnidade = (u: Unidade): OrgaoId[] =>
  u.esfera === 'consorcio' ? ['consorcio', 'sesa'] : u.tipo === 'hospital' ? ['sus136', 'saudeMunicipal']
    // a lista da Prefeitura dá um telefone só para os dois; a Carta de Serviços dá um para cada
    : u.tipo === 'vigilancia' ? [u.id === 'centro-de-zoonoses' ? 'zoonoses' : 'endemias', 'saudeMunicipal', 'ouvidoria'] : ['saudeMunicipal', 'ouvidoria'];
export const TIPOS_UNIDADE: Record<string, string> = {
  usf: 'Postos de saúde (USF)', especialidade: 'Centros e especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospitais', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
// o mesmo, no singular: acima do nome de UMA unidade
export const TIPO_UNIDADE: Record<string, string> = {
  usf: 'Posto de saúde (USF)', especialidade: 'Centro de especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospital', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
