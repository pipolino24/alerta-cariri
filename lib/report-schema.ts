import { z } from 'zod';
import { BOLETIM_IDS, CATEGORIES, CATEGORY_IDS, PERIOD_IDS, RELATION_IDS } from './categories';
import { ACTIVE_CITY_IDS, CITIES } from './cities';
import { clientSignals } from './device-schema';

z.config(z.locales.ptBR());

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
// AAAA-MM-DD que existe no calendário. Só a regex deixava passar 2026-02-30, que
// o Postgres recusa e a rota devolvia 500.
const dataReal = (s: string) => {
  if (!isoDate.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`); // NaN para mês 13, dia 32…: toISOString lançaria e viraria 500
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(s);
};

export const reportInput = z
  .object({
    city: z.enum(ACTIVE_CITY_IDS),
    cep: z
      .string({ error: 'Informe o CEP do local.' })
      .transform((s) => s.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{8}$/, 'CEP inválido. Use os 8 números.')),
    category: z.enum(CATEGORY_IDS),
    subtype: z.string().min(1),
    occurred_on: z.string().refine(dataReal, 'Data inválida'),
    period: z.enum(PERIOD_IDS),
    neighborhood: z.string().trim().min(2).max(80),
    lat: z.number(),
    lng: z.number(),
    description: z.string().trim().min(20, 'Descreva com pelo menos 20 caracteres').max(2000),
    relation: z.enum(RELATION_IDS),
    police_report: z.enum(BOLETIM_IDS, { error: 'Diga se houve boletim de ocorrência.' }),
    website: z.string().max(0).optional(), // honeypot anti-bot
    // com sessão aberta: false guarda o relato sem ligar à conta (celular dividido)
    vincular: z.boolean().optional(),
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
  .refine((d) => d.occurred_on >= '2020-01-01' && d.occurred_on <= hojeNoCrato(), {
    message: 'Data fora do intervalo aceito',
    path: ['occurred_on'],
  });

export type ReportInput = z.infer<typeof reportInput>;

// "Hoje" no Crato. O servidor roda em UTC: das 21h à meia-noite daqui ele já estava no dia seguinte.
export const hojeNoCrato = (deslocDias = 0) =>
  new Date(Date.now() + deslocDias * 86400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });

export const isIsoDate = (s: string | null): s is string => !!s && dataReal(s);

export function newProtocol() {
  return 'AC-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
}
