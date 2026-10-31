import { z } from 'zod';

// Validação dos sinais do aparelho (ver lib/device.ts). Só servidor.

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
