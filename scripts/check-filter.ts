// Verificação do filtro de conteúdo: `npm run check:filter`.
import assert from 'node:assert/strict';
import { filterText } from '../lib/content-filter.ts';

const block = (s: string, kind: string) => {
  const r = filterText(s);
  assert.equal(r.severity, 'block', `deveria bloquear (${kind}): ${s} → ${JSON.stringify(r.issues)}`);
  assert.ok(r.issues.some((i) => i.kind === kind), `esperava kind=${kind} em: ${s} → ${JSON.stringify(r.issues)}`);
};
const ok = (s: string) => {
  const r = filterText(s);
  assert.equal(r.severity, 'ok', `deveria aceitar: ${s} → ${JSON.stringify(r.issues)}`);
};
const hold = (s: string) => {
  const r = filterText(s);
  assert.equal(r.severity, 'hold', `deveria reter: ${s} → ${JSON.stringify(r.issues)}`);
};

block('Me ligue no 88 99999-1234 que eu conto tudo.', 'telefone');
block('Fale com fulano pelo email teste@gmail.com sobre o roubo.', 'email');
block('Veja o vídeo em https://youtube.com/abc do assalto.', 'url');
block('O cara do CPF 123.456.789-00 roubou a moto.', 'cpf');
block('A moto placa ABC1D23 passou atirando.', 'placa');
block('Foi o @zezinho_crato que fez isso.', 'perfil');
block('Arrombaram a casa na Rua Senador Pompeu, 245 de madrugada.', 'endereco');
block('O seu João do mercadinho foi assaltado e agrediu o ladrão.', 'nome');
block('Dois homens agrediram Maria Silva na praça.', 'nome');
block('Vi o Cícero correndo com a bolsa da senhora.', 'nome');
block('Esse vagabundo desgraçado roubou meu celular.', 'palavrao');
block('Um viado roubou a loja.', 'ofensa');

ok('Dois homens em uma moto abordaram um pedestre na Rua Senador Pompeu e levaram o celular.');
ok('Assalto na Avenida Padre Cícero perto do posto, por volta das 22h.');
ok('Arrombaram uma casa no bairro Pimenta de madrugada. Levaram uma TV.');
ok('Tiros ouvidos perto da Escola Santa Luzia por volta das 21h.');
ok('Moto roubada no Centro em 12/10/2026, dois homens armados.');
ok('Furto de celular no Seminário, perto da igreja. Vítima não se feriu.');

hold('Dois caras agrediram um rapaz. Vou matar quem fez isso.');
block('Um conhecido como Galego vendia drogas na esquina.', 'nome'); // apelido identifica tanto quanto nome
hold('Dois rapazes agrediram um senhor e Fulano Beltrano ficou olhando.');
hold('ROUBARAM MINHA MOTO NA FRENTE DE CASA E NINGUÉM FEZ NADA, ABSURDO TOTAL!!!');

const s = filterText('Assalto na avenida, o ladrão fugiu. Protocolo 123456789 na delegacia.');
assert.ok(s.sanitized.includes('•••••••••'), 'sanitiza sequências longas de dígitos');

console.log('check-filter: ok');
