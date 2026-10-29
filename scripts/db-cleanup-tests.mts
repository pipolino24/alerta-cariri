// Inspeciona e apaga relatos de teste (descrição contendo um marcador).
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-cleanup-tests.mts TESTE [--apagar]
import postgres from 'postgres';

const marker = process.argv[2];
const apply = process.argv.includes('--apagar');
if (!marker) {
  console.error('Informe o marcador. Ex.: ... scripts/db-cleanup-tests.mts TESTE --apagar');
  process.exit(1);
}

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 10 });
const like = `%${marker}%`;

try {
  const rows = await sql`select protocol, status, ip, device, left(description, 40) as trecho from reports where description ilike ${like} order by created_at`;
  console.log(`encontrados: ${rows.length}`);
  for (const r of rows) console.log(`  ${r.protocol} | ${r.status.padEnd(9)} | ip ${r.ip ?? '—'} | aparelho: ${r.device ? Object.keys(r.device).join(',') : '—'}`);
  if (apply && rows.length) {
    const del = await sql`delete from reports where description ilike ${like} returning protocol`;
    console.log(`apagados: ${del.length}`);
  } else if (rows.length) {
    console.log('(nada apagado; use --apagar para remover)');
  }
  const [c] = await sql`select count(*)::int as n from reports`;
  console.log(`relatos no banco: ${c.n}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
