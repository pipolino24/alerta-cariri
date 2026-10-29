// Confere como os campos jsonb estão gravados (objeto x texto).
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-json.mts
import postgres from 'postgres';

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 10 });

try {
  const rows = await sql`
    select protocol,
           jsonb_typeof(device) as tipo_device,
           jsonb_typeof(filter_issues) as tipo_filtro
    from reports order by created_at desc limit 5`;
  console.log('como está gravado hoje:');
  for (const r of rows) console.log(`  ${r.protocol} | device: ${r.tipo_device ?? '—'} | filter_issues: ${r.tipo_filtro ?? '—'}`);

  const [a] = await sql`select ${JSON.stringify({ a: 1 })}::jsonb as v, jsonb_typeof(${JSON.stringify({ a: 1 })}::jsonb) as tipo`;
  console.log(`\nJSON.stringify -> jsonb: tipo ${a.tipo}`);
  const [b] = await sql`select jsonb_typeof(${sql.json({ a: 1 })}) as tipo`;
  console.log(`sql.json        -> jsonb: tipo ${b.tipo}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
