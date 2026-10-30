import { z } from 'zod';
import { BOLETIM_IDS, CATEGORIES, CATEGORY_IDS, PERIOD_IDS, RELATION_IDS } from './categories';
import { ACTIVE_CITY_IDS, CITIES } from './cities';
import { clientSignals } from './device';

z.config(z.locales.ptBR());

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export const reportInput = z
  .object({
    city: z.enum(ACTIVE_CITY_IDS),
    cep: z
      .string({ error: 'Informe o CEP do local.' })
      .transform((s) => s.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{8}$/, 'CEP inválido. Use os 8 números.')),
    category: z.enum(CATEGORY_IDS),
    subtype: z.string().min(1),
    occurred_on: z.string().regex(isoDate, 'Data inválida'),
    period: z.enum(PERIOD_IDS),
    neighborhood: z.string().trim().min(2).max(80),
    lat: z.number(),
    lng: z.number(),
    description: z.string().trim().min(20, 'Descreva com pelo menos 20 caracteres').max(2000),
    relation: z.enum(RELATION_IDS),
    police_report: z.enum(BOLETIM_IDS, { error: 'Diga se houve boletim de ocorrência.' }),
    website: z.string().max(0).optional(), // honeypot anti-bot
    device: clientSignals,
  })
  .refine((d) => CATEGORIES[d.category].subtypes.some((s) => s.label === d.subtype), {
    message: 'O tipo não pertence à categoria escolhida',
    path: ['subtype'],
  })
  .refine(
    (d) => {
      const b = CITIES[d.city].bbox;
      return d.lat >= b.minLat && d.lat <= b.maxLat && d.lng >= b.minLng && d.lng <= b.maxLng;
    },
    { message: 'O ponto marcado fica fora da cidade escolhida', path: ['lat'] },
  )
  .refine((d) => d.occurred_on >= '2020-01-01' && d.occurred_on <= new Date().toISOString().slice(0, 10), {
    message: 'Data fora do intervalo aceito',
    path: ['occurred_on'],
  });

export type ReportInput = z.infer<typeof reportInput>;

export const isIsoDate = (s: string | null): s is string => !!s && isoDate.test(s);

export function newProtocol() {
  return 'AC-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
}
