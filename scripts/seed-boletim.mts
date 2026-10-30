// Preenche "houve boletim de ocorrência?" nos relatos de demonstração, para dar
// o que medir ao indicador de subnotificação enquanto o site não tem uso real.
// Só mexe em AC-DEMO: relato de verdade nunca é tocado.
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/seed-boletim.mts
import { sql } from '../lib/db.ts';

// Tudo num comando só: 1500 updates separados esgotam as portas locais antes do fim.
// As proporções seguem o espírito do que o IBGE estima — patrimônio é o que menos
// vira registro policial.
try {
  const alterados = await sql`
    update reports set police_report = case
      when random() < (case category
        when 'patrimonio' then 0.32 when 'transito' then 0.45 when 'pessoa' then 0.48
        when 'sexual' then 0.30 when 'discriminacao' then 0.35 when 'ambiental' then 0.25
        else 0.30 end) then 'sim'
      when random() < 0.80 then 'nao'
      else 'nao_sei'
    end
    where protocol like 'AC-DEMO%' and police_report is null
    returning 1`;
  console.log(`preenchidos: ${alterados.length}`);

  const [r] = await sql`
    select count(*) filter (where police_report = 'sim')::int as sim,
           count(*) filter (where police_report = 'nao')::int as nao,
           count(*) filter (where police_report = 'nao_sei')::int as nao_sei
    from reports where status = 'publicado'`;
  const base = r.sim + r.nao;
  console.log(`sim ${r.sim} · não ${r.nao} · não sei ${r.nao_sei}`);
  console.log(`subnotificação medida: ${base ? Math.round((r.nao / base) * 100) : 0}%`);
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
