// Mostra um relato de serviço público como gravado e como o público vê (só leitura).
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/db-ver-servico.mts AC-XXXXXXXX
import { sql } from '../lib/db.ts';

const protocolo = process.argv[2];
try {
  const [r] = await sql`
    select id, protocol, status, area, category, subtype, neighborhood, lat, lng, cep, period, occurred_on::text as fato,
           detalhes, detalhes_privados, comunicado, ainda_acontece, police_report, user_id is not null as vinculado,
           fotos_token is not null as tem_chave
    from reports where protocol = ${protocolo}`;
  if (!r) console.log(`não encontrado: ${protocolo}`);
  else {
    console.log(JSON.stringify({ ...r, id: undefined }, null, 1));
    const fotos = await sql`select status, largura, altura, bytes, length(dados) as guardado from report_photos where report_id = ${r.id}`;
    console.log('fotos:', JSON.stringify(fotos));
    const [v] = await sql`select area, detalhes, comunicado, fotos, lat, lng from public_reports where id = ${r.id}`;
    console.log('público:', JSON.stringify(v ?? null));
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
