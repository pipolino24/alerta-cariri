// Mostra as denúncias de um relato: quantas linhas e de quantos IPs distintos.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-flags-report.mts <id-do-relato>
import postgres from 'postgres';

const id = process.argv[2];
if (!id) {
  console.error('Informe o id do relato.');
  process.exit(1);
}

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 10 });

try {
  const [r] = await sql`
    select r.status, r.protocol,
           (select count(*)::int from report_flags f where f.report_id = r.id) as denuncias,
           (select count(distinct f.ip_hash)::int from report_flags f where f.report_id = r.id) as ips_distintos
    from reports r where r.id = ${id}`;
  console.log(r ? `protocolo ${r.protocol} | status ${r.status} | denúncias ${r.denuncias} | IPs distintos ${r.ips_distintos}` : 'relato não encontrado');
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
