import { z } from 'zod';

// Sinais do aparelho de quem envia um relato ou uma denúncia.
// Finalidade: apurar relato falso, abuso e envio em massa. Fica em coluna privada,
// nunca aparece no mapa, e só a administração vê. Precisa estar na política de privacidade.
// ponytail: só sinais que o navegador entrega de bom grado; sem canvas, áudio ou bateria,
// que são impressão digital invasiva, muitas vezes bloqueada e difícil de justificar.

const texto = (max: number) => z.string().trim().max(max).optional();

export const clientSignals = z
  .object({
    tela: texto(24), // 1170x2532
    janela: texto(24),
    pixelRatio: z.number().min(0).max(10).optional(),
    fuso: texto(60),
    idiomas: texto(120),
    plataforma: texto(60),
    marcas: texto(160), // navegador e versão, via User-Agent Client Hints
    movel: z.boolean().optional(),
    toque: z.number().int().min(0).max(32).optional(),
    nucleos: z.number().int().min(0).max(256).optional(),
    memoria: z.number().min(0).max(128).optional(),
    conexao: texto(24),
    cookies: z.boolean().optional(),
  })
  .strict()
  .optional();

export type ClientSignals = z.infer<typeof clientSignals>;

// Roda no navegador, no momento do envio.
export function coletarDoNavegador(): NonNullable<ClientSignals> {
  const n = navigator as Navigator & {
    userAgentData?: { brands?: { brand: string; version: string }[]; mobile?: boolean; platform?: string };
    deviceMemory?: number;
    connection?: { effectiveType?: string };
  };
  const corta = (s: string | undefined, max: number) => (s ? s.slice(0, max) : undefined);
  return {
    tela: `${screen.width}x${screen.height}`,
    janela: `${window.innerWidth}x${window.innerHeight}`,
    pixelRatio: Math.round((window.devicePixelRatio ?? 1) * 100) / 100,
    fuso: corta(Intl.DateTimeFormat().resolvedOptions().timeZone, 60),
    idiomas: corta(navigator.languages?.join(','), 120),
    plataforma: corta(n.userAgentData?.platform ?? navigator.platform, 60),
    marcas: corta(n.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(', '), 160),
    movel: n.userAgentData?.mobile,
    toque: navigator.maxTouchPoints ?? 0,
    nucleos: navigator.hardwareConcurrency,
    memoria: n.deviceMemory,
    conexao: corta(n.connection?.effectiveType, 24),
    cookies: navigator.cookieEnabled,
  };
}

// Sinais que vêm nos cabeçalhos do pedido, sem depender do navegador colaborar.
// A Vercel acrescenta a localização aproximada do IP.
export function sinaisDoServidor(req: Request) {
  const h = (nome: string, max = 300) => req.headers.get(nome)?.slice(0, max) ?? undefined;
  const geo = [h('x-vercel-ip-city', 80), h('x-vercel-ip-country-region', 20), h('x-vercel-ip-country', 8)].filter(Boolean).join('/');
  return {
    navegador: h('user-agent'),
    idiomaPedido: h('accept-language', 120),
    origemLocal: geo || undefined,
    latIp: h('x-vercel-ip-latitude', 20),
    lngIp: h('x-vercel-ip-longitude', 20),
    provedor: h('x-vercel-ip-as-number', 20),
    recebidoEm: new Date().toISOString(),
  };
}

export const montarDispositivo = (req: Request, cliente: ClientSignals) => ({ ...sinaisDoServidor(req), ...(cliente ?? {}) });
