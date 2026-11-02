// Verificação dos padrões: `node --experimental-strip-types scripts/check-padroes.ts`
import assert from 'node:assert/strict';
import { padroesPorDiaDaSemana, padroesPorHora } from '../lib/padroes.ts';
import { nomeLugar } from '../components/servicos/useRelatos.ts';

const r = (occurred_on: string, bairro: string, hora?: string) => ({ occurred_on, detalhes: { bairro, ...(hora ? { hora } : {}) } });
const hoje = '2026-11-02'; // segunda-feira

// Vila Alta sem água por volta das 13h em 4 dias; o mesmo dia relatado 3 vezes conta como 1
const agua = [
  r('2026-10-30', 'Vila Alta', '13:05'), r('2026-10-30', 'Vila Alta', '13:20'), r('2026-10-30', 'Vila Alta', '12:50'),
  r('2026-10-25', 'Vila Alta', '12:40'), r('2026-10-20', 'Vila Alta', '14:00'), r('2026-10-11', 'Vila Alta', '13:30'),
  r('2026-10-29', 'Centro', '07:00'), r('2026-10-21', 'Centro', '19:00'), // horários espalhados: sem padrão
  r('2026-09-01', 'Vila Alta', '13:00'), // fora da janela de 30 dias
];
const h = padroesPorHora(agua, (x) => x.detalhes.bairro, hoje);
assert.equal(h.length, 1);
assert.equal(h[0].chave, 'Vila Alta');
assert.equal(h[0].vezes, 4);
assert.equal(h[0].de, 30);
assert.equal(h[0].ultimo, '2026-10-30');
assert.match(h[0].quando, /^por volta das 13h/);
assert.equal(h[0].marcas.length, 30);
assert.equal(h[0].marcas.filter(Boolean).length, 4);
assert.equal(h[0].marcas.at(-1), false); // hoje não teve

// Posto sem médico às segundas: 3 das últimas 8 segundas (02/11 é segunda)
const saude = [
  r('2026-11-02', 'USF X'), r('2026-10-26', 'USF X'), r('2026-10-12', 'USF X'), r('2026-10-14', 'USF X'),
  r('2026-08-31', 'USF X'), // segunda, mas antes das 8 semanas
];
const s = padroesPorDiaDaSemana(saude, (x) => x.detalhes.bairro, hoje);
assert.equal(s.length, 1);
assert.equal(s[0].quando, 'às segundas');
assert.equal(s[0].vezes, 3);
assert.equal(s[0].de, 8);
// as últimas 8 segundas, da mais antiga (14/09) a hoje (02/11): só 12/10, 26/10 e 02/11 tiveram
assert.deepEqual(s[0].marcas, [false, false, false, false, true, false, true, true]);
// com só 2 dias, não é padrão
assert.equal(padroesPorDiaDaSemana(saude.slice(0, 2), (x) => x.detalhes.bairro, hoje).length, 0);
// a mesma escola escrita de jeitos diferentes vira um nome só (é a chave do padrão)
assert.equal(nomeLugar('escola  maria de jesus'), 'Escola Maria de Jesus');
assert.equal(nomeLugar('ESCOLA MARIA DE JESUS'), 'Escola Maria de Jesus');
assert.equal(nomeLugar('e.e.f. pedro ii'), 'EEF Pedro II');
assert.equal(nomeLugar('Vivi'), 'Vivi');
assert.equal(nomeLugar('  '), undefined);
console.log('check-padroes: ok');
