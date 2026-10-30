// Lista os relatos que NÃO são de demonstração, para achar sobra de teste.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-nao-demo.mts
import { sql } from '../lib/db.ts';

try {
  const linhas = await sql`
    select protocol, status, category, subtype, neighborhood, police_report,
           created_at::text as criado, left(description, 60) as inicio
    from reports where protocol not like 'AC-DEMO%' order by created_at desc`;
  console.log(`relatos fora da demonstração: ${linhas.length}`);
  for (const r of linhas) {
    console.log(`  ${r.protocol} | ${r.status} | ${r.subtype} | ${r.criado.slice(0, 16)} | ${r.inicio}`);
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
