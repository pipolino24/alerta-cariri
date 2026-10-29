// Confere se relatos sensíveis somem do mapa nos recortes curtos de data.
// A view arredonda occurred_on para o dia 1º do mês; se o filtro usar essa coluna,
// o relato fica fora da janela.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-sensiveis.mts
import { sql } from '../lib/db.ts';

try {
  const [r] = await sql`
    select
      (select count(*)::int from reports
        where status = 'publicado' and city = 'crato'
          and (category = 'sexual' or subtype in ('Feminicídio', 'Violência doméstica'))
          and occurred_on between current_date - 7 and current_date) as sensiveis_7d_reais,
      (select count(*)::int from public_reports
        where city = 'crato'
          and occurred_on between current_date - 7 and current_date
          and category = 'sexual') as sexual_7d_na_view,
      (select count(*)::int from reports
        where status = 'publicado' and city = 'crato'
          and (category = 'sexual' or subtype in ('Feminicídio', 'Violência doméstica'))
          and occurred_on between current_date - 30 and current_date) as sensiveis_30d_reais`;
  console.log('sensíveis de verdade nos últimos 7 dias :', r.sensiveis_7d_reais);
  console.log('sexual que a view entrega em 7 dias     :', r.sexual_7d_na_view);
  console.log('sensíveis de verdade nos últimos 30 dias:', r.sensiveis_30d_reais);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
