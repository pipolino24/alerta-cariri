// Confere a consulta de "possível duplicado" do painel e a gravação do "registrei o
// boletim depois". Só lê; a gravação roda numa transação desfeita.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-parecidos.mts
import { sql, transacao } from '../lib/db.ts';

try {
  const rows = await sql`
    select r.protocol, r.subtype, r.occurred_on::text,
      (select json_agg(d.protocol) from (
         select x.protocol from reports x
         where x.id <> r.id and x.status <> 'removido' and x.subtype = r.subtype
           and abs(x.occurred_on - r.occurred_on) <= 1
           and abs(x.lat - r.lat) < 0.003 and abs(x.lng - r.lng) < 0.003
         order by x.created_at limit 3) d) as parecidos
    from reports r order by r.created_at desc limit 300`;
  const com = rows.filter((r) => r.parecidos);
  console.log(`relatos olhados: ${rows.length} · com possível duplicado: ${com.length}`);
  console.log(com.slice(0, 5));
  const desfazer = new Error('desfazer');
  await transacao(async (tx) => {
      const [r] = await tx`select protocol from reports where police_report <> 'sim' limit 1`;
      const feito = r ? await tx`update reports set police_report = 'sim' where protocol = ${r.protocol} returning protocol` : [];
      console.log('gravação do boletim depois:', feito.length === 1 ? 'ok' : 'sem relato para testar');
      throw desfazer;
    })
    .catch((e) => { if (e !== desfazer) throw e; });
} finally {
  await sql.end();
}
