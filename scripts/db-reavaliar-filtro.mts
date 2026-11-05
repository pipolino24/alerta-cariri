// Passa o filtro atual sobre os relatos já publicados: útil depois de endurecer uma regra, para saber se algo saiu antes.
// Só lê. Imprime protocolo, data de envio e o tipo do problema; nunca o texto, para o terminal não virar outra cópia do dado.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-reavaliar-filtro.mts [dias]
import postgres from 'postgres';
import { beneficioDeAlguem, casaDaVitima, deficienciaOuDoenca, faccao, sinalDoCorpo, apontaDeAlguem, apontaDono, acusaCargo, apontaCasa, apontaCasaNaRua, apontaCondutor, apontaFerido, apontaVitima, apontaPessoaNaEscola, apontaProfissional, apontaProfissionalNaEscola, apontaTrabalhador, citaServidor, condicaoDeSaude, filterText, trabalhaNaObra } from '../lib/content-filter.ts';

// As regras de cada área, as mesmas da API: sem elas, "o professor passa a mão nas meninas" não aparece aqui.
const POR_AREA: Record<string, ((t: string) => string | boolean)[]> = {
  educacao: [apontaProfissionalNaEscola, apontaPessoaNaEscola, condicaoDeSaude, apontaDono, apontaDeAlguem],
  saude: [condicaoDeSaude, apontaProfissional],
  obras: [trabalhaNaObra, apontaCasa, apontaDono, apontaDeAlguem],
  outros: [citaServidor, beneficioDeAlguem, deficienciaOuDoenca],
  ruas: [apontaFerido, apontaCasaNaRua, apontaCondutor],
  seguranca: [apontaFerido, apontaCasa, apontaVitima, casaDaVitima, sinalDoCorpo, faccao],
  agua: [apontaCasa, apontaTrabalhador],
  esgoto: [apontaCasa, apontaTrabalhador],
  limpeza: [apontaCasa, apontaTrabalhador],
  iluminacao: [apontaCasa, apontaTrabalhador],
  ambiente: [apontaCasa],
};

const dias = Number(process.argv[2] ?? 30);
const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 15 });

try {
  const rows = await sql<{ protocol: string; dia: string; area: string; public_summary: string }[]>`
    select protocol, created_at::date::text as dia, area, public_summary
    from reports
    where status = 'publicado' and created_at > now() - make_interval(days => ${dias}) and public_summary is not null
    order by created_at desc`;
  const achados = rows.flatMap((r) => {
    const f = filterText(r.public_summary);
    const regras = [...(POR_AREA[r.area] ?? []), acusaCargo].filter((regra) => regra(r.public_summary)).map((regra) => regra.name);
    if (f.severity === 'ok' && !regras.length) return [];
    return [{ ...r, severity: f.severity, kinds: [...new Set(f.issues.map((i) => i.kind)), ...regras].join(',') }];
  });
  // os de demonstração não vieram de ninguém: só a contagem, para não esconder os reais no limite da lista
  const demo = achados.filter((a) => a.protocol.startsWith('AC-DEMO')).length;
  const reais = achados.filter((a) => !a.protocol.startsWith('AC-DEMO'));
  const recusa = reais.filter((a) => a.severity === 'block');
  console.log(`relatos publicados nos últimos ${dias} dias: ${rows.length}`);
  console.log(`de demonstração com alerta: ${demo}`);
  console.log(`reais: o filtro atual recusaria ${recusa.length}; mandaria à moderação ${reais.length - recusa.length}`);
  for (const a of recusa) console.log(`recusaria  ${a.protocol}  ${a.dia}  ${a.area}  ${a.kinds}`);
  for (const a of reais.filter((x) => x.severity !== 'block').slice(0, 40)) console.log(`moderação  ${a.protocol}  ${a.dia}  ${a.area}  ${a.kinds}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
