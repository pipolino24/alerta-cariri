// Verificação do filtro de conteúdo: `npm run check:filter`.
import assert from 'node:assert/strict';
import { doenteEmCasa, pessoaExposta, remedioQueAponta, beneficioDeAlguem, casaDaVitima, deficienciaOuDoenca, faccao, apontaDeAlguem, plaquetaSuspeita, acusaCargo, apontaCasa, apontaCasaNaRua, apontaCondutor, apontaCrianca, apontaDono, apontaFerido, apontaPaciente, apontaQuemJoga, apontaVitima, horaNoTexto, apontaPessoaNaEscola, apontaProfissional, apontaProfissionalNaEscola, apontaTrabalhador, citaServidor, trabalhaNaObra, condicaoDeSaude, filterText, filtrarNomeDeLugar, filtrarRemedio, rotinaDeAlguem} from '../lib/content-filter.ts';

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

// Contato e documentos, inclusive com separadores
block('Me ligue no 88999991234 que eu conto tudo sobre o assalto.', 'telefone');
block('Me chama no 88 9 9999 1234 que eu explico tudo direitinho.', 'telefone');
block('Contato: 88.99999.1234 para mais informações sobre o caso.', 'telefone');
block('Fale com ele pelo email teste@gmail.com sobre o roubo da moto.', 'email');
block('Veja o vídeo em https://youtube.com/abc do assalto na praça.', 'url');
block('O documento dele é 123.456.789-00 e ele roubou a bolsa dela.', 'cpf');
block('O documento dele é 12345678900 e ele roubou a bolsa dela ontem.', 'cpf');
block('A moto placa ABC1D23 passou atirando na rua de casa ontem.', 'placa');
block('Carro de placa ABC 1D23 atropelou um senhor e fugiu do local.', 'placa');
block('Foi o @zezinho_crato que fez isso, ele mesmo postou o vídeo.', 'perfil');
block('Arrombaram a casa na Rua Senador Pompeu, 245 de madrugada.', 'endereco');

// Nomes de pessoa, com e sem maiúscula
block('O seu João do mercadinho foi assaltado e agrediu o ladrão.', 'nome');
block('Dois homens agrediram Maria Silva na praça da matriz ontem.', 'nome');
block('Vi o Cícero correndo com a bolsa da senhora pela calçada.', 'nome');
block('foi o joão da padaria que roubou a moto do vizinho dele ontem', 'nome');
block('a maria do bar brigou com um cliente e quebrou uma garrafa.', 'nome');
block('Um sujeito conhecido como Galego vendia droga perto da escola.', 'nome');

// Palavrões e ofensas, inclusive ofuscados
block('Esse vagabundo desgraçado roubou meu celular na frente de todos.', 'palavrao');
block('Esse v*gabundo roubou meu celular na frente de todo mundo ontem.', 'palavrao');
block('Esse v a g a b u n d o roubou meu celular ontem na praça central.', 'palavrao');
block('Um viado roubou a loja de roupas no centro da cidade ontem.', 'ofensa');
block('Foi um moleque preto fedido que fez isso, eu vi tudo daqui de casa.', 'ofensa');

// Texto legítimo não pode ser barrado
ok('Dois homens em uma moto abordaram um pedestre na Rua Senador Pompeu e levaram o celular.');
ok('Assalto na Avenida Padre Cícero perto do posto, por volta das 22h.');
ok('Arrombaram uma casa no bairro Pimenta de madrugada. Levaram uma TV.');
ok('Tiros ouvidos perto da Escola Santa Luzia por volta das 21h de ontem.');
ok('Moto roubada no Centro em 12/10/2026, dois homens armados em outra moto.');
ok('Furto de celular no Seminário, perto da igreja. A vítima não se feriu.');
ok('Acidente com fuga na data 25.10.2026 por volta das 18 horas na avenida.');
ok('Pedi socorro e ninguém apareceu durante o assalto na parada de ônibus.');

// Casos que pedem olhar humano
hold('Dois caras agrediram um rapaz. Vou matar quem fez isso quando encontrar.');
hold('Roubaram minha moto e se eu pegar ele vai se ver comigo na rua.');
hold('ROUBARAM MINHA MOTO NA FRENTE DE CASA E NINGUÉM FEZ NADA, ABSURDO TOTAL!!!');

// Pontos de referência: é assim que se diz onde o crime foi, não pode reter o relato
ok('Assalto na frente do Banco do Brasil, levaram a bolsa da vitima.');
ok('Furto de celular dentro da Casa Loterica no centro da cidade.');
ok('Arrombaram o Supermercado Pague Menos durante a madrugada toda.');
ok('Tiros ouvidos perto da Padaria Pao Dourado na madrugada de ontem.');
ok('Assalto na Agencia dos Correios, dois homens armados levaram tudo.');
ok('Roubo de moto no estacionamento do Gremio Recreativo da cidade.');
ok('Furto de fios na Lagoa Seca, perto do poste da esquina da rua.');

// Verbos comuns que já foram confundidos com palavrão
ok('A bola rola solta e a molecada joga na rua, ja houve dois acidentes.');
ok('O cachorro do vizinho pica a mangueira e a agua vaza na rua inteira.');

// Mas "casa da Fulana" continua identificando uma pessoa
block('Me roubaram perto da casa da Maria Fernanda Souza na esquina.', 'nome');
block('Foi no bar do Joao Pereira que comecou a confusao toda ontem.', 'nome');

// Nome de pessoa em minúscula, sem artigo antes: o caminho que publicava nome
// de gente de verdade, porque a varredura só enxergava palavra com maiúscula
block('monica me agrediu com um cabo de vassoura na porta de casa.', 'nome');
block('joao quebrou o vidro do meu carro na rua de casa ontem a noite.', 'nome');
block('fui agredida por monica na frente da minha casa ontem de tarde.', 'nome');
block('jose me ameacou na porta do trabalho ontem a tarde toda.', 'nome');

// Mas metade dos bairros do Crato tem nome de gente e precisa continuar citável
ok('Assalto na frente do mercado no Jose Araujo por volta das dez horas.');
ok('Furto de celular no bairro Zacarias Goncalves durante a feira da manha.');
ok('Tiros ouvidos no Sao Miguel durante a madrugada inteira de ontem.');
ok('Arrombaram uma loja na Vila Lobo no fim de semana passado de noite.');
ok('Assalto a pedestre no Santa Rosa, dois homens em uma moto levaram tudo.');

// Contornos encontrados na auditoria de segurança: todos publicavam
block('mo​nica me agrediu com um cabo de vassoura ontem.', 'nome'); // largura zero
block('mоnica me agrediu com um cabo de vassoura ontem.', 'nome'); // o cirílico
block('m.o.n.i.c.a me agrediu com um cabo de vassoura ontem.', 'nome');
block('liga oito oito nove nove nove nove um dois tres quatro que explico.', 'telefone');
block('meu numero 88 9 9O9O-1234 pode ligar que eu conto tudo.', 'telefone');
block('numero ８８９９９９９１２３４ pode ligar que eu explico.', 'telefone');
block('o cpf dele e 123_456_789_00 pode conferir na receita federal.', 'cpf');
block('manda email pra fulano arroba gmail ponto com que eu explico.', 'email');
block('carro de placa A B C 1 D 2 3 fugiu do local em alta velocidade.', 'placa');
block('segue no insta zezinho_crato que ele postou o video do roubo.', 'perfil');
hold('Josenildo Ferreira me agrediu na frente de casa ontem a noite.');
hold('o josenildo ferreira bateu na minha porta ontem de madrugada.');

// Cor da pele de quem cometeu: revisão humana. Roupa e veículo descrevem o fato.
hold('Um homem moreno levou minha bolsa na praça ontem de tarde.');
hold('Dois rapazes negros passaram correndo depois do assalto na esquina.');
hold('O suspeito era de pele escura e fugiu pela rua de trás.');
ok('Um homem de camisa preta levou minha bolsa na praça ontem de tarde.');
ok('Dois rapazes numa moto branca levaram o celular do meu filho.');

// Instituição, marca e data não são nome de gente
ok('A Guarda Municipal passou depois e anotou o que aconteceu na rua.');
ok('Chamei a Polícia Militar e eles demoraram mais de uma hora para chegar.');
ok('Dois homens em uma moto Honda Titan levaram meu celular na avenida.');
ok('O Corpo de Bombeiros apagou o fogo no terreno ao lado da escola.');

// Saneamento do texto público
const s = filterText('Assalto na avenida, o ladrão fugiu. Protocolo 123456789 na delegacia.');
assert.ok(s.sanitized.includes('•••••••••'), 'sanitiza sequências longas de dígitos');
const h = filterText('Assalto no centro <img src=x onerror=alert(1)> dois homens levaram o celular.');
assert.ok(!h.sanitized.includes('<') && !h.sanitized.includes('>'), 'remove marcação HTML do texto público');

// cargo seguido de verbo não é nome ("a professora faltou"); com nome, é
ok('A professora faltou a semana toda e a turma ficou sem aula.');
ok('O policial chegou e foi embora sem fazer nada.');
ok('O cabo de energia caiu na calçada.');
ok('Sítio Baixio das Palmeiras sem coleta.');
block('A tia Zefinha deixou as crianças sozinhas.', 'nome');
block('O prof Dé faltou de novo.', 'nome');
block('O motorista Tonho não passou hoje.', 'nome');
block('Seu Zé da bodega viu tudo.', 'nome');
// escola, repartição e rota: o nome da instituição passa; pessoa segura para a moderação
const lugar = (s: string) => filtrarNomeDeLugar(s).severity;
for (const s of ['EEF Pedro Felício', 'EEMTI Governador Adauto Bezerra', 'Escola Municipal Tia Zélia', 'Creche Maria José', 'CRAS do Seminário']) assert.equal(lugar(s), 'ok', s);
for (const s of ['Escola Pedro Felício, turma do Kleber', 'sala da tia Zefinha', 'motorista Tonho', 'turma da Prof. Lu']) assert.equal(lugar(s), 'hold', s);
assert.equal(lugar('Escola X, liga 88 99999-1234'), 'block');
// o nome da escola isenta só o próprio nome: aluno, filho ou tia depois dele vão para a moderação
for (const s of ['EEF Pedro Felício meu filho Davi', 'Escola Pedro Felício aluno João Silva', 'Escola Pedro Felício tia Ana', 'Escola Teodorico Teles 5º ano da Joana']) assert.equal(lugar(s), 'hold', s);
for (const s of ['Escola do Seminário', 'EEF Pedro Felício', 'Escola Municipal Tia Zélia']) assert.equal(lugar(s), 'ok', s);
// o nome isento é palavra inteira do nome da escola e não se repete depois dele
for (const s of ['Escola Santana, filha da Ana', 'Escola Mariana Gomes, a Maria faltou', 'EEF Maria José, a Maria saiu', 'EEF Antonio Pereira, filho do Antonio']) assert.equal(lugar(s), 'hold', s);
for (const s of ['Creche Tia Ana', 'Creche Maria José']) assert.equal(lugar(s), 'ok', s);

// fim de frase não é nome, e arrombamento não é palavrão
for (const t of ['Não tinha médico. Voltei para casa sem atendimento.', 'Sem enfermeira. Ninguém atende aqui.', 'Chamei o policial. Ninguém veio ajudar.', 'Minha casa foi arrombada de madrugada']) assert.equal(filterText(t).severity, 'ok', t);
// sigla em minúsculas não esconde o nome de alguém
for (const t of ['a cei maria me bateu', 'o caps joao me ameaçou', 'emei ana agrediu a minha filha na saida']) assert.notEqual(filterText(t).severity, 'ok', t);
// relatos comuns de água que eram recusados
for (const t of ['A água não está clara, veio barrenta', 'O TECNICO DA SAAEC VEIO E NÃO RESOLVEU', 'LIGUEI E A ATENDENTE DISSE QUE VEM AMANHÃ', 'Liguei no 0800 275 1234 e nada', 'Protocolo da SAAEC 20261234567', 'O caminhão não veio no seu dia', 'av padre cicero sem água', 'Falta água na Rua Maria Letícia', 'Falta água na Rua Coronel Antônio Luiz']) assert.notEqual(filterText(t).severity, 'block', t);
// e o que continua recusado
for (const t of ['A professora Maria faltou', 'O TECNICO JOAO veio', 'A Clara do posto me destratou', 'meu cpf 529.982.247-25', 'liga 88999991234', 'na rua o joao me bateu', 'seu joao quebrou o cano']) assert.equal(filterText(t).severity, 'block', t);
// siglas de escola no texto e no campo da escola
for (const t of ['Falta merenda na EEF Pedro Felício desde segunda', 'Falta professor na EEF Dr. Fulano']) assert.notEqual(filterText(t).severity, 'block', t);
for (const t of ['E.E.F. Pedro Felício', 'EEF. Pedro Felício', 'EEFM Pedro Felício', 'EMEIF Pedro Felício']) assert.equal(lugar(t), 'ok', t);
// rota e motorista pelo nome, mesmo em minúsculas; lugar passa
for (const t of ['motorista kleber', 'rota do kleber', 'van do nenem', 'carro do bel']) assert.equal(lugar(t), 'hold', t);
for (const t of ['rota do baixio das palmeiras', 'Rota do Sítio Baixio', 'rota do seminario']) assert.notEqual(lugar(t), 'block', t);
// profissional de saúde e paciente pelo nome não vão ao ar; o cargo sozinho, a rua e o posto com nome de gente, sim
for (const t of ['O doutor Carlos não atendeu ninguém hoje', 'O médico Josenildo faltou de novo', 'A enfermeira Zefinha destratou a gente', 'A paciente Creuza passou mal na fila']) assert.notEqual(filterText(t).severity, 'ok', t);
for (const t of ['O médico faltou hoje no posto', 'A enfermeira não veio de manhã', 'Falta médico pediatra no posto', 'O posto fica na Rua Doutor Carlos Cruz']) assert.equal(filterText(t).severity, 'ok', t);
assert.notEqual(filterText('USF Maria Menino de Sousa fechada no horário').severity, 'block');
assert.equal(filterText('O dr Wilame não veio').severity, 'block');
// doença ou diagnóstico (só a área de saúde usa)
for (const t of ['Minha mãe tem câncer e HIV', 'Coquetel de HIV da minha irmã', 'Rivotril pra depressão do meu pai']) assert.ok(condicaoDeSaude(t), t);
for (const t of ['Insulina NPH', 'Losartana 50mg', 'Vacina HPV', 'Falta remédio de pressão']) assert.ok(!condicaoDeSaude(t), t);
// escola: o que aponta criança, turma ou professor vai para a moderação
for (const t of ['Minha filha de 7 anos é a única cadeirante da escola', 'Meu filho desce no ponto às 6h', 'A professora do 4º ano está de licença', 'Escola do Coqueiro, 3º ano B', 'turma B sem aula']) assert.ok(apontaPessoaNaEscola(t), t);
for (const t of ['A escola está sem professor de matemática há 2 anos', 'Falta merenda desde segunda', 'Telhado da sala caindo', 'EEF Pedro Felício']) assert.ok(!apontaPessoaNaEscola(t), t);
assert.ok(acusaCargo('O prefeito desviou o dinheiro dessa obra'));
assert.ok(!acusaCargo('A prefeitura parou a obra há meses'));
assert.ok(citaServidor('O atendente me tratou mal'));
assert.ok(!citaServidor('Esperei três horas e fecharam antes de me atender'));
// frases comuns não podem ir para a fila
for (const t of ['A turma e os professores estão sem aula', 'Sem merenda faz 1 ano', 'A escola fica afastada da estrada', 'Sem licença de funcionamento']) assert.ok(!apontaPessoaNaEscola(t), t);
assert.ok(apontaPessoaNaEscola('A professora foi afastada da escola'));
for (const t of ['Tenho a nota fiscal do celular roubado', 'Fui assaltado perto da Secretaria de Educação, roubaram minha bolsa', 'A secretaria de obras mandou fazer um desvio']) assert.ok(!acusaCargo(t), t);
for (const t of ['Não tinha nenhum funcionário', 'Fiquei sem guarda-chuva na fila', 'Sou chefe de família', 'O servidor do sistema caiu']) assert.ok(!citaServidor(t), t);
assert.ok(citaServidor('Os funcionários me trataram mal'));
for (const t of ['O vizinho da casa azul fez ligação clandestina no esgoto', 'O dono da casa da esquina tem gato de água', 'Minha casa é a de portão azul, número 45', 'Moro na última casa da rua, sou idosa e moro sozinha, o esgoto entrou no meu quarto']) assert.ok(apontaCasa(t), t);
for (const t of ['Os vizinhos também estão sem água', 'Esgoto correndo na porta das casas', 'Falta água desde segunda']) assert.ok(!apontaCasa(t), t);
// frases comuns que eram recusadas como placa, endereço ou nome
ok('A topic das 6h30 não passou hoje de manhã no ponto.');
ok('O posto atende das 7h30 até as 11h, e hoje ficou fechado.');
ok('Buraco na minha rua há 2 meses, ninguém veio consertar.');
ok('A rua está cheia de buraco faz 3 meses.');
ok('Na rua principal tem 3 buracos grandes.');
ok('Buraco grande na rodovia CE-292 perto da entrada do bairro.');
ok('Semáforo apagado na Padre Cícero desde ontem à noite.');
ok('No ano 2025 esse buraco já existia.');
block('Buraco na rua José Alves 45 em frente ao mercado.', 'endereco');
block('O carro ABC-1D23 estacionou em cima da calçada.', 'placa');
block('O carro de placa abc 1234 estacionou em cima da calçada.', 'placa');
assert.ok(apontaFerido('Meu pai caiu de moto nesse buraco e quebrou o braço.'));
assert.ok(apontaFerido('Quebrei o braço nesse buraco semana passada.'));
assert.ok(!apontaFerido('O buraco quebrou a roda do meu carro.'));
assert.ok(!apontaFerido('Alguém pode cair nesse buraco, já vi moto desviando.'));
assert.ok(apontaProfissional('A enfermeira me tratou mal na frente de todo mundo.'));
assert.ok(apontaProfissional('O médico chegou bêbado para atender.'));
assert.ok(apontaProfissional('Fui maltratada pela recepcionista do posto.'));
assert.ok(!apontaProfissional('O médico faltou e ninguém avisou.'));
assert.ok(!apontaProfissional('A enfermeira explicou que não tinha vacina.'));
assert.ok(!apontaProfissional('Não tinha médico no posto hoje de manhã.'));

// Iluminação e lixo: horário, data, quantidade e número de protocolo não são endereço, telefone ou CEP
ok('A rua apagou às 19.');
ok('Minha rua apagou ontem às 19:40.');
ok('Na minha rua o caminhão passa às 7.');
ok('Na rua de baixo a coleta passou em 28/10.');
ok('Na minha rua apagou 5 noites seguidas.');
ok('Na rua de cima 4 lâmpadas queimadas.');
ok('Rua Santa Luzia, 3 sacos de lixo na calçada.');
ok('Protocolo da Enel 123456789 e ninguém veio.');
ok('Abri chamado 12345678 e nada.');
ok('Liguei no 3521-9600 e ninguém atendeu.');
ok('Liguei no 88 3523-1692 e disseram que vinham.');
ok('Nos dias 12 14 16 19 a coleta não passou.');
ok('Lixo na rua dona maria faz uma semana.');
ok('Sem luz na José Horácio Pequeno desde ontem.');
ok('Lixo acumulado na Duque de Caxias há dias.');
ok('Rua sem luz na Coronel Antônio Luiz.');
ok('O Cata Treco não veio.');
ok('A Vigilância Sanitária não foi lá.');
block('Lixo na Rua A, 45 em frente ao muro.', 'endereco');
block('Poste apagado na Rua 12, 45.', 'endereco');
block('Liguei para o 88 99999-1234 e ninguém atendeu.', 'telefone');
block('Fala com o José que mora aqui.', 'nome');
assert.ok(apontaCasa('Em frente à casa 45 tem entulho.'));

// Obras e escola: a placa da obra e o nome da escola não são dado pessoal
ok('Valor da obra na placa: R$ 12.009.410,98.');
ok('A placa diz R$ 100.000.000 e a obra parou.');
ok('Contrato 0045/2024 e nada de obra.');
ok('Licitação 0012/2025 foi aberta e não começou.');
ok('Convênio nº 1234/2023, obra parada.');
ok('Pela Lei 14.133/2021 a placa é obrigatória.');
ok('Processo 2024.03.15.001 na placa.');
ok('Início 10-03-2025 e ninguém trabalhando.');
ok('Exercício 2025 aparece na placa.');
ok('A placa da obra diz 2025.');
ok('Sem aula no Colégio Municipal Pedro Felício Cavalcanti.');
ok('Sem merenda na EEIEF João Leandro Correia.');
ok('Falta professor na EEIEFTI Professora Pureza Teles.');
ok('A Creche Maria Letícia está sem água.');
ok('Falta professor no Ensino Médio da escola.');
ok('Faltou Educação Física a semana toda.');
ok('O Transporte Escolar não veio.');
ok('A empreiteira fez o desvio de trânsito na rua.');
block('A professora Maria faltou de novo.', 'nome');
assert.ok(filterText('Sem aula no 5º ano').sanitized.includes('5º'), 'não vira 5o');
assert.ok(apontaPessoaNaEscola('Turma A sem professor faz um mês.'));
assert.ok(apontaPessoaNaEscola('Turma do 5 ano está sem professor.'));
assert.ok(apontaPessoaNaEscola('A aluna do 8 ano passou mal.'));
assert.ok(!apontaPessoaNaEscola('Sem merenda faz 1 ano.'));
assert.ok(apontaProfissionalNaEscola('A professora bateu na criança.'));
assert.ok(apontaProfissionalNaEscola('O professor assediou a aluna.'));
assert.ok(apontaProfissionalNaEscola('A merendeira roubou a merenda.'));
assert.ok(apontaProfissionalNaEscola('O motorista do ônibus estava bêbado.'));
assert.ok(!apontaProfissionalNaEscola('O professor faltou de novo.'));
assert.ok(!apontaProfissionalNaEscola('O motorista não veio buscar as crianças.'));
assert.ok(!apontaProfissionalNaEscola('A diretora disse que a merenda chega semana que vem.'));
assert.ok(trabalhaNaObra('Sou pedreiro da obra e não recebo.'));
assert.ok(trabalhaNaObra('Trabalho nessa obra e faltou material.'));
assert.ok(!trabalhaNaObra('Passo todo dia e ninguém trabalha na obra.'));

// Brechas abertas ao aceitar frases comuns: número, endereço, placa e nome disfarçados não passam
const naoPassa = (s: string) => { const r = filterText(s); assert.notEqual(r.severity, 'ok', `deveria barrar ou reter: ${s}`); };
for (const s of [
  'dia 88 9 9999-1234', 'dias 529.982.247-25', 'contrato 529.982.247-25', 'processo 8899.9991.234', 'R$ 123.456.789-00',
  'Abri protocolo. O cpf dele é 123 456 789 00', '800.123.456-78', '8899,9991,234', '8899:9991:234', '8899 e 9991 e 234',
  'Rua Fulano de Tal há 45', 'minha rua, número 45', 'a casa fica na minha rua 45', 'número 45 da Rua Senador Pompeu',
  'Ele mora na Senador Pompeu 45', 'quadra 3 casa 45',
  'Escola Maria da Silva me bateu', 'Creche Maria Silva bateu na minha filha', 'Rua João Silva foi quem me bateu', 'Senador João me bateu', 'o Kleber me bateu', 'Kleber me bateu', 'Quem fez isso foi o Kleber',
  'Chefe Kleber Diniz me bateu', 'Sala Kleber Diniz', 'Rota Kleber Diniz', 'Obra do Kleber Diniz', 'ele se chama kleber', 'Nome dele é Kleber',
  'placa dia 1D23', 'placa sem 1234', 'placa ABC/1234', 'placa A.B.C 1234', 'placa ABC 1 2 3 4',
]) naoPassa(s);
// e o que é comum continua passando
ok('Pedi medida pela Lei Maria da Penha.');
ok('Liguei na delegacia (88) 2113-0540 e ninguém atendeu.');
ok('Liguei para o número 190 e ninguém veio.');
ok('O buraco tem 1m20 de fundo.');
ok('Buraco com 1m20 de largura.');
ok('Dois homens me roubaram no ponto de ônibus.');
ok('Bandido roubou meu celular na praça.');
ok('Ele me ameaçou na saída do mercado.');
assert.ok(citaServidor('A assistente social me tratou mal.'));
assert.ok(citaServidor('O coordenador me destratou.'));
assert.ok(!citaServidor('A secretaria de assistência fechou cedo.'));

// Água e esgoto: falsos alarmes das regras novas
ok('A caixa tem 1000 litros.');
ok('A conta foi 1500 reais.');
ok('Tem 2000 pessoas sem água.');
ok('O chamado não foi atendido.');
ok('A Defesa Civil foi chamada ontem.');
ok('Sou dona de casa e estou sem água.');
ok('Moro aqui há 15 anos e nunca faltou tanto.');
ok('Moro aqui desde 2010.');
ok('Moro com 3 filhos e estamos sem água.');
ok('Protocolo nº 12345 e nada.');
ok('Liguei no número 3523-2044 e ninguém atendeu.');
ok('Faltou água 12 13 14 15 16.');
ok('Faltou em 2023, 2024 e 2025.');
ok('Quem quebrou o cano foi a Ambiental.');
ok('A Ambiental Crato não veio.');
ok('Reclamei no Fala.BR e nada.');
ok('Meu vizinho também está sem água.');
assert.ok(!apontaCasa('Meu vizinho também está sem água.'));
assert.ok(!apontaCasa('Tem lixo no portão da escola.'));
assert.ok(apontaCasa('O portão azul do vizinho.'));
assert.ok(filterText('Cisterna de 16000 litros.').sanitized.includes('16000'), 'litros não é número a esconder');
naoPassa('Foi o Kleber que quebrou o cano.');
naoPassa('Seu Zé da esquina fez ligação.');
block('Dona de Lourdes fez ligação.', 'nome');

// Saúde e Ruas
for (const s of ['Dr.Wilame não veio.', 'Drª Zefinha faltou.', 'dr wilame faltou', 'A técnica de enfermagem Zefinha faltou.', 'O cobrador Wilame não abriu a porta.']) naoPassa(s);
assert.ok(apontaProfissional('A enfermeira vende remédio do posto.'));
assert.ok(apontaProfissional('A farmacêutica rouba os remédios.'));
assert.ok(apontaProfissional('O médico cobra por fora.'));
assert.ok(apontaProfissional('A enfermeira é péssima.'));
assert.ok(!apontaProfissional('O médico não veio hoje.'));
assert.ok(apontaProfissionalNaEscola('O motorista da topic estava bêbado.'));
assert.ok(apontaFerido('Eu caí aqui e me machuquei.'));
assert.ok(!apontaFerido('Quebrei o pneu nesse buraco.'));
ok('Falta Losartana 50mg e Metformina 850.');
ok('Semáforo apagado na Dom Pedro com a João Pessoa.');
ok('Ônibus Crato Juazeiro não passou.');
ok('Ônibus das 12:40, 13:40 e 14:40 não passou.');
ok('Ônibus número 12 não passou.');
ok('Fila desde as 5 da manhã na porta do posto.');
ok('Buraco de 2 metros na rua.');
ok('Placa de 40 km/h apagada.');
assert.equal(filtrarRemedio('Losartana Potássica').severity, 'ok');
assert.equal(apontaProfissional('O médico não veio hoje.'), '', 'sem trecho, nada na fila');
assert.ok(apontaFerido('Meu pai caiu nesse buraco.').includes('caiu'), 'o trecho vai para a moderadora');

// Iluminação e lixo
for (const s of ['O gari Wilame não passou.', 'O eletricista Wilame da Enel não veio.', 'Lixo no terreno do Zé.', 'Lixo na porta do Wilame.', 'Lixo no terreno do Seu Zé.']) naoPassa(s);
ok('Enel disse protocolo 2024-123456 e nada.');
block('Enel disse protocolo 8899-9123 e nada.', 'telefone');
ok('Gari não passou hoje.');
ok('O caminhão do lixo só passa às 5.');
ok('Sofá velho na calçada faz uma semana.');
ok('Entulho da obra do lado na calçada.');
assert.ok(apontaTrabalhador('Técnico da Enel foi grosso.'));
assert.ok(apontaTrabalhador('O lixeiro xingou minha mãe.'));
assert.ok(apontaTrabalhador('O motorista do caminhão do lixo estava bêbado.'));
assert.ok(!apontaTrabalhador('O técnico da Enel não veio.'));
assert.ok(!apontaTrabalhador('O gari não passou.'));

// Escola e obra: abuso contra criança e nome com cargo não podem sair direto; o relato comum não pode ficar retido
for (const t of ['O professor passa a mão nas meninas', 'A tia da creche bate nas crianças', 'O vigia da escola mexe com as alunas']) assert.ok(apontaProfissionalNaEscola(t), t);
for (const t of ['A aluna de 14 anos engravidou do professor', 'A menina de 7 anos usa cadeira de rodas']) assert.ok(apontaPessoaNaEscola(t), t);
for (const t of ['O engenheiro Wilame sumiu da obra', 'A secretária Zefinha não atende', 'A obra é do Kleber']) naoPassa(t);
for (const t of ['O vigia da obra estava bêbado', 'Sou o pedreiro dessa obra', 'Meu marido trabalha na obra']) assert.ok(trabalhaNaObra(t), t);
assert.ok(acusaCargo('A empreiteira é do cunhado do prefeito'));
assert.ok(!trabalhaNaObra('Sou morador e passo nessa obra'));
assert.ok(!apontaProfissionalNaEscola('A professora disse que a merenda veio ruim'));
ok('A Professora Substituta faltou de novo.');
ok('A placa da obra traz ART 1320240012345.');
for (const t of ['A obra é do Estado.', 'A escola é da Prefeitura.', 'O bairro é o Pimenta.', 'O poste é da Enel.', 'A água é da Saaec.', 'A merenda é da Secretaria.', 'O dono é o Governo Federal.']) ok(t);
naoPassa('Contrato 8899-9123 da empresa.');

// Segurança: quem sofreu dá para reconhecer, com o dia e o ponto. Fica com a moderadora
for (const t of ['Apanhei do meu companheiro', 'Meu ex me espancou', 'Mataram meu irmão', 'O dono da farmácia foi baleado', 'Minha filha de 12 anos foi abusada pelo padrasto', 'Fui agredido na saída do bar']) assert.ok(apontaVitima(t), t);
for (const t of ['Levaram meu celular na praça', 'Dois homens em uma moto assaltaram a padaria', 'Meu filho viu o assalto', 'Roubaram a moto do meu vizinho']) assert.ok(!apontaVitima(t), t);
for (const t of ['O delegado cobra propina', 'O sargento da PM me bateu']) assert.ok(acusaCargo(t), t);
for (const t of ['A secretaria estava fechada', 'Não tinha atendente', 'Faltam funcionários']) assert.ok(!citaServidor(t), t);
for (const t of ['Secretaria Municipal de Finanças', 'Guarda Municipal']) assert.equal(lugar(t), 'ok', t);
for (const t of ['Queimada na Chapada do Araripe, muita fumaça.', 'Liguei para o Meio Ambiente e para a Causa Animal.', 'Macaco caído na fiação da rua.', 'Manifestação 2026-1234567 sem resposta.']) ok(t);
naoPassa('Esse macaco não presta.');

// Água e esgoto: quem está doente, casa vazia, conta e cargo ficam com a moderadora; canos e litros não são endereço
for (const t of ['Meu pai faz hemodiálise', 'Estou grávida', 'A casa fica vazia de dia', 'Eu moro só']) assert.ok(apontaCasa(t), t);
assert.equal(filterText('Minha matrícula é 4521').severity, 'block');
naoPassa('A caixa do João transbordou.');
for (const t of ['O funcionário da Ambiental me xingou', 'O técnico pediu 50 reais']) assert.ok(apontaTrabalhador(t), t);
assert.ok(!apontaTrabalhador('A água está ruim e o técnico não veio'));
assert.ok(!apontaCasa('A casa de bomba está parada'));
for (const t of ['Na Rua Santa Luzia, 3 canos estourados.', 'Essa água dá bicha.', 'Falta de Água desde ontem.', 'Tarifa Social não veio na conta.', 'Carro Pipa não passou.', 'Liguei e deram a OS 12345678.']) ok(t);

// Saúde: com o posto e o dia, paciente reconhecível fica com a moderadora; o relato comum passa
for (const t of ['Minha mãe faz hemodiálise e esperou 5 horas', 'Minha filha de 14 anos está grávida', 'Tentei me matar e não tinha psicólogo', 'Sou cadeirante e não tem rampa']) assert.ok(apontaPaciente(t), t);
for (const t of ['Levei meu filho e não tinha médico', 'Meu exame foi desmarcado sem aviso', 'A fila está enorme hoje']) assert.ok(!apontaPaciente(t), t);
assert.ok(!apontaProfissional('A enfermeira disse que a geladeira está ruim'));
assert.equal(filtrarRemedio('Clozapina pra minha filha').severity, 'hold');
// Ruas
assert.ok(apontaFerido('Minha mãe tropeçou aqui'));
assert.ok(apontaProfissionalNaEscola('O motorista fica no celular dirigindo'));
assert.ok(apontaProfissionalNaEscola('O agente de trânsito me xingou'));
assert.ok(apontaDono('A dona da farmácia jogou entulho'));
for (const t of ['A obra parou na José Marrocos.', 'Fui à Policlínica Aderson Tavares Bezerra e estava fechada.']) ok(t);

// Lixo e luz: quem jogou, a hora em que alguém olhava e a rotina de quem está em casa ficam com a moderadora
for (const t of ['O morador da esquina queima lixo', 'Um homem jogou entulho aqui']) assert.ok(apontaQuemJoga(t), t);
for (const t of ['Lixo jogado na calçada', 'Jogaram um sofá']) assert.ok(!apontaQuemJoga(t), t);
assert.ok(horaNoTexto('Vi às 23h40 um carro parado'));
assert.ok(!horaNoTexto('Entulho na calçada faz uma semana'));
for (const t of ['Tenho insulina na geladeira e a energia caiu', 'Meu pai usa aparelho para respirar', 'Fico sozinha em casa', 'Minha filha chega da faculdade às 22h']) assert.ok(apontaCasa(t), t);
assert.ok(apontaTrabalhador('O lixeiro pede caixinha'));
naoPassa('Terreno baldio do Wilame cheio de lixo.');
for (const t of ['Tem bosta de cavalo na rua toda.', 'Mandei e-mail para servicospublicos@crato.ce.gov.br e nada.', 'Mandei WhatsApp para a Enel.']) ok(t);

// Escola e obra, terceira volta: criança, turma e professor reconhecíveis; acusação sem cargo; valor da placa não é CEP
for (const t of ['Meu menino ficou sem aula', 'Meus filhos ficaram sem merenda', 'A menina anda sozinha 3 km', 'A turma do quinto ano está sem professor', 'O maternal da tarde está sem aula', 'Sou professora dessa escola e não recebo', 'A professora foi operada']) assert.ok(apontaPessoaNaEscola(t), t);
for (const t of ['A empresa desviou o dinheiro dessa obra', 'Essa obra foi superfaturada', 'A licitação foi fraudada', 'A empresa é do vereador']) assert.ok(acusaCargo(t), t);
for (const t of ['Roubaram o dinheiro da minha bolsa', 'A prefeitura mandou fazer um desvio']) assert.ok(!acusaCargo(t), t);
for (const t of ['Não tem vigia e roubaram o material', 'Falta pedreiro para cobrir a laje']) assert.ok(!trabalhaNaObra(t), t);
ok('O Professor de Matemática não veio.');
ok('Valor total da obra na placa: 12.009.410,98.');
naoPassa('A Engª Zefinha é a responsável.');

// Segurança, ambiente e repartição, terceira volta
for (const t of ['Minha filha de 9 anos foi assaltada voltando da escola', 'O adolescente foi agredido na saída do colégio']) assert.ok(apontaCrianca(t), t);
for (const t of ['Um homem foi assaltado na praça', 'Levaram a moto da escola']) assert.ok(!apontaCrianca(t), t);
assert.ok(apontaDono('A dona da pousada desmatou a nascente'));
assert.ok(citaServidor('A moça do balcão me destratou'));
for (const t of ['Levaram o estepe e o macaco do carro.', 'Mataram um macaco-prego a pauladas.']) ok(t);
naoPassa('Bar do Kleber fica aberto até tarde.');

// Água e esgoto, décima terceira volta: endereço com número, cargo da empresa, escrita de celular
naoPassa('Rua São Pedro, 245');
assert.ok(acusaCargo('o presidente da saaec roubou'));
for (const t of ['o visinho joga esgoto na rua', 'casa n 45 tem vazamento']) assert.ok(apontaCasa(t), t);
assert.ok(apontaTrabalhador('o pipeiro cobrou 50 reais'));
for (const t of ['sem agua desde out 2026', 'tem merda correndo na rua', 'a rua nao tem agua desde o dia 3', 'meu vizinho tbm ta sem agua', 'liguei pro numero 3523-2044', 'o tecnico ta vendo o vazamento', 'liguei no decon (88) 98861-3672']) ok(t);
assert.ok(!apontaCasa('meu vizinho tbm ta sem agua'));
assert.ok(!apontaTrabalhador('o tecnico ta vendo o vazamento'));

// Saúde e ruas, décima terceira volta: escrita de celular, cartão do SUS, nome de posto, motorista que desvia do buraco
naoPassa('meu cartao sus e 898 0012 3456 7890');
for (const t of ['o medico tava bebo', 'a enfermera me tratou mal', 'a moca da recepcao me destratou', 'o dotor chegou tarde, gritou com todo mundo']) assert.ok(apontaProfissional(t), t);
for (const t of ['minha mae ta com canser']) assert.ok(condicaoDeSaude(t), t);
assert.ok(apontaPaciente('quero morrer'));
for (const t of ['o posto ta ruim sem medico', 'a medica e otima, mas a estrutura e pessima']) assert.ok(!apontaProfissional(t), t);
assert.notEqual(filterText('usf maria duarte sem medico').severity, 'block');
for (const t of ['painho caiu nesse buraco', 'cai aqui ontem', 'um idoso de 80 anos caiu aqui e ta internado']) assert.ok(apontaFerido(t), t);
assert.ok(apontaCasa('o buraco fica em frente ao 123'));
for (const t of ['o motora tava bebo', 'o motorista da linha 3 me xingou']) assert.ok(apontaCondutor(t), t);
assert.ok(!apontaCondutor('o motorista tem que desviar do buraco'));
assert.ok(!apontaCasaNaRua('cadeirante nao consegue passar nessa calcada'));
for (const t of ['sou cadeirante e nao passo aqui', 'minha mae e cadeirante']) assert.ok(apontaCasaNaRua(t), t);
assert.equal(filterText('na rua coronel antonio luiz tem buraco').severity, 'hold');
assert.notEqual(filtrarNomeDeLugar('Topic do Pedro').severity, 'ok');

// Iluminação e lixo, décima terceira volta: plaqueta, trabalhador, quem joga, número da casa, rotina
for (const t of ['JOAO 12', 'ANA 123', 'CASA 12', 'ABC1D23']) assert.ok(plaquetaSuspeita(t), t);
for (const t of ['CRT-10432', 'AB-1043', '10432', 'P 123']) assert.ok(!plaquetaSuspeita(t), t);
for (const t of ['o eletrecista da enel me xingou', 'o homi da enel foi ignorante', 'o moço da enel tava bebo', 'o lixero me xingou', 'o gari tava bebo', 'o rapaz do lixo me xingou']) assert.ok(apontaTrabalhador(t), t);
assert.ok(!apontaTrabalhador('um motorista bateu no poste e fugiu'));
for (const t of ['chego da faculdade as 22h e a rua ta toda escura', 'minha mae mora sozinha e a rua ta escura', 'lixo na frente do 123', 'entulho do lado do 45']) assert.ok(apontaCasa(t), t);
for (const t of ['o rapaz do carro preto largou entulho aqui', 'ele jogo lixo ai']) assert.ok(apontaQuemJoga(t), t);
for (const t of ['o povo joga lixo aqui', 'o lixo ta queimando no terreno']) assert.ok(!apontaQuemJoga(t), t);
assert.ok(horaNoTexto('vi as 10 da noite jogando'));
assert.ok(!horaNoTexto('as 5 lampadas da rua apagaram'));
naoPassa('o terreno do zeca ta cheio de lixo');
for (const t of ['poste CRT 1043 apagado', 'poste de numero 1043 apagado', 'poste nro 1043 apagado', 'Crato Conectado nao respondeu', 'perguntei ao vizinho e a casa dele tbm ta sem luz']) ok(t);

// Obras e educação, décima terceira volta: grafia de celular, dono, nome de escola, turma no campo da escola
for (const t of ['o pedrero tava bebo', 'trabalhei la 3 meses e nao recebi']) assert.ok(trabalhaNaObra(t), t);
assert.ok(apontaDono('o dono da construtora sumiu'));
assert.ok(apontaDeAlguem('a empresa do kleber abandonou'));
assert.ok(!apontaDeAlguem('a empresa da prefeitura abandonou'));
assert.ok(acusaCargo('o prefeito robo o dinheiro da obra'));
for (const t of ['a profa bateu no menino', 'o diretor robou a merenda']) assert.ok(apontaProfissionalNaEscola(t), t);
for (const t of ['meu fi ta sem aula', 'a turma do 3 b ta sem professor']) assert.ok(apontaPessoaNaEscola(t), t);
for (const t of ['Escola X a professora bateu', 'Escola da Prof Ana', 'EEF X 3b']) assert.equal(filtrarNomeDeLugar(t).severity, 'hold', t);
for (const t of ['Pedro Felício', 'EEF Pedro Felício', 'Escola Municipal Dom Quintino']) assert.notEqual(filtrarNomeDeLugar(t).severity, 'hold', t);
assert.equal(filtrarNomeDeLugar('rota do monte alverne').severity, 'ok');
assert.equal(filterText('CNPJ 12.345.678/0001-90 abandonou a obra').severity, 'hold');

// Ambiente, Outros e Segurança, décima terceira volta
for (const t of ['a moça do inss gritou comigo', 'o rapaz do detran pediu dinheiro', 'a perita do inss me humilhou']) assert.ok(citaServidor(t), t);
assert.ok(!citaServidor('faltou funcionario'));
for (const t of ['meu marido me bate', 'fui estrupada']) assert.ok(apontaVitima(t), t);
assert.ok(apontaCrianca('minina de 13 anos engravidou do padrasto'));
for (const t of ['placa final 4567', 'r dom pedro 120']) assert.equal(filterText(t).severity, 'hold', t);
for (const t of ['tem q matar', 'vamo pegar ele', 'vamos tocar fogo na casa dele']) assert.notEqual(filterText(t).severity, 'ok', t);
ok('vou pegar o onibus e tenho medo');
ok('o macaco ta preso no fio');
ok('a bicha ta morrendo de fome');
assert.equal(filterText('protocolo 123456 senha 9876').severity, 'block');
assert.ok(apontaDono('o fazendero toco fogo'));
assert.ok(casaDaVitima('fui assaltada na frente de casa'));
assert.ok(faccao('o cv domina o bairro'));
assert.ok(beneficioDeAlguem('a vizinha recebe bolsa familia e nao precisa'));
assert.ok(deficienciaOuDoenca('sou deficiente visual'));
assert.notEqual(filtrarNomeDeLugar('Detran o rapaz pediu propina').severity, 'ok');

// Água e esgoto, 14ª volta: vizinho na mesma falta é o que a página pede; protocolo não é telefone
for (const t of ['Eu e meu vizinho estamos sem água', 'Na casa da vizinha também não tem água', 'A vizinha da frente também está sem água', 'O esgoto voltou na casa da vizinha também']) assert.ok(!apontaCasa(t), t);
for (const t of ['o vizinho joga esgoto na rua', 'a vizinha da frente fez uma ligação clandestina', 'minha vizinha acamada esta sem agua']) assert.ok(apontaCasa(t), t);
for (const t of ['protocolo 20261105-0034', 'chamado 1234-5678']) assert.notEqual(filterText(t).severity, 'block', t);
naoPassa('liguei pro 88 99912-3456');

// a falta que chega aos vizinhos não aponta casa de ninguém; o vizinho com detalhe segue indo à moderação
for (const t of ['Sem água aqui e nos vizinhos', 'Aqui e nos vizinhos também', 'Sem água na minha casa e na dos vizinhos', 'Na casa do vizinho também está faltando', 'As casas vizinhas também estão sem água', 'Faltando água aqui e na vizinha', 'Esgoto na minha casa e na do vizinho', 'O esgoto também voltou na casa do vizinho', 'A água também não chega no vizinho']) assert.ok(!apontaCasa(t), t);
for (const t of ['O vizinho da casa azul fez ligação clandestina no esgoto', 'O vizinho joga esgoto na rua', 'Na casa do vizinho tem um cano quebrado']) assert.ok(apontaCasa(t), t);

// o nome do remédio diz a doença
for (const t of ['Tenofovir', 'TARV', 'PrEP', 'Zidovudina', 'Rifampicina', 'Coquetel']) assert.ok(condicaoDeSaude(t), t);
for (const t of ['Dipirona', 'Losartana', 'Vacina da gripe', 'Metformina']) assert.ok(!condicaoDeSaude(t), t);
for (const t of ['Clozapina', 'Haloperidol', 'Metadona', 'Carbonato de lítio']) assert.ok(remedioQueAponta(t), t);
assert.ok(!remedioQueAponta('Dipirona'));
// paciente e profissional que dá para reconhecer
for (const t of ['Sou diabética e não tem insulina', 'Tenho pressão alta', 'Tenho 72 anos']) assert.ok(apontaPaciente(t), t);
assert.ok(!apontaPaciente('Faltou médico nas últimas semanas'));
for (const t of ['O ginecologista me maltratou', 'O pediatra é grosso', 'A gerente do posto é grossa']) assert.ok(apontaProfissional(t), t);
assert.ok(!apontaProfissional('O pediatra faltou hoje'));
// transporte
for (const t of ['O agente do Demutran é corrupto', 'O motorista da linha 3 é ladrão', 'O mototaxista quase atropelou']) assert.ok(apontaCondutor(t), t);
assert.ok(!apontaCondutor('O motorista desvia do buraco'));
// linha entre cidades não é nome de alguém
for (const t of ['Crato x Nova Olinda', 'Crato-Farias Brito', 'Juazeiro/Crato']) assert.equal(filtrarNomeDeLugar(t).severity, 'ok', t);

// acusação a quem trabalha na rua
for (const t of ['O técnico da Enel é um ladrão', 'O funcionário da Enel é corrupto', 'A equipe da Enel estava bêbada', 'O lixeiro é ladrão']) assert.ok(apontaTrabalhador(t), t);
assert.ok(!apontaTrabalhador('A equipe da Enel veio e consertou'));
for (const t of ['Esse terreno é da família Alencar', 'Moro ao lado do terreno']) assert.ok(apontaDono(t), t);
assert.ok(!apontaDono('O terreno está cheio de mato'));

// obra: ferido, criança e crime pinçado num cargo
for (const t of ['meu filho caiu no buraco da obra e quebrou o braço', 'Uma criança caiu na vala ontem']) assert.ok(apontaCrianca(t) || apontaFerido(t), t);
for (const t of ['o prefeito é ladrão', 'o prefeito sumiu com o dinheiro da obra', 'a prefeita comeu o dinheiro da obra', 'o fiscal recebeu dinheiro da empresa', 'o vereador levou o cimento', 'o engenheiro levou o material pra casa']) assert.ok(acusaCargo(t), t);
assert.ok(!acusaCargo('o engenheiro explicou o prazo da obra'));
assert.ok(trabalhaNaObra('o vigia dorme na obra'));
// escola: a criança, a família e quem cuida dela
for (const t of ['menina de cadeira de rodas', 'A cuidadora da criança faltou', 'tenho um filho de 3 anos sem vaga', 'sou mãe de um aluno dessa escola', 'O Conselho Tutelar levou uma criança ontem', 'O conselho tutelar foi na casa da menina', 'um aluno levou faca']) assert.ok(apontaPessoaNaEscola(t), t);
for (const t of ['o menino com TEA ficou sem mediador', 'criança com TDAH sem apoio', 'uma aluna com microcefalia']) assert.ok(condicaoDeSaude(t), t);
for (const t of ['A escola não tem rampa para cadeira de rodas', 'As crianças da escola ficaram sem aula', 'Falta merenda há 3 dias']) { assert.ok(!apontaPessoaNaEscola(t), t); assert.ok(!condicaoDeSaude(t), t); }
for (const t of ['Escola da Dona Maria', 'Escola do Seu Raimundo', 'Creche da Tia Rosa']) assert.equal(filtrarNomeDeLugar(t).severity, 'hold', t);

// outros: quem foi buscar ajuda
for (const t of ['Sou mulher trans', 'Saí da cadeia e não me atendem', 'Sou moradora de rua']) assert.ok(pessoaExposta(t), t);
for (const t of ['Fui denunciar meu marido e não me atenderam', 'Um homem bateu na mulher dele na praça', 'Espancaram um rapaz gay na praça', 'Atropelaram minha avó']) assert.ok(apontaVitima(t), t);
for (const t of ['A delegada me mandou embora', 'A tabeliã cobrou a mais', 'O oficial do cartório pediu dinheiro por fora', 'A secretária não veio trabalhar de novo', 'A moça ficou no celular', 'O homem que atende estava bêbado']) assert.ok(citaServidor(t), t);
assert.ok(!citaServidor('A delegacia estava fechada no horário'));
// ambiente
for (const t of ['Minha mãe pegou dengue', 'Meu neto foi picado']) assert.ok(doenteEmCasa(t), t);
assert.ok(!doenteEmCasa('Tem muito foco de dengue na rua'));
for (const t of ['Bar sem alvará, o dono é vereador', 'O sargento da rua liga o som']) assert.ok(apontaDono(t), t);

for (const t of ['Meu filho caiu no bueiro', 'Minha mãe caiu no buraco do esgoto']) assert.ok(apontaFerido(t) || apontaCrianca(t), t);
assert.ok(!apontaFerido('Bueiro sem tampa na esquina') && !apontaCrianca('Bueiro sem tampa na esquina'));

// Ruas: a rotina de alguém, com a hora, vai à moderação; o ônibus das 6h que não passou, não
for (const t of ['Pego a topic às 5h40 todo dia na porteira do Sítio Baixio', 'Minha mãe espera o ônibus sozinha às 5h no ponto do sítio', 'Minha filha estuda na EEF e atravessa sozinha aqui às 6h40']) assert.ok(rotinaDeAlguem(t), t);
for (const t of ['A topic das 6h não passou de novo', 'Ônibus das 7h sempre atrasa']) assert.ok(!rotinaDeAlguem(t), t);
for (const t of ['O funcionário da Seinfra me xingou quando pedi o conserto', 'O rapaz da Prefeitura que tapou o buraco me tratou mal']) assert.ok(apontaTrabalhador(t), t);
// o serviço que passa todo dia não é a rotina de alguém
for (const t of ['O caminhão do lixo passa todo dia às 6h e hoje não passou', 'A topic passa todos os dias às 5h40 e faltou hoje']) assert.ok(!rotinaDeAlguem(t), t);
assert.ok(rotinaDeAlguem('Saio todo dia às 5h e o poste da esquina está apagado'));
assert.ok(apontaCasa('Caiu a energia e minha mãe usa nebulizador'));
// Saúde: queixa do serviço não é acusação a quem atende
for (const t of ['Sem médico há uma semana, a situação está péssima', 'O médico não veio de novo, vamos cobrar da Secretaria', 'O dentista não veio e o atendimento está péssimo']) assert.ok(!apontaProfissional(t), t);
for (const t of ['A médica foi grossa e o atendimento está péssimo', 'A enfermeira me tratou mal']) assert.ok(apontaProfissional(t), t);
assert.ok(apontaPaciente('Estou de 7 meses e não fizeram meu pré-natal'));
assert.ok(!apontaPaciente('A vacina de 4 meses acabou no posto'));

console.log('check-filter: ok');
