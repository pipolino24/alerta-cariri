// Popula o banco com relatos de DEMONSTRAÇÃO de serviço público (protocolos AC-DEMOS…).
// Saem junto com os de segurança: scripts/seed-demo.mts --apagar (apaga tudo que começa com AC-DEMO).
// Uso: node --env-file-if-exists=.env.local --experimental-strip-types scripts/seed-demo-servicos.mts [quantidade]
// Rodar só depois do deploy que separa estatística e boletim por área.
import postgres from 'postgres';
import { gerarDemo } from '../lib/demo-servicos.ts';

const QUANTIDADE = Number(process.argv[2]) || 280;
const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 15 });

try {
  const [{ n }] = await sql`select count(*)::int as n from reports where protocol like 'AC-DEMOS%'`;
  if (n) {
    console.log(`já existem ${n} relatos de demonstração de serviço; nada feito`);
  } else {
    const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Fortaleza' });
    // confirmacoes fica de fora: é contada de outra tabela (report_confirmations)
    const linhas = gerarDemo(hoje, QUANTIDADE).map((d) => ({
      ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'confirmacoes')),
      city: 'crato',
      status: 'publicado',
      public_summary: d.description,
      detalhes: sql.json(d.detalhes),
      detalhes_privados: sql.json(d.detalhes_privados),
      created_at: new Date(Date.parse(d.occurred_on + 'T12:00:00-03:00') + Math.random() * 6 * 3600_000).toISOString(),
    }));
    for (let i = 0; i < linhas.length; i += 100) await sql`insert into reports ${sql(linhas.slice(i, i + 100))}`;
    const [{ total }] = await sql`select count(*)::int as total from reports where protocol like 'AC-DEMOS%'`;
    console.log(`inseridos: ${total}`);
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
