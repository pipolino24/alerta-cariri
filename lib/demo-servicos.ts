// Relatos de DEMONSTRAÇÃO de serviço público: só para ver as páginas com volume.
// Usado pelo seed (scripts/seed-demo-servicos.mts, protocolos AC-DEMOS…, apagados junto
// com os de segurança pelo --apagar) e, em desenvolvimento, por ?demo nas páginas.
import { AREAS, perguntasDe, type AreaId, type Pergunta } from './areas.ts';
import { BAIRROS } from './bairros.ts';
import UNIDADES from './unidades-saude.json' with { type: 'json' };

const PESOS: Partial<Record<AreaId, number>> = { agua: 46, ruas: 48, saude: 44, iluminacao: 30, limpeza: 30, esgoto: 26, obras: 14, educacao: 18, ambiente: 22, outros: 8 };
const TEXTOS: Partial<Record<AreaId, string[]>> = {
  agua: ['Desde cedo sem uma gota na torneira, a caixa já secou.', 'A água chega muito fraca, não sobe para a caixa.', 'Vazamento na rua há dias, a água corre pela sarjeta.', 'Água saindo barrenta da torneira hoje de manhã.'],
  esgoto: ['Esgoto correndo a céu aberto na frente das casas, com mau cheiro forte.', 'Bueiro entupido, quando chove a rua inteira alaga.', 'A tampa do bueiro sumiu, tem risco de alguém cair.'],
  saude: ['Fomos para a consulta marcada e não tinha médico no posto.', 'Faltou o remédio de uso contínuo na farmácia do posto.', 'Esperamos a manhã inteira e não conseguimos ficha.', 'Consulta desmarcada sem aviso, era retorno.'],
  ruas: ['Buraco grande no meio da rua, carros desviando pela contramão.', 'Calçamento afundou depois da chuva e está soltando pedra.', 'Placa de pare caída na esquina há semanas.', 'Calçada quebrada, cadeirante não consegue passar.'],
  iluminacao: ['A rua inteira está no escuro há dias, lâmpada do poste queimada.', 'Lâmpada acesa o dia todo, desperdício.', 'Poste com a luminária quebrada, pendurada.'],
  limpeza: ['O caminhão do lixo não passou esta semana.', 'Entulho jogado no terreno da esquina, juntando bicho.', 'Mato alto tomando a praça.'],
  obras: ['Obra parada há meses, material abandonado no local.', 'Obra sem placa, ninguém sabe o prazo nem o valor.', 'Obra entregue há pouco e já está rachando.'],
  educacao: ['Turma sem professor há semanas, os alunos voltam para casa.', 'Faltou merenda na escola esta semana.', 'O transporte escolar não passou na comunidade.'],
  ambiente: ['Queimada no terreno perto das casas, muita fumaça.', 'Árvore inclinada com risco de cair na fiação.', 'Som alto toda madrugada na mesma rua.', 'Escorpião aparecendo nas casas da rua.'],
  outros: ['Repartição fechada no horário de atendimento.', 'Demora de horas no atendimento ao público.'],
};
const RESPOSTAS = ['Ainda não', 'Sim, mas não resolveu', 'Sim, deram prazo', 'Resolveram'];
const TEXTO_LIVRE: Record<string, string[]> = {
  remedio: ['Losartana', 'Insulina', 'Amoxicilina', 'Vacina da gripe', 'Metformina'],
  plaqueta: ['10432', '20871', '31207', '11958'],
  linha: ['Linha do bairro ao Centro'],
  escola: ['Escola municipal do bairro', 'Creche do bairro', 'Escola estadual de ensino médio'],
  rota: ['Rota da zona rural'],
  reparticao: ['CRAS do bairro', 'Cartório eleitoral', 'Agência do INSS'],
};

// gerador com semente: em desenvolvimento a página não muda a cada recarga
function rng(semente: number) {
  let a = semente;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export type RelatoDemo = {
  protocol: string; area: AreaId; category: string; subtype: string; occurred_on: string; period: string; neighborhood: string;
  lat: number; lng: number; description: string; relation: string; detalhes: Record<string, string>; detalhes_privados: Record<string, string>;
  comunicado: string; ainda_acontece: string | null; resolvido_em: string | null; resolvido_por: string | null; confirmacoes: number;
};

export function gerarDemo(hoje: string, quantidade = 280, semente = 7): RelatoDemo[] {
  const r = rng(semente);
  const um = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const areas = Object.entries(PESOS) as [AreaId, number][];
  const total = areas.reduce((s, [, n]) => s + n, 0);
  const dia = (n: number) => new Date(Date.parse(hoje) - n * 86400_000).toISOString().slice(0, 10);
  const comPonto = (UNIDADES as { nome: string; bairro: string; ponto: [number, number] | null }[]).filter((u) => u.ponto);
  // bairros em rodízio: a água falta em dias seguidos
  const rodizio = [um(BAIRROS), um(BAIRROS), um(BAIRROS)];
  const out: RelatoDemo[] = [];
  for (let i = 1; i <= quantidade; i++) {
    let x = r() * total;
    const area = areas.find(([, n]) => (x -= n) <= 0)?.[0] ?? 'ruas';
    const A = AREAS[area];
    let cat = um(Object.keys(A.categorias));
    let subtype = um((A.categorias as Record<string, { subtypes: readonly { label: string }[] }>)[cat].subtypes).label;
    let bairro = um(BAIRROS);
    let diasAtras = Math.floor(Math.pow(r(), 1.7) * 180);
    let horaFixa: number | null = null;
    // rodízio: o mesmo bairro fica sem água quase sempre na mesma hora
    if (area === 'agua' && r() < 0.45) { bairro = um(rodizio); diasAtras = Math.floor(r() * 26); horaFixa = 12 + Math.floor(r() * 2); }
    // um temporal: vários pontos alagados no mesmo dia
    if (area === 'esgoto' && r() < 0.3) { cat = 'esgoto_drenagem'; subtype = 'Alagamento'; diasAtras = 41; }
    // turma sem professor é o relato mais comum da educação
    if (area === 'educacao' && r() < 0.4) { cat = 'educacao_ensino'; subtype = 'Turma sem professor'; }
    // um bairro onde a energia cai no começo da noite
    if (area === 'iluminacao' && r() < 0.35) { cat = 'iluminacao_energia'; subtype = 'Falta de energia'; bairro = rodizio[1]; diasAtras = Math.floor(r() * 26); horaFixa = 18 + Math.floor(r() * 2); }
    let lng = bairro.center[0] + (r() - 0.5) * 0.012;
    let lat = bairro.center[1] + (r() - 0.5) * 0.012;
    let neighborhood = bairro.name;
    const detalhes: Record<string, string> = {};
    if (area === 'saude') {
      // um posto onde o médico falta às segundas (para ver o padrão aparecer)
      const segunda = r() < 0.3;
      const u = segunda ? comPonto[0] : um(comPonto);
      if (segunda) diasAtras = 7 * Math.floor(r() * 8) + ((new Date(Date.parse(hoje)).getUTCDay() + 6) % 7);
      [lng, lat] = u.ponto!;
      neighborhood = u.bairro;
      detalhes.unidade = u.nome;
    }
    for (const p of perguntasDe(area, subtype) as Pergunta[]) {
      if (r() < 0.25) continue;
      detalhes[p.id] = p.tipo === 'opcao' ? um(p.opcoes!) : um(TEXTO_LIVRE[p.id] ?? ['Não informado']);
    }
    const h = horaFixa ?? Math.floor(r() * 24);
    detalhes.hora = `${String(h).padStart(2, '0')}:${um(['00', '15', '30', '45'])}`;
    const comunicado = r() < 0.45 ? 'sim' : r() < 0.75 ? 'nao' : 'nao_sei';
    if (comunicado === 'sim') { detalhes.canal = um(A.orgaos.slice(0, 2)); detalhes.resposta = um(RESPOSTAS); }
    const occurred_on = dia(diasAtras);
    const resolvido = diasAtras > 3 && r() < 0.3;
    out.push({
      protocol: 'AC-DEMOS' + String(i).padStart(4, '0'),
      area, category: cat, subtype, occurred_on,
      period: h < 6 ? 'madrugada' : h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite',
      neighborhood, lat, lng,
      description: um(TEXTOS[area] ?? ['Problema no serviço público relatado por morador.']),
      relation: um(['vitima', 'testemunha', 'terceiro']),
      detalhes, detalhes_privados: {},
      comunicado,
      ainda_acontece: resolvido ? 'nao' : um(['sim', 'sim', 'nao_sei', 'nao']),
      resolvido_em: resolvido ? dia(Math.max(0, diasAtras - 1 - Math.floor(r() * 10))) : null,
      resolvido_por: resolvido ? um(['autor', 'comunidade']) : null,
      confirmacoes: Math.floor(Math.pow(r(), 3) * 9),
    });
  }
  // um conserto de buraco que não durou: o mesmo ponto abre de novo, a uns 30 m, semanas depois (Ruas)
  const consertado = out.find((d) => d.category === 'ruas_pavimento' && d.resolvido_em);
  if (consertado) {
    const volta = new Date(Math.min(Date.parse(hoje), Date.parse(consertado.resolvido_em!) + 19 * 86400_000)).toISOString().slice(0, 10);
    out.push({ ...consertado, protocol: 'AC-DEMOS' + String(quantidade + 1).padStart(4, '0'), subtype: 'Buraco', occurred_on: volta, lat: consertado.lat + 0.0003,
      ainda_acontece: 'sim', resolvido_em: null, resolvido_por: null, description: 'Consertaram o buraco e ele abriu de novo no mesmo lugar.' });
  }
  return out;
}
