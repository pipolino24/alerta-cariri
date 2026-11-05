import { RAIO_MESMO_LUGAR, gradeDePontos, metros } from '@/lib/padroes';
import { ehFeriado } from '@/lib/feriados';
import { MINIMO_PARADA, aberto, diaUtil, diasDesde, somaDias, type Relato } from './useRelatos';

// Uma obra pode ter vários relatos (cada vizinho relata a sua vez). Agrupa por distância de
// verdade (até 160 m do primeiro relato do grupo, ver RAIO_MESMO_LUGAR) e pelo tipo de obra, quando os dois dizem o
// tipo (quem não respondeu "Que obra é?" entra na obra que estiver ali). "Parada há pelo menos": o mínimo da
// resposta "há quanto tempo está assim" mais os dias desde aquele relato, o maior entre os
// relatos ainda abertos do grupo (obra resolvida não conta tempo).
// visitas: quem relatou disse se viu trabalhadores (do mais antigo ao mais recente). É a prova de obra
// parada que não depende da palavra de uma pessoa só: várias visitas seguidas sem ninguém trabalhando.
// tipo, placa e faixa valem para a obra (a resposta mais recente de qualquer relato do grupo), não só
// para o relato que representa o cartão: quem relatou por último pode ter pulado a pergunta.
// repr: a obra como um relato só (a data do primeiro relato, resolvida se nada seguiu aberto depois do
// último conserto): é o que vai para o prazo, "perto de você" e "seu bairro", contando obras e não relatos.
// vivos: os relatos que seguem valendo (a folha de cobrança e o mapa contam estes, não os de antes da entrega).
// prazos: cada vez que a obra parou, do primeiro relato até a entrega, para "quanto tempo fica parada".
export type Obra = { r: Relato; repr: Relato; ultimo: string; foto?: string; n: number; parada: number | null; abertos: number; visitas: { dia: string; sim: boolean }[]; tipo?: string; placa?: string; relatos: Relato[]; vivos: Relato[]; prazos: Relato[] };
// "Outra" não diz que obra é: vale como sem resposta, senão "Escola", "Outra" e "Prédio público" no mesmo ponto dão três obras
const tipoDe = (x: Relato) => (x.detalhes.obra === 'Outra' ? undefined : x.detalhes.obra);
export function agruparObras(relatos: Relato[]): Obra[] {
  const grupos: Relato[][] = [];
  const grade = gradeDePontos<Relato[]>();
  for (const r of [...relatos].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))) {
    const tipo = (g: Relato[]) => g.map(tipoDe).find(Boolean);
    const este = tipoDe(r);
    // a obra mais perto entre as que servem (não a primeira achada): relato sem tipo ao lado da obra C,
    // mas a 150 m da A, fica na C
    const g = grade.perto(r).filter((g) => metros(g[0], r) <= RAIO_MESMO_LUGAR && (!este || !tipo(g) || tipo(g) === este))
      .sort((a, b) => metros(a[0], r) - metros(b[0], r))[0];
    if (g) g.push(r);
    else { const novo = [r]; grade.guarda(r, novo); grupos.push(novo); }
  }
  return grupos.map((g) => {
    // a obra entregue (ou retomada) fecha os relatos de antes do conserto: vizinho que relatou antes e não
    // voltou para dizer "resolveu" não deixa a obra aberta para sempre. Cada problema fecha só o seu: pôr
    // os cones (sinalização resolvida) não entrega a escola parada ao lado. Parada, atrasada e abandonada
    // são o mesmo problema (a obra não anda). A entrega fecha tudo o que veio antes dela: a sinalização que faltava
    // em fevereiro não deixa "com problema" a escola entregue em setembro.
    const problema = (x: Relato) => (x.category === 'obras_andamento' ? x.category : x.subtype);
    const fins = new Map<string, string>();
    for (const x of g) if (x.resolvido_em && x.resolvido_em > (fins.get(problema(x)) ?? '')) fins.set(problema(x), x.resolvido_em);
    const fim = [...fins.values()].sort().at(-1) ?? null;
    // "defeito logo depois de entregue" diz que entregaram: "parada há 11 meses" e "continua parada" não valem mais para o que veio antes
    const defeito = g.filter((x) => x.subtype === 'Defeito logo depois de entregue').map((x) => somaDias(x.occurred_on, -1)).sort().at(-1);
    // entrega é "já entregaram" (a obra atrasada) ou o defeito. "Voltou a andar" fecha o andamento e só: o buraco sem cerca segue aberto, e a obra não saía da folha
    const entregou = g.filter((x) => x.subtype === 'Obra atrasada' && x.resolvido_em).map((x) => x.resolvido_em!).sort().at(-1);
    const entregaFoi = [entregou, defeito].filter((d): d is string => !!d).sort().at(-1);
    const andou = [fins.get('obras_andamento'), entregaFoi].filter((d): d is string => !!d).sort().at(-1);
    // (o que já tinha mais de 2 meses quando a obra voltou a andar, sem ninguém confirmar, fica para trás com ela)
    const retomou = fins.get('obras_andamento');
    const vivo = (x: Relato) => aberto(x) && [fins.get(problema(x)), entregaFoi].every((f) => !f || x.occurred_on > f) && !(retomou && x.occurred_on < somaDias(retomou, -60));
    // o tempo parada não passa da última entrega: "mais de um ano", dito meses depois de entregue, é da vez de antes
    // quem respondeu "Não sei" conta do dia do relato: 300 dias depois, com vizinhos dizendo que continua, a obra ficava sem tempo nenhum
    const tempos = g.filter((r) => vivo(r) && (r.category === 'obras_andamento' || r.detalhes.parada in MINIMO_PARADA)).map((r) => {
      const t = (MINIMO_PARADA[r.detalhes.parada] ?? 0) + diasDesde(r.occurred_on);
      // (só o andamento: "defeito, mais de um ano" é o tempo do defeito, e a entrega não corta)
      return andou && r.category === 'obras_andamento' ? Math.min(t, diasDesde(andou)) : t;
    });
    // o cartão fala pelo relato aberto mais recente (ou pelo resolvido mais recente); a foto vem de qualquer um
    const recentes = [...g].reverse();
    const r = recentes.find(vivo) ?? recentes.find((x) => x.resolvido_em) ?? recentes[0];
    const abertos = g.filter(vivo).length;
    // obra retomada e parada de novo: as visitas de antes da entrega são de outra vez
    const entregue = abertos ? andou : undefined;
    // uma visita por dia (cinco vizinhos na mesma tarde são uma só), e "não vi ninguém" de domingo ou de noite não prova obra parada
    const porDia = new Map<string, boolean>();
    for (const x of g) {
      const t = x.detalhes.trabalhadores;
      if ((t !== 'Sim' && t !== 'Não') || (entregue && x.occurred_on <= entregue)) continue;
      const diaDaSemana = new Date(`${x.occurred_on}T12:00:00Z`).getUTCDay();
      if (t === 'Não' && (diaDaSemana === 0 || (diaDaSemana === 6 && x.period !== 'manha') || ehFeriado(x.occurred_on) || x.period === 'noite' || x.period === 'madrugada')) continue;
      porDia.set(x.occurred_on, t === 'Sim' || !!porDia.get(x.occurred_on));
    }
    const visitas = [...porDia].map(([dia, sim]) => ({ dia, sim }));
    // a resposta mais recente que diz algo ("não sei" não apaga um "sim" ou "não" de antes)
    const resposta = (id: string) => recentes.find((x) => x.detalhes[id] && x.detalhes[id] !== 'Não sei')?.detalhes[id];
    const tipoObra = recentes.map(tipoDe).find(Boolean) ?? resposta('obra');
    // a placa pelo que se sabe por último: "obra sem placa" aberta diz não, resolvida diz que puseram
    let placa: string | undefined;
    for (const x of recentes) {
      // só o conserto do próprio relato diz que puseram a placa: "sem placa" fechado pela entrega da obra não diz nada
      if (x.subtype === 'Obra sem placa') { if (vivo(x)) { placa = 'Não'; break; } if (x.resolvido_em) { placa = 'Sim'; break; } continue; }
      if (x.detalhes.placa && x.detalhes.placa !== 'Não sei') { placa = x.detalhes.placa; break; }
    }
    // cada vez que a obra parou: um relato depois da entrega começa outra conta
    const prazos: Relato[] = [];
    let vez: Relato | null = null;
    for (const x of g.filter((y) => y.category === 'obras_andamento')) {
      if (!vez || (vez.resolvido_em && x.occurred_on > vez.resolvido_em)) {
        // depois de uma entrega, "mais de um ano" é da vez de antes: sem isto, o prazo dizia 375 dias e o cartão, 20
        vez = { ...x, resolvido_em: null, detalhes: { ...x.detalhes, obra: tipoObra ?? '', ...(prazos.length ? { parada: '' } : {}) } };
        prazos.push(vez);
      }
      if (x.resolvido_em && (!vez.resolvido_em || x.resolvido_em > vez.resolvido_em)) vez.resolvido_em = x.resolvido_em;
    }
    const vivos = g.filter(vivo);
    // aberta: a foto é da vez atual, se houver (a de antes da entrega, sem data, parecia a de hoje)
    return { r, vivos, prazos, ultimo: recentes[0].occurred_on, foto: (abertos ? [...recentes].filter(vivo) : recentes).find((x) => x.fotos.length)?.fotos[0] ?? recentes.find((x) => x.fotos.length)?.fotos[0], n: g.length, parada: tempos.length ? Math.max(...tempos) : null, abertos, visitas,
      // aberta: a idade conta do relato aberto mais antigo (a vez de antes da entrega não soma); o tipo é o da obra
      repr: { ...r, occurred_on: (abertos ? g.find(vivo)! : g[0]).occurred_on, resolvido_em: abertos ? null : fim ?? r.resolvido_em, detalhes: { ...r.detalhes, obra: tipoObra ?? '' } },
      relatos: g,
      tipo: tipoObra === 'Outra' ? undefined : tipoObra,
      placa };
  }).sort((a, b) => Number(b.abertos > 0) - Number(a.abertos > 0) || (b.parada ?? -1) - (a.parada ?? -1) || b.n - a.n);
}

// relato de 520 dias atrás, sem ninguém confirmar: "abandonada há pelo menos 2 anos" afirma o que ninguém voltou para dizer
// Conta só o que fala do andamento: "sem sinalização" de ontem não confirma "abandonada há 2 anos".
// ponytail: um voto antigo ainda confirma, porque a API não diz quando ele foi dado. Com a data do voto na view, troca por ela
const doAndamento = (o: Obra) => { const a = o.vivos.filter((x) => x.category === 'obras_andamento'); return a.length ? a : o.vivos; };
export const ultimoDoAndamento = (o: Obra) => doAndamento(o).map((x) => x.occurred_on).sort().at(-1) ?? o.ultimo;
// "parada há 16 meses" ao lado de "havia trabalhadores": a última visita vale mais que a conta, e só no andamento
export const viramGente = (o: Obra) => o.vivos.some((x) => x.category === 'obras_andamento') && !!o.visitas.at(-1)?.sim;
export const semConfirmar = (o: Obra) => o.vivos.length > 0 && diasDesde(ultimoDoAndamento(o)) > 180 && !doAndamento(o).some((x) => x.votos_aberto > 0 || x.confirmacoes > 0);

// Até quando o órgão tem para responder: 20 dias, mais 10 se ele justificar a prorrogação (Lei 12.527/2011, art. 11),
// contados do primeiro dia útil depois do pedido (Decreto municipal 1503001/2018, art. 9º, § 3º). Sem resposta, 10 dias
// para o recurso à Controladoria e Ouvidoria (arts. 13, § 1º, IV, e 14; o prazo depois dos 30 dias é o da página do e-SIC).
// Feriado móvel e municipal ficam fora da conta (`ehDiaUtil`), então a data pode vir um dia antes: o aviso manda conferir o início que o e-SIC informa no protocolo (art. 9º, § 4º)
export const prazosLai = (pedido: string) => {
  const inicio = diaUtil(somaDias(pedido, 1));
  const prazo = diaUtil(somaDias(inicio, 19));
  const prorrogado = diaUtil(somaDias(inicio, 29));
  return { prazo, prorrogado, recurso: diaUtil(somaDias(prorrogado, 10)) };
};
