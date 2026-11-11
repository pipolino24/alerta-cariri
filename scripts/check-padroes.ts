// Verificação dos padrões: `node --experimental-strip-types scripts/check-padroes.ts`
import assert from 'node:assert/strict';
import { chaveDoMesmoProblema, chaveRemedio, consertosQueVoltaram, gradeDePontos, inicios, metros, nomeLinha, nomeLugar, numeroPoste, padroesPorDiaDaSemana, padroesPorHora, redeDaEscola } from '../lib/padroes.ts';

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
// falta de energia perto da meia-noite: 23h40, 0h10 e 23h50 são o mesmo horário (média 23h55)
const noite = [r('2026-11-01', 'Barro Branco', '23:40'), r('2026-10-28', 'Barro Branco', '00:10'), r('2026-10-25', 'Barro Branco', '23:50')];
const [meiaNoite] = padroesPorHora(noite, (x) => x.detalhes.bairro, hoje);
assert.ok(meiaNoite, 'horário que atravessa a meia-noite forma padrão');
assert.equal(meiaNoite.hora, '23h55');
// fim de semana: "aos sábados", não "às sábados"
const sabados = ['2026-10-31', '2026-10-24', '2026-10-17'].map((d) => r(d, 'Centro'));
assert.equal(padroesPorDiaDaSemana(sabados, (x) => x.detalhes.bairro, hoje)[0]?.quando, 'aos sábados');
// 12h, 13h30 e 14h59 não são "a mesma hora" (a janela é de 2 horas, não quase 3)
const espalhado = [r('2026-11-01', 'Lobo', '12:00'), r('2026-10-29', 'Lobo', '13:30'), r('2026-10-26', 'Lobo', '14:59')];
assert.equal(padroesPorHora(espalhado, (x) => x.detalhes.bairro, hoje).length, 0);
// dia da semana com horário perto da meia-noite: a hora média é 0h, não meio-dia nem "24h"
const sabNoite = [r('2026-10-31', 'Seminário', '23:50'), r('2026-10-24', 'Seminário', '00:10'), r('2026-10-17', 'Seminário', '23:55')];
assert.equal(padroesPorDiaDaSemana(sabNoite, (x) => x.detalhes.bairro, hoje)[0]?.hora, '0h');
// "São José" e "Sao Jose" são o mesmo lugar no padrão
const acentos = [r('2026-10-26', 'São José'), r('2026-10-19', 'Sao Jose'), r('2026-10-12', 'são josé')];
const [sj] = padroesPorDiaDaSemana(acentos, (x) => x.detalhes.bairro, hoje);
assert.equal(sj?.chave, 'São José');
assert.equal(sj?.vezes, 3);
// coleta que falha às segundas E às quintas: os dois dias aparecem
const doisDias = ['2026-11-02', '2026-10-26', '2026-10-19', '2026-10-29', '2026-10-22', '2026-10-15'].map((d) => r(d, 'Muriti'));
assert.deepEqual(padroesPorDiaDaSemana(doisDias, (x) => x.detalhes.bairro, hoje).map((p) => p.quando).sort(), ['às quintas', 'às segundas']);
// a mesma escola escrita de jeitos diferentes vira um nome só (é a chave do padrão)
assert.equal(nomeLugar('escola  maria de jesus'), 'Escola Maria de Jesus');
assert.equal(nomeLugar('ESCOLA MARIA DE JESUS'), 'Escola Maria de Jesus');
assert.equal(nomeLugar('e.e.f. pedro ii'), 'EEF Pedro II');
assert.equal(nomeLugar('Vivi'), 'Vivi');
assert.equal(nomeLugar('  '), undefined);
// conserto que não durou: pareia com o conserto mais recente antes do novo relato, a até 100 m,
// uma vez por conserto; longe demais, ou consertado depois do novo relato, não conta
const p = (id: string, occurred_on: string, resolvido_em: string | null, dLat = 0) => ({ id, occurred_on, resolvido_em, lat: -7.25 + dLat, lng: -39.41 });
const c = consertosQueVoltaram([
  p('a', '2026-08-01', '2026-08-10'),
  p('b', '2026-09-01', null, 0.0003), // ~33 m de a: voltou 22 dias depois
  p('b2', '2026-09-05', null, 0.0004), // a mesma reabertura, outra pessoa: não repete
  p('x', '2026-07-01', '2026-07-03', 0.01), // ~1,1 km: longe
  p('y', '2026-09-20', null, 0.0101),
  p('z', '2026-09-02', '2026-10-01', 0.0002), // consertado depois de b: não é o "antes" de b
]);
assert.deepEqual(c.map((x) => [x.antes.id, x.novo.id, x.dias]), [['a', 'b', 22], ['x', 'y', 79]]);
assert.ok(Math.abs(metros({ lat: -7.25, lng: -39.41 }, { lat: -7.2509, lng: -39.41 }) - 100) < 1);
// conserto: relato no mesmo dia do conserto não é "durou 0 dias"; "já vinha de um mês", 2 dias depois, também não conta
assert.equal(consertosQueVoltaram([p('a', '2026-08-01', '2026-08-10'), p('b', '2026-08-10', null)]).length, 0);
const velho = p('b', '2026-08-12', null);
assert.equal(consertosQueVoltaram([p('a', '2026-08-01', '2026-08-10'), velho], undefined, (r) => (r === velho ? 30 : 0)).length, 0);
assert.equal(consertosQueVoltaram([p('a', '2026-08-01', '2026-08-10'), velho], undefined, () => 1).length, 1);
// remédio: dose, "vacina da…" e pontuação não separam; NPH e Regular seguem separadas
for (const t of ['Losartana', 'Losartana 50mg', 'losartana 50 mg.', 'LOSARTANA 100 MG']) assert.equal(chaveRemedio(t), 'losartana', t);
for (const t of ['HPV', 'Vacina HPV', 'Vacina do HPV', 'vacina contra HPV']) assert.equal(chaveRemedio(t), 'hpv', t);
assert.notEqual(chaveRemedio('Insulina NPH'), chaveRemedio('Insulina Regular'));
assert.equal(chaveRemedio('  '), undefined);
// linha de ônibus: a mesma escrita de vários jeitos; o que não diz linha nenhuma fica pelo bairro
for (const t of ['3', '03', 'Linha 03', 'linha 3', 'Ônibus 3', 'Linha-3', 'nº 3', 'Linha 3.']) assert.equal(nomeLinha(t), 'Linha 3', t);
for (const t of ['3A', '03a', 'Linha 3A']) assert.equal(nomeLinha(t), 'Linha 3A', t);
for (const t of ['Topic', 'não sei', 'Não Sei', 'ônibus', '  ', undefined]) assert.equal(nomeLinha(t), undefined, String(t));
assert.equal(nomeLinha('topic Ponta da Serra'), 'Topic Ponta da Serra');
assert.equal(nomeLinha('topic ponta da serra'), 'Topic Ponta da Serra');
for (const t of ['Crato x Juazeiro', 'crato-juazeiro', 'Crato Juazeiro', 'Juazeiro/Crato', 'crato para juazeiro do norte', 'CRATO - JUAZEIRO DO NORTE']) assert.equal(nomeLinha(t), 'Crato x Juazeiro', t);
assert.equal(nomeLinha('Ponta-da-Serra'), 'Ponta-da-serra'); // "-" entre o que não é cidade não vira "x"
// nome de escola com iniciais: a mesma escola
for (const t of ['E. E. F. Pedro Felício', 'E.E.F. Pedro Felício', 'EEF Pedro Felício', 'eef pedro felício', 'EEF. Pedro Felício']) assert.equal(nomeLugar(t), 'EEF Pedro Felício', t);
assert.equal(nomeLugar('EEFM Tal'), 'EEFM Tal');
// o mesmo problema: o voto que fecha um fecha os outros
const m = (area: string, subtype: string, neighborhood: string, detalhes: Record<string, string>) => chaveDoMesmoProblema({ area, subtype, neighborhood, detalhes });
assert.equal(m('iluminacao', 'Lâmpada apagada à noite', 'Centro', { plaqueta: '010.432' }), m('iluminacao', 'Rua sem iluminação', 'Centro', { plaqueta: '10432' }));
assert.notEqual(m('iluminacao', 'Lâmpada apagada à noite', 'Centro', { plaqueta: '10432' }), m('iluminacao', 'Lâmpada acesa de dia', 'Centro', { plaqueta: '10432' }));
assert.notEqual(m('iluminacao', 'Lâmpada apagada à noite', 'Centro', { plaqueta: '10432' }), m('iluminacao', 'Lâmpada apagada à noite', 'Lobo', { plaqueta: '10432' }));
assert.equal(m('iluminacao', 'Lâmpada apagada à noite', 'Centro', {}), null);
assert.equal(m('educacao', 'Turma sem professor', 'Centro', { escola: 'EEF Pedro Felício', etapa: 'Fundamental' }), m('educacao', 'Turma sem professor', 'Lobo', { escola: 'e.e.f. pedro felicio', etapa: 'Fundamental' }));
assert.notEqual(m('educacao', 'Turma sem professor', 'Centro', { escola: 'EEF X', etapa: 'Fundamental' }), m('educacao', 'Turma sem professor', 'Centro', { escola: 'EEF X', etapa: 'Creche' }));
assert.equal(m('educacao', 'Falta de merenda', 'Centro', { escola: 'EEF X' }), null);
assert.equal(m('educacao', 'Turma sem professor', 'Centro', { escola: 'EEF X' }), null);
assert.equal(numeroPoste('Nº 010.432'), '10432');
// rede da escola: a maioria; empate não decide
const rede = (...v: string[]) => redeDaEscola(v.map((x) => ({ detalhes: { rede: x } })));
assert.equal(rede('Municipal', 'Municipal', 'Estadual'), 'Municipal');
assert.equal(rede('Municipal', 'Estadual'), undefined);
assert.equal(rede('Não sei', 'Estadual'), 'Estadual');
// A grade acha o mesmo que medir tudo, inclusive perto da borda de uma célula
{
  const pontos = Array.from({ length: 400 }, (_, i) => ({ lat: -7.2 - ((i * 37) % 300) / 10000, lng: -39.4 - ((i * 53) % 300) / 10000 }));
  const grade = gradeDePontos<(typeof pontos)[number]>();
  for (const p of pontos) grade.guarda(p, p);
  for (const raio of [160, 200, 300, 1000]) for (const p of pontos.slice(0, 60)) {
    const direto = pontos.filter((q) => metros(p, q) <= raio).length;
    assert.equal(grade.perto(p).filter((q) => metros(p, q) <= raio).length, direto, `raio ${raio}`);
  }
}
// relatos espalhados não são padrão: com 20 dias ao acaso em 8 semanas, todo dia da semana juntava 3
let semente = 7;
const sorte = () => (semente = (semente * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const diasAoAcaso = (n: number) => { const ds = new Set<string>(); while (ds.size < n) ds.add(new Date(Date.parse(hoje) - Math.floor(sorte() * 56) * 86400_000).toISOString().slice(0, 10)); return [...ds]; };
for (const n of [8, 20, 30]) {
  let falsos = 0;
  for (let t = 0; t < 300; t++) if (padroesPorDiaDaSemana(diasAoAcaso(n).map((d) => r(d, 'X')), (x) => x.detalhes.bairro, hoje).length) falsos++;
  assert.ok(falsos / 300 < 0.2, `dia da semana, ${n} dias ao acaso: ${falsos}/300 viraram padrão`);
}
{
  let falsos = 0;
  for (let t = 0; t < 300; t++) {
    const ds = diasAoAcaso(20).filter((d) => d > '2026-10-03').map((d) => r(d, 'X', `${String(6 + Math.floor(sorte() * 16)).padStart(2, '0')}:00`));
    if (padroesPorHora(ds, (x) => x.detalhes.bairro, hoje).length) falsos++;
  }
  assert.ok(falsos / 300 < 0.2, `hora, ao acaso: ${falsos}/300 viraram padrão`);
}
// rodízio de verdade passa: segunda, quarta e sexta, 8 semanas
const rodizio = Array.from({ length: 8 }, (_, s) => [0, 2, 4].map((d) => new Date(Date.parse('2026-09-14') + (s * 7 + d) * 86400_000).toISOString().slice(0, 10))).flat().filter((d) => d <= hoje).map((d) => r(d, 'Lobo'));
assert.deepEqual(padroesPorDiaDaSemana(rodizio, (x) => x.detalhes.bairro, hoje).map((p) => p.quando).sort(), ['às quartas', 'às segundas', 'às sextas']);
// falta sempre na mesma hora, com um dia fora dela, segue padrão
assert.equal(padroesPorHora([r('2026-11-01', 'Lobo', '06:00'), r('2026-10-30', 'Lobo', '06:30'), r('2026-10-28', 'Lobo', '05:40'), r('2026-10-26', 'Lobo', '20:00')], (x) => x.detalhes.bairro, hoje).length, 1);
// a falta de 3 dias seguidos, notada ao acordar, não é padrão das 7h; 3 faltas separadas são
assert.deepEqual(inicios(['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-10']), ['2026-10-01', '2026-10-10']);
const chv = (x: { detalhes: { bairro: string } }) => x.detalhes.bairro;
const seguidos = ['2026-10-20', '2026-10-21', '2026-10-22'].map((d) => r(d, 'Lobo', '07:00'));
assert.equal(padroesPorHora(seguidos, chv, hoje, { separados: true }).length, 0);
assert.equal(padroesPorHora(seguidos, chv, hoje).length, 1);
assert.equal(padroesPorHora(['2026-10-10', '2026-10-15', '2026-10-20', '2026-10-21'].map((d) => r(d, 'Lobo', '07:00')), chv, hoje, { separados: true })[0]?.vezes, 4);
// dia da semana: 3 segundas em 6 dias é acaso; 4 em 10 também; 6 semanas em 8 não
assert.equal(padroesPorDiaDaSemana(['2026-11-02', '2026-10-26', '2026-10-19', '2026-10-20', '2026-10-22', '2026-10-24'].map((d) => r(d, 'Lobo')), chv, hoje).length, 0);
assert.equal(padroesPorDiaDaSemana(['2026-11-02', '2026-10-26', '2026-10-19', '2026-10-05', '2026-10-20', '2026-10-22', '2026-10-24', '2026-10-15', '2026-10-09', '2026-09-30'].map((d) => r(d, 'Lobo')), chv, hoje).length, 0);
const seisSegundas = ['2026-11-02', '2026-10-26', '2026-10-19', '2026-10-05', '2026-09-28', '2026-09-21'].map((d) => r(d, 'Lobo'));
assert.equal(padroesPorDiaDaSemana(seisSegundas, chv, hoje)[0].de, 7); // 12/10 é feriado, e sem relato não conta
assert.equal(padroesPorDiaDaSemana(seisSegundas, chv, hoje, { comFeriado: true })[0].de, 8); // na água, conta
// a falta do bairro naquele dia é uma só; a de uma casa, e o dia seguinte, não
const fa = (o: object) => chaveDoMesmoProblema({ area: 'agua', subtype: 'Falta d’água', neighborhood: 'Centro', occurred_on: '2026-11-05', detalhes: {}, ...o });
assert.ok(fa({}));
assert.equal(fa({}), fa({ subtype: 'Água fraca' }));
assert.equal(fa({}), fa({ subtype: 'Rodízio sem aviso', detalhes: { alcance: 'A rua' } }));
assert.notEqual(fa({}), fa({ occurred_on: '2026-11-04' }));
assert.equal(fa({ detalhes: { alcance: 'Só a minha casa' } }), null);
assert.equal(fa({ subtype: 'Água suja ou barrenta' }), null);
// o conserto do buraco não se gasta com o calçamento que apareceu no meio
{
  const p = (id: string, subtype: string, occurred_on: string, resolvido_em: string | null) => ({ id, subtype, occurred_on, resolvido_em, lat: -7.23, lng: -39.41 });
  const rs = [p('a', 'Buraco', '2026-08-01', '2026-08-10'), p('b', 'Calçamento solto ou afundado', '2026-08-15', null), p('c', 'Buraco', '2026-08-20', null)];
  const pares = consertosQueVoltaram(rs, undefined, undefined, (a, b) => a.subtype === b.subtype);
  assert.deepEqual(pares.map((x) => `${x.antes.id}>${x.novo.id}`), ['a>c']);
}
// linha para Assaré é entre cidades, com o "x" minúsculo
assert.equal(nomeLinha('Crato x Assaré'), 'Assaré x Crato');
assert.equal(nomeLinha('crato - jardim'), 'Crato x Jardim');
console.log('check-padroes: ok');
