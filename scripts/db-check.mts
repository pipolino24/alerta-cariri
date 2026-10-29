// Verifica a conexão com o banco apontado por DATABASE_URL (ou o local) sem imprimir a senha.
// Uso: npm run db:check   (lê .env.local via --env-file)
import postgres from 'postgres';

const url = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
const host = (() => { try { return new URL(url).host; } catch { return '(url inválida)'; } })();
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 10 });

try {
  const [v] = await sql`select version()`;
  const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
  const [counts] = await sql`
    select (select count(*)::int from reports) as relatos,
           (select count(*)::int from admins) as admins,
           (select count(*)::int from profiles) as perfis`;
  const [ext] = await sql`select exists (select 1 from pg_extension where extname = 'postgis') as postgis`;
  console.log(`host: ${host}${supabase ? ' (Supabase)' : ' (local)'}`);
  console.log(`versão: ${String(v.version).split(' on ')[0]}`);
  console.log(`tabelas: ${tables.map((t) => t.table_name).join(', ')}`);
  console.log(`relatos: ${counts.relatos} · admins: ${counts.admins} · perfis: ${counts.perfis} · postgis: ${ext.postgis ? 'sim' : 'não'}`);
  console.log('db-check: ok');
} catch (e) {
  console.error(`db-check: falhou em ${host}: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
