import { z } from 'zod';

// Sinais do aparelho de quem envia um relato ou uma denúncia.
// Finalidade: apurar relato falso, abuso e envio em massa. Fica em coluna privada,
// nunca aparece no mapa, e só a administração vê. Está descrito na política de privacidade.
//
// Limite que este arquivo respeita de propósito: só sinais que o navegador entrega de
// bom grado. Sem canvas, áudio ou bateria, que são impressão digital invasiva, muitas
// vezes bloqueada e difícil de justificar perante a LGPD. A localização GPS só entra
// quando a própria pessoa toca em "Estou no local" e o navegador pede permissão.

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
    // Client Hints de alta entropia (Chrome, Edge, Android): modelo e versão do sistema
    modelo: texto(80), // ex.: SM-A515F
    sistemaVersao: texto(40), // ex.: 14.0.0
    arquitetura: texto(20),
    versaoCompleta: texto(200),
    // sinais de fraude
    automatizado: z.boolean().optional(), // navigator.webdriver: Selenium, Puppeteer
    tempoNoFormulario: z.number().int().min(0).max(86_400_000).optional(), // ms
    origem: texto(200), // de onde a pessoa chegou (só a origem, sem caminho)
    pontoPor: z.enum(['gps', 'cep', 'mapa']).optional(),
    // GPS só quando a pessoa usou "Estou no local"
    gps: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        precisao: z.number().min(0).max(1_000_000),
        dentroDaCidade: z.boolean(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .optional();

export type ClientSignals = z.infer<typeof clientSignals>;

type NavegadorComDicas = Navigator & {
  userAgentData?: {
    brands?: { brand: string; version: string }[];
    mobile?: boolean;
    platform?: string;
    getHighEntropyValues?: (h: string[]) => Promise<Record<string, unknown>>;
  };
  deviceMemory?: number;
  connection?: { effectiveType?: string };
};
const corta = (s: unknown, max: number) => (typeof s === 'string' && s ? s.slice(0, max) : undefined);

// Roda no navegador, no momento do envio. Síncrona: serve para a denúncia do popup.
export function coletarDoNavegador(): NonNullable<ClientSignals> {
  const n = navigator as NavegadorComDicas;
  let origem: string | undefined;
  try {
    origem = document.referrer ? new URL(document.referrer).origin : undefined;
  } catch {
    origem = undefined;
  }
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
    automatizado: navigator.webdriver === true,
    origem: corta(origem, 200),
  };
}

// Versão completa, para o relato: acrescenta modelo do aparelho e versão do sistema.
// Esses dados só vêm se pedidos, e só em navegadores de base Chromium; no iPhone e no
// Firefox o pedido não existe e o resto segue normalmente. Tempo máximo de espera curto
// para nunca atrasar o envio.
export async function coletarDoNavegadorCompleto(extra: Partial<NonNullable<ClientSignals>> = {}) {
  const base = coletarDoNavegador();
  const n = navigator as NavegadorComDicas;
  let dicas: Record<string, unknown> = {};
  try {
    const pedido = n.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion', 'architecture', 'bitness', 'fullVersionList']);
    if (pedido) {
      dicas = (await Promise.race([pedido, new Promise<Record<string, unknown>>((r) => setTimeout(() => r({}), 400))])) ?? {};
    }
  } catch {
    dicas = {};
  }
  const lista = Array.isArray(dicas.fullVersionList)
    ? (dicas.fullVersionList as { brand: string; version: string }[]).map((b) => `${b.brand} ${b.version}`).join(', ')
    : undefined;
  return {
    ...base,
    modelo: corta(dicas.model, 80),
    sistemaVersao: corta(dicas.platformVersion, 40),
    arquitetura: corta([dicas.architecture, dicas.bitness].filter(Boolean).join('/'), 20),
    versaoCompleta: corta(lista, 200),
    ...extra,
  } satisfies NonNullable<ClientSignals>;
}

// Sinais que vêm nos cabeçalhos do pedido, sem depender do navegador colaborar.
// A Vercel acrescenta a localização aproximada do IP.
export function sinaisDoServidor(req: Request) {
  const h = (nome: string, max = 300) => {
    const v = req.headers.get(nome)?.slice(0, max);
    if (!v) return undefined;
    // a cidade vem codificada quando tem acento ("S%C3%A3o%20Paulo")
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  };
  const geo = [h('x-vercel-ip-city', 80), h('x-vercel-ip-country-region', 20), h('x-vercel-ip-country', 8)].filter(Boolean).join('/');
  return {
    navegador: h('user-agent'),
    idiomaPedido: h('accept-language', 120),
    origemLocal: geo || undefined,
    paisIp: h('x-vercel-ip-country', 8),
    cepIp: h('x-vercel-ip-postal-code', 20),
    fusoIp: h('x-vercel-ip-timezone', 60),
    latIp: h('x-vercel-ip-latitude', 20),
    lngIp: h('x-vercel-ip-longitude', 20),
    provedor: h('x-vercel-ip-as-number', 20),
    // a cadeia inteira revela proxy ou VPN que repassou o pedido
    cadeiaIp: h('x-forwarded-for', 200),
    recebidoEm: new Date().toISOString(),
  };
}

// Sinais de fraude calculados no servidor, a partir do que chegou. Aparecem no
// painel como alerta; dois deles (robô e envio rápido demais) seguram o relato.
export function alertasDeFraude(d: ReturnType<typeof sinaisDoServidor> & NonNullable<ClientSignals>) {
  const a: string[] = [];
  if (d.automatizado) a.push('navegador automatizado (robô)');
  if (typeof d.tempoNoFormulario === 'number' && d.tempoNoFormulario < 8000) a.push('formulário preenchido em menos de 8 segundos');
  if (d.paisIp && d.paisIp !== 'BR') a.push(`IP fora do Brasil (${d.paisIp})`);
  if (d.fuso && d.fusoIp && d.fuso !== d.fusoIp && !(d.fuso.startsWith('America/') && d.fusoIp.startsWith('America/'))) {
    a.push(`fuso do aparelho (${d.fuso}) diferente do fuso do IP (${d.fusoIp})`);
  }
  if (d.gps && !d.gps.dentroDaCidade) a.push('GPS do aparelho fora da cidade do relato');
  return a;
}

// Os dois sinais que não deixam o relato ir direto para o mapa.
export const exigeRevisao = (d: NonNullable<ClientSignals>) =>
  d.automatizado === true || (typeof d.tempoNoFormulario === 'number' && d.tempoNoFormulario < 8000);

// Identificador do aparelho: resumo dos sinais estáveis, para ligar relatos do mesmo
// aparelho que chegaram por IPs diferentes. É dado pessoal derivado do que já se
// coleta, guardado só para o painel.
export async function aparelhoHash(d: ReturnType<typeof sinaisDoServidor> & NonNullable<ClientSignals>) {
  const partes = [d.navegador, d.modelo, d.plataforma, d.sistemaVersao, d.tela, d.pixelRatio, d.fuso, d.idiomas, d.nucleos, d.memoria];
  if (partes.filter((p) => p !== undefined && p !== '').length < 4) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(partes.join('|')));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function montarDispositivo(req: Request, cliente: ClientSignals) {
  const d = { ...sinaisDoServidor(req), ...(cliente ?? {}) };
  const alertas = alertasDeFraude(d);
  // O formulário do site sempre manda os sinais do navegador. Pedido sem eles veio
  // de script chamando a API direto.
  if (!cliente) alertas.unshift('enviado sem passar pelo formulário do site');
  return { ...d, alertas };
}
