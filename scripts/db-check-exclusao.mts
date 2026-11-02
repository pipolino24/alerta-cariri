// Confere se o banco deixa a rota /api/account apagar o login (auth.users) e o que
// mais cai junto. Não apaga nada: a exclusão roda dentro de uma transação desfeita.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-check-exclusao.mts
import { sql, transacao } from '../lib/db.ts';

try {
  const [r] = await sql`
    select current_user as papel,
      has_table_privilege(current_user, 'auth.users', 'DELETE') as pode_apagar_login,
      (select json_agg(json_build_object('tabela', conrelid::regclass::text, 'ao_apagar', confdeltype))
        from pg_constraint where confrelid = 'auth.users'::regclass and contype = 'f') as dependentes`;
  console.log(r);
  const desfazer = new Error('desfazer');
  await transacao(async (tx) => {
      await tx`delete from profiles where user_id = '00000000-0000-0000-0000-000000000000'`;
      await tx`delete from auth.users where id = '00000000-0000-0000-0000-000000000000'`;
      throw desfazer;
    })
    .catch((e) => {
      if (e !== desfazer) throw e;
    });
  console.log('exclusão ok (transação desfeita)');
} finally {
  await sql.end();
}
