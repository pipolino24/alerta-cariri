// ponytail: limite em memória por instância; trocar por KV/WAF quando houver mais de uma instância.
const buckets = new Map<string, number[]>();

export function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now - v[v.length - 1] > windowMs) buckets.delete(k);
  return recent.length > max;
}

export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';

// Hash curto do IP: permite detectar repetição sem guardar o IP em si.
export async function ipHash(ip: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + (process.env.IP_SALT ?? 'alerta-cariri')));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
