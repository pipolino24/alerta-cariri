// Recalcula o ip_hash das linhas IPv6 gravadas antes da contagem por /64 (lib/rate-limit.ts).
// O IP completo continua guardado; só o hash usado para contar cota e denúncia muda.
// Denúncia aberta que passaria a colidir com outra do mesmo /64 no mesmo relato fica
// como está (o índice único recusaria) e é só contada.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-rehash-ipv6.mts
import { sql } from '../lib/db.ts';
import { ipHash } from '../lib/rate-limit.ts';

try {
  for (const tabela of ['reports', 'report_flags'] as const) {
    const linhas = await sql`select id, ip, ip_hash from ${sql(tabela)} where ip like '%:%' and ip_hash is not null`;
    let trocadas = 0;
    let puladas = 0;
    for (const l of linhas) {
      const novo = await ipHash(l.ip);
      if (novo === l.ip_hash) continue;
      try {
        await sql`update ${sql(tabela)} set ip_hash = ${novo} where id = ${l.id}`;
        trocadas++;
      } catch (e) {
        // só a colisão do índice único é esperada; qualquer outro erro para o script
        if ((e as { code?: string }).code !== '23505') throw e;
        puladas++;
      }
    }
    console.log(`${tabela}: ${linhas.length} linhas IPv6, ${trocadas} recalculadas, ${puladas} puladas`);
  }
} finally {
  await sql.end();
}
