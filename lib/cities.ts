// Região do Cariri. Nesta fase só o Crato recebe relatos; as demais aparecem como "em breve".
// Centros e caixas aproximados (lng, lat); refinar quando cada cidade for ativada.
export const CITIES = {
  crato: {
    label: 'Crato',
    active: true,
    center: [-39.4094, -7.2343] as [number, number],
    bbox: { minLat: -7.6, maxLat: -6.9, minLng: -39.8, maxLng: -39.1 },
  },
  juazeiro: {
    label: 'Juazeiro do Norte',
    active: false,
    center: [-39.3153, -7.2131] as [number, number],
    bbox: { minLat: -7.45, maxLat: -7.05, minLng: -39.5, maxLng: -39.15 },
  },
  barbalha: {
    label: 'Barbalha',
    active: false,
    center: [-39.3028, -7.3054] as [number, number],
    bbox: { minLat: -7.55, maxLat: -7.15, minLng: -39.5, maxLng: -39.1 },
  },
} as const;

export type CityId = keyof typeof CITIES;
export const CITY_IDS = Object.keys(CITIES) as CityId[];
export const ACTIVE_CITY_IDS = CITY_IDS.filter((id) => CITIES[id].active);
export const ACTIVE_CITY = 'crato' as const;
export const CITY = CITIES[ACTIVE_CITY];
