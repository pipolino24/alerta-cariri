import { z } from 'zod';
import { BOLETIM_IDS, PERIOD_IDS, RELATION_IDS } from './categories';
import { AREAS, AREA_IDS, CATEGORIAS, COMUNICADO_IDS, MOTIVOS_NAO, RESPOSTAS_ORGAO, perguntasDe } from './areas';
import { unidadePorId } from './unidades-saude';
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

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const TRES = ['sim', 'nao', 'nao_sei'] as const;

export const reportInput = z
  .object({
    area: z.enum(AREA_IDS).default('seguranca'),
    city: z.enum(ACTIVE_CITY_IDS),
    // CEP obrigatório, salvo quando o lugar é uma unidade de saúde da lista (o ponto vem dela)
    cep: z
      .string()
      .transform((s) => s.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{8}$/, 'CEP inválido. Use os 8 números.'))
      .optional(),
    category: z.string().max(40),
    subtype: z.string().min(1).max(80),
    occurred_on: z.string().refine(dataReal, 'Data inválida'),
    period: z.enum(PERIOD_IDS).optional(),
    hora: z.string().regex(HORA, 'Hora inválida').optional(),
    neighborhood: z.string().trim().min(2).max(80),
    lat: z.number(),
    lng: z.number(),
    description: z.string().trim().max(2000),
    relation: z.enum(RELATION_IDS),
    police_report: z.enum(BOLETIM_IDS).optional(),
    comunicado: z.enum(COMUNICADO_IDS).optional(),
    ainda_acontece: z.enum(TRES).optional(),
    detalhes: z.record(z.string().max(40), z.string().max(120)).default({}),
    comunicacao: z
      .object({
        canal: z.string().max(40).optional(),
        protocolo: z.string().trim().max(40).regex(/^[\w./ -]*$/, 'Use só letras, números e - . /').optional(),
        resposta: z.enum(RESPOSTAS_ORGAO).optional(),
        motivo: z.enum(MOTIVOS_NAO).optional(),
      })
      .default({}),
    unidade: z.string().max(120).optional(),
    fotos: z.number().int().min(0).max(4).default(0),
    website: z.string().max(0).optional(), // honeypot anti-bot
    // com sessão aberta: false guarda o relato sem ligar à conta (celular dividido)
    vincular: z.boolean().optional(),
    device: clientSignals,
  })
  .superRefine((d, ctx) => {
    const erro = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    const cat = CATEGORIAS[d.category];
    if (!cat || cat.area !== d.area) erro('category', 'A categoria não pertence a esta área');
    else if (!cat.subtypes.some((s) => s.label === d.subtype)) erro('subtype', 'O tipo não pertence à categoria escolhida');
    const seg = d.area === 'seguranca';
    if (d.description.length < (seg ? 20 : 10)) erro('description', `Descreva com pelo menos ${seg ? 20 : 10} caracteres`);
    if (seg) {
      if (!d.police_report) erro('police_report', 'Diga se houve boletim de ocorrência.');
      if (!d.period) erro('period', 'Escolha o período do dia.');
      if (!d.cep) erro('cep', 'Informe o CEP do local.');
    } else {
      if (!d.comunicado) erro('comunicado', 'Diga se o problema foi comunicado a algum órgão.');
      if (!d.period && !d.hora) erro('hora', 'Informe a hora, mesmo aproximada.');
      const comUnidade = d.area === 'saude' && !!d.unidade && !!unidadePorId(d.unidade)?.ponto;
      if (!d.cep && !comUnidade) erro('cep', 'Informe o CEP do local.');
      // perguntas: só as da área e do tipo, com resposta da lista
      const validas = perguntasDe(d.area, d.subtype);
      for (const [k, v] of Object.entries(d.detalhes)) {
        const p = validas.find((q) => q.id === k);
        if (!p) erro(`detalhes.${k}`, 'Pergunta inválida');
        else if (p.tipo === 'opcao' && !p.opcoes?.includes(v)) erro(`detalhes.${k}`, 'Resposta inválida');
        else if (p.tipo === 'texto' && v.trim().length > 80) erro(`detalhes.${k}`, 'Resposta longa demais');
      }
      if (d.comunicacao.canal && !(AREAS[d.area].orgaos as readonly string[]).includes(d.comunicacao.canal) && d.comunicacao.canal !== 'outro') {
        erro('comunicacao.canal', 'Canal inválido');
      }
    }
    const b = CITIES[d.city].bbox;
    if (!(d.lat >= b.minLat && d.lat <= b.maxLat && d.lng >= b.minLng && d.lng <= b.maxLng)) erro('lat', 'O ponto marcado fica fora da cidade escolhida');
    if (!(d.occurred_on >= '2020-01-01' && d.occurred_on <= hojeNoCrato())) erro('occurred_on', 'Data fora do intervalo aceito');
  });

export type ReportInput = z.infer<typeof reportInput>;

// "Hoje" no Crato. O servidor roda em UTC: das 21h à meia-noite daqui ele já estava no dia seguinte.
export const hojeNoCrato = (deslocDias = 0) =>
  new Date(Date.now() + deslocDias * 86400_000).toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });

export const isIsoDate = (s: string | null): s is string => !!s && dataReal(s);

export function newProtocol() {
  return 'AC-' + crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
}
