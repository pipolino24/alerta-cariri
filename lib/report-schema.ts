import { z } from 'zod';
import { BOLETIM_IDS, PERIOD_IDS, RELATION_IDS } from './categories';
import { AREAS, AREA_IDS, CATEGORIAS, COMUNICADO_IDS, DIAS_SERVICO, MOTIVOS_NAO, RESPOSTAS_ORGAO, perguntasDe } from './areas';
import { unidadePorId } from './unidades-saude';
import { ACTIVE_CITY_IDS, CITIES, hojeNoCrato, horaNoCrato } from './cities';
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
    // CEP obrigatório, salvo quando o lugar é uma unidade de saúde da lista
    cep: z
      .string()
      .transform((s) => s.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{8}$/, 'CEP inválido. Use os 8 números.'))
      .optional(),
    // Não sabe o CEP (sítio, rua sem CEP próprio): o ponto marcado no mapa basta, e uma pessoa confere antes de publicar
    sem_cep: z.literal(true).optional(),
    // identifica este envio: repetir depois de a resposta se perder não cria outro relato
    envio: z.string().min(8).max(60).optional(),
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
      if (!d.cep && !d.sem_cep) erro('cep', 'Informe o CEP do local.');
    } else {
      if (!d.comunicado) erro('comunicado', 'Diga se o problema foi comunicado a algum órgão.');
      if (!d.period && !d.hora) erro('hora', 'Informe a hora, mesmo aproximada.');
      const comUnidade = d.area === 'saude' && !!d.unidade && !!unidadePorId(d.unidade);
      if (!d.cep && !comUnidade && !d.sem_cep) erro('cep', 'Informe o CEP do local.');
      // perguntas: só as da área e do tipo, com resposta da lista
      const validas = perguntasDe(d.area, d.subtype);
      for (const [k, v] of Object.entries(d.detalhes)) {
        const p = validas.find((q) => q.id === k);
        if (!p) erro(`detalhes.${k}`, 'Pergunta inválida');
        else if (p.tipo === 'opcao' && !p.opcoes?.includes(v)) erro(`detalhes.${k}`, 'Resposta inválida');
        else if (p.tipo === 'texto' && v.trim().length > 80) erro(`detalhes.${k}`, 'Resposta longa demais');
        else if (p.formato && v.trim() && !p.formato.padrao.test(v.trim())) erro(`detalhes.${k}`, p.formato.erro);
      }
      if (d.comunicacao.canal && !(AREAS[d.area].orgaos as readonly string[]).includes(d.comunicacao.canal) && d.comunicacao.canal !== 'outro') {
        erro('comunicacao.canal', 'Canal inválido');
      }
    }
    const b = CITIES[d.city].bbox;
    if (!(d.lat >= b.minLat && d.lat <= b.maxLat && d.lng >= b.minLng && d.lng <= b.maxLng)) erro('lat', 'O ponto marcado fica fora da cidade escolhida');
    // serviço: até 60 dias atrás. "Há quanto tempo está assim" soma a partir da data do relato; com a data
    // recuada até quando o problema começou, o tempo contava duas vezes (e a turma de 2025 ficava no topo)
    if (!(d.occurred_on >= (seg ? '2020-01-01' : hojeNoCrato(-DIAS_SERVICO)) && d.occurred_on <= hojeNoCrato())) {
      erro('occurred_on', seg ? 'Data fora do intervalo aceito' : `Relate o que aconteceu nos últimos ${DIAS_SERVICO} dias`);
    }
    // às 00:10, a falta das 23:50 de ontem com a data de hoje aparecia como "hoje, às 23:50", 23 horas antes
    if (d.hora && d.occurred_on === hojeNoCrato() && d.hora > horaNoCrato()) erro('hora', 'Essa hora ainda não chegou. Se foi ontem, mude a data.');
  });

export type ReportInput = z.infer<typeof reportInput>;

export { hojeNoCrato };

export const isIsoDate = (s: string | null): s is string => !!s && dataReal(s);

// O protocolo é a única chave de quem relatou sem conta: 12 caracteres (48 bits) não se acham no chute.
export function newProtocol() {
  return 'AC-' + crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
}
