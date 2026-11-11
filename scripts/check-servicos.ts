// Verificação dos relatos de serviço público: `npx jiti scripts/check-servicos.ts`
import assert from 'node:assert/strict';
import { hojeNoCrato, reportInput } from '../lib/report-schema';
import { horaNoCrato } from '../lib/cities';
import { TELEFONES_PUBLICOS, filterText } from '../lib/content-filter';
import { AREAS, CATEGORIAS, DEGRAUS, ORGAOS, areaDaRota, orgaoDe, orgaoDoRelato, perguntasDe, periodoDaHora, rotaDaArea, soPeriodoNoRelato } from '../lib/areas';
import { BAIRROS, acharBairro } from '../lib/bairros';
import { LUGARES_DA_COLETA, diaDeColeta, falhaDeColeta, proximaColeta, rotasDe, rotasDoDia, rotasEmTexto, seletivaDe } from '../lib/coleta';
import { ehFeriado } from '../lib/feriados';
import { SUBTIPOS_SENSIVEIS_SQL } from '../lib/categories';
import { readFileSync } from 'node:fs';
import { ESCOLAS, semSigla } from '../lib/escolas';
import { UNIDADES, agoraNaUnidade, buscaUnidade, fechadoHoje, responsavelDaUnidade, unidadePorId } from '../lib/unidades-saude';
import { chaveDoMesmoProblema, chaveEscola, chaveRemedio, juntarRaros, tirarSozinhos, totaisDaSaude } from '../lib/padroes';
import { gerarDemo } from '../lib/demo-servicos';
import { situacaoDo } from '../lib/ajuda';
import { createJiti } from 'jiti';
import type { Relato } from '../components/servicos/useRelatos';
import sharp from 'sharp';
import { reprocessar } from '../lib/fotos';

const device = { tela: '390x844', janela: '390x700', pixelRatio: 3, fuso: 'America/Fortaleza', idiomas: 'pt-BR', toque: 5 };
const base = {
  area: 'agua', city: 'crato', cep: '63100-000', category: 'agua_falta', subtype: 'Falta d’água', occurred_on: hojeNoCrato(-1),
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
// serviço só até 60 dias atrás (a data recuada contava o tempo duas vezes); amanhã nunca
assert.ok(ok({ ...base, occurred_on: hojeNoCrato(-60) }).success);
assert.ok(erros({ ...base, occurred_on: hojeNoCrato(-61) }).includes('occurred_on'));
assert.ok(erros({ ...base, occurred_on: hojeNoCrato(1) }).includes('occurred_on'));
// hora que ainda não chegou, hoje: não; a mesma hora ontem: sim. (00:00 hoje sempre já passou)
if (horaNoCrato() < '23:59') assert.ok(erros({ ...base, occurred_on: hojeNoCrato(), hora: '23:59' }).includes('hora'));
assert.ok(ok({ ...base, occurred_on: hojeNoCrato(), hora: '00:00' }).success);
assert.match(horaNoCrato(), /^([01]\d|2[0-3]):[0-5]\d$/);
assert.ok(erros({ ...base, category: 'esgoto_esgoto', subtype: 'Mau cheiro' }).includes('category'));
// canal precisa ser um órgão da área
assert.ok(erros({ ...base, comunicado: 'sim', comunicacao: { canal: 'enel' } }).includes('comunicacao.canal'));
// unidade de saúde com ponto conferido dispensa o CEP; sem unidade, não
const posto = UNIDADES.find((u) => u.ponto)!;
const saude = { ...base, area: 'saude', category: 'saude_atendimento', subtype: 'Falta de médico', cep: undefined, unidade: posto.id, detalhes: { especialidade: 'Pediatria' } };
assert.ok(ok(saude).success);
assert.ok(erros({ ...saude, unidade: undefined }).includes('cep'));
// unidade da lista dispensa o CEP, com ou sem ponto conferido (os hospitais não têm)
assert.ok(ok({ ...saude, unidade: UNIDADES.find((u) => !u.ponto)!.id }).success);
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
  // plaqueta de poste: número curto passa sem máscara; telefone e endereço não passam
  const plaqueta = perguntasDe('iluminacao', 'Lâmpada apagada à noite').find((p) => p.id === 'plaqueta')!.formato!.padrao;
  for (const ok of ['10432', '10.432', 'CRT-10432']) assert.ok(plaqueta.test(ok), ok);
  for (const nao of ['88999991234', '(88) 99999-1234', 'Rua das Flores 123']) assert.ok(!plaqueta.test(nao), nao);
// o pedido de carro-pipa é da Defesa Civil municipal, não da SAAEC
assert.equal(orgaoDoRelato('agua', { subtype: 'Carro-pipa não veio', detalhes: {} }), 'defesaCivil');
assert.equal(orgaoDoRelato('agua', { subtype: 'Falta d’água', detalhes: {} }), 'saaec');
  // programação da coleta: 03/11/2026 é terça, 04/11/2026 é quarta
  assert.equal(diaDeColeta('Vila Alta', '2026-11-03'), false);
  assert.equal(diaDeColeta('Vila Alta', '2026-11-04'), true);
  assert.equal(rotasEmTexto(rotasDe('Vila Alta')), 'segunda, quarta e sexta, das 5h às 15h');
  assert.equal(rotasDe('Pimenta').length, 2);
  assert.equal(rotasEmTexto(rotasDe('Centro')), 'varia de rua para rua');
  assert.equal(rotasDoDia('Pimenta', '2026-11-03')[0].de, 16);
  assert.equal(rotasDe('Distrito de Bela Vista').length, 2);
  assert.equal(rotasDe('gisélia pinheiro').length, 1);
  assert.equal(diaDeColeta('Batateiras', '2026-11-03'), true); // fora da programação não vira "dia sem rota"
  // hoje a unidade atende, pela lista?
assert.equal(fechadoHoje('De segunda a sexta das 8h às 14h', 0), 'de segunda a sexta');
assert.equal(fechadoHoje('De segunda a sexta das 8h às 14h', 3), null);
assert.equal(fechadoHoje('De segunda a sexta das 7h às 21h. Aos sábados e domingos das 7h às 19h', 0), null);
assert.equal(fechadoHoje('Nas quartas-feira das 8h às 14h', 3), null);
assert.equal(fechadoHoje('Nas quartas-feira das 8h às 14h', 1), 'só às quartas');
assert.equal(fechadoHoje(undefined, 1), null);
assert.ok(UNIDADES.some(buscaUnidade('aderson')), 'a Policlínica é conhecida como Aderson Tavares Bezerra');

// a API pública da saúde: o que dois disseram no mesmo lugar sai; o que um só disse, não. Quem avisou, nunca
const linha = (unidade: string, d: Record<string, string>) => ({ area: 'saude', neighborhood: 'Centro', detalhes: { unidade, ...d } });
const saida = tirarSozinhos([
  linha('USF A', { remedio: 'Insulina', canal: 'ouvidoria', resposta: 'Resolveram' }),
  linha('USF A', { remedio: 'insulina.' }),
  linha('USF B', { remedio: 'Insulina', especialidade: 'Pediatria' }),
  { area: 'ruas', neighborhood: 'Centro', detalhes: { canal: 'servicos', tamanho: 'Cabe um pé' } },
]) as { detalhes: Record<string, string> }[];
assert.equal(saida[0].detalhes.remedio, 'Insulina');
assert.equal(saida[1].detalhes.remedio, 'insulina.');
assert.equal(saida[2].detalhes.remedio, undefined, 'um relato só naquele posto não sai, mesmo com outro posto citando');
assert.equal(saida[2].detalhes.especialidade, undefined);
assert.equal(saida[0].detalhes.canal, undefined);
assert.equal(saida[0].detalhes.resposta, undefined);
assert.equal(saida[3].detalhes.canal, 'servicos', 'fora da saúde não muda');
const esc = tirarSozinhos([
  { area: 'educacao', neighborhood: 'Centro', detalhes: { escola: 'EEF A', etapa: 'Creche', rota: 'Sítio X' } },
  { area: 'educacao', neighborhood: 'Pimenta', detalhes: { escola: 'EEF B', etapa: 'Creche', rota: 'sitio x' } },
  { area: 'educacao', neighborhood: 'Centro', detalhes: { escola: 'EEF A', etapa: 'Creche', canal: 'crede' } },
]) as unknown as { detalhes: Record<string, string> }[];
assert.equal(esc[1].detalhes.etapa, undefined, 'etapa de um relato só naquela escola não sai');
assert.equal(esc[0].detalhes.etapa, 'Creche');
assert.equal(esc[0].detalhes.rota, 'Sítio X', 'a rota passa por vários bairros');
assert.equal(esc[2].detalhes.canal, undefined, 'com menos de 5 relatos na escola, o canal também sai: a direção lê');

// os componentes importam com "@/": este script não passa pelo tsconfig
const jiti = createJiti(import.meta.url, { alias: { '@': process.cwd() } });
const { agruparObras, prazosLai } = await jiti.import<typeof import('../components/servicos/obras')>('../components/servicos/obras');
const { aberto, dia, diaDeAula, diasAcumulados, ehDiaUtil, segueAcontecendo } = await jiti.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos');
// Pedido de informação: primeiro dia útil, feriado e último dia em fim de semana
assert.deepEqual(prazosLai('2026-11-05'), { prazo: '2026-11-25', prorrogado: '2026-12-07', recurso: '2026-12-17' });
assert.equal(prazosLai('2026-10-30').prazo, '2026-11-23'); // 02/11 é Finados: conta de 03/11 e 22/11 é domingo
// Dia de aula: sem fim de semana, janeiro e julho
assert.ok(diaDeAula('2026-11-05'));
for (const d of ['2026-11-08', '2026-11-07', '2027-01-12', '2027-07-06']) assert.ok(!diaDeAula(d), d);
const relato = (o: Partial<Relato> & { detalhes?: Record<string, string> }) => ({ id: Math.random().toString(), subtype: 'Obra parada', category: 'obras_andamento', occurred_on: dia(40), period: 'tarde', lat: -7.23, lng: -39.41, neighborhood: 'Centro', resolvido_em: null, ainda_acontece: 'sim', votos_aberto: 0, votos_resolvido: 0, fotos: [], detalhes: {}, ...o }) as unknown as Relato;
// Turma do ano passado fecha mesmo com votos; vaga pedida de outubro em diante vale para o ano seguinte
const anoAtual = +dia(0).slice(0, 4);
assert.ok(!aberto(relato({ subtype: 'Turma sem professor', category: 'educacao_ensino', occurred_on: `${anoAtual - 1}-10-05`, votos_aberto: 5 })));
assert.ok(aberto(relato({ subtype: 'Falta de vaga em creche ou escola', category: 'educacao_ensino', occurred_on: `${anoAtual - 1}-12-10` })));
assert.ok(!aberto(relato({ subtype: 'Falta de vaga em creche ou escola', category: 'educacao_ensino', occurred_on: `${anoAtual - 1}-06-10` })));
// "Outra" não separa obra
assert.equal(agruparObras([relato({ detalhes: { obra: 'Escola ou creche' } }), relato({ detalhes: { obra: 'Outra' } }), relato({ detalhes: { obra: 'Prédio público' } })]).length, 2);
// A entrega fecha a sinalização de antes dela
assert.equal(agruparObras([relato({ subtype: 'Obra sem sinalização ou cercamento', category: 'obras_irregular', occurred_on: dia(200) }), relato({ occurred_on: dia(100), resolvido_em: dia(50) })])[0].abertos, 0);
// Domingo e noite não contam como visita sem trabalhadores; o mesmo dia conta uma vez
const depoisDe = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 86400_000).toISOString().slice(0, 10);
// a segunda não pode ser feriado: feriado também não conta como visita sem trabalhadores
const domingo = Array.from({ length: 60 }, (_, k) => dia(k + 2)).find((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0 && !ehFeriado(depoisDe(d)))!;
const segunda = depoisDe(domingo);
const nao = { trabalhadores: 'Não' };
assert.deepEqual(agruparObras([relato({ occurred_on: domingo, detalhes: nao }), relato({ occurred_on: segunda, period: 'noite', detalhes: nao }), relato({ occurred_on: segunda, detalhes: nao }), relato({ occurred_on: segunda, detalhes: nao })])[0].visitas, [{ dia: segunda, sim: false }]);
assert.deepEqual(agruparObras([relato({ occurred_on: '2026-10-12', detalhes: { trabalhadores: 'Não' } })])[0].visitas, []);
// Um ano sem ninguém dizer que continua não é "em aberto"; obra tem a conta dela
assert.equal(aberto(relato({ area: 'educacao', subtype: 'Estrutura precária', category: 'educacao_estrutura', occurred_on: dia(400) })), false);
assert.equal(aberto(relato({ area: 'educacao', subtype: 'Estrutura precária', category: 'educacao_estrutura', occurred_on: dia(400), votos_aberto: 1 })), true);
assert.equal(aberto(relato({ area: 'educacao', subtype: 'Estrutura precária', category: 'educacao_estrutura', occurred_on: dia(300) })), true);
assert.equal(aberto(relato({ area: 'obras', occurred_on: dia(400) })), true);
// Obras: "Não sei" conta do relato; sinalização sem resposta não conta tempo; um "sem placa" fechado pela entrega não diz que puseram a placa
assert.equal(agruparObras([relato({ occurred_on: dia(300), votos_aberto: 2, detalhes: { parada: 'Não sei' } })])[0].parada, 300);
assert.equal(agruparObras([relato({ subtype: 'Obra sem sinalização ou cercamento', category: 'obras_irregular', occurred_on: dia(20) })])[0].parada, null);
{
  const obra = agruparObras([
    relato({ subtype: 'Obra sem placa', category: 'obras_irregular', occurred_on: dia(100) }),
    relato({ occurred_on: dia(90), resolvido_em: dia(60) }),
    relato({ occurred_on: dia(10), detalhes: { parada: 'Mais de um ano' } }),
  ])[0];
  assert.equal(obra.placa, 'Não'); // voltar a andar não põe a placa
  assert.ok(obra.parada! <= 60, String(obra.parada)); // o cartão não passa da retomada
  const vez = obra.prazos.at(-1)!;
  assert.equal(diasAcumulados(vez), null); // e o prazo também não diz "mais de um ano"
}

// Dia útil: feriado e fim de semana não são repartição fechada
assert.ok(ehDiaUtil('2026-11-03'));
for (const d of ['2026-11-02', '2026-11-07', '2026-11-08']) assert.ok(!ehDiaUtil(d), d);
// Repartição: o nome só com dois relatos, salvo "fechada no horário", que fala do prédio
{
  const rep = (reparticao: string, subtype = 'Demora ou descaso no atendimento') => ({ area: 'outros', neighborhood: 'Centro', subtype, detalhes: { reparticao } });
  const [so, f, a, b] = tirarSozinhos([rep('Junta Militar'), rep('CRAS Seminário', 'Repartição fechada no horário'), rep('INSS'), rep('INSS')]);
  assert.equal((so.detalhes as Record<string, string>).reparticao, undefined);
  assert.equal((f.detalhes as Record<string, string>).reparticao, 'CRAS Seminário');
  assert.equal((a.detalhes as Record<string, string>).reparticao, 'INSS');
  assert.equal((b.detalhes as Record<string, string>).reparticao, 'INSS');
}
// Evento vence: o voto dá mais prazo, não prazo infinito; o que é fixo (esgoto a céu aberto) não vence sozinho
const falta = { subtype: 'Falta d’água', category: 'agua_falta' };
assert.ok(!aberto(relato({ ...falta, occurred_on: dia(8) })));
assert.ok(aberto(relato({ ...falta, occurred_on: dia(20), votos_aberto: 3 })));
assert.ok(!aberto(relato({ ...falta, occurred_on: dia(90), votos_aberto: 3 })));
assert.ok(!aberto(relato({ subtype: 'Alagamento', category: 'esgoto_drenagem', occurred_on: dia(40) })));
assert.ok(aberto(relato({ subtype: 'Esgoto a céu aberto', category: 'esgoto_esgoto', occurred_on: dia(90) })));
// "Ainda acontece" é de agora, não do dia em que foi dito
assert.ok(segueAcontecendo(relato({ occurred_on: dia(2) })));
assert.ok(!segueAcontecendo(relato({ occurred_on: dia(10) })));
assert.ok(segueAcontecendo(relato({ occurred_on: dia(10), votos_aberto: 2, votos_resolvido: 1 })));
// O degrau depois de relatar
assert.equal(DEGRAUS.esgoto_esgoto?.[1], 'arce');
assert.equal(DEGRAUS.esgoto_drenagem?.[1], 'seinfra');
// Saúde: resposta de escala conta quem respondeu; com poucos relatos no posto, sem texto nem "já avisado"
{
  const pac = (espera: string, i: number) => ({ id: String(i), area: 'saude', neighborhood: 'Centro', subtype: 'Demora no atendimento', public_summary: 'texto', comunicado: 'sim', detalhes: { unidade: 'USF Teste', espera } });
  const um = tirarSozinhos([pac('Mais de um dia', 1)])[0] as { public_summary: unknown; comunicado: unknown; detalhes: Record<string, string> };
  assert.equal(um.public_summary, null);
  assert.equal(um.comunicado, null);
  assert.equal(um.detalhes.espera, undefined);
  const seis = tirarSozinhos([...Array.from({ length: 6 }, (_, i) => pac('Menos de 1 hora', i)), pac('Mais de um dia', 9)]) as { public_summary: unknown; detalhes: Record<string, string> }[];
  assert.equal(seis.filter((r) => r.detalhes.espera).length, 0); // relato a relato, nunca: só a soma
  const tot = totaisDaSaude([...Array.from({ length: 6 }, (_, i) => pac('Menos de 1 hora', i)), pac('Mais de um dia', 9)].map((x) => ({ ...x, occurred_on: '2026-11-01' })), '2026-10-01');
  assert.equal(tot.unidades['USF Teste'].espera['Mais de um dia'], 1); // "1 de 7", não "0 de 6"
  assert.equal(tot.cidade.espera['Menos de 1 hora'], 6);
  assert.deepEqual(totaisDaSaude([pac('Mais de um dia', 1)].map((x) => ({ ...x, occurred_on: '2026-11-01' })), '2026-10-01'), { cidade: {}, unidades: {} });
  assert.equal(seis[0].public_summary, 'texto');
}
// Busca de unidade: número, doutor, hífen e grafia
for (const q of ['muriti 2', 'ponta-da-serra', 'granjeiro']) assert.ok(UNIDADES.some(buscaUnidade(q)), q);
// Remédio: o voto que fecha um fecha o mesmo remédio da mesma unidade
assert.equal(chaveDoMesmoProblema({ area: 'saude', subtype: 'Falta de remédio', neighborhood: 'Centro', detalhes: { unidade: 'USF X', remedio: 'Losartana 50mg' } }), chaveDoMesmoProblema({ area: 'saude', subtype: 'Falta de remédio', neighborhood: 'Centro', detalhes: { unidade: 'USF X', remedio: 'losartana' } }));
// Coleta: feriado, dia sem rota, antes do horário e o que já passou não são falha
const coleta = (neighborhood: string, occurred_on: string, period: string, resolvido_em: string | null = null) => ({ subtype: 'Coleta não passou', neighborhood, occurred_on, period, resolvido_em });
assert.ok(!falhaDeColeta(coleta('Vila Alta', '2026-12-25', 'tarde'))); // sexta, feriado
assert.ok(falhaDeColeta(coleta('Vila Alta', '2027-01-08', 'tarde'))); // sexta, depois das 15h
assert.ok(!falhaDeColeta(coleta('Pimenta', '2026-11-09', 'manha'))); // rota de 12h às 22h
assert.ok(falhaDeColeta(coleta('Pimenta', '2026-11-09', 'noite')));
assert.ok(!falhaDeColeta(coleta('Vila Alta', '2026-11-09', 'tarde', '2026-11-09'))); // atrasou, já passou
assert.ok(!falhaDeColeta(coleta('Batateiras', '2026-11-08', 'tarde'))); // fora da programação, domingo
assert.ok(falhaDeColeta(coleta('Batateiras', '2026-11-09', 'manha')));
// Próxima coleta: de sábado para a segunda; feriado não entra; no Centro, cada rua tem a sua
assert.equal(proximaColeta('Vila Alta', '2026-11-07')?.dias, 2);
assert.equal(proximaColeta('Vila Alta', '2026-12-23')?.diaDaSemana, 1); // 25/12 é sexta e feriado: fica para a segunda, 28/12
assert.equal(proximaColeta('Centro', '2026-11-07'), null);
assert.ok(LUGARES_DA_COLETA.includes('Dom Quintino') && !LUGARES_DA_COLETA.includes('Ossean Araripe'));
// Descarte com poucos relatos: sem texto nem "já avisado"; plaqueta com letra não fecha outro poste
{
  const d = (i: number) => ({ id: String(i), area: 'limpeza', category: 'limpeza_descarte', neighborhood: 'Pimenta', subtype: 'Entulho', public_summary: 'texto', comunicado: 'sim', detalhes: { canal: 'meioAmbiente' } });
  const [um] = tirarSozinhos([d(1)]) as { public_summary: unknown; comunicado: unknown; detalhes: Record<string, string> }[];
  assert.equal(um.public_summary, null);
  assert.equal(um.detalhes.canal, undefined);
  assert.equal((tirarSozinhos(Array.from({ length: 5 }, (_, i) => d(i)))[0] as { public_summary: unknown }).public_summary, 'texto');
  assert.equal(chaveDoMesmoProblema({ area: 'iluminacao', subtype: 'Lâmpada apagada à noite', neighborhood: 'Centro', detalhes: { plaqueta: 'AB-1043' } }), null);
  assert.ok(chaveDoMesmoProblema({ area: 'iluminacao', subtype: 'Lâmpada apagada à noite', neighborhood: 'Centro', detalhes: { plaqueta: '1043' } }));
}
// Educação: um relato só, na escola ou num sítio, sem texto nem "já avisado"; ensino médio segue para a CREDE
{
  const esc = (escola: string, neighborhood = 'Centro', etapa = 'Fundamental') => ({ area: 'educacao', category: 'educacao_ensino', subtype: 'Falta de merenda', neighborhood, public_summary: 'texto', comunicado: 'sim', detalhes: { escola, etapa } });
  const [um] = tirarSozinhos([esc('EEF Rotary')]) as { public_summary: unknown; comunicado: unknown; detalhes: Record<string, string> }[];
  assert.equal(um.public_summary, null);
  assert.equal(um.comunicado, null);
  assert.equal(um.detalhes.etapa, undefined);
  assert.equal((tirarSozinhos([esc('EEM X', 'Centro', 'Ensino médio')])[0] as { detalhes: Record<string, string> }).detalhes.etapa, 'Ensino médio');
  assert.equal((tirarSozinhos(Array.from({ length: 6 }, () => esc('EEF Grande')))[0] as { public_summary: unknown }).public_summary, 'texto');
  assert.equal((tirarSozinhos(Array.from({ length: 6 }, () => esc('', 'Outra localidade')))[0] as { public_summary: unknown }).public_summary, null);
}
assert.ok(!diaDeAula('2026-11-02')); // segunda, Finados
// Caso sensível raro perde o bairro; a partir de 3 no mês, no bairro e na categoria, fica; o que tem período não muda
{
  const s = (neighborhood: string, occurred_on = '2026-08-01') => ({ period: null, occurred_on, neighborhood, category: 'sexual', lat: -7.2345, lng: -39.4095 });
  // tipos diferentes no mesmo bairro e mês: três casos sozinhos, mesmo somando 3 na categoria
  const tres = juntarRaros(['Ameaça', 'Violência doméstica', 'Homicídio'].map((subtype) => ({ ...s('Seminário'), subtype })));
  assert.deepEqual(tres.map((l) => l.neighborhood), ['Outra localidade', 'Outra localidade', 'Outra localidade']);
  const [um] = juntarRaros([s('Seminário')]);
  assert.equal(um.neighborhood, 'Outra localidade');
  assert.equal(um.lat, -7.2);
  assert.equal(juntarRaros([s('Centro'), s('Centro'), s('Centro')])[0].neighborhood, 'Centro');
  assert.equal(juntarRaros([s('Centro'), s('Centro'), s('Centro', '2026-09-01')])[0].neighborhood, 'Outra localidade');
  assert.equal(juntarRaros([{ ...s('Centro'), period: 'noite' }])[0].neighborhood, 'Centro');
}
// Golpe e ameaça têm caminho próprio
assert.equal(situacaoDo('patrimonio', 'Golpe').id, 'golpe');
assert.equal(situacaoDo('pessoa', 'Perseguição').id, 'ameaca');
assert.ok(ORGAOS.semace && ORGAOS.icmbio);
console.log(`check-servicos: ok (${a.length} relatos de demonstração válidos; fotos só JPG/PNG/WEBP, sem EXIF)`);
})();

// bairro digitado com espaço a mais, sem acento ou em caixa alta cai na grafia oficial
assert.equal(acharBairro('parque  GRANJEIRO')?.name, 'Parque Granjeiro');
assert.equal(acharBairro(' zacarias goncalves ')?.name, 'Zacarias Gonçalves');
assert.equal(acharBairro('Grangeiro')?.name, 'Grangeiro');
assert.equal(acharBairro('Sítio Fundão'), undefined);
// quem resolve: a categoria manda quando tem responsável próprio
assert.equal(orgaoDe('esgoto', 'esgoto_drenagem'), 'servicos');
assert.equal(orgaoDe('esgoto', 'esgoto_esgoto'), 'ambiental');
assert.equal(orgaoDe('iluminacao', 'iluminacao_energia'), 'enel');
assert.equal(orgaoDe('iluminacao', 'iluminacao_publica'), 'seinfra');
assert.equal(orgaoDe('agua', null), 'saaec');
for (const [id, c] of Object.entries(CATEGORIAS)) if (c.orgao) assert.ok((AREAS[c.area].orgaos as readonly string[]).includes(c.orgao), `${id}: órgão fora da área`);

// toda pergunta limitada a tipos cita tipos que existem na área (um nome errado esconde a pergunta)
for (const [id, A] of Object.entries(AREAS)) {
  const tiposDaArea = new Set(Object.values(A.categorias as Record<string, { subtypes: readonly { label: string }[] }>).flatMap((c) => c.subtypes.map((t) => t.label)));
  for (const q of A.perguntas as readonly { id: string; tipos?: readonly string[] }[]) for (const t of q.tipos ?? []) assert.ok(tiposDaArea.has(t), `${id}.${q.id}: tipo inexistente "${t}"`);
}

// a view do banco (migração 0020) generaliza o lugar do caso sensível pela lista de bairros e pelos tipos
// sensíveis: os dois têm de ser os mesmos do site
const m20 = readFileSync('db/migrations/0020_localidade_sensivel.sql', 'utf8');
assert.deepEqual([...m20.matchAll(/^ {2}\('(.+)'\)/gm)].map((m) => m[1].replace(/''/g, "'")).sort(), BAIRROS.map((b) => b.name).sort(), '0020: bairros diferentes de lib/bairros.ts');
const m26 = readFileSync('db/migrations/0035_saude_e_onibus_na_view.sql', 'utf8');
for (const t of SUBTIPOS_SENSIVEIS_SQL) assert.ok(m26.includes(`'${t}'`), `0028: falta o tipo sensível ${t}`);
// número do órgão citado no relato não pode ser recusado como telefone
for (const o of Object.values(ORGAOS) as { id: string; contato?: string; extra?: { rotulo: string } }[]) for (const c of [o.contato, o.extra?.rotulo]) { const d = (c ?? '').replace(/\D/g, ''); if (d.length >= 10 && d.length <= 13 && !d.startsWith('0800')) assert.ok(TELEFONES_PUBLICOS.has(d.slice(-8)), `telefone de ${o.id} fora de TELEFONES_PUBLICOS`); }


// A palavra "água" termina igual ao dado: com falta, baixa também parada e sem movimento; esgoto só sobe com esgoto em aberto
const css = readFileSync('app/globals.css', 'utf8');
assert.match(css, /\.t-agua\[data-seca\]::after \{ --mar: \.62em;/, 'com falta, a água da palavra fica baixa no fim');
assert.match(css, /\.t-esgoto:not\(\[data-sobe\]\)::after/, 'sem esgoto em aberto, a palavra não mostra esgoto');
const pAgua = readFileSync('components/servicos/PaginaAgua.tsx', 'utf8');
assert.ok(pAgua.includes('data-seca={bairros.some(semAguaAgora)'), 'a palavra segue a mesma regra da caixa "Sem água"');
assert.ok(readFileSync('components/servicos/PaginaEsgoto.tsx', 'utf8').includes("r.category === 'esgoto_esgoto' && r.subtype !== 'Rua sem rede de esgoto' && aberto(r)"), 'bueiro, chuva e rua sem rede não fazem o esgoto subir');

// Saúde e ruas: a hora que o servidor apaga nem é perguntada; remédio escrito de outro jeito é o mesmo; nome de posto não é recusado
assert.ok(soPeriodoNoRelato('ruas', 'Buraco') && !soPeriodoNoRelato('ruas', 'Ônibus ou topic não passou'));
assert.ok(soPeriodoNoRelato('iluminacao', 'Poste apagado') && !soPeriodoNoRelato('iluminacao', 'Falta de energia'));
assert.ok(soPeriodoNoRelato('ambiente', 'Som alto recorrente') && !soPeriodoNoRelato('ambiente', 'Queimada'));
assert.ok(!soPeriodoNoRelato('agua', 'Falta d’água') && soPeriodoNoRelato('saude', 'Falta de médico'));
assert.equal(chaveRemedio('Vacina contra a gripe'), chaveRemedio('vacina da gripe'));
assert.equal(chaveRemedio('losartana 50'), chaveRemedio('Losartana 50mg'));
// ponytail: "Dr. José" segue recusado como nome de médico; o posto vem da lista, quase ninguém o escreve inteiro
for (const u of UNIDADES.filter((x) => !/\bDr\./.test(x.nome))) assert.notEqual(filterText(`${u.nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()} sem medico`).severity, 'block', u.nome);
assert.match(css, /\.t-buraco\[data-cede\] \.cova \{ transform: scaleX\(1\);/, 'com buraco em aberto, o buraco da palavra fica aberto');
assert.ok(readFileSync('components/servicos/PaginaRuas.tsx', 'utf8').includes("r.category === 'ruas_pavimento' && aberto(r)) || undefined"), 'ônibus e placa não abrem o buraco');

// PNG com fundo transparente fica branco, não preto
{
  const transp = await sharp({ create: { width: 40, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const st = await sharp((await reprocessar(transp)).dados).stats();
  assert.ok(st.channels[0].mean > 250, 'PNG transparente virou preto');
}

// Coleta: relato da manhã, antes de a rota acabar, só vira falha com um vizinho confirmando depois (Pimenta passa até as 22h)
{
  const manha = { subtype: 'Coleta não passou', neighborhood: 'Pimenta', occurred_on: '2026-11-03', period: 'manha', resolvido_em: null };
  assert.equal(falhaDeColeta(manha), false);
  assert.equal(falhaDeColeta({ ...manha, confirmacoes: 1 }), true);
}
assert.match(css, /\.lampada\[data-apagou\] \{ color: color-mix/, 'com poste apagado, a palavra termina fraca');
assert.ok(!css.includes('.t-passou::after'), 'o caminhão não apaga mais o lixo da palavra');

// Obras: a escola escrita de três jeitos é uma só; feriado não prova obra parada; a placa de obra entregue não conta
assert.equal(chaveEscola('EEIEF Pedro Felício'), chaveEscola('escola pedro felicio'));
assert.equal(chaveEscola('Pedro Felício'), chaveEscola('ESCOLA PEDRO FELÍCIO'));
assert.ok(chaveEscola('Escola'));
assert.match(css, /\.t-parada\[data-obra\]::after \{ display: block;/, 'sem obra com problema, sem fita');

// Som na área de Segurança sai a ~1 km, como em Ambiente; e a repartição sem rampa não perde o nome
assert.ok(m26.includes("'Perturbação do sossego', 'Maus-tratos a animais', 'Arrombamento', 'Agressão', 'Atropelamento'"), '0033: sossego, maus-tratos, arrombamento, agressão e atropelamento a ~1 km');
assert.ok(!css.includes('.folha-vento {'), 'a brisa sem dado nenhum saiu');

// Rodada 68: a Sexta-feira Santa muda de data; os outros dias perto dela seguem normais
for (const d of ['2024-03-29', '2026-04-03', '2027-03-26', '2028-04-14']) assert.equal(ehFeriado(d), true, d);
for (const d of ['2026-04-02', '2026-04-04', '2027-03-27']) assert.equal(ehFeriado(d), false, d);
// quem não sabe o nome da unidade procura pelo que precisa
const achar = (q: string) => UNIDADES.filter(buscaUnidade(q)).map((u) => u.id);
assert.deepEqual(achar('ceo'), ['centro-de-especialidades-odontologicas-do-crato']);
assert.deepEqual(achar('dentista'), ['centro-de-especialidades-odontologicas-do-crato']);
assert.deepEqual(achar('saude mental').sort(), ['caps-ad', 'caps-iii']);
assert.deepEqual(achar('dengue'), ['nucleo-de-endemias']);
assert.deepEqual(achar('pe cicero'), ['usf-da-vila-padre-cicero']);
assert.deepEqual(achar('aderson'), ['policlinica-regional-do-crato']);
// aberta agora: cada formato de horário da lista
const H = (h: number, m = 0) => h * 60 + m;
const MANHA_TARDE = 'De segunda a sexta das 7h30 às 11h30 e 13h às 17h';
assert.equal(agoraNaUnidade(MANHA_TARDE, 1, H(7))?.texto, 'Pela lista, fechada agora. Abre às 7h30.');
assert.equal(agoraNaUnidade(MANHA_TARDE, 1, H(7, 30))?.texto, 'Pela lista, aberta agora, até as 11h30.');
assert.equal(agoraNaUnidade(MANHA_TARDE, 1, H(12))?.texto, 'Pela lista, fechada agora. Abre às 13h.');
assert.equal(agoraNaUnidade(MANHA_TARDE, 1, H(17))?.texto, 'Pela lista, já fechou por hoje.');
assert.equal(agoraNaUnidade(MANHA_TARDE, 0, H(9)), null); // domingo: quem avisa é fechadoHoje
const NOTURNO = `${MANHA_TARDE}; segunda e quarta-feira (atendimento noturno): 17h às 21h`;
assert.equal(agoraNaUnidade(NOTURNO, 1, H(15))?.texto, 'Pela lista, aberta agora, até as 21h.');
assert.equal(agoraNaUnidade(NOTURNO, 2, H(15))?.texto, 'Pela lista, aberta agora, até as 17h.');
assert.equal(agoraNaUnidade('De segunda a sexta das 7h às 21h. Aos sábados e domingos das 7h às 19h', 6, H(20))?.texto, 'Pela lista, já fechou por hoje.');
assert.equal(agoraNaUnidade('De segunda a sexta das 7h às 21h. Aos sábados e domingos das 7h às 19h', 2, H(20))?.aberta, true);
assert.equal(agoraNaUnidade('Nas quartas-feira das 8h às 14h', 3, H(9))?.aberta, true);
assert.equal(agoraNaUnidade('Nas quartas-feira das 8h às 14h', 4, H(9)), null);
assert.equal(agoraNaUnidade('De segunda a sexta-feira, das 7h30 às 16h30', 5, H(16))?.texto, 'Pela lista, aberta agora, até as 16h30.');
assert.equal(agoraNaUnidade('24 horas', 0, H(3))?.aberta, true);
assert.equal(agoraNaUnidade('Das 7h às 17h', 2, H(9)), null); // sem os dias, não afirma
assert.equal(agoraNaUnidade(undefined, 2, H(9)), null);
// todo horário da lista dá resposta num dia de semana comum (senão o aviso some sem ninguém ver)
for (const u of UNIDADES) if (u.horario && !/^Nas |^Das /.test(u.horario)) assert.notEqual(agoraNaUnidade(u.horario, 1, H(9)), null, u.nome);
// os dados que a ficha mostra
assert.equal(unidadePorId('policlinica-regional-do-crato')?.telefone, '(88) 2018-1892');
for (const u of UNIDADES.filter((x) => x.tipo === 'hospital')) assert.ok(u.endereco && u.telefone && u.horario === '24 horas', u.nome);
assert.equal(responsavelDaUnidade(unidadePorId('centro-de-zoonoses')!)[0], 'zoonoses');
assert.equal(responsavelDaUnidade(unidadePorId('nucleo-de-endemias')!)[0], 'endemias');
const { remediosEmFalta } = await createJiti(import.meta.url, { alias: { '@': process.cwd() } }).import<typeof import('../components/servicos/remedios')>('../components/servicos/remedios');
// remédio: dois relatos no mesmo posto, um escrito sem acento (relato antigo), contam juntos; um relato só não aparece
const USF = UNIDADES.find((u) => /Fábio Pinheiro/.test(u.nome))!;
const falta = (id: string, unidade: string, remedio = 'Insulina') => ({ id, area: 'saude', subtype: 'Falta de remédio', occurred_on: hojeNoCrato(-1), status: 'publicado', resolvido_em: null, votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, detalhes: { unidade, remedio } }) as unknown as Parameters<typeof remediosEmFalta>[0][number];
const semAcentoDe = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lista68 = remediosEmFalta([falta('a', USF.nome), falta('b', semAcentoDe(USF.nome)), falta('c', USF.nome, 'Losartana')]);
assert.deepEqual(lista68.map((g) => [g.nome, g.onde.map(([l]) => l)]), [['Insulina', [USF.nome]]]);

// Rodada 69: atraso não é falha, e a coleta perdida vale até a próxima da rota
{
  const noite = { subtype: 'Coleta não passou', neighborhood: 'Pimenta', occurred_on: '2026-11-04', period: 'noite', resolvido_em: null };
  assert.equal(falhaDeColeta(noite), true);
  assert.equal(falhaDeColeta({ ...noite, ainda_acontece: 'nao' }), false);
  assert.equal(falhaDeColeta({ ...noite, ainda_acontece: 'nao', confirmacoes: 1 }), true);
  const { aberto: abertoAgora, dia: diaAtras } = await createJiti(import.meta.url, { alias: { '@': process.cwd() } }).import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos');
  const perdida = (neighborhood: string, occurred_on: string, votos_aberto = 0) => ({ id: 'x', subtype: 'Coleta não passou', neighborhood, occurred_on, period: 'noite', resolvido_em: null, confirmacoes: 0, votos_aberto, votos_resolvido: 0, ainda_acontece: null, detalhes: {} }) as unknown as Relato;
  // rota de segunda, quarta e sexta: de 3 a 6 dias atrás, já houve coleta depois
  const antiga = [3, 4, 5, 6].map((n) => diaAtras(n)).find((d) => rotasDoDia('Vila Alta', d).length);
  assert.equal(abertoAgora(perdida('Vila Alta', antiga!)), false, antiga);
  // três vizinhos dizendo que continua: segue aberta
  assert.equal(abertoAgora(perdida('Vila Alta', antiga!, 3)), true, antiga);
  // rota semanal: perdeu há menos de uma semana, a próxima ainda não veio
  const dias = [1, 2, 3, 4, 5, 6].map((n) => diaAtras(n));
  const semanal = ['Guaribas', 'Sítio Rosto', 'Vila Malhada'].flatMap((b) => dias.filter((d) => rotasDoDia(b, d).length).map((d) => [b, d] as const))[0];
  assert.equal(abertoAgora(perdida(semanal[0], semanal[1])), true, semanal.join());
  // de hoje segue aberta em qualquer rota
  assert.equal(abertoAgora(perdida('Vila Alta', diaAtras(0))), true);
}
// coleta seletiva: só os bairros das rotas da AARC, em qualquer grafia
assert.equal(seletivaDe('Vila Lobo'), 'terça, a partir das 7h');
assert.equal(seletivaDe('centro'), 'segunda a sexta, a partir das 13h');
assert.equal(seletivaDe('Parque Granjeiro'), 'terça, a partir das 13h');
assert.equal(seletivaDe('Pimenta'), undefined);
assert.equal(seletivaDe(''), undefined);
// a página cita o prazo certo da ANEEL
assert.match(readFileSync('components/servicos/PaginaIluminacao.tsx', 'utf8'), /até 5 anos para pedir o ressarcimento/);

// Rodada 70: grafias de escola
{
  const { nomeLugar, padroesPorDiaDaSemana } = await import('../lib/padroes');
  assert.equal(nomeLugar('E.E.F Pedro Felício'), 'EEF Pedro Felício');
  assert.equal(nomeLugar('E.E.I.E.F Dom Quintino'), 'EEIEF Dom Quintino');
  assert.equal(nomeLugar('E. E. F. Pedro Felício'), 'EEF Pedro Felício');
  assert.equal(nomeLugar('E.E.F. Pedro Felício'), 'EEF Pedro Felício');
  for (const t of ['EMEIF Pedro Felício', 'EMEIEF Pedro Felício', 'EMEI Pedro Felício', 'EEIF Pedro Felício', 'Esc. Pedro Felício', 'Escola de Educação Infantil e Ensino Fundamental Pedro Felício', 'E.E.F Pedro Felício']) assert.equal(chaveEscola(nomeLugar(t)!), 'pedro felicio', t);
  assert.equal(chaveEscola('Escola de Tempo Integral 18 de Maio'), chaveEscola('EEF 18 de Maio'));
  // três segundas, três grafias: é um padrão só
  const segunda = (n: number) => new Date(Date.UTC(2026, 9, 5 + n * 7)).toISOString().slice(0, 10);
  const relatos = ['EEF Pedro Felício', 'Escola Pedro Felício', 'Pedro Felício'].map((escola, i) => ({ occurred_on: segunda(i), detalhes: { escola } })) as unknown as Parameters<typeof padroesPorDiaDaSemana>[0];
  assert.equal(padroesPorDiaDaSemana(relatos, (r) => r.detalhes.escola, '2026-10-26', { normal: chaveEscola }).length, 1);
  assert.equal(padroesPorDiaDaSemana(relatos, (r) => r.detalhes.escola, '2026-10-26').length, 0);
}
// "Resolveram" escondido não reabre o relato
{
  const [saiu] = tirarSozinhos([{ area: 'educacao', neighborhood: 'Centro', subtype: 'Merenda ruim', category: 'educacao_merenda', ainda_acontece: null as string | null, detalhes: { escola: 'EEF X', resposta: 'Resolveram' } }]);
  assert.equal(saiu.ainda_acontece, 'nao');
  assert.equal((saiu.detalhes as Record<string, string>).resposta, undefined);
  const [continua] = tirarSozinhos([{ area: 'educacao', neighborhood: 'Centro', subtype: 'Merenda ruim', category: 'educacao_merenda', ainda_acontece: 'sim' as string | null, detalhes: { escola: 'EEF X', resposta: 'Resolveram' } }]);
  assert.equal(continua.ainda_acontece, 'sim');
}
// a lista de escolas está na forma que a busca compara
for (const e of ESCOLAS) assert.equal(semSigla(e), e, e);

// Rodada 71: o que protege quem relata e o que o relato diz
assert.equal(situacaoDo('patrimonio', 'Assalto').id, 'roubado');
assert.equal(situacaoDo('patrimonio', 'Furto de celular').id, 'celular');
assert.equal(chaveDoMesmoProblema({ area: 'outros', subtype: 'Falta de acessibilidade em prédio público', neighborhood: 'Centro', detalhes: { reparticao: 'Fórum do Crato' } }), chaveDoMesmoProblema({ area: 'outros', subtype: 'Falta de acessibilidade em prédio público', neighborhood: 'Pimenta', detalhes: { reparticao: 'FORUM DO CRATO' } }));
assert.equal(chaveDoMesmoProblema({ area: 'outros', subtype: 'Repartição fechada no horário', neighborhood: 'Centro', detalhes: { reparticao: 'Fórum do Crato' } }), null);

// Rodada 72: a caixa diz o tipo e a data do mesmo relato; voto velho não vira "sem água agora"; alagamento é drenagem
{
  const j72 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j72.import('react'); // a página tem JSX já no carregamento
  const { situacao, semAguaAgora } = await j72.import<typeof import('../components/servicos/PaginaAgua')>('../components/servicos/PaginaAgua.tsx');
  const { deChuva } = await j72.import<typeof import('../components/servicos/PaginaEsgoto')>('../components/servicos/PaginaEsgoto.tsx');
  const { hojeIso, somaDias } = await j72.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos.ts');
  const quando = (n: number) => somaDias(hojeIso(), -n);
  const r72 = (o: Record<string, unknown>) => ({ id: String(Math.random()), area: 'agua', category: 'agua_falta', neighborhood: 'Centro', subtype: 'Falta d’água', occurred_on: quando(0), detalhes: {}, comunicado: null, ainda_acontece: null, resolvido_em: null, votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, fotos: [], ...o }) as never;
  const misto = situacao('Centro', [r72({ subtype: 'Água fraca' }), r72({ occurred_on: quando(3) })]);
  assert.equal(misto.pior, 'Falta d’água');
  assert.equal(misto.mostrado.occurred_on, quando(3));
  assert.equal(semAguaAgora(misto), false);
  assert.equal(semAguaAgora(situacao('Centro', [r72({ occurred_on: quando(1), votos_aberto: 1 })])), true);
  assert.equal(semAguaAgora(situacao('Centro', [r72({ occurred_on: quando(10), votos_aberto: 3 })])), false);
  const e72 = (o: Record<string, unknown>) => r72({ area: 'esgoto', category: 'esgoto_drenagem', subtype: 'Alagamento', ...o });
  assert.equal(deChuva(e72({})), true);
  assert.equal(deChuva(e72({ category: 'esgoto_esgoto', subtype: 'Esgoto a céu aberto', detalhes: { chuva: 'Sim' } })), false);
  assert.equal(deChuva(e72({ detalhes: { chuva: 'Não' } })), false);
}

// Rodada 73: os telefones da página sem internet são os mesmos do site
{
  const sw = readFileSync('public/sw.js', 'utf8');
  for (const o of [ORGAOS.saaec, ORGAOS.ambiental, ORGAOS.enel, ORGAOS.ouvidoria, ORGAOS.bombeiros, ORGAOS.defesaCivil]) {
    assert.ok(sw.includes(`'${o.href.replace('tel:', '')}'`) && sw.includes(`'${o.contato}'`), `sw.js sem ${o.nome}`);
  }
  assert.ok(!/caches\.|indexedDB|localStorage/.test(sw), 'o service worker não guarda nada');
}

// Rodada 73: buraco vai à Seinfra; distrito é o mesmo lugar; sítio não vira padrão pelo nome da linha; a outra fonte aparece
{
  const j73 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  const { semDistrito } = await j73.import<typeof import('../lib/bairros')>('../lib/bairros.ts');
  const { outraFonte, UNIDADES, CEO } = await j73.import<typeof import('../lib/unidades-saude')>('../lib/unidades-saude.ts');
  assert.equal(orgaoDoRelato('ruas', { subtype: 'Buraco', category: 'ruas_pavimento', detalhes: {} }), 'seinfra');
  assert.equal(orgaoDoRelato('ruas', { subtype: 'Calçada quebrada', category: 'ruas_calcada', detalhes: {} }), 'controleUrbano');
  assert.equal(semDistrito('Distrito de Ponta da Serra'), 'Ponta da Serra');
  assert.equal(semDistrito('Centro'), 'Centro');
  assert.ok(outraFonte(UNIDADES.find((u) => u.id === CEO)!)?.includes('sábado'));
  assert.equal(outraFonte({ id: 'x', tipo: 'usf', horario: 'De segunda a sexta das 7h30 às 11h30 e 13h às 17h' }), null);
  assert.ok(outraFonte({ id: 'x', tipo: 'usf', horario: 'De segunda a sexta das 8h às 14h' }));
  const { padroesDaArea } = await j73.import<typeof import('../components/servicos/Padroes')>('../components/servicos/Padroes.tsx');
  const onibus = (neighborhood: string, linha: string) => [1, 2, 3, 4, 5, 6].map((n, i) => ({ id: `${neighborhood}${i}`, area: 'ruas', category: 'ruas_transporte', subtype: 'Ônibus ou topic não passou', neighborhood, occurred_on: new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), detalhes: { linha, hora: '05:40' }, comunicado: null, ainda_acontece: null, resolvido_em: null, votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, fotos: [] })) as never[];
  assert.equal(padroesDaArea('ruas', onibus('Sítio Baixio do Muquém', 'Topic do Sitio Baixio')).length, 0);
  assert.ok(padroesDaArea('ruas', onibus('Sítio Baixio do Muquém', 'Linha 3')).length > 0, 'linha com número continua');
}

// Rodada 74: uma conta só de postes; coleta de hoje antes do fim do horário não é falha; queda de energia é do dia
{
  const j74 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j74.import('react');
  const { hojeNoCrato, horaNoCrato } = await j74.import<typeof import('../lib/cities')>('../lib/cities.ts');
  const { falhaDeColeta: falha, proximaColeta: prox } = await j74.import<typeof import('../lib/coleta')>('../lib/coleta.ts');
  const { aberto: abre, somaDias: soma } = await j74.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos.ts');
  const base = { id: 'x', area: 'iluminacao', category: 'iluminacao_energia', neighborhood: 'Centro', detalhes: {}, comunicado: null, ainda_acontece: null, resolvido_em: null, votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, fotos: [], lat: -7.2, lng: -39.4, period: 'manha' };
  const hoje74 = hojeNoCrato();
  const queda = (n: number, o: Record<string, unknown> = {}) => ({ ...base, subtype: 'Falta de energia', occurred_on: soma(hoje74, -n), ...o }) as never;
  assert.equal(abre(queda(1)), true);
  assert.equal(abre(queda(2)), false, 'queda de anteontem, sem voto, já não é "em aberto"');
  assert.equal(abre(queda(3, { votos_aberto: 1 })), true, 'com voto de que continua, segue');
  assert.equal(abre(queda(8, { votos_aberto: 1 })), false);
  // antes das 11h a rota de 5h às 11h ainda vai passar; depois, conta
  const rota = (d: string, period: string) => ({ subtype: 'Coleta não passou', neighborhood: 'São Miguel', occurred_on: d, period, resolvido_em: null, confirmacoes: 0 });
  assert.equal(falha(rota('2026-10-26', 'manha')), true, 'dia que passou: pelo período');
  if ([1, 3, 5].includes(new Date(`${hoje74}T12:00:00Z`).getUTCDay())) assert.equal(falha(rota(hoje74, 'manha')), Number(horaNoCrato().slice(0, 2)) >= 11);
  assert.ok(prox('Serrinha', '2026-04-14')?.dias, 'rota semanal com a próxima em feriado ainda tem próxima');
}

// Rodada 75: escola genérica não junta; turma fechada não confirma; defeito encerra a parada; ponto facultativo não prova falha
{
  const j75 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j75.import('react');
  const { chaveEscola } = await j75.import<typeof import('../lib/padroes')>('../lib/padroes.ts');
  const { ESCOLAS, semSigla } = await j75.import<typeof import('../lib/escolas')>('../lib/escolas.ts');
  const { ehFeriado } = await j75.import<typeof import('../lib/feriados')>('../lib/feriados.ts');
  const { agruparObras, semConfirmar } = await j75.import<typeof import('../components/servicos/obras')>('../components/servicos/obras.ts');
  const { somaDias: soma, hojeIso: hoje75 } = await j75.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos.ts');
  assert.notEqual(chaveEscola('Creche do bairro'), chaveEscola('Escola municipal do bairro'));
  assert.equal(chaveEscola('EEF Pedro Felício'), chaveEscola('pedro felicio'));
  for (const e of ESCOLAS) assert.equal(chaveEscola(e), e, `nome oficial genérico: ${e}`);
  for (const n of ['Escola Estadual de Educação Profissional Governador Virgílio Távora', 'CEJA Gilberto Pereira da Cunha', 'Projeto Nova Vida']) assert.ok(ESCOLAS.has(semSigla(n)), n);
  for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27', '2026-12-25']) assert.ok(ehFeriado(d), d);
  assert.equal(ehFeriado('2027-02-10'), false);
  const q = (n: number) => soma(hoje75(), -n);
  const ob = (n: number, o: Record<string, unknown>) => ({ id: `o${n}${String(o.subtype)}`, area: 'obras', category: 'obras_andamento', subtype: 'Obra parada', neighborhood: 'Centro', lat: -7.2, lng: -39.4, occurred_on: q(n), period: 'manha', detalhes: {}, comunicado: null, ainda_acontece: null, resolvido_em: null, votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, fotos: [], ...o }) as never;
  const comDefeito = agruparObras([ob(300, {}), ob(5, { category: 'obras_irregular', subtype: 'Defeito logo depois de entregue' })])[0];
  assert.ok(!comDefeito.vivos.some((x: { category: string }) => x.category === 'obras_andamento'), 'defeito diz que entregaram');
  assert.equal(semConfirmar(agruparObras([ob(520, {}), ob(2, { category: 'obras_irregular', subtype: 'Obra sem sinalização ou cercamento' })])[0]), true, 'sinalização de ontem não confirma a parada');
  assert.equal(semConfirmar(agruparObras([ob(520, { votos_aberto: 1 })])[0]), false);
  const sabado = (() => { let d = q(7); while (new Date(`${d}T12:00:00Z`).getUTCDay() !== 6) d = soma(d, -1); return d; })();
  assert.equal(agruparObras([{ ...(ob(0, { occurred_on: sabado, period: 'tarde', detalhes: { trabalhadores: 'Não' } }) as object) } as never])[0].visitas.length, 0, 'sábado à tarde não prova obra parada');
}

// Rodada 76: denúncia em sítio não aponta a família; feriado não conta nas "últimas 8"; a barra do navegador e a outra aba seguem o tema
assert.ok((m26.match(/'Corte de árvore irregular', 'Ocupação de área protegida', 'Animal abandonado'/g) ?? []).length === 3, '0029: os três tipos nas três cláusulas');
assert.ok(readFileSync('components/TrocarTema.tsx', 'utf8').includes('BroadcastChannel') && readFileSync('components/TrocarTema.tsx', 'utf8').includes('theme-color'));
{
  const j76 = createJiti(import.meta.url, { alias: { '@': process.cwd() } });
  const { padroesPorDiaDaSemana } = await j76.import<typeof import('../lib/padroes')>('../lib/padroes.ts');
  const rel = (d: string) => ({ neighborhood: 'Centro', occurred_on: d, detalhes: {} });
  const [p] = padroesPorDiaDaSemana([rel('2026-11-09'), rel('2026-10-26'), rel('2026-10-19')] as never[], (r: { neighborhood: string }) => r.neighborhood, '2026-11-09');
  assert.equal(p.de, 6, 'as segundas 02/11 e 12/10 são feriado, sem relato: ficam de fora');
}

// Rodada 77: água e esgoto
{
  const j77 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j77.import('react');
  const { situacao, semAguaAgora } = await j77.import<typeof import('../components/servicos/PaginaAgua')>('../components/servicos/PaginaAgua.tsx');
  const { pontos, deChuva } = await j77.import<typeof import('../components/servicos/PaginaEsgoto')>('../components/servicos/PaginaEsgoto.tsx');
  const { hojeIso, somaDias, passou, segueAcontecendo } = await j77.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos.ts');
  const { bairroOuDistrito } = await j77.import<typeof import('../lib/bairros')>('../lib/bairros.ts');
  const quando = (n: number) => somaDias(hojeIso(), -n);
  const r77 = (o: Record<string, unknown>) => ({ id: String(Math.random()), area: 'agua', category: 'agua_falta', neighborhood: 'Centro', subtype: 'Falta d’água', occurred_on: quando(0), detalhes: {}, comunicado: null, ainda_acontece: null, votos_aberto: 0, votos_resolvido: 0, resolvido_em: null, lat: -7.234, lng: -39.41, ...o }) as never;
  // o aviso de demonstração tem uma chave só: quem apaga os relatos lê o lembrete
  assert.match(readFileSync('scripts/seed-demo.mts', 'utf8'), /DEMONSTRACAO_NO_AR/);
  // sítio fora, distrito dentro
  for (const n of ['Centro', 'Ponta da Serra', 'Distrito de Ponta da Serra', 'santa fe', 'Monte Alverne', 'Dom Quintino']) assert.ok(bairroOuDistrito(n), n);
  for (const n of ['Sítio Baixio', 'Outra localidade', '']) assert.ok(!bairroOuDistrito(n), n);
  // o alcance é o do relato mostrado
  assert.equal(situacao('Centro', [r77({ detalhes: { alcance: 'A rua' } }), r77({ occurred_on: quando(2), detalhes: { alcance: 'O bairro todo' } })]).alcance, 'A rua');
  // a ficha e a caixa dizem o mesmo: falta de 3 dias atrás com "sim" não é "ainda acontece"; 'bueiro' segue a regra de 7 dias
  assert.equal(segueAcontecendo(r77({ occurred_on: quando(3), ainda_acontece: 'sim' })), false);
  assert.equal(semAguaAgora(situacao('Centro', [r77({ occurred_on: quando(3), ainda_acontece: 'sim' })])), false);
  assert.equal(segueAcontecendo(r77({ occurred_on: quando(1), ainda_acontece: 'sim' })), true);
  assert.equal(segueAcontecendo(r77({ subtype: 'Bueiro entupido', occurred_on: quando(3), ainda_acontece: 'sim' })), true);
  // perguntas de cada tipo
  const tem = (a: 'agua' | 'esgoto', t: string, id: string) => perguntasDe(a, t).some((q) => q.id === id);
  assert.ok(!tem('agua', 'Vazamento na rua', 'alcance'));
  assert.ok(tem('agua', 'Água suja ou barrenta', 'alcance'));
  assert.ok(!tem('agua', 'Rodízio sem aviso', 'avisado'));
  assert.ok(tem('agua', 'Falta d’água', 'dias'));
  assert.ok(tem('esgoto', 'Esgoto transbordando ou voltando', 'vizinhos'));
  // hora só onde a hora diz alguma coisa
  for (const [a, t] of [['esgoto', 'Rua sem rede de esgoto'], ['esgoto', 'Cratera ou erosão depois da chuva'], ['agua', 'Carro-pipa não veio'], ['agua', 'Vazamento no hidrômetro']] as const) assert.ok(soPeriodoNoRelato(a, t), t);
  for (const [a, t] of [['agua', 'Falta d’água'], ['esgoto', 'Mau cheiro'], ['esgoto', 'Alagamento']] as const) assert.ok(!soPeriodoNoRelato(a, t), t);
  // o órgão destacado no formulário é o que responde pelo tipo
  assert.equal(orgaoDoRelato('esgoto', { subtype: 'Bueiro entupido', category: 'esgoto_drenagem', detalhes: {} }), 'servicos');
  // vazamento e bueiro saem do "em aberto" depois de um mês sem ninguém dizer que continuam
  assert.ok(passou(r77({ subtype: 'Vazamento na rua', category: 'agua_rede', occurred_on: quando(40) })));
  assert.ok(passou(r77({ subtype: 'Bueiro entupido', category: 'esgoto_drenagem', occurred_on: quando(40) })));
  // falta com "3 a 7 dias" não fica um mês na caixa
  assert.ok(passou(r77({ occurred_on: quando(10), detalhes: { dias: '3 a 7 dias' } })));
  // temporal: "só quando chove: sim" num bueiro não é dia de chuva; o alagamento dentro de casa conta um ponto por bairro
  const e77 = (o: Record<string, unknown>) => r77({ area: 'esgoto', category: 'esgoto_drenagem', subtype: 'Alagamento', ...o });
  assert.equal(deChuva(e77({ subtype: 'Bueiro entupido', detalhes: { chuva: 'Sim' } })), false);
  assert.equal(deChuva(e77({ detalhes: { dentro: 'Sim' } })), true);
  assert.equal(pontos([e77({}), e77({ lat: -7.25, lng: -39.42, neighborhood: 'Lobo' }), e77({ neighborhood: 'Pimenta', detalhes: { dentro: 'Sim' } }), e77({ detalhes: { dentro: 'Sim' } })] as never[]), 3);
}

// Rodada 78: saúde e ruas
{
  const j78 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j78.import('react');
  const { padroesDaArea } = await j78.import<typeof import('../components/servicos/Padroes')>('../components/servicos/Padroes.tsx');
  const { buscaUnidade, UNIDADES, PONTO_DO_LUGAR } = await j78.import<typeof import('../lib/unidades-saude')>('../lib/unidades-saude.ts');
  // quem procura pela urgência chega aos hospitais
  for (const t of ['emergência', 'upa', 'samu', 'pronto socorro']) assert.ok(UNIDADES.filter(buscaUnidade(t)).length >= 3, t);
  assert.ok(PONTO_DO_LUGAR.size > 0);
  // "falta de médico às segundas" é o horário de uma pessoa
  const segundas = ['2026-10-26', '2026-10-19', '2026-10-05'];
  const p78 = padroesDaArea('saude', segundas.map((d, i) => ({ id: String(i), area: 'saude', category: 'saude_atendimento', subtype: i ? 'Falta de médico' : 'Falta de especialista', occurred_on: d, neighborhood: 'Centro', detalhes: { unidade: 'USF X' } })) as never[], '2026-11-02');
  assert.equal(p78.length, 1);
  assert.equal(p78[0].frase, 'falta atendimento');
  // a folha da saúde não imprime resposta discreta nem o texto, item a item
  const cob = readFileSync('components/servicos/Cobrar.tsx', 'utf8');
  assert.ok(cob.includes("q.discreto && (poucos || area === 'saude')"));
  assert.ok(cob.includes("!discreta && area !== 'saude'"));
  // órgãos novos, sem telefone fora da lista
  assert.equal(orgaoDe('ruas', 'ruas_calcada'), 'controleUrbano');
  assert.equal(ORGAOS.dnit.contato, '(61) 3315-4000');
  assert.ok(TELEFONES_PUBLICOS.has('33154000'));
  // o sítio some da saúde sem unidade e do veículo abandonado, nas duas cláusulas
  assert.ok(m26.includes("(area = 'saude' and detalhes->>'unidade' is null)"));
  assert.equal((m26.match(/'Veículo abandonado'/g) ?? []).length, 3);
}

// Rodada 79: iluminação e lixo
{
  const j79 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j79.import('react');
  const { rotasEmTexto } = await j79.import<typeof import('../lib/coleta')>('../lib/coleta.ts');
  // a queda do bairro no dia é uma só; a de uma casa, não
  const q = (o: Record<string, unknown>) => chaveDoMesmoProblema({ area: 'iluminacao', subtype: 'Falta de energia', neighborhood: 'Centro', occurred_on: '2026-11-05', detalhes: {}, ...o } as never);
  assert.equal(q({}), q({ subtype: 'Energia oscilando' }));
  assert.notEqual(q({}), q({ occurred_on: '2026-11-04' }));
  assert.equal(q({ detalhes: { alcance: 'Só a minha casa' } }), null);
  // terreno baldio vai ao Controle Urbano; lixo jogado segue no Meio Ambiente
  assert.equal(orgaoDoRelato('limpeza', { subtype: 'Terreno baldio sujo ou com mato', category: 'limpeza_descarte', detalhes: {} }), 'controleUrbano');
  assert.equal(orgaoDoRelato('limpeza', { subtype: 'Entulho', category: 'limpeza_descarte', detalhes: {} }), 'meioAmbiente');
  // energia fraca pergunta há quantos dias; o poste danificado avisa do choque
  assert.ok(perguntasDe('iluminacao', 'Energia oscilando').some((p) => p.id === 'dias'));
  assert.ok(AREAS.iluminacao.avisos!.some((a) => a.tipos.includes('Luminária ou poste danificado')));
  // duas rotas não dizem "só"
  assert.ok(!/só/.test(rotasEmTexto([{ quando: 'só às terças', de: 7, ate: 15 }, { quando: 'só aos sábados', de: 7, ate: 15 }] as never)));
  assert.match(rotasEmTexto([{ quando: 'só às terças', de: 7, ate: 15 }] as never), /^só/);
  // sítio: descarte e plaqueta
  assert.ok(m26.includes("or category = 'limpeza_descarte' or"));
  assert.ok(m26.includes("then 'plaqueta' else ''"));
  // no papel, a folha é a do tema claro, sem sobra em branco
  const css79 = readFileSync('app/globals.css', 'utf8');
  const imp = css79.slice(css79.indexOf('@media print'));
  assert.ok(imp.includes('--color-amber: #93570A') && imp.includes('--color-white: #0E1317') && imp.includes('main .pb-24'));
}

// Rodada 80: obras e educação
{
  const j80 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j80.import('react');
  const { agruparObras } = await j80.import<typeof import('../components/servicos/obras')>('../components/servicos/obras.ts');
  const { hojeIso, somaDias, entraNaFolha } = await j80.import<typeof import('../components/servicos/useRelatos')>('../components/servicos/useRelatos.ts');
  const q = (n: number) => somaDias(hojeIso(), -n);
  const ob = (o: Record<string, unknown>) => ({ id: String(Math.random()), area: 'obras', category: 'obras_andamento', subtype: 'Obra parada', neighborhood: 'Centro', occurred_on: q(40), period: 'manha', lat: -7.23, lng: -39.41, detalhes: {}, fotos: [], votos_aberto: 0, votos_resolvido: 0, confirmacoes: 0, comunicado: null, ainda_acontece: null, resolvido_em: null, public_summary: null, ...o }) as never;
  // "voltou a andar" não fecha o buraco sem cerca; "já entregaram" fecha
  const seg = ob({ category: 'obras_irregular', subtype: 'Obra sem sinalização ou cercamento', occurred_on: q(20) });
  assert.equal(agruparObras([ob({ resolvido_em: q(2) }), seg])[0].abertos, 1);
  assert.equal(agruparObras([ob({ subtype: 'Obra atrasada', resolvido_em: q(2) }), seg])[0].abertos, 0);
  // defeito antigo não é cortado pela entrega
  assert.ok(agruparObras([ob({ category: 'obras_irregular', subtype: 'Defeito logo depois de entregue', occurred_on: q(2), detalhes: { parada: 'Mais de um ano' } })])[0].parada! > 360);
  // secretaria certa
  assert.equal(orgaoDoRelato('obras', { subtype: 'Obra parada', category: 'obras_andamento', detalhes: { obra: 'Escola ou creche' } }), 'educacao');
  assert.equal(orgaoDoRelato('obras', { subtype: 'Obra parada', category: 'obras_andamento', detalhes: { obra: 'Posto de saúde' } }), 'saudeMunicipal');
  assert.equal(orgaoDoRelato('obras', { subtype: 'Obra parada', category: 'obras_andamento', detalhes: { obra: 'Pavimentação' } }), 'seinfra');
  assert.equal(orgaoDoRelato('educacao', { subtype: 'Falta de merenda', detalhes: { escola: 'EEM Wilson Gonçalves' } }), 'crede');
  assert.equal(orgaoDoRelato('educacao', { subtype: 'Falta de merenda', detalhes: { escola: 'EEF Pedro Felício' } }), 'educacao');
  // transporte sem escola fica fora da folha
  assert.ok(!entraNaFolha({ subtype: 'Transporte escolar não passou', detalhes: {} }));
  assert.ok(entraNaFolha({ subtype: 'Transporte escolar não passou', detalhes: { escola: 'EEF X' } }));
  // sítio sem escola
  assert.ok(m26.includes("category = 'educacao_ensino' and coalesce(detalhes->>'escola', '') = ''"));
  // risco na obra
  assert.ok(AREAS.obras.avisos!.some((a) => a.ligar === '153'));
}

// Rodada 81: ambiente, outros e segurança
{
  const j81 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j81.import('react');
  const { fichaServico } = await j81.import<typeof import('../components/servicos/ficha')>('../components/servicos/ficha.ts');
  const { SITUACOES, CANAIS } = await j81.import<typeof import('../lib/ajuda')>('../lib/ajuda.ts');
  const f81 = (o: Record<string, string>) => fichaServico({ area: 'ambiente', category: 'ambiente_vegetacao', subtype: 'Queimada', neighborhood: 'Centro', occurred_on: '2026-11-05', period: 'manha', detalhes: '{}', fotos: '[]', votos_aberto: '0', votos_resolvido: '0', ...o });
  assert.match(f81({}), /tel:193/);
  assert.match(f81({ subtype: 'Escorpião ou animal peçonhento', category: 'ambiente_animais' }), /tel:192/);
  assert.doesNotMatch(f81({ subtype: 'Som alto recorrente', category: 'ambiente_poluicao' }), /popup-perigo/);
  const fo = f81({ area: 'outros', category: 'outros_atendimento', subtype: 'Demora ou descaso no atendimento' });
  assert.match(fo, /depende da repartição/);
  assert.doesNotMatch(fo, /Ouvidoria da Prefeitura do Crato ·/);
  // canais e situações
  assert.ok(SITUACOES.some((s) => s.id === 'desaparecido'));
  assert.ok(SITUACOES.find((s) => s.id === 'celular')!.canais.includes('meuCelular'));
  assert.ok(CANAIS.meuCelular.href.startsWith('https://meu-celular.'));
  // discreto: o horário do som de um relato só não sai
  const som = tirarSozinhos([{ area: 'ambiente', neighborhood: 'Centro', subtype: 'Som alto recorrente', detalhes: { quando_som: 'De madrugada' } }]) as { detalhes: Record<string, string> }[];
  assert.equal(som[0].detalhes.quando_som, undefined);
  // Semace com o telefone da página oficial
  assert.equal(ORGAOS.semace.contato, '(85) 3125-8612');
  assert.ok(TELEFONES_PUBLICOS.has('31258612'));
  // sítio em ambiente e outros
  assert.ok(m26.includes("area in ('ambiente', 'outros')) and fora_da_lista"));
  // o voltar do celular
  assert.ok(readFileSync('components/HeaderNav.tsx', 'utf8').includes('useVoltarFecha(open'));
  assert.ok(readFileSync('components/SeletorArea.tsx', 'utf8').includes('useVoltarFecha(aberto'));
  assert.ok(readFileSync('lib/popup.ts', 'utf8').includes('passoDaFicha(pop)'));
}

// Água e esgoto, passada 17
{
  const j82 = createJiti(import.meta.url, { alias: { '@': process.cwd() }, jsx: true });
  (globalThis as Record<string, unknown>).React = await j82.import('react');
  const { doseDeHipoclorito } = await j82.import('../components/servicos/PaginaAgua') as { doseDeHipoclorito: (l: number) => string };
  assert.equal(doseDeHipoclorito(1), '2 gotas');
  assert.equal(doseDeHipoclorito(0.5), '1 gota');
  assert.equal(doseDeHipoclorito(20), '1 colher de chá');
  assert.equal(doseDeHipoclorito(50), '3 colheres de chá');
  assert.equal(doseDeHipoclorito(200), '1 colher de sopa');
  assert.equal(doseDeHipoclorito(1000), '2 copinhos de café');
  const { soUmaCasa, hojeIso } = await j82.import('../components/servicos/useRelatos') as { soUmaCasa: (r: unknown) => boolean; hojeIso: () => string };
  assert.ok(soUmaCasa({ subtype: 'Esgoto transbordando ou voltando', detalhes: { vizinhos: 'Não' } }));
  assert.ok(!soUmaCasa({ subtype: 'Esgoto transbordando ou voltando', detalhes: { vizinhos: 'Sim' } }));
  assert.ok(m26.includes("detalhes->>'vizinhos' = 'Não'"));
  const rota = readFileSync('app/api/reports/route.ts', 'utf8');
  assert.equal(rota.split("detalhes.vizinhos === 'Não'").length - 1, 2, 'a hora e as fotos saem no esgoto de uma casa só');
  // o alagamento de dois dias seguidos é um só
  const { lugaresQueAlagam } = await j82.import('../components/servicos/PaginaEsgoto') as { lugaresQueAlagam: (r: unknown[]) => { dias: string[] }[] };
  const al = (occurred_on: string) => ({ id: occurred_on, category: 'esgoto_drenagem', subtype: 'Alagamento', neighborhood: 'Centro', occurred_on, lat: -7.23, lng: -39.41, detalhes: {} });
  assert.equal(lugaresQueAlagam([al('2026-03-01'), al('2026-03-02')]).length, 0);
  assert.deepEqual(lugaresQueAlagam([al('2026-03-01'), al('2026-03-02'), al('2026-03-20')])[0].dias, ['2026-03-01', '2026-03-20']);
  // a ficha
  const { fichaServico } = await j82.import('../components/servicos/ficha') as { fichaServico: (p: Record<string, string | null>) => string };
  const f82 = (occurred_on: string, detalhes: object, subtype = 'Falta d’água', area = 'agua', category = 'agua_falta') => fichaServico({ area, category, subtype, neighborhood: 'Centro', occurred_on, detalhes: JSON.stringify(detalhes), fotos: '[]', comunicado: 'nao' });
  assert.match(f82('2026-10-01', { dias: 'Começou hoje' }), /Começou no dia do relato/);
  assert.match(f82(hojeIso(), { dias: 'Começou hoje' }), /Começou hoje/);
  assert.doesNotMatch(f82('2026-10-01', { vizinhos: 'Não' }, 'Esgoto transbordando ou voltando', 'esgoto', 'esgoto_esgoto'), /vizinhos também/);
  assert.match(f82('2026-10-01', { vizinhos: 'Sim' }, 'Esgoto transbordando ou voltando', 'esgoto', 'esgoto_esgoto'), /vizinhos também/);
  // avisar outro órgão não conta na folha
  assert.ok(readFileSync('components/servicos/Cobrar.tsx', 'utf8').includes('CANAL_DE_OUTRO[r.category]'));
  assert.equal(ORGAOS.servicos.contato, '(88) 3523-1692');
}

// Rede travada: todo pedido feito pela página pública tem limite de tempo (sem ele, "Enviando…" ficava para sempre)
{
  const { readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const andar = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
  const semLimite: string[] = [];
  // ponytail: o painel da moderação fica de fora; quem usa é o dono, num computador
  for (const f of [...andar('components'), ...andar('app')].filter((f) => !/admin|\/api\/|route\.ts/.test(f))) {
    const s = readFileSync(f, 'utf8');
    for (let i = s.indexOf('fetch('); i >= 0; i = s.indexOf('fetch(', i + 1)) {
      if (/[A-Za-z]/.test(s[i - 1])) continue;
      const t = s.slice(i, i + 520);
      const fim = t.search(/\)\s*\.(catch|then)|\);/);
      if (!/signal/.test(t.slice(0, fim > 0 ? fim + 1 : 520))) semLimite.push(`${f}:${s.slice(0, i).split('\n').length}`);
    }
  }
  assert.deepEqual(semLimite, [], 'pedido sem limite de tempo');
}

// Saúde e Ruas, passada 17
{
  assert.ok(m26.includes("'Veículo abandonado', 'Ônibus ou topic não passou') or category = 'educacao_transporte'"), 'ônibus num sítio vira Outra localidade');
  assert.ok(m26.includes("when area = 'saude' then 'dia'"), 'sem o turno na saúde');
  assert.ok(m26.includes("~* 'domiciliar|paliativ|ponto de apoio'"), 'ponto de apoio sensível na view');
  assert.equal(ORGAOS.sesa.contato, '(85) 98439-0429');
  assert.ok(TELEFONES_PUBLICOS.has('84390429'));
  const { totaisDaSaude } = await import('../lib/padroes');
  const l = (unidade: string) => ({ occurred_on: '2026-11-10', detalhes: { unidade, atendido: 'Não' } });
  const t = totaisDaSaude([l('USF Seminario'), l('USF Seminario'), l('USF Seminário'), l('USF Seminário'), l('USF Seminário')], '2026-08-01', (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '') );
  assert.equal(Object.keys(t.unidades).length, 1);
  const { outraFonte } = await import('../lib/unidades-saude');
  assert.equal(outraFonte({ id: 'policlinica-regional-do-crato', tipo: 'outro', horario: 'Das 7h às 17h' } as never), 'A lista da Prefeitura não diz em que dias atende.');
  // a Carta de Serviços mudou de endereço em novembro de 2026: servico.php?cod=N dá 404
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync('components/servicos')) assert.ok(!readFileSync(`components/servicos/${f}`, 'utf8').includes('servico.php?cod='), f);
  // a resposta de opção pelo link: "Entre cidades" é uma das opções da pergunta
  assert.ok(readFileSync('components/servicos/PaginaRuas.tsx', 'utf8').includes("'Entre cidades (Juazeiro, Barbalha…)'"));
  assert.ok(perguntasDe('ruas', 'Ônibus ou topic não passou').find((q) => q.id === 'abrangencia')!.opcoes!.includes('Entre cidades (Juazeiro, Barbalha…)'));
}

// Iluminação e Lixo, passada 17
{
  const { proximaColeta, LUGARES_DA_COLETA } = await import('../lib/coleta');
  // quinta 19/11/2026, Vila Alta (segunda, quarta e sexta): a sexta 20/11 é feriado e fica dita, não pulada
  const px = proximaColeta('Vila Alta', '2026-11-19')!;
  assert.deepEqual(px.feriado, { dias: 1, diaDaSemana: 5 });
  assert.equal(px.dias, 4);
  assert.equal(proximaColeta('Vila Alta', '2026-11-16')!.feriado, undefined);
  // a grafia oficial (Parque Granjeiro) já está na lista de bairros; a outra aparecia ao lado dela
  assert.ok(!LUGARES_DA_COLETA.includes('Parque Grangeiro'));
  const rota = readFileSync('app/api/reports/route.ts', 'utf8');
  assert.ok(rota.includes("if (d.area === 'iluminacao' || d.area === 'limpeza') {"), 'criança e rotina em Iluminação e Lixo');
  assert.ok(rota.includes("periodoDaHora(horaNoCrato())"), 'coleta de hoje com a hora do envio');
  assert.equal(ORGAOS.arceEnergia.href, 'https://www.consumidor.gov.br/');
  assert.ok(DEGRAUS.iluminacao_energia!.indexOf('arce') < DEGRAUS.iluminacao_energia!.indexOf('arceEnergia'));
  // estrutura: o pular para o conteúdo leva o foco; painel fechado não é apontado
  assert.ok(readFileSync('app/layout.tsx', 'utf8').includes('<main id="conteudo" tabIndex={-1}'));
  assert.ok(readFileSync('components/HeaderNav.tsx', 'utf8').includes("aria-controls={open ? 'menu-mobile' : undefined}"));
  assert.ok(!readFileSync('app/termos/page.tsx', 'utf8').includes("id: 'conteudo'"));
}

