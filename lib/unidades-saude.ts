import lista from './unidades-saude.json';
import type { OrgaoId } from './areas';

// Unidades de saúde do Crato (lista da Prefeitura de 01/06/2026 + hospitais do CNES),
// gerada por scripts/gerar-unidades-saude.py. `ponto` só quando a coordenada é confiável.
export type Unidade = { id: string; nome: string; bairro: string; tipo: string; esfera: string; ponto: [number, number] | null };
export const UNIDADES = lista as Unidade[];
export const unidadePorId = (id: string) => UNIDADES.find((u) => u.id === id);
// o relato guarda o nome da unidade (detalhes.unidade), não o id
export const unidadePorNome = (nome?: string) => (nome ? UNIDADES.find((u) => u.nome === nome) : undefined);
// Quem responde por cada tipo de unidade (a pessoa não precisa saber a estrutura do SUS).
export const responsavelDaUnidade = (u: Unidade): OrgaoId[] =>
  u.esfera === 'estadual' ? ['sesa', 'ceara155'] : u.tipo === 'hospital' ? ['saudeMunicipal', 'sus136'] : ['saudeMunicipal', 'ouvidoria'];
export const TIPOS_UNIDADE: Record<string, string> = {
  usf: 'Postos de saúde (USF)', especialidade: 'Centros e especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospitais', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
// o mesmo, no singular: acima do nome de UMA unidade
export const TIPO_UNIDADE: Record<string, string> = {
  usf: 'Posto de saúde (USF)', especialidade: 'Centro de especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospital', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
