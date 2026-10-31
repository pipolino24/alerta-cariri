// Verificação das chaves de IP: `node --experimental-strip-types scripts/check-rede.ts`
import assert from 'node:assert/strict';
import { chaveIp, redeIp } from '../lib/rate-limit.ts';

// a chave conta o IPv6 pelo /64; a rede (denúncias) junta IPv4 /24 e IPv6 /48
assert.equal(chaveIp('2804:14c:5b:1234:abcd::1'), '2804:14c:5b:1234::/64');
assert.equal(redeIp('200.1.2.3'), '200.1.2.0/24');
assert.equal(redeIp('200.1.2.250'), redeIp('200.1.2.3'), 'trocar o último número não vira outra pessoa');
assert.notEqual(redeIp('200.1.3.3'), redeIp('200.1.2.3'));
assert.equal(redeIp('2804:14c:5b:1234:abcd::1'), '2804:14c:5b::/48');
assert.equal(redeIp('2804:14c:5b:ffff::9'), redeIp('2804:14c:5b:1234::1'), 'trocar de /64 dentro do /48 não vira outra pessoa');
assert.equal(redeIp('::ffff:10.0.0.9'), '10.0.0.0/24');
console.log('check-rede: ok');
