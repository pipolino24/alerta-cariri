// Envia para a Vercel as variáveis de ambiente que estão no .env.local.
// Os valores vão direto do arquivo para o CLI da Vercel, sem aparecer na tela.
// Uso: node scripts/vercel-env.mjs
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const TARGETS = ['production', 'preview', 'development'];
const PUBLIC_DEFAULTS = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://azsjyutszaibhpkvhocz.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_o8RCYjEXQ0UDSE7y923CTQ_jqJg3mhF',
};
const KEYS = ['DATABASE_URL', 'IP_SALT', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];

if (!existsSync('.env.local')) {
  console.error('.env.local não encontrado. Rode antes: node scripts/setup-env.mjs');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trimStart().startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

for (const key of KEYS) {
  const value = env[key] ?? PUBLIC_DEFAULTS[key];
  if (!value) {
    console.log(`${key}: ausente no .env.local, pulando`);
    continue;
  }
  for (const target of TARGETS) {
    spawnSync('vercel', ['env', 'rm', key, target, '--yes'], { stdio: ['ignore', 'ignore', 'ignore'] });
    const r = spawnSync('vercel', ['env', 'add', key, target], { input: value, stdio: ['pipe', 'ignore', 'pipe'] });
    const err = r.stderr?.toString() ?? '';
    const ok = r.status === 0;
    console.log(`${key} · ${target}: ${ok ? 'ok' : 'falhou — ' + err.split('\n').filter(Boolean).slice(-1)[0]}`);
  }
}

console.log('\nVariáveis enviadas. Confira em: vercel env ls');
