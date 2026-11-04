// ponytail: limite em memória por instância; trocar por KV/WAF quando houver mais de uma instância.
const buckets = new Map<string, number[]>();

export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now - v[v.length - 1] > windowMs) buckets.delete(k);
  // A tentativa recusada NÃO entra na contagem: senão quem apertou "Enviar" de novo
  // depois do 429 renovava a janela e ficava trancado muito além da hora prometida.
  if (recent.length >= max) {
    buckets.set(key, recent);
    return true;
  }
  recent.push(now);
  buckets.set(key, recent);
  return false;
}

// IP completo do pedido: é o que fica guardado no relato para apurar fraude.
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';

// Chave para CONTAR (limite, cota, denúncia). No IPv6 o provedor entrega um /64 inteiro
// a cada cliente e trocar de endereço dentro dele é de graça: três "pessoas" diferentes
// tiravam qualquer relato do ar. Aqui o /64 todo conta como um endereço só.
export function chaveIp(ip: string) {
  const semZona = ip.split('%')[0];
  if (!semZona.includes(':')) return semZona;
  if (semZona.includes('.')) return semZona.slice(semZona.lastIndexOf(':') + 1); // ::ffff:1.2.3.4
  const [cabeca, cauda] = semZona.split('::');
  const a = cabeca ? cabeca.split(':') : [];
  const b = cauda ? cauda.split(':') : [];
  const grupos = cauda === undefined ? a : [...a, ...new Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return grupos.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
export const clientKey = (req: Request) => chaveIp(clientIp(req));

// Rede do IP, mais larga que a chave: IPv4 /24 e IPv6 /48. Para decidir quantas pessoas
// DIFERENTES reportaram um relato, trocar de endereço dentro da mesma rede (modo avião,
// IPv4 e IPv6 da mesma casa) não pode virar outra pessoa.
export function redeIp(ip: string) {
  const k = chaveIp(ip);
  if (!k.includes(':')) return k.split('.').slice(0, 3).join('.') + '.0/24';
  return k.split(':').slice(0, 3).join(':') + '::/48';
}

// Hash curto da REDE do IP: um voto por casa, não por endereço (trocar de IP no 4G ou ligar o modo
// avião dentro da mesma operadora não vira outra pessoa). Limite: o IPv4 e o IPv6 do mesmo celular,
// ou o Wi-Fi de casa e o 4G, ainda contam como duas redes. Por isso os limiares que mudam o estado
// de um relato pedem 3 redes (votos, denúncias) e não 2.
// Fora do Brasil (VPN, servidor) não conta para votar nem confirmar: ver foraDoBrasil.
// Sem o sal, o código é um hash de texto conhecido e dá para refazer todos os IPv4 em minutos: em produção, melhor falhar.
function sal() {
  const s = process.env.IP_SALT;
  if (!s && process.env.VERCEL_ENV === 'production') throw new Error('IP_SALT não configurado');
  return s ?? 'alerta-cariri';
}
export const foraDoBrasil = (req: Request) => { const p = req.headers.get('x-vercel-ip-country'); return !!p && p !== 'BR'; };
export async function redeHash(ip: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rede:' + redeIp(ip) + sal()));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Hash curto do IP (do /64, no IPv6): detecta repetição sem guardar o IP em si.
export async function ipHash(ip: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(chaveIp(ip) + sal()));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
