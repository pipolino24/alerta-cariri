import postgres from 'postgres';

// Sem DATABASE_URL usa o Postgres local de desenvolvimento.
// Com a URL do Supabase (pooler.supabase.com): SSL obrigatório e sem prepared statements,
// porque o pooler em modo transação não os suporta. `max` baixo: cada instância abre poucas conexões.
const url = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
const supabase = /supabase\.(co|com)/.test(url);

export const sql = postgres(url, {
  max: 5,
  ssl: supabase ? 'require' : undefined,
  prepare: !supabase,
  connect_timeout: 10,
});
