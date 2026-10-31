// Verificação da busca das dúvidas: `node --experimental-strip-types scripts/check-duvidas.ts`
import assert from 'node:assert/strict';
import { GRUPOS, buscar } from '../lib/duvidas.ts';

const primeira = (q: string) => buscar(q)[0]?.id;
// do jeito que as pessoas escrevem: sem acento, flexão diferente, palavra de ligação
assert.equal(primeira('denuncia falsa'), 'relato-falso');
assert.equal(primeira('achei um relato mentiroso'), 'relato-falso');
assert.equal(primeira('minha denúncia vai pra polícia?'), 'investigam');
assert.equal(primeira('é anônimo'), 'anonimo');
assert.equal(primeira('como apagar meu relato'), 'apagar');
assert.equal(primeira('bairro perigoso'), 'perigoso');
assert.deepEqual(buscar('xyz qwerty'), []);
assert.deepEqual(buscar('   '), []);
// âncoras únicas: o link /duvidas#id e o painel dependem disso
const ids = GRUPOS.flatMap((g) => g.itens.map((d) => d.id));
assert.equal(new Set(ids).size, ids.length, 'id de dúvida repetido');
console.log('check-duvidas: ok');
