// Aplica um arquivo .sql no banco apontado por DATABASE_URL.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-migrate.mts db/migrations/0004_denuncias_unicas.sql
import { readFileSync } from 'node:fs';
import postgres from 'postgres';

const file = process.argv[2];
if (!file) {
  console.error('Informe o arquivo .sql.');
  process.exit(1);
}

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 15 });

try {
  await sql.unsafe(readFileSync(file, 'utf8'));
  console.log(`aplicado: ${file}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
