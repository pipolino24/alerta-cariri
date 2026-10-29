import type { CityId } from './cities';

export type Geocode = {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  cityId: CityId | null;
  lng: number | null;
  lat: number | null;
  precision: 'rua' | 'bairro' | 'cidade' | null;
};

// Compara nomes ignorando acentos e caixa ("Gisélia Pinheiro" = "giselia pinheiro").
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
