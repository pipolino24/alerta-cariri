import postgres from 'postgres';

// Sem DATABASE_URL usa o Postgres local de desenvolvimento.
const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';

// O pooler do Supabase tem dois modos. O de sessão (porta 5432) aceita poucos clientes ao mesmo
// tempo (15 no plano gratuito) e esgota rápido com funções sem estado: o site passa a responder 500.
// O de transação (porta 6543) é o indicado para esse caso. Normalizamos aqui para valer no site e
// nos scripts, mesmo que a URL salva aponte para 5432.
function modoTransacao(u: string) {
  try {
    const url = new URL(u);
    if (url.hostname.endsWith('pooler.supabase.com') && url.port === '5432') url.port = '6543';
    return url.toString();
  } catch {
    return u;
  }
}

const url = modoTransacao(bruta);
const supabase = /supabase\.(co|com)/.test(url);

// Pool pequeno por instância: no modo transação cada consulta pega e devolve a conexão,
// então não adianta segurar várias. O pooler cuida de atender muita gente ao mesmo tempo.
// prepare: false é exigência do modo transação.
// Uma consulta por vez por conexão: o pooler em modo transação embaralha consultas
// enviadas em paralelo na mesma conexão e a conexão trava. Não use Promise.all com sql.
// O teto de tempo é o statement_timeout do banco (2min), visível em `npm run db:check`.
export const sql = postgres(url, {
  max: supabase ? 2 : 5,
  ssl: supabase ? 'require' : undefined,
  prepare: !supabase,
  idle_timeout: 20,
  max_lifetime: 60 * 30,
  connect_timeout: 10,
});
