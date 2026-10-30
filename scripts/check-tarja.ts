// Verificação da tarja: `node --experimental-strip-types scripts/check-tarja.ts`
import assert from 'node:assert/strict';
import { TARJA, censurar, descensurar, paraPublico, partes, proximoN, resolver } from '../lib/tarja.ts';

// censura todas as ocorrências e devolve a contagem
const a = censurar('monica me agrediu e monica fugiu', 'monica', 1);
assert.equal(a.texto, '⟦1⟧ me agrediu e ⟦1⟧ fugiu');
assert.equal(a.ocorrencias, 2);

// o público nunca vê o trecho, e a tarja não tem o tamanho da palavra
const pub = paraPublico(a.texto);
assert.ok(!pub.includes('monica'), 'o trecho não pode aparecer no texto público');
assert.equal(pub, `${TARJA} me agrediu e ${TARJA} fugiu`);
// nome curto e nome longo viram exatamente a mesma tarja
assert.equal(paraPublico(censurar('ana fugiu', 'ana', 1).texto), paraPublico(censurar('maximiliano fugiu', 'maximiliano', 1).texto));
assert.equal(TARJA.length, paraPublico('⟦7⟧').length, 'tarja de tamanho fixo');

// censurar um número não corrompe marca que já existe
const b = censurar('⟦1⟧ ligou do 12 para o 1', '1', 2);
assert.equal(b.texto, '⟦1⟧ ligou do ⟦2⟧2 para o ⟦2⟧');

// desfazer devolve o texto original
assert.equal(descensurar(a.texto, { n: 1, texto: 'monica' }), 'monica me agrediu e monica fugiu');

// o painel recebe os pedaços em ordem
assert.deepEqual(partes('⟦1⟧ me agrediu'), [{ tipo: 'censura', n: 1 }, { tipo: 'texto', valor: ' me agrediu' }]);

// resolver recompõe o texto para comparar com o original
assert.equal(resolver(a.texto, [{ n: 1, texto: 'monica' }]), 'monica me agrediu e monica fugiu');
assert.equal(proximoN([{ n: 1 }, { n: 4 }]), 5);
assert.equal(proximoN([]), 1);

console.log('check-tarja: ok');
