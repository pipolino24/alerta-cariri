// Mostra um relato como o administrador e como o público o veem.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-ver-relato.mts AC-XXXXXXXX
import { sql } from '../lib/db.ts';

const protocolo = process.argv[2];
if (!protocolo) {
  console.error('Informe o protocolo.');
  process.exit(1);
}

try {
  const [r] = await sql`
    select id, protocol, status, category, subtype, neighborhood, occurred_on::text as fato,
           description, public_summary, filter_issues, police_report, relation, ip,
           created_at::text as criado, sensitive_lock
    from reports where protocol = ${protocolo}`;
  if (!r) {
    console.log(`não encontrado: ${protocolo}`);
  } else {
    console.log(`protocolo : ${r.protocol} · ${r.status} · ${r.category}/${r.subtype}`);
    console.log(`bairro    : ${r.neighborhood} · fato em ${r.fato} · enviado ${r.criado.slice(0, 16)}`);
    console.log(`relação   : ${r.relation ?? '—'} · BO: ${r.police_report ?? '—'} · IP ${r.ip ?? '—'}`);
    console.log(`filtro    : ${JSON.stringify(r.filter_issues)}`);
    console.log(`original  : ${r.description}`);
    console.log(`no mapa   : ${r.public_summary ?? '(igual ao original)'}`);
    const [v] = await sql`select 1 from public_reports where id = ${r.id}`;
    console.log(`visível ao público agora: ${v ? 'SIM' : 'não'}`);
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
