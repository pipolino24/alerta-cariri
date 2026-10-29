// Mostra o que foi registrado no histórico de moderação, por tipo de ação.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-moderacao.mts
import { sql } from '../lib/db.ts';

try {
  const porAcao = await sql`select action, count(*)::int as n from moderation_log group by 1 order by 2 desc`;
  console.log('ações registradas:');
  for (const r of porAcao) console.log(`  ${r.action}: ${r.n}`);
  const [u] = await sql`select count(*)::int as n from moderation_log where admin_id is null`;
  console.log(`sem admin identificado: ${u.n}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
