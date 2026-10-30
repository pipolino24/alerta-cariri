// A fila de denúncias é por relato, não por denúncia: o painel precisa saber a diferença.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-denuncias.mts
import { sql } from '../lib/db.ts';

try {
  const [r] = await sql`
    select
      (select count(*)::int from report_flags where resolved_at is null) as denuncias_abertas,
      (select count(distinct report_id)::int from report_flags where resolved_at is null) as relatos_a_decidir,
      (select max(n)::int from (
        select count(*)::int as n from report_flags where resolved_at is null group by report_id
      ) x) as maior_grupo`;
  console.log(`denúncias abertas       : ${r.denuncias_abertas}`);
  console.log(`relatos a decidir       : ${r.relatos_a_decidir}`);
  console.log(`maior grupo num relato  : ${r.maior_grupo}`);
  console.log(`cartões repetidos hoje  : ${r.denuncias_abertas - r.relatos_a_decidir}`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
