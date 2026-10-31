// Verificação da busca de rua: `node --experimental-strip-types scripts/check-ruas.ts`
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buscarRuas, tokens } from '../lib/ruas.ts';

const bruto = JSON.parse(readFileSync(new URL('../lib/ruas-crato.json', import.meta.url), 'utf8')) as [string, number, number, string, number][];
const ruas = bruto.map(([nome, lng, lat, perto, peso]) => ({ nome, lng, lat, perto, peso, tokens: tokens(nome) }));
assert.ok(ruas.length > 800, 'lista de ruas do Crato veio curta');
// tudo dentro do Crato
assert.ok(ruas.every((r) => r.lat > -7.6 && r.lat < -6.9 && r.lng > -39.8 && r.lng < -39.1), 'rua fora do Crato');
// abreviação, sem acento, sem o tipo da via
assert.deepEqual(tokens('Av. Dr. José'), ['doutor', 'jose']);
const um = (q: string) => buscarRuas(ruas, q)[0]?.nome ?? '';
assert.match(um('jose horacio'), /José Horácio Pequeno/);
assert.match(um('av jose horacio pequeno'), /José Horácio Pequeno/);
assert.match(um('pedro goncalves noroes'), /Pedro Gonçalves Norões/);
assert.deepEqual(buscarRuas(ruas, 'zz'), []);
assert.deepEqual(buscarRuas(ruas, 'rua'), []); // só o tipo da via não é busca
console.log('check-ruas: ok', ruas.length);
