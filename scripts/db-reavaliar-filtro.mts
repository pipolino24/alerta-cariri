// Passa o filtro atual sobre os relatos já publicados: útil depois de endurecer uma regra, para saber se algo saiu antes.
// Só lê. Imprime protocolo, data de envio e o tipo do problema; nunca o texto, para o terminal não virar outra cópia do dado.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-reavaliar-filtro.mts [dias]
import postgres from 'postgres';
import { filterText } from '../lib/content-filter.ts';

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
    return f.severity === 'ok' ? [] : [{ ...r, severity: f.severity, kinds: [...new Set(f.issues.map((i) => i.kind))].join(',') }];
  });
  const recusa = achados.filter((a) => a.severity === 'block');
  console.log(`relatos publicados nos últimos ${dias} dias: ${rows.length}`);
  console.log(`o filtro atual recusaria: ${recusa.length}; mandaria à moderação: ${achados.length - recusa.length}`);
  for (const a of recusa) console.log(`recusaria  ${a.protocol}  ${a.dia}  ${a.area}  ${a.kinds}`);
  for (const a of achados.filter((x) => x.severity !== 'block').slice(0, 40)) console.log(`moderação  ${a.protocol}  ${a.dia}  ${a.area}  ${a.kinds}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
