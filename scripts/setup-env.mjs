// Cria o .env.local com DATABASE_URL (Supabase, session pooler) e IP_SALT.
// Pede a senha do banco mostrando asteriscos e roda `npm run db:check` em seguida.
// Uso: node scripts/setup-env.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const PROJECT_REF = 'azsjyutszaibhpkvhocz';
const HOST = 'aws-0-us-east-1.pooler.supabase.com';

// Leitura em modo bruto: mostra * por caractere, então dá para ver que está digitando.
function askPassword(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Rode este comando em um terminal interativo.'));
      return;
    }
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    let value = '';
    const finish = (result) => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off('data', onData);
      process.stdout.write('\n');
      resolve(result);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') return finish(value);
        if (ch === '\u0003') {
          process.stdin.setRawMode(false);
          process.stdout.write('\ncancelado\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (ch < ' ') continue;
        value += ch;
        process.stdout.write('*');
      }
    };
    process.stdin.on('data', onData);
  });
}

console.log('Alerta Cariri — configurar o banco do Supabase');
console.log(`Projeto: ${PROJECT_REF} · host: ${HOST}`);
console.log('Digite a senha do banco e aperte Enter. Aparecem asteriscos no lugar das letras.\n');

const pw = process.env.DB_PASSWORD ?? (await askPassword('Senha do banco: '));

if (!pw.trim()) {
  console.error('Senha vazia; nada foi gravado. Rode o comando de novo e digite a senha antes do Enter.');
  process.exit(1);
}

const url = `postgresql://postgres.${PROJECT_REF}:${encodeURIComponent(pw.trim())}@${HOST}:5432/postgres`;
const keep = existsSync('.env.local')
  ? readFileSync('.env.local', 'utf8').split('\n').filter((l) => l && !l.startsWith('DATABASE_URL=') && !l.startsWith('IP_SALT='))
  : [];
writeFileSync('.env.local', [...keep, `DATABASE_URL=${url}`, `IP_SALT=${randomBytes(24).toString('hex')}`].join('\n') + '\n', { mode: 0o600 });
console.log('\n.env.local gravado. Testando a conexão...\n');

const r = spawnSync('npm', ['run', 'db:check'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
