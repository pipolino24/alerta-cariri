// Verifica a conexão com o banco apontado por DATABASE_URL (ou o local) sem imprimir a senha.
// Uso: npm run db:check   (lê .env.local via --env-file)
// usa a mesma conexão do site, para conferir o que vale de verdade em produção
import { sql } from '../lib/db.ts';

const url = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
const host = (() => { try { return new URL(url).host; } catch { return '(url inválida)'; } })();
const supabase = /supabase\.(co|com)/.test(url);

try {
  const [v] = await sql`select version()`;
  const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`;
  const [counts] = await sql`
    select (select count(*)::int from reports) as relatos,
           (select count(*)::int from admins) as admins,
           (select count(*)::int from profiles) as perfis`;
  const [ext] = await sql`select exists (select 1 from pg_extension where extname = 'postgis') as postgis`;
  // trava de segurança: consulta pendurada se derruba sozinha em vez de prender o pool
  const [tempo] = await sql`show statement_timeout`;
  // o gatilho que cria o perfil no cadastro (migração 0006): sem ele a aba Pessoas fica vazia
  const [gat] = await sql`
    select coalesce((select tgenabled from pg_trigger where tgname = 'criar_perfil_apos_cadastro' and not tgisinternal), 'x') as estado`;
  console.log(`host: ${host}${supabase ? ' (Supabase)' : ' (local)'}`);
  console.log(`versão: ${String(v.version).split(' on ')[0]}`);
  console.log(`tabelas: ${tables.map((t) => t.table_name).join(', ')}`);
  console.log(`relatos: ${counts.relatos} · admins: ${counts.admins} · perfis: ${counts.perfis} · postgis: ${ext.postgis ? 'sim' : 'não'}`);
  console.log(`statement_timeout: ${tempo.statement_timeout}`);
  console.log(`perfil no cadastro: ${gat.estado === 'O' ? 'ativo' : gat.estado === 'x' ? 'FALTANDO (aplique db/migrations/0006_perfil_no_cadastro.sql)' : `desativado (${gat.estado})`}`);
  console.log('db-check: ok');
} catch (e) {
  console.error(`db-check: falhou em ${host}: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
