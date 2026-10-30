// Mostra o que o público passa a ver se um admin reclassificar um relato sensível.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-sensivel-edicao.mts
import { sql } from '../lib/db.ts';

try {
  const [r] = await sql`
    select subtype, occurred_on::text as data_real,
           round(lat::numeric, 2)::text as lat_protegida,
           round(lat::numeric, 3)::text as lat_exposta,
           date_trunc('month', occurred_on)::date::text as data_protegida
    from reports
    where (category = 'sexual' or subtype in ('Feminicídio', 'Violência doméstica'))
      and status = 'publicado'
    limit 1`;
  if (!r) {
    console.log('nenhum relato sensível publicado para comparar');
  } else {
    console.log(`tipo: ${r.subtype}`);
    console.log(`  hoje o público vê : lat ${r.lat_protegida} (~1,1 km) · data ${r.data_protegida}`);
    console.log(`  se reclassificado : lat ${r.lat_exposta} (~110 m) · data ${r.data_real}`);
    console.log('  ou seja: a precisão do ponto cai de ~1,1 km para ~110 m e o dia exato aparece.');
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
