import { acharBairro } from './bairros';
import { CITIES, CITY_IDS } from './cities';
import { norm, type Geocode } from './geocode';

// CEP → endereço (BrasilAPI) → coordenada da rua (Nominatim/OpenStreetMap).
// A BrasilAPI só devolve o centro da cidade, por isso a rua vem do Nominatim.
// ponytail: cache em memória por processo; trocar por tabela/KV quando houver mais de uma instância.
// Guarda também os CEPs inexistentes: sem isso, repetir um CEP inválido bate na API externa toda vez.
// Guarda por tempo limitado: um resultado SEM coordenada (Nominatim fora do ar na hora)
// não pode ficar preso para sempre, senão aquele CEP nunca mais marca o ponto na rua.
const cache = new Map<string, { em: number; valor: Geocode | CepError }>();
const CACHE_OK = 24 * 60 * 60 * 1000; // endereço com coordenada: um dia
const CACHE_PARCIAL = 10 * 60 * 1000; // sem coordenada ou com erro: dez minutos

function doCache(cep: string) {
  const g = cache.get(cep);
  if (!g) return null;
  const prazo = !isCepError(g.valor) && g.valor.precision === 'rua' ? CACHE_OK : CACHE_PARCIAL;
  if (Date.now() - g.em > prazo) {
    cache.delete(cep);
    return null;
  }
  return g.valor;
}
const guardar = <T extends Geocode | CepError>(cep: string, valor: T) => {
  // cheio: tira o mais antigo (o Map guarda a ordem de entrada). Esvaziar tudo deixava
  // qualquer um zerar o cache com 2 mil CEPs e jogar a carga nos serviços externos.
  if (cache.size >= 2000) cache.delete(cache.keys().next().value!);
  cache.set(cep, { em: Date.now(), valor });
  return valor;
};
const UA = 'AlertaCariri/0.1 (projeto de extensao universitaria; contato no README do repositorio)';

// O Nominatim permite no máximo uma consulta por segundo por aplicação.
// Respeitamos isso aqui; se a fila passar de 1,5 s, a consulta é pulada e cai no centro do bairro.
let nextNominatimAt = 0;
const NOMINATIM_INTERVAL = 1100;
const NOMINATIM_MAX_WAIT = 1500;

async function nominatimTurn(): Promise<boolean> {
  const wait = nextNominatimAt - Date.now();
  if (wait > NOMINATIM_MAX_WAIT) return false;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  nextNominatimAt = Date.now() + NOMINATIM_INTERVAL;
  return true;
}

export type CepError = { error: string; status: 400 | 404 | 502 };
export const isCepError = (x: Geocode | CepError): x is CepError => 'error' in x;

type BrasilApiCep = {
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  location?: { coordinates?: { longitude?: string; latitude?: string } };
};

export async function lookupCep(raw: string): Promise<Geocode | CepError> {
  const cep = raw.replace(/\D/g, '');
  if (!/^\d{8}$/.test(cep)) return { error: 'CEP inválido. Use os 8 números.', status: 400 };
  const hit = doCache(cep);
  if (hit) return hit;

  const r = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!r) return { error: 'Serviço de CEP indisponível agora.', status: 502 };
  if (r.status === 404) {
    // O CEP geral da cidade (63100-000) não existe na base: quem digita ele
    // trava aqui sem entender por quê. A mensagem precisa dizer o que fazer.
    const miss: CepError = { error: 'CEP não encontrado. Use o CEP da rua onde aconteceu, não o CEP geral da cidade.', status: 404 };
    return guardar(cep, miss);
  }
  if (!r.ok) return { error: 'Serviço de CEP indisponível agora.', status: 502 };
  // 200 com página de erro no corpo (proxy, manutenção): é falha do serviço, não 500 nosso
  const d = (await r.json().catch(() => null)) as BrasilApiCep | null;
  if (!d) return { error: 'Serviço de CEP indisponível agora.', status: 502 };

  const city = d.city ?? '';
  const cityId = CITY_IDS.find((id) => norm(CITIES[id].label) === norm(city)) ?? null;
  const bbox = cityId ? CITIES[cityId].bbox : null;
  const inside = (lng: number, lat: number) => !bbox || (lat >= bbox.minLat && lat <= bbox.maxLat && lng >= bbox.minLng && lng <= bbox.maxLng);

  let lng: number | null = null;
  let lat: number | null = null;
  let precision: Geocode['precision'] = null;

  if (d.street && city && (await nominatimTurn())) {
    const q = `${d.street}, ${city}, ${d.state ?? ''}, Brasil`;
    const found = (await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) },
    )
      .then((x) => (x.ok ? x.json() : []))
      .catch(() => [])) as { lat: string; lon: string }[];
    const n = found[0];
    if (n && inside(Number(n.lon), Number(n.lat))) {
      lng = Number(n.lon);
      lat = Number(n.lat);
      precision = 'rua';
    }
  }
  if (precision === null && cityId === 'crato') {
    const b = acharBairro(d.neighborhood ?? '');
    if (b) {
      [lng, lat] = b.center;
      precision = 'bairro';
    }
  }
  if (precision === null) {
    const c = d.location?.coordinates;
    const x = Number(c?.longitude);
    const y = Number(c?.latitude);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      lng = x;
      lat = y;
      precision = 'cidade';
    }
  }

  const out: Geocode = { cep, street: d.street ?? '', neighborhood: d.neighborhood ?? '', city, state: d.state ?? '', cityId, lng, lat, precision };
  return guardar(cep, out);
}
