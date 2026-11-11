import { NextResponse } from 'next/server';
import { sql, transacao } from '@/lib/db';
import { ehDomiciliar, ehSensivel } from '@/lib/categories';
import { ACTIVE_CITY, CITIES, CITY_IDS, horaNoCrato, type CityId } from '@/lib/cities';
import { acharBairro, bairroOuDistrito } from '@/lib/bairros';
import { isCepError, lookupCep } from '@/lib/cep-lookup';
import { beneficioDeAlguem, casaDaVitima, deficienciaOuDoenca, faccao, sinalDoCorpo, apontaDeAlguem, plaquetaSuspeita, acusaCargo, apontaCasa, apontaCasaNaRua, apontaCondutor, apontaCrianca, rotinaDeAlguem, apontaDono, apontaFerido, apontaQuemJoga, horaNoTexto, apontaPaciente, apontaVitima, apontaTrabalhador, apontaPessoaNaEscola, apontaProfissional, apontaProfissionalNaEscola, citaServidor, trabalhaNaObra, doenteEmCasa, pessoaExposta, describeIssues, filterText, filtrarNomeDeLugar, filtrarRemedio, type Issue, condicaoDeSaude, remedioQueAponta } from '@/lib/content-filter';
import { AREAS, AREA_IDS, CATEGORIAS, REPARTICAO_SENSIVEL, perguntasDe, periodoDaHora, soPeriodoNoRelato, type AreaId } from '@/lib/areas';
import { unidadePorId, unidadePorNome } from '@/lib/unidades-saude';
import { lerJson } from '@/lib/corpo';
import { juntarRaros, tirarSozinhos, totaisDaSaude } from '@/lib/padroes';
import { currentUser } from '@/lib/auth';
import { aparelhoHash, exigeRevisao, montarDispositivo } from '@/lib/device';
import { chaveIp, clientIp, clientKey, ipHash, limited } from '@/lib/rate-limit';
import { isIsoDate, newProtocol, reportInput, hojeNoCrato } from '@/lib/report-schema';

const LIMITE_POR_CONEXAO = 10;
const TETO_PUBLICADOS_POR_HORA = 40;

const sha256 = async (t: string) =>
  Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('hex');

const invalid = (path: string, message: string, status = 400) =>
  NextResponse.json({ error: 'Dados inválidos', issues: [{ path, message }] }, { status });

export async function POST(req: Request) {
  // Guarda contra martelar o endereço. Não é a cota de relatos: pedidos recusados
  // (texto bloqueado, CEP de fora) não podem gastar a cota de quem está tentando acertar.
  const ip = clientIp(req);
  if (limited(`reportReq:${chaveIp(ip)}`, 20, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas tentativas em pouco tempo. Aguarde um instante.' }, { status: 429 });
  }

  const parsed = reportInput.safeParse(await lerJson(req));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      { status: 400 },
    );
  }
  const { website: _honeypot, device: sinais, vincular, detalhes: respostas, comunicacao, unidade: unidadeId, fotos, hora, sem_cep: semCep, envio, ...d } = parsed.data;
  void _honeypot;
  const seg = d.area === 'seguranca';

  // Unidade de saúde da lista: o lugar é a própria unidade (prédio público). Com ponto
  // conferido, dispensa o CEP; sem ponto, vale o que a pessoa marcou.
  const unidade = d.area === 'saude' && unidadeId ? unidadePorId(unidadeId) : undefined;
  if (unidadeId && !unidade) return invalid('unidade', 'Unidade de saúde não encontrada.');

  // Nesta fase só aceitamos relatos do Crato; a checagem vale também para quem chama a API direto.
  let cep: string | null = null;
  // sem CEP conferido (a pessoa não sabe, ou o serviço de CEP caiu na hora de enviar): quem está no passo 4 não volta
  // ao passo 1 por causa disso. O ponto fica dentro da cidade (schema) e uma pessoa confere antes de publicar
  let semConferir = !!semCep && !d.cep;
  const g = d.cep ? await lookupCep(d.cep) : null;
  if (g && isCepError(g) && g.status === 502) { semConferir = true; cep = d.cep!; }
  else if (g) {
    if (isCepError(g)) return invalid('cep', g.error, 400);
    if (g.cityId !== d.city || !CITIES[g.cityId].active) {
      return invalid('cep', `Nesta fase só aceitamos relatos com CEP de ${CITIES[ACTIVE_CITY].label}.`);
    }
    cep = g.cep;
  }
  if (unidade?.ponto) [d.lng, d.lat] = unidade.ponto;
  // o relato é da unidade: sem ponto conferido, o CEP diz onde marcar, não muda o bairro dela
  if (unidade) d.neighborhood = unidade.bairro;

  // Publicação sem revisão prévia: o filtro bloqueia dados pessoais e ofensas; casos em dúvida ficam retidos.
  const f = filterText(d.description);
  // "me chamaram de macaco na fila": em caso sensível o texto não vai ao mapa e passa por revisão. A vítima de racismo não
  // pode ser recusada por contar o que ouviu; o resto do bloqueio (telefone, CPF) continua
  const contaOfensa = ehSensivel(d.category, d.subtype) && f.issues.filter((i) => i.severity === 'block').every((i) => i.kind === 'ofensa' || i.kind === 'palavrao');
  if (f.severity === 'block' && !contaOfensa) return invalid('description', describeIssues(f.issues));
  let status: 'publicado' | 'retido' = f.severity === 'ok' ? 'publicado' : 'retido';

  // O bairro escolhido na lista é seguro; localidade digitada à mão passa pelo mesmo filtro.
  // bairro da lista: gravado com a grafia oficial, para "centro" e "Centro" serem o mesmo bairro
  // nas páginas (o seu bairro, o calendário, os padrões comparam o texto)
  const oficial = acharBairro(d.neighborhood)?.name;
  // distrito também: "Monte Alverne" parecia nome de gente
  const known = !!unidade || !!oficial || bairroOuDistrito(d.neighborhood);
  const nb = known ? { severity: 'ok' as const, issues: [], sanitized: oficial ?? d.neighborhood } : filterText(d.neighborhood);
  if (nb.severity === 'block') {
    return invalid('neighborhood', `Use só o nome do lugar. ${describeIssues(nb.issues)}`);
  }
  if (nb.severity === 'hold') status = 'retido';
  d.neighborhood = nb.sanitized;

  // Respostas de texto livre das perguntas (remédio, escola, rota…): o mesmo filtro.
  const detalhes: Record<string, string> = {};
  const extras: Issue[] = [];
  for (const [k, v] of Object.entries(respostas)) {
    const t = v.trim();
    if (!t) continue;
    const pergunta = perguntasDe(d.area, d.subtype).find((p) => p.id === k);
    // formato fechado (já validado no schema) dispensa o filtro: ele mascarava a plaqueta como telefone
    // nome de escola, repartição ou linha costuma homenagear alguém: nome de pessoa ali vai para a moderação
    const r = pergunta?.tipo === 'texto' && !pergunta.formato ? (pergunta.lugar ? filtrarNomeDeLugar(t) : k === 'remedio' ? filtrarRemedio(t) : filterText(t)) : null;
    if (r?.severity === 'block') return invalid(`detalhes.${k}`, describeIssues(r.issues));
    if (r?.severity === 'hold') { status = 'retido'; extras.push(...r.issues); }
    detalhes[k] = r ? r.sanitized : t;
  }
  // o trecho que disparou vai junto: num texto de 2000 caracteres, a moderadora precisa saber onde olhar
  const retem = (kind: string, label: string, match: string) => { status = 'retido'; extras.push({ kind, label, match, severity: 'hold' }); };
  const achou = (...trechos: string[]) => trechos.find(Boolean) ?? '';
  // "Coquetel de HIV da minha irmã" no campo do remédio vira título de cartão: aqui, só o nome do remédio
  if (d.area === 'saude') {
    if (condicaoDeSaude(detalhes.remedio ?? '')) return invalid('detalhes.remedio', 'Escreva só o nome do remédio ou da vacina, sem doença nem diagnóstico.');
    const doenca = condicaoDeSaude(d.description);
    if (doenca) retem('saude', 'doença ou diagnóstico', doenca);
    const psiquiatrico = remedioQueAponta(`${detalhes.remedio ?? ''} ${d.description}`);
    if (psiquiatrico) retem('saude', 'remédio que aponta o diagnóstico', psiquiatrico);
    // "a enfermeira me tratou mal": no posto pequeno, é uma pessoa só
    const profissional = apontaProfissional(d.description);
    if (profissional) retem('servidor', 'profissional de saúde que dá para reconhecer', profissional);
    // "minha mãe faz hemodiálise", "estou grávida": com o posto e o dia, é a pessoa
    // "minha filha tem 3 anos e ficou sem vacina": com o posto e o dia, é a criança
    const paciente = achou(apontaPaciente(d.description), apontaCrianca(d.description));
    if (paciente) retem('saude', 'paciente que dá para reconhecer', paciente);
    // a unidade já diz o diagnóstico: quem vai ao CAPS AD ou à Infectologia
    if (/infectologia|caps/i.test(unidade?.nome ?? '')) retem('saude', 'unidade que aponta o diagnóstico', unidade!.nome);
  }
  if (d.area === 'educacao') {
    // "minha filha do 3º ano" ou "a professora de licença", na descrição ou no nome da escola, aponta alguém
    const textoEscola = `${d.description} ${detalhes.escola ?? ''} ${detalhes.rota ?? ''}`;
    const doenca = condicaoDeSaude(d.description);
    if (doenca || apontaPessoaNaEscola(textoEscola)) retem('crianca', 'criança, turma ou professor que dá para reconhecer', doenca);
    // "a van passa às 5h40 na porteira do Sítio Baixio": o ponto foi a ~1 km e o nome do sítio saiu, e o texto devolvia os dois
    if (d.category === 'educacao_transporte') {
      // a hora vale em qualquer bairro: é quando a criança está sozinha esperando
      const parada = achou(apontaCasa(d.description), horaNoTexto(d.description), /\bporteira\b/i.exec(d.description)?.[0] ?? '');
      if (parada) retem('crianca', 'parada ou hora em que a criança espera', parada);
    }
    // "a professora bateu na criança": na escola pequena, o cargo é a pessoa, e a acusação precisa de quem leia antes
    const conduta = achou(apontaProfissionalNaEscola(d.description), apontaDono(d.description), apontaDeAlguem(d.description), d.category === 'educacao_transporte' ? apontaCondutor(d.description) : '');
    if (conduta) retem('crianca', 'acusação a profissional da escola que dá para reconhecer', conduta);
  }
  // "o vizinho da casa azul", "moro sozinha": a casa de alguém
  if (['agua', 'esgoto', 'limpeza', 'iluminacao', 'obras', 'ambiente', 'saude'].includes(d.area)) {
    // na saúde, "faltou insulina no posto" é o relato pedido: o paciente em casa fica com o filtro de paciente
    const casa = apontaCasa(d.area === 'saude' ? d.description.replace(/insulin\w*|oxig[eê]nio|nebulizador\w*|marca-? ?passo/gi, '') : d.description);
    if (casa) retem('casa', 'casa ou vizinho que dá para reconhecer', casa);
  }
  // "meu filho caiu no bueiro": a queda diz quem é e em que rua mora. O bueiro sem tampa continua sendo o relato
  if (d.area === 'esgoto') {
    const queda = achou(apontaFerido(d.description), apontaCrianca(d.description));
    if (queda) retem('ferido', 'pessoa que se machucou, ou criança', queda);
  }
  // "o lixeiro xingou minha mãe", "o técnico da Enel foi grosso": a equipe é pequena, e o cargo aponta a pessoa
  if (['limpeza', 'iluminacao', 'agua', 'esgoto', 'ruas'].includes(d.area)) {
    const trabalhador = apontaTrabalhador(d.description);
    if (trabalhador) retem('servidor', 'acusação a quem trabalha no serviço', trabalhador);
  }
  // "meu filho de 2 anos tem asma e precisa do nebulizador", "minha filha volta sozinha às 18h por aqui": com o poste ou a rua e o dia,
  // é a criança, o doente e a rotina de alguém. Em Ruas já era assim
  if (d.area === 'iluminacao' || d.area === 'limpeza') {
    const quem = achou(apontaCrianca(d.description), rotinaDeAlguem(d.description), apontaPaciente(d.description), doenteEmCasa(d.description));
    if (quem) retem('crianca', 'criança, doença ou rotina de alguém que dá para reconhecer', quem);
  }
  // "a dona da farmácia jogou entulho", "o morador da esquina queima lixo": o dono do terreno sabe quem olhava.
  // A hora no texto devolvia o que a hora apagada protege ("vi às 23h40 um homem jogando")
  if (d.area === 'limpeza') {
    const quem = achou(apontaDono(d.description), d.category === 'limpeza_descarte' ? apontaQuemJoga(d.description) : '', d.category === 'limpeza_descarte' ? horaNoTexto(d.description) : '');
    if (quem) retem('casa', 'quem jogou, ou a hora em que alguém olhava', quem);
  }
  // o poste da minha porta, com o número da plaqueta: é a casa
  if (d.area === 'iluminacao' && detalhes.plaqueta && /\b(?:minha|meu) (?:porta|casa|ksa|frente|port[aã]o|cal[cç]ada)\b|\b(?:de|da) (?:casa|ksa)\b/i.test(d.description)) retem('casa', 'poste na frente da casa de quem relatou', 'minha porta');
  if (detalhes.plaqueta && plaquetaSuspeita(detalhes.plaqueta)) retem('nome_possivel', 'plaqueta que pode dizer um nome, uma casa ou a placa de um carro', detalhes.plaqueta);
  // "meu marido me bateu em casa": o dia e o ponto apontam a vítima, mesmo fora dos tipos sensíveis
  if (seg) {
    const vitima = achou(apontaFerido(d.description), apontaCasa(d.description), apontaVitima(d.description), apontaCrianca(d.description), apontaDono(d.description), casaDaVitima(d.description), sinalDoCorpo(d.description), faccao(d.description));
    if (vitima) retem('casa', 'vítima, casa ou pessoa que dá para reconhecer', vitima);
    // "a prefeitura tá roubando tudo": acusa alguém, e um relato não prova nada. Sempre passa por quem lê
    if (d.subtype === 'Corrupção') retem('acusacao', 'corrupção precisa de quem leia antes', d.subtype);
    // o mesmo cuidado da página de Lixo: o vizinho denunciado sabe quem olhava àquela hora
    if (d.subtype === 'Descarte irregular') { const quem = achou(apontaQuemJoga(d.description), horaNoTexto(d.description)); if (quem) retem('casa', 'quem joga lixo ou a hora em que olhavam', quem); }
  }
  if (d.area === 'ruas') {
    // "meu pai caiu nesse buraco": quem se feriu, no ponto exato
    const ferido = achou(apontaCasaNaRua(d.description), apontaFerido(d.description), apontaDono(d.description));
    if (ferido) retem('ferido', 'casa ou pessoa ferida que dá para reconhecer', ferido);
    // "o motorista da topic estava bêbado": a linha tem poucos motoristas
    const conduta = apontaCondutor(d.description);
    if (conduta) retem('servidor', 'acusação a quem trabalha no transporte', conduta);
    // "meu filho de 8 anos atravessa aqui às 7h", "pego a topic às 5h40 todo dia na porteira": a rotina de alguém, no ponto
    const rotina = achou(apontaCrianca(d.description), rotinaDeAlguem(d.description));
    if (rotina) retem('crianca', 'criança ou rotina de alguém que dá para reconhecer', rotina);
  }
  // "sou pedreiro da obra": com o dia, o mestre de obras sabe quem é
  if (d.area === 'obras') {
    // "meu filho caiu no buraco da obra": ferido e criança, no ponto exato e com o dia, publicava na hora
    const trabalha = achou(trabalhaNaObra(d.description), apontaDono(d.description), apontaDeAlguem(d.description), apontaFerido(d.description), apontaCrianca(d.description));
    if (trabalha) retem('servidor', 'quem trabalha na obra e dá para reconhecer', trabalha);
  }
  // "a dona da pousada desmatou a nascente": num lugar pequeno, é ela
  if (d.area === 'ambiente') {
    // "escorpião picou minha filha de 5 anos", "o fiscal é grosso", "paredão toda sexta das 22h às 3h": a casa, a criança, o servidor e a rotina do vizinho
    const dono = achou(apontaDono(d.description), apontaCrianca(d.description), doenteEmCasa(d.description), casaDaVitima(d.description), apontaTrabalhador(d.description), d.subtype === 'Som alto recorrente' ? horaNoTexto(d.description) : '');
    if (dono) retem('casa', 'pessoa ou casa que dá para reconhecer', dono);
  }
  // numa repartição pequena, "o atendente" é uma pessoa só
  if (d.area === 'outros') {
    // "sou HIV positivo e a perícia me expôs": com a repartição e o dia, é a pessoa
    const doenca = achou(condicaoDeSaude(d.description), apontaPaciente(d.description), beneficioDeAlguem(d.description), deficienciaOuDoenca(d.description), pessoaExposta(d.description), apontaVitima(d.description), apontaCrianca(d.description), apontaPessoaNaEscola(d.description) ? 'criança ou família' : '', REPARTICAO_SENSIVEL.exec(detalhes.reparticao ?? '')?.[0] ?? '');
    if (doenca) retem('saude', 'doença, deficiência ou benefício de alguém', doenca);
    const servidor = citaServidor(`${d.description} ${detalhes.reparticao ?? ''}`);
    if (servidor) retem('servidor', 'servidor que dá para reconhecer', servidor);
  }
  const acusacao = acusaCargo(d.description);
  if (acusacao) retem('acusacao', 'crime atribuído a um cargo', acusacao);
  if (semConferir) { status = 'retido'; extras.push({ kind: 'cep', label: 'lugar sem CEP conferido', match: '', severity: 'hold' }); }
  if (unidade) detalhes.unidade = unidade.nome;
  if (hora) detalhes.hora = hora;
  // canal e resposta do órgão são públicos; protocolo e motivo de não comunicar, não
  if (!seg && d.comunicado === 'sim') {
    if (comunicacao.canal) detalhes.canal = comunicacao.canal;
    if (comunicacao.resposta) detalhes.resposta = comunicacao.resposta;
  }
  const privados: Record<string, string> = {};
  if (!seg && d.comunicado === 'sim' && comunicacao.protocolo) privados.protocolo = comunicacao.protocolo;
  if (!seg && d.comunicado === 'nao' && comunicacao.motivo) privados.motivo = comunicacao.motivo;
  if (envio) privados.envio = envio;

  // texto repetido só pesa quando é longo: "Estamos sem água" de dois vizinhos na mesma falta é o esperado, e
  // retido o relato ficava fora do quadro justo durante a falta
  const [dup] = d.description.length >= 40 ? await sql`select 1 from reports where description = ${d.description} and created_at > now() - interval '24 hours' limit 1` : [];
  if (dup) status = 'retido';

  // Aparelho: sinais do navegador + cabeçalhos, com os alertas de fraude calculados.
  // Robô ou formulário preenchido rápido demais não vai direto para o mapa.
  const aparelho = montarDispositivo(req, sinais);
  const suspeito = !sinais || exigeRevisao(sinais);
  if (suspeito) status = 'retido';
  // Caso sensível (violência sexual ou doméstica, feminicídio, perseguição, medida protetiva, cárcere privado, violência contra vulneráveis) sempre passa por revisão
  // humana. O mapa já arredonda o lugar e a data, mas o texto livre pode trazer o dia,
  // a hora e um ponto de referência; e publicar na hora deixava saber quando foi enviado.
  // Transporte de paciente e atendimento em casa: o ponto, o dia e a hora são os da casa de quem está doente.
  const domiciliar = ehDomiciliar(d.area, d.subtype, unidade?.nome);
  const sensivel = (seg && ehSensivel(d.category, d.subtype)) || domiciliar;
  if (sensivel) status = 'retido';
  // Na saúde, a hora com o posto e o dia diz à equipe quem reclamou, e "medo de represália" é motivo real. No lixo, o vizinho
  // denunciado sabe quem olhava àquela hora. Em "só a minha casa", é a hora em que a pessoa estava em casa. Na escola, é
  // a hora em que a criança espera o transporte, ou a da turma. Na repartição, é quem atendia. No ambiente, a rotina do
  // vizinho, menos no fogo, em que a hora conta. O período basta.
  if (soPeriodoNoRelato(d.area, d.subtype) || detalhes.alcance === 'Só a minha casa' || detalhes.vizinhos === 'Não' || detalhes.dentro === 'Sim' || d.subtype === 'Vazamento no hidrômetro' || (['agua', 'esgoto', 'ambiente', 'ruas', 'iluminacao'].includes(d.area) && !acharBairro(d.neighborhood))) delete detalhes.hora;

  // Autor (se logado) e IP de envio: só a administração vê.
  const user = await currentUser();
  const protocol = newProtocol();
  const hash = await ipHash(ip);
  // Fotos vêm depois, cada uma num pedido, com esta chave de uso curto (só o hash fica no banco).
  // (foto de porta ou de ambulância desfaz o ponto a ~1 km)
  // a foto da casa por dentro ou do medidor desfaz o ponto a ~1 km
  const daCasa = detalhes.alcance === 'Só a minha casa' || detalhes.vizinhos === 'Não' || detalhes.dentro === 'Sim' || d.subtype === 'Vazamento no hidrômetro';
  const querFotos = !seg && !sensivel && !daCasa && fotos > 0 && AREAS[d.area].fotos;
  const fotosToken = querFotos ? Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url') : null;

  // Cota de verdade: dois relatos aceitos por hora por IP, contada NO BANCO.
  // Em memória ela valia por instância da Vercel, e um envio em rajada caía em
  // instâncias diferentes. A trava consultiva serializa os envios do mesmo IP
  // dentro da transação: sem ela, dez pedidos simultâneos contavam zero e
  // passavam todos juntos.
  const row = await transacao(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${'cota:' + hash}))`;
    // A resposta se perdeu no 3G e a pessoa tocou de novo: é o mesmo relato. Devolve o protocolo dele, senão
    // nasciam dois e o primeiro protocolo se perdia. Vem antes da cota: repetir não gasta relato.
    if (envio) {
      const [ja] = await tx`select id, protocol, status from reports where detalhes_privados->>'envio' = ${envio} and created_at > now() - interval '1 hour' limit 1`;
      if (ja) {
        if (fotosToken) await tx`update reports set fotos_token = ${await sha256(fotosToken)}, fotos_token_ate = ${new Date(Date.now() + 30 * 60 * 1000)} where id = ${ja.id}`;
        return { id: ja.id, protocolo: ja.protocol as string, situacao: ja.status as string };
      }
    }
    const [{ n }] = await tx`select count(*)::int as n from reports where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
    // Muita gente divide o mesmo IP (a operadora de celular, o provedor do bairro): barrar no segundo relato calava o vizinho.
    // Do terceiro em diante, uma pessoa olha antes de publicar; só a enxurrada é recusada.
    if (n >= LIMITE_POR_CONEXAO) return null;
    const muitosDaConexao = n >= 2;
    if (muitosDaConexao) status = 'retido';
    // Teto no site todo: a cota acima é por conexão, e uma enxurrada de muitas conexões publicaria sem ninguém ver.
    // Acima dele o relato espera na fila (sem motivo de filtro: se foi só um dia cheio, sai por lote).
    const [{ publicados }] = await tx`select count(*)::int as publicados from reports where status = 'publicado' and created_at > now() - interval '1 hour'`;
    const acimaDoTeto = status === 'publicado' && publicados >= TETO_PUBLICADOS_POR_HORA;
    if (acimaDoTeto) status = 'retido';
    const [r] = await tx`
      insert into reports ${tx({
        ...d,
        // o dia já passou, e a coleta não veio: vale o dia inteiro, em qualquer período que a pessoa marque (ver falhaDeColeta)
        // hoje, vale a hora do envio: quem marcava "manhã" (quando o caminhão costuma vir) às 16h30 nunca virava falha
        period: d.subtype === 'Coleta não passou' ? (d.occurred_on < hojeNoCrato() ? 'noite' : periodoDaHora(horaNoCrato())) : d.period ?? periodoDaHora(hora!),
        police_report: seg ? d.police_report : null,
        comunicado: seg ? null : d.comunicado,
        ainda_acontece: seg ? null : d.ainda_acontece ?? null,
        detalhes: tx.json(seg ? {} : detalhes),
        detalhes_privados: tx.json(privados),
        cep, protocol, status, public_summary: f.sanitized, filter_issues: tx.json([...f.issues, ...nb.issues, ...extras]),
        sensitive_lock: sensivel,
        fotos_token: fotosToken ? await sha256(fotosToken) : null,
        fotos_token_ate: fotosToken ? new Date(Date.now() + 30 * 60 * 1000) : null,
        // caso sensível só entra no histórico da conta com o "sim" marcado: se o formulário não viu a sessão
        // (falha momentânea, login em outra aba), ele disse "relato anônimo" e não mandou `vincular`
        user_id: (vincular ?? !sensivel) ? user?.id ?? null : null, ip, ip_hash: hash, device: tx.json(aparelho), device_hash: await aparelhoHash(aparelho),
      })}
      returning id`;
    if (status === 'retido') {
      // todos os motivos: com um só, "sem CEP" escondia o texto repetido e o caso sensível
      const motivo = [
        acimaDoTeto && 'muitos relatos na mesma hora no site: confira se é enxurrada',
        muitosDaConexao && 'terceiro relato ou mais da mesma conexão na hora: pode ser a mesma rede, ou uma pessoa só',
        suspeito && `possível fraude: ${aparelho.alertas.join('; ') || 'sem sinais do navegador'}`,
        dup && 'texto repetido nas últimas 24h',
        ...[...f.issues, ...nb.issues, ...extras].map((i) => i.label),
        sensivel && 'caso sensível: revisão antes de publicar',
      ].filter(Boolean).join(', ');
      await tx`insert into moderation_log ${tx({ report_id: r.id, action: 'auto_retido', reason: motivo })}`;
    }
    return r;
  });
  if (!row) return NextResponse.json({ error: 'Esta conexão enviou muitos relatos na última hora (pode ser outra pessoa na mesma rede). Seu texto continua aqui: tente mais tarde ou troque de rede.' }, { status: 429 });
  const repetido = 'protocolo' in row ? row : null;
  return NextResponse.json({ protocol: repetido?.protocolo ?? protocol, status: repetido?.situacao ?? status, ...(fotosToken ? { fotos_token: fotosToken } : {}) }, { status: repetido ? 200 : 201 });
}

const TETO_DE_RELATOS = 5000;
const MAIOR_RESPOSTA = 4_000_000;
export async function GET(req: Request) {
  // Sem limite, variar from/to furava o cache e martelava o banco à vontade.
  if (limited(`mapa:${clientKey(req)}`, 120, 60 * 1000)) {
    return NextResponse.json({ error: 'Muitas consultas em pouco tempo.' }, { status: 429 });
  }
  const q = new URL(req.url).searchParams;
  const to = q.get('to') ?? hojeNoCrato();
  const from = q.get('from') ?? hojeNoCrato(-30);
  if (!isIsoDate(from) || !isIsoDate(to)) return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 });
  // janela de no máximo pouco mais de um ano, e na ordem certa
  const dias = (Date.parse(to) - Date.parse(from)) / 86400_000;
  if (!(dias >= 0 && dias <= 370)) return NextResponse.json({ error: 'Período inválido' }, { status: 400 });
  const city = (q.get('city') ?? ACTIVE_CITY) as CityId;
  if (!CITY_IDS.includes(city)) return NextResponse.json({ error: 'Cidade inválida' }, { status: 400 });
  // Área do mapa: uma das áreas, ou "todas" (panorama). Na área, `category` filtra as
  // categorias dela; no panorama, `category` é a lista de áreas.
  const areaParam = q.get('area') ?? 'seguranca';
  const panorama = areaParam === 'todas';
  if (!panorama && !(AREA_IDS as string[]).includes(areaParam)) return NextResponse.json({ error: 'Área inválida' }, { status: 400 });
  const area = areaParam as AreaId;
  const catParam = q.get('category');
  const validas = panorama ? (AREA_IDS as string[]) : Object.keys(AREAS[area].categorias);
  const cats = catParam === null ? validas : catParam.split(',').filter((c) => validas.includes(c));
  if (cats.length === 0) return NextResponse.json({ type: 'FeatureCollection', features: [] });
  const subtype = q.get('subtype') || null;
  // Páginas de serviço: o que segue aberto entra mesmo se for mais antigo que a janela
  // (o buraco de 200 dias é justamente o que a lista "aberto há mais tempo" precisa mostrar).
  // Na segurança não existe "resolvido", então não se aplica.
  const abertos = q.get('abertos') === '1' && !panorama && area !== 'seguranca';
  if (subtype && (panorama || !cats.some((c) => CATEGORIAS[c]?.subtypes.some((s) => s.label === subtype)))) {
    return NextResponse.json({ error: 'Tipo inválido' }, { status: 400 });
  }

  // Caso sensível tem a data publicada no dia 1º do mês, para proteger a vítima.
  // Por isso a janela dele é comparada com o mês inteiro: senão um relato do dia 27
  // (publicado como dia 1º) sumiria do recorte "últimos 7 dias".
  const rows = await sql`
    select id, area, category, subtype, neighborhood, public_summary, occurred_on::text, period, lat, lng,
           detalhes, comunicado, ainda_acontece, resolvido_em::text, fotos, votos_resolvido, votos_aberto,
           (select count(*)::int from report_confirmations c where c.report_id = public_reports.id) as confirmacoes
    from public_reports
    where city = ${city}
      and ${panorama ? sql`area in ${sql(cats)}` : sql`area = ${area} and category in ${sql(cats)}`}
      and (case when sensitive
               then occurred_on between date_trunc('month', ${from}::date)::date and ${to}
               else occurred_on between ${from} and ${to} end
           -- abertos=1: os que seguem abertos, de qualquer data, e os antigos RESOLVIDOS dentro do período
           -- (senão o conserto mais demorado sumia das contas de prazo e do "conserto que não durou").
           -- Em obras, todo resolvido: a entrega de mais de um ano fecha os relatos irmãos que ninguém voltou para fechar
           ${abertos ? sql`or (occurred_on <= ${to} and (resolvido_em is null or resolvido_em >= ${from}::date or area = 'obras'))` : sql``})
      ${subtype ? sql`and subtype = ${subtype}` : sql``}
    order by occurred_on desc
    limit ${TETO_DE_RELATOS + 1}`;

  let features = tirarSozinhos(juntarRaros([...rows.slice(0, TETO_DE_RELATOS)])).map(({ lat, lng, ...p }) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: p,
  }));
  // passou do teto: os mais recentes, e a tela avisa, senão "5.000 relatos" pareceria o total do ano.
  // A Vercel recusa resposta acima de 4,5 MB: com texto longo, cortar é melhor que o mapa inteiro falhar
  let truncado = rows.length > TETO_DE_RELATOS;
  while (features.length && JSON.stringify(features).length > MAIOR_RESPOSTA) { features = features.slice(0, Math.floor(features.length * 0.8)); truncado = true; }

  return NextResponse.json(
    { type: 'FeatureCollection', features, ...(truncado ? { truncado: true } : {}), ...(rows.some((l) => l.area === 'saude') ? { totais: totaisDaSaude(rows.filter((l) => l.area === 'saude'), hojeNoCrato(-90), (n) => unidadePorNome(n)?.nome ?? n) } : {}) },
    // s-maxage: a CDN da Vercel guarda a resposta e o mapa deixa de bater no banco a cada
    // visita. Curto de propósito: relato tirado do ar some do mapa em no máximo ~90 s.
    { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60' } },
  );
}
