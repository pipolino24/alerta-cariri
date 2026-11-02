// Confere a migração 0017 (serviços públicos): colunas novas, view e tabelas de fotos e
// votos. Só lê; a gravação de teste roda numa transação desfeita.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-servicos.mts
import { sql, transacao } from '../lib/db.ts';

try {
  const cols = await sql`select column_name from information_schema.columns where table_name = 'public_reports' order by ordinal_position`;
  console.log('view:', cols.map((c) => c.column_name).join(', '));
  const [rls] = await sql`select bool_and(relrowsecurity) as rls from pg_class where relname in ('report_photos', 'fotos_bloqueadas', 'report_status_votes')`;
  console.log('rls nas tabelas novas:', rls.rls);
  const [{ n, seg }] = await sql`select count(*)::int as n, count(*) filter (where area = 'seguranca')::int as seg from reports`;
  console.log(`relatos: ${n}, de segurança: ${seg}`);
  const desfazer = new Error('desfazer');
  await transacao(async (tx) => {
      const [r] = await tx`insert into reports ${tx({
        protocol: 'AC-CHKSERV1', category: 'agua_falta', subtype: 'Falta d’água', occurred_on: '2026-11-01', period: 'manha',
        neighborhood: 'Centro', lat: -7.2345678, lng: -39.4098765, description: 'teste de migração', relation: 'vitima',
        status: 'publicado', area: 'agua', detalhes: tx.json({ alcance: 'A rua' }), detalhes_privados: tx.json({ protocolo: '123' }),
        comunicado: 'sim', ainda_acontece: 'sim',
      })} returning id`;
      await tx`insert into report_photos ${tx({ report_id: r.id, hash: 'x', status: 'pendente', dados: Buffer.from([1, 2, 3]) })}`;
      const [p] = await tx`select area, detalhes, comunicado, ainda_acontece, fotos, lat from public_reports where id = ${r.id}`;
      console.log('na view:', JSON.stringify(p));
      throw desfazer;
    })
    .catch((e) => { if (e !== desfazer) throw e; });
} finally {
  await sql.end();
}
