// Verificação dos dados abertos: `node --experimental-strip-types scripts/check-exportar.ts`
import assert from 'node:assert/strict';
import { paraCsv } from '../lib/exportar.ts';

const f = (occurred_on: string, neighborhood: string, category = 'patrimonio', area = 'seguranca') => ({ properties: { occurred_on, neighborhood, category, area } });
const csv = paraCsv([
  f('2026-10-02', 'Centro'), f('2026-10-09', 'Centro'), f('2026-10-20', 'Centro'),
  f('2026-09-01', '=HYPERLINK("x")', 'sexual'),
  f('2026-10-03', 'Centro', 'agua_falta', 'agua'),
]);
const [cab, ...linhas] = csv.replace(/^﻿/, '').trim().split('\r\n');
assert.equal(cab, 'mes;bairro;area;categoria;relatos');
// serviço público na mesma planilha, separado pela área
assert.equal(linhas[0], '2026-10;Centro;Água;Falta e pressão;<3');
// três no mesmo mês, bairro e categoria: o número aparece
assert.equal(linhas[1], '2026-10;Centro;Segurança;Furto, roubo e golpe;3');
// célula pequena some atrás do "<3", e texto que parece fórmula vira texto
assert.equal(linhas[2], `2026-09;"'=HYPERLINK(""x"")";Segurança;Violência sexual;<3`);
// nada de dia, ponto ou texto livre no arquivo
assert.ok(!csv.includes('2026-10-02'));
console.log('exportar ok');
