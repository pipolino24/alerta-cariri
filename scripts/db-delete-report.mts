// Apaga um relato pelo protocolo, no banco apontado por DATABASE_URL.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-delete-report.mts AC-XXXXXXXX
import postgres from 'postgres';

const protocol = process.argv[2];
if (!protocol) {
  console.error('Informe o protocolo. Ex.: ... scripts/db-delete-report.mts AC-F4143F38');
  process.exit(1);
}

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 10 });

try {
  const rows = await sql`delete from reports where protocol = ${protocol} returning protocol`;
  console.log(rows.length ? `apagado: ${rows[0].protocol}` : `não encontrado: ${protocol}`);
  const [c] = await sql`select count(*)::int as n from reports`;
  console.log(`relatos no banco agora: ${c.n}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
