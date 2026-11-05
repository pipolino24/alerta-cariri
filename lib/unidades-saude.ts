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
export const unidadePorNome = (nome?: string) => (nome ? UNIDADES.find((u) => semAcento(u.nome) === semAcento(nome.trim())) : undefined);
// Busca: cada palavra tem de aparecer no nome ou no bairro, em qualquer ordem. "Posto", "PSF" e "de" não
// filtram: "posto vila alta" tem de achar a "USF Vila Alta". (Antes, a frase inteira tinha de aparecer.)
const NAO_FILTRA = new Set('posto psf ubs usf unidade saude crato de da do das dos'.split(' '));
// "muriti 2" e "Muriti II", "doutor ailton" e "Dr. Ailton", "ponta-da-serra", "grangeiro" e "granjeiro": sem resultado, o formulário mandava ao CEP e o relato perdia a unidade
const ROMANO: Record<string, string> = { 1: 'i', 2: 'ii', 3: 'iii', 4: 'iv', 5: 'v' };
const paraBusca = (t: string) => semAcento(t).replace(/-/g, ' ').replace(/\b(?:doutora?|dra?)\b\.?/g, 'dr').replace(/\b[1-5]\b/g, (n) => ROMANO[n]).replace(/g(?=[ei])/g, 'j').replace(/z/g, 's');
export const buscaUnidade = (texto: string) => {
  const palavras = paraBusca(texto).split(/\s+/).filter((p) => p && !NAO_FILTRA.has(p));
  return (u: Unidade) => { const alvo = paraBusca(`${u.nome} ${u.bairro}${u.esfera === 'consorcio' ? ' aderson tavares bezerra' : ''}`); return palavras.every((p) => alvo.includes(p)); };
};
// Só o que a lista permite afirmar: fim de semana em quem atende "de segunda a sexta", e o dia errado em quem atende num dia só.
const SO_NUM_DIA: Record<string, [number, string]> = { segunda: [1, 'segundas'], terca: [2, 'terças'], quarta: [3, 'quartas'], quinta: [4, 'quintas'], sexta: [5, 'sextas'] };
export function fechadoHoje(horario: string | null | undefined, diaDaSemana: number) {
  if (!horario) return null;
  if (/^De segunda a sexta/.test(horario) && !/s[áa]bado|domingo/.test(horario)) return diaDaSemana === 0 || diaDaSemana === 6 ? 'de segunda a sexta' : null;
  const so = semAcento(horario).match(/^nas (segunda|terca|quarta|quinta|sexta)/);
  return so && SO_NUM_DIA[so[1]][0] !== diaDaSemana ? `só às ${SO_NUM_DIA[so[1]][1]}` : null;
}
// Quem responde por cada tipo de unidade (a pessoa não precisa saber a estrutura do SUS). Hospital: quem
// administra cada um ainda não foi conferido no CNES, então o primeiro é o 136, que encaminha ao responsável.
export const responsavelDaUnidade = (u: Unidade): OrgaoId[] =>
  u.esfera === 'consorcio' ? ['consorcio', 'sesa'] : u.tipo === 'hospital' ? ['sus136', 'saudeMunicipal'] : ['saudeMunicipal', 'ouvidoria'];
export const TIPOS_UNIDADE: Record<string, string> = {
  usf: 'Postos de saúde (USF)', especialidade: 'Centros e especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospitais', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
// o mesmo, no singular: acima do nome de UMA unidade
export const TIPO_UNIDADE: Record<string, string> = {
  usf: 'Posto de saúde (USF)', especialidade: 'Centro de especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospital', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
