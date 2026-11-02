// Verificação dos relatos de serviço público: `npx jiti scripts/check-servicos.ts`
import assert from 'node:assert/strict';
import { reportInput } from '../lib/report-schema';
import { AREAS, CATEGORIAS, areaDaRota, perguntasDe, periodoDaHora, rotaDaArea } from '../lib/areas';
import { UNIDADES } from '../lib/unidades-saude';
import { gerarDemo } from '../lib/demo-servicos';
import sharp from 'sharp';
import { reprocessar } from '../lib/fotos';

const device = { tela: '390x844', janela: '390x700', pixelRatio: 3, fuso: 'America/Fortaleza', idiomas: 'pt-BR', toque: 5 };
const base = {
  area: 'agua', city: 'crato', cep: '63100-000', category: 'agua_falta', subtype: 'Falta d’água', occurred_on: '2026-10-30',
  hora: '07:15', neighborhood: 'Centro', lat: -7.234, lng: -39.409, description: 'Sem água desde cedo na rua toda.',
  relation: 'vitima', comunicado: 'nao', detalhes: { alcance: 'A rua' }, device,
};
const ok = (x: object) => reportInput.safeParse(x);
const erros = (x: object) => { const r = ok(x); return r.success ? [] : r.error.issues.map((i) => i.path.join('.')); };

const r = ok(base);
assert.ok(r.success, JSON.stringify(!r.success && r.error.issues));
// resposta fora da lista e pergunta de outro tipo são recusadas
assert.deepEqual(erros({ ...base, detalhes: { alcance: 'Meia rua' } }), ['detalhes.alcance']);
assert.deepEqual(erros({ ...base, detalhes: { intensidade: 'Pingando' } }), ['detalhes.intensidade']);
// serviço precisa dizer se comunicou; categoria tem que ser da área
assert.ok(erros({ ...base, comunicado: undefined }).includes('comunicado'));
assert.ok(erros({ ...base, category: 'esgoto_esgoto', subtype: 'Mau cheiro' }).includes('category'));
// canal precisa ser um órgão da área
assert.ok(erros({ ...base, comunicado: 'sim', comunicacao: { canal: 'enel' } }).includes('comunicacao.canal'));
// unidade de saúde com ponto conferido dispensa o CEP; sem unidade, não
const posto = UNIDADES.find((u) => u.ponto)!;
const saude = { ...base, area: 'saude', category: 'saude_atendimento', subtype: 'Falta de médico', cep: undefined, unidade: posto.id, detalhes: { especialidade: 'Pediatria' } };
assert.ok(ok(saude).success);
assert.ok(erros({ ...saude, unidade: undefined }).includes('cep'));
// crime continua exigindo boletim, período e CEP
assert.ok(erros({ ...base, area: 'seguranca', category: 'patrimonio', subtype: 'Furto', detalhes: {}, description: 'Levaram a bicicleta da frente de casa.' }).includes('police_report'));

// rotas: cada área tem a sua página; segurança é a inicial
assert.equal(areaDaRota('/'), 'seguranca');
assert.equal(areaDaRota('/agua'), 'agua');
assert.equal(areaDaRota('/saude/qualquer'), 'saude');
assert.equal(areaDaRota('/seguranca'), null);
assert.equal(areaDaRota('/boletim'), null);
assert.equal(rotaDaArea('ruas'), '/ruas');
assert.equal(periodoDaHora('05:59'), 'madrugada');
assert.equal(periodoDaHora('18:00'), 'noite');

// demonstração: sempre igual e sempre válida pela taxonomia
const a = gerarDemo('2026-11-02');
assert.deepEqual(a.slice(0, 5), gerarDemo('2026-11-02').slice(0, 5));
for (const d of a) {
  assert.equal(CATEGORIAS[d.category]?.area, d.area, d.protocol);
  assert.ok(CATEGORIAS[d.category].subtypes.some((s) => s.label === d.subtype), d.protocol);
  const validas = perguntasDe(d.area, d.subtype);
  for (const [k, v] of Object.entries(d.detalhes)) {
    if (['hora', 'unidade', 'canal', 'resposta'].includes(k)) continue;
    const p = validas.find((q) => q.id === k);
    assert.ok(p, `${d.protocol}: ${k}`);
    if (p!.tipo === 'opcao') assert.ok(p!.opcoes!.includes(v), `${d.protocol}: ${k}=${v}`);
  }
  if (d.detalhes.canal) assert.ok((AREAS[d.area].orgaos as readonly string[]).includes(d.detalhes.canal));
  assert.ok(d.protocol.startsWith('AC-DEMO'));
}
// fotos: só JPG, PNG e WEBP chegam ao sharp; o resto é recusado antes
(async () => {
  const base = sharp({ create: { width: 20, height: 20, channels: 3, background: '#38BDF8' } });
  const casos: Record<string, [Buffer, boolean]> = {
    jpg: [await base.clone().jpeg().toBuffer(), true], png: [await base.clone().png().toBuffer(), true], webp: [await base.clone().webp().toBuffer(), true],
    gif: [await base.clone().gif().toBuffer(), false], tif: [await base.clone().tiff().toBuffer(), false],
    svg: [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), false],
  };
  for (const [nome, [b, aceita]] of Object.entries(casos)) {
    const ok = await reprocessar(b).then(() => true, () => false);
    assert.equal(ok, aceita, `foto ${nome}`);
  }
  // a foto regravada não carrega metadado nenhum (GPS, aparelho)
  const comExif = await base.clone().jpeg().withMetadata({ exif: { IFD0: { Make: 'Celular X' } } }).toBuffer();
  const limpa = await reprocessar(comExif);
  assert.equal((await sharp(limpa.dados).metadata()).exif, undefined);
  console.log(`check-servicos: ok (${a.length} relatos de demonstração válidos; fotos só JPG/PNG/WEBP, sem EXIF)`);
})();
