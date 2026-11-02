// Confere a tabela de confirmações e a contagem que o mapa usa. Só lê; a gravação
// roda numa transação desfeita.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-confirmacoes.mts
import { sql, transacao } from '../lib/db.ts';

try {
  const [t] = await sql`select to_regclass('public.report_confirmations') is not null as existe,
    (select relrowsecurity from pg_class where oid = to_regclass('public.report_confirmations')) as rls`;
  console.log(t);
  const desfazer = new Error('desfazer');
  await transacao(async (tx) => {
      const [r] = await tx`select id from public_reports where not sensitive limit 1`;
      await tx`insert into report_confirmations (report_id, ip_hash) values (${r.id}, 'teste') on conflict do nothing`;
      const [c] = await tx`select count(*)::int as n from report_confirmations where report_id = ${r.id}`;
      console.log('contagem dentro da transação:', c.n);
      throw desfazer;
    })
    .catch((e) => { if (e !== desfazer) throw e; });
} finally {
  await sql.end();
}
