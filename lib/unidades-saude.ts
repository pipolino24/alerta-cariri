import lista from './unidades-saude.json';

// Unidades de saúde do Crato (lista da Prefeitura de 01/06/2026 + hospitais do CNES),
// gerada por scripts/gerar-unidades-saude.py. `ponto` só quando a coordenada é confiável.
export type Unidade = { id: string; nome: string; bairro: string; tipo: string; esfera: string; ponto: [number, number] | null };
export const UNIDADES = lista as Unidade[];
export const unidadePorId = (id: string) => UNIDADES.find((u) => u.id === id);
export const TIPOS_UNIDADE: Record<string, string> = {
  usf: 'Postos de saúde (USF)', especialidade: 'Centros e especialidades', caps: 'Saúde mental (CAPS)',
  hospital: 'Hospitais', vigilancia: 'Zoonoses e endemias', farmacia: 'Farmácia',
};
