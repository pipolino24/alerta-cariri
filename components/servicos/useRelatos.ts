'use client';

import { ehFeriado } from '@/lib/feriados';
import { semAcento, type TotaisDaSaude } from '@/lib/padroes';
import { startTransition, useEffect, useRef, useState } from 'react';
import { acharBairro, bairroOuDistrito, semDistrito } from '@/lib/bairros';
import { proximaColeta } from '@/lib/coleta';
import { FALTA_DAGUA, type AreaId } from '@/lib/areas';
import { hojeNoCrato } from '@/lib/cities';

// Um relato de serviço público como a API devolve (só dados públicos).
export type Relato = {
  id: string;
  area: AreaId;
  category: string;
  subtype: string;
  neighborhood: string;
  public_summary: string | null;
  occurred_on: string;
  period: string | null;
  detalhes: Record<string, string>;
  comunicado: 'sim' | 'nao' | 'nao_sei' | null;
  ainda_acontece: 'sim' | 'nao' | 'nao_sei' | null;
  resolvido_em: string | null;
  fotos: string[];
  votos_resolvido: number;
  votos_aberto: number;
  confirmacoes: number;
  lng: number;
  lat: number;
};

type Fc = { totais?: TotaisDaSaude; features: { geometry: { coordinates: [number, number] }; properties: Omit<Relato, 'lng' | 'lat'> }[] };
// GeoJSON da API → lista de relatos
export const deFeatures = (fc: Fc): Relato[] => fc.features.map((f) => ({ ...f.properties, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));

// Um relato mudou (voto "continua/resolveram", "eu também"): avisa quem mostra relatos.
export const MUDOU = 'ac-relato-mudou';
// A lista fica em cache por até 90 s: quem votou e recarregou via o relato como antes do voto, e achava que não tinha contado.
// Nesta aba, o que a pessoa mudou vale por 2 minutos sobre o que vier da lista.
const CHAVE_MUDANCAS = 'ac-mudancas';
const lerMudancas = (): Record<string, { em: number; patch: Partial<Relato> }> => { try { return JSON.parse(sessionStorage.getItem(CHAVE_MUDANCAS) ?? '{}'); } catch { return {}; } };
export const avisarMudanca = (id: string, patch: Partial<Relato>) => {
  try { const m = lerMudancas(); m[id] = { em: Date.now(), patch: { ...m[id]?.patch, ...patch } }; sessionStorage.setItem(CHAVE_MUDANCAS, JSON.stringify(m)); } catch { /* sem armazenamento */ }
  dispatchEvent(new CustomEvent(MUDOU, { detail: { id, patch } }));
};

// dias atrás, no calendário do Crato (não no do celular)
export const dia = (desloc: number) => hojeNoCrato(-desloc);

// Relatos de uma área nos últimos `dias` (a API aceita até um ano), mais os que seguem
// abertos, de qualquer data. Contas "dos últimos N dias" filtram pela data do relato.
export function useRelatos(area: AreaId, dias = 180) {
  const [relatos, setRelatos] = useState<Relato[] | null>(null);
  const [protegidos, setProtegidos] = useState<Relato[]>([]);
  const [totais, setTotais] = useState<TotaisDaSaude | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    // Só em desenvolvimento: /agua?demo mostra a página com relatos inventados (lib/demo-servicos.ts)
    if (process.env.NODE_ENV === 'development' && new URLSearchParams(location.search).has('demo')) {
      let vivo = true;
      import('@/lib/demo-servicos').then(({ gerarDemo }) => {
        if (!vivo) return;
        setRelatos(gerarDemo(dia(0)).filter((d) => d.area === area && d.occurred_on >= dia(dias)).map((d, i) => ({
          id: `demo-${i}`, area: d.area, category: d.category, subtype: d.subtype, neighborhood: d.neighborhood,
          public_summary: d.description, occurred_on: d.occurred_on, period: d.period, detalhes: d.detalhes,
          comunicado: d.comunicado as Relato['comunicado'], ainda_acontece: d.ainda_acontece as Relato['ainda_acontece'],
          resolvido_em: d.resolvido_em, fotos: [], votos_resolvido: 0, votos_aberto: 0, confirmacoes: d.confirmacoes, lng: d.lng, lat: d.lat,
        })).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)));
      });
      return () => { vivo = false; };
    }
    let ctrl = new AbortController();
    let buscado = 0;
    let falhou = false;
    let tentativas = 0;
    let ancorou = false;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let emCurso = false;
    const buscar = () => {
      // uma busca por vez: voltar à aba várias vezes não empilha downloads
      if (emCurso) return;
      emCurso = true;
      ctrl = new AbortController();
      const c = ctrl;
      // marcado só pelo tempo esgotado: o abort da limpeza (troca de página) não é falha
      let esgotou = false;
      const desistir = () => { esgotou = true; c.abort(); };
      // 20 s sem a resposta começar (3G travado) ou 60 s no total (download que parou no meio): desiste e
      // avisa, em vez de ficar "carregando" para sempre
      let limite = setTimeout(desistir, 20_000);
      fetch(`/api/reports?${new URLSearchParams({ area, from: dia(dias), to: dia(0), abertos: '1' })}`, { signal: c.signal })
        .then((r) => { clearTimeout(limite); limite = setTimeout(desistir, 40_000); return r.ok ? r.json() : Promise.reject(new Error(String(r.status))); })
        .then((fc: Fc) => {
          buscado = Date.now();
          falhou = false;
          tentativas = 0;
          // a API manda todo relato nunca fechado, de qualquer data; o antigo que a regra já dá por encerrado
          // (falha de um dia que passou, "não acontece mais") não é do período e inflava rotas e contagens
          const desde = dia(dias);
          // "Sítio Fulano" e "sitio fulano" são o mesmo lugar em todas as contas: fica a grafia do mais recente
          // (o bairro guardado neste aparelho vale primeiro: senão "seu bairro" não achava os relatos dele)
          const grafia = new Map<string, string>();
          try { const meu = localStorage.getItem(CHAVE_BAIRRO); if (meu) grafia.set(semAcento(meu.trim()), meu); } catch { /* sem armazenamento */ }
          // Caso sensível (transporte de paciente, atendimento em casa) não entra em lista, mapa nem padrão: a data
          // pública é o dia 1º, e cada conta ou "há 34 dias" mentiria. Só o total, sem lugar. Sem período = sensível.
          const mudancas = lerMudancas();
          const todos = deFeatures(fc).map((r) => (Date.now() - (mudancas[r.id]?.em ?? 0) < 120_000 ? { ...r, ...mudancas[r.id].patch } : r));
          setProtegidos(todos.filter((r) => !r.period));
          setTotais(fc.totais ?? null);
          setRelatos(todos.filter((r) => r.period && (r.occurred_on >= desde || !!r.resolvido_em || aberto(r))).map((r) => {
            // "Distrito de Ponta da Serra", digitado, contava no topo e não na caixa do bairro
            const nome = semDistrito(r.neighborhood.trim());
            const k = semAcento(nome);
            if (!grafia.has(k)) grafia.set(k, nome);
            return { ...r, neighborhood: grafia.get(k)! };
          }));
          setErro(false);
          // chegou por /agua#quem-resolve: as listas acima acabam de crescer e o navegador já tinha pulado para a âncora
          if (!ancorou) {
            ancorou = true;
            if (location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' }));
          }
        })
        // falhou: sem relatos de antes, a lista fica "sem dados" (null), não vazia: vazia, cada seção diria
        // "nada relatado", e isso não é verdade. O topo e os lugares de carregamento avisam do erro.
        // no 3G parado, nem "voltar à aba" nem "a internet voltou" acontecem: tenta sozinha mais três vezes
        .catch((e: Error) => { if (esgotou || e.name !== 'AbortError') { falhou = true; setErro(true); if (tentativas++ < 3) espera = setTimeout(buscar, 15_000 * tentativas); } })
        .finally(() => { clearTimeout(limite); emCurso = false; });
    };
    buscar();
    // aba deixada aberta desde de manhã: ao voltar a ela depois de 5 minutos, os relatos são buscados de novo;
    // a carga que falhou também tenta de novo ao voltar à aba e quando a internet volta
    const voltou = () => { if (document.visibilityState === 'visible' && (falhou || (buscado && Date.now() - buscado > 5 * 60_000))) buscar(); };
    const online = () => { if (falhou) buscar(); };
    document.addEventListener('visibilitychange', voltou);
    addEventListener('online', online);
    return () => { document.removeEventListener('visibilitychange', voltou); removeEventListener('online', online); clearTimeout(espera); ctrl.abort(); };
  }, [area, dias]);
  // voto ou confirmação dados em qualquer parte da página atualizam o relato aqui também
  useEffect(() => {
    const mudou = (e: Event) => {
      const { id, patch } = (e as CustomEvent<{ id: string; patch: Partial<Relato> }>).detail;
      // transição: um voto refaz padrões, calendário e mapa da página toda, e o toque não pode esperar por isso
      startTransition(() => setRelatos((rs) => rs?.map((r) => (r.id === id ? { ...r, ...patch } : r)) ?? rs));
    };
    addEventListener(MUDOU, mudou);
    return () => removeEventListener(MUDOU, mudou);
  }, []);
  // erro só quando não há relato nenhum para mostrar: uma atualização que falhou mantém os de antes na tela
  return { relatos, protegidos, totais, erro: erro && relatos === null };
}

// Datas e prazos, sempre no dia local.
export const hojeIso = () => dia(0);
// Os últimos n meses (AAAA-MM), do mais antigo ao atual, pelo mês do Crato.
export const ultimosMeses = (n: number) => {
  const [a, m] = hojeIso().split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
};
export const diasDesde = (iso: string) => Math.max(0, Math.round((Date.parse(hojeIso()) - Date.parse(iso)) / 86400_000));
export const haQuanto = (iso: string) => { const n = diasDesde(iso); return n === 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`; };
// Aberto: não resolvido e não "já se resolveu" (dito por quem relatou), a menos que pelo menos
// três pessoas (redes) votem que continua, à frente de quem votou que resolveu (um voto só não reabre).
// Falhas de um dia (o ônibus não passou, a coleta não passou, fechado no horário) quase nunca
// são "resolvidas" por alguém: depois de 7 dias deixam de contar como abertas, ou de 30 se
// votaram que continua. Viram histórico (padrões, calendário), não pendência.
const DE_UM_DIA = new Set(['Ônibus ou topic não passou', 'Coleta não passou', 'Transporte escolar não passou', 'Unidade fechada no horário', 'Repartição fechada no horário', 'Escola fechada sem aviso', 'Falta de médico', 'Falta de especialista', 'Consulta ou exame desmarcado', 'Demora no atendimento', 'Não conseguiu ficha ou vaga', 'Transporte de paciente não veio', 'Demora ou descaso no atendimento', 'Falta de energia', 'Energia oscilando', 'Falta de merenda',
  // ambiente: o fogo, a fumaça e o animal na pista são daquele dia; meses depois não são perigo perto de você
  'Queimada', 'Fumaça ou cheiro forte', 'Animal solto na via', 'Animal morto na via',
  // falta d'água de meses atrás, sem voto, não é "segue aberto há 120 dias": o quadro já dizia que voltou, e
  // a folha de cobrança mandava esse número à SAAEC. Falta que segue tem relato novo ou voto de quem está lá
  'Falta d’água', 'Água fraca', 'Rodízio sem aviso']);
// três votos (redes), como o fechamento no servidor: uma pessoa no Wi-Fi e no 4G conta como duas redes
const continua = (r: Relato) => r.votos_aberto >= 3 && r.votos_aberto > r.votos_resolvido;
// "Há quantos dias? Mais de uma semana": já não é falha de um dia, é problema que segue
// (falta d'água não: com a pergunta na água, a falta de 3 dias ficaria um mês na caixa do bairro)
const cronico = (r: Relato) => !FALTA_DAGUA.has(r.subtype) && ['3 a 7 dias', 'Mais de uma semana', 'Mais de um mês'].includes(r.detalhes.dias);
// falha de um dia que já ficou para trás: histórico, nem aberta nem "resolvida"
// crônico ("há mais de uma semana") dá mais prazo, não prazo infinito: 30 dias sem ninguém dizer que continua
// falta de remédio, vacina ou material dura mais que um dia, mas também não é para sempre: 170 dias depois, sem
// ninguém dizer que continua, a folha mandava à Secretaria "em aberto há 170 dias" de algo que a página não citava
// foco de mosquito, escorpião e árvore caída: de janeiro, sem voto, em novembro ainda era "perigo perto de você"
// animal abandonado e som alto: de março, em novembro, não são "aberto há 240 dias" sem ninguém dizer que continuam
// vazamento na rua e bueiro entupido de abril seguiam "em aberto" 300 dias depois
const DE_UM_MES = new Set(['Outro serviço público', 'Vazamento na rua', 'Bueiro entupido', 'Falta de remédio', 'Falta de vacina', 'Falta de exame ou material', 'Foco de mosquito', 'Escorpião ou animal peçonhento', 'Árvore caída', 'Animal abandonado', 'Som alto recorrente',
  // o alagamento de agosto seguia em "bueiro sem tampa, ligue 153" em novembro, e na folha da Prefeitura. Quem ainda passa por isso relata de novo
  'Alagamento', 'Mau cheiro', 'Esgoto transbordando ou voltando', 'Água suja ou barrenta', 'Cheiro ou gosto ruim', 'Carro-pipa não veio',
  // semáforo apagado em março seguia "+240 dias" na lista e na folha
  'Semáforo com defeito',
  // a estrada ruim das chuvas de março e o entulho na calçada não são "aberto há 240 dias" em novembro
  'Estrada de terra intransitável', 'Calçada obstruída', 'Veículo abandonado',
  // o mato de março já foi cortado ou cresceu de novo: quem ainda passa por isso relata de novo
  'Rua sem varrição', 'Mato alto na rua ou praça',
  // merenda ruim de novembro e van em mau estado não atravessam o ano sem ninguém dizer que continua
  'Merenda ruim', 'Transporte escolar em mau estado',
  // o fio caído de abril, sem ninguém dizer que continua, seguia em "Perigo" em novembro
  'Fio caído ou baixo', 'Poste batido ou torto']);
// turma sem professor não passa em dias, mas também não atravessa o ano letivo: a de outubro do ano passado dizia
// "388 dias" e ia assim para a folha da Secretaria. Nem com voto: três "continua" de outubro não falam do ano novo, e
// quem ainda está sem professor relata de novo. A vaga pedida de outubro em diante é da matrícula do ano seguinte: vale até o fim dele
const DO_ANO_LETIVO = new Set(['Turma sem professor', 'Falta de vaga em creche ou escola', 'Falta de material ou fardamento', 'Merenda ruim', 'Transporte escolar em mau estado']);
const anoAnterior = (r: Relato) => {
  if (!DO_ANO_LETIVO.has(r.subtype)) return false;
  const paraOAnoSeguinte = r.subtype === 'Falta de vaga em creche ou escola' && r.occurred_on.slice(5, 7) >= '10';
  return +r.occurred_on.slice(0, 4) + (paraOAnoSeguinte ? 1 : 0) < +hojeIso().slice(0, 4);
};
// o voto dá mais prazo, não prazo infinito: não se sabe quando foi dado, e três "continua" de agosto mandavam à SAAEC "há 90 dias" em novembro
// a coleta perdida vale até a próxima da rota: com duas coletas depois, "em aberto há 5 dias" já não é verdade. Sítio com rota semanal segue a semana toda
const coletaVencida = (r: Relato) => {
  if (r.subtype !== 'Coleta não passou' || continua(r) || cronico(r)) return false;
  const p = proximaColeta(r.neighborhood, r.occurred_on);
  return !!p && diasDesde(r.occurred_on) > p.dias;
};
// um ano sem ninguém dizer que continua: a "Estrutura precária" de dois anos atrás ia à folha da Secretaria como "em aberto há 720 dias". Obra tem a conta dela (semConfirmar)
// Prédio sem rampa não passa com o tempo: fica até alguém dizer que adaptaram (a página de Outros promete isso)
const esquecido = (r: Relato) => r.area !== 'obras' && r.subtype !== 'Falta de acessibilidade em prédio público' && diasDesde(r.occurred_on) >= 365 && !(r.votos_aberto > r.votos_resolvido);
// queda de energia é do dia: a de 6 dias atrás ia à folha da Enel como "em aberto", com a caixa dizendo "ninguém relatou". Com voto de que continua, dura mais
const ENERGIA_DO_DIA = new Set(['Falta de energia', 'Energia oscilando']);
const quedaPassou = (r: Relato) => ENERGIA_DO_DIA.has(r.subtype) && !cronico(r) && !continua(r) && diasDesde(r.occurred_on) >= (r.votos_aberto > r.votos_resolvido ? 7 : 2);
export const passou = (r: Relato) => coletaVencida(r) || quedaPassou(r) || esquecido(r) || anoAnterior(r) || (DE_UM_MES.has(r.subtype) ? diasDesde(r.occurred_on) >= (continua(r) ? 60 : 30) : DE_UM_DIA.has(r.subtype) && diasDesde(r.occurred_on) >= (cronico(r) || continua(r) ? 30 : 7));
// "está acontecendo agora?" valia no dia do relato: o "sim" de um mês atrás não é "ainda acontece". O voto vale enquanto o relato estiver aberto
// Falta d'água muda de um dia para o outro, e o quadro e a ficha precisam dizer o mesmo: a caixa dizia "faltou água" e a ficha, "ainda acontece".
// ponytail: voto não traz data, então na falta só vale até 2 dias. Com a data do último voto na view, troca por ela
export const segueAcontecendo = (r: Pick<Relato, 'subtype' | 'ainda_acontece' | 'occurred_on' | 'votos_aberto' | 'votos_resolvido'>) => {
  const d = diasDesde(r.occurred_on);
  return FALTA_DAGUA.has(r.subtype)
    ? (r.ainda_acontece === 'sim' && d <= 1) || (r.votos_aberto > r.votos_resolvido && d <= 2)
    : (r.ainda_acontece === 'sim' && d < 7) || r.votos_aberto > r.votos_resolvido;
};
export const somaDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
export const ehDiaUtil = (iso: string) => ![0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay()) && !ehFeriado(iso);
// Dia em que a linha costuma rodar: sábado conta, domingo e feriado não
export const diaDeLinha = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() !== 0 && !ehFeriado(iso);
export const diaUtil = (iso: string) => { let d = iso; while (!ehDiaUtil(d)) d = somaDias(d, 1); return d; };
// Dia com aula, por aproximação: o calendário da rede do Crato não está publicado.
// ponytail: tira fim de semana, janeiro e julho; recesso de dezembro e sábado letivo ficam como estão. Troca pelo calendário se a Secretaria publicar
export const diaDeAula = (iso: string) => ![0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay()) && !['01', '07'].includes(iso.slice(5, 7)) && !ehFeriado(iso);
// Uma casa só (o disjuntor, o hidrômetro, o esgoto que só volta ali): não é problema do bairro, e nas contas e na folha apontaria a casa.
export const soUmaCasa = (r: Pick<Relato, 'subtype' | 'detalhes'>) => r.detalhes.alcance === 'Só a minha casa' || r.detalhes.vizinhos === 'Não' || r.subtype === 'Vazamento no hidrômetro';
// O que vai para o documento de cobrança: a vaga sem escola também é uma família, não um lugar.
// (transporte sem escola também: a página não mostra, e a folha imprimia "não passou, 04/11" da criança)
export const entraNaFolha = (r: Pick<Relato, 'subtype' | 'detalhes'>) => !soUmaCasa(r) && !((r.subtype === 'Falta de vaga em creche ou escola' || r.subtype.startsWith('Transporte escolar')) && !r.detalhes.escola);
// "O órgão respondeu: resolveram", sem dizer que continua: não é "sem água" na caixa nem "sem solução" no topo
export const aberto = (r: Relato) =>
  !r.resolvido_em && ((r.ainda_acontece !== 'nao' && (r.detalhes.resposta !== 'Resolveram' || r.ainda_acontece === 'sim')) || continua(r)) && !passou(r);

// "Há quantos dias?" vale para o dia do relato: um "1 a 2 dias" relatado há um mês já passa
// de um mês. Conta o mínimo de cada resposta mais os dias desde o relato (sem resposta: null).
const MINIMO_DIAS: Record<string, number> = { 'Mais de um mês': 31, 'Mais de uma semana': 8, '3 a 7 dias': 3, '1 a 2 dias': 1 };
// a obra: "há quanto tempo está assim?" tem as suas faixas
export const MINIMO_PARADA: Record<string, number> = { 'Menos de um mês': 0, '1 a 6 meses': 30, '6 meses a 1 ano': 182, 'Mais de um ano': 365 };
export const diasAcumulados = (r: Relato) => { const m = MINIMO_DIAS[r.detalhes.dias] ?? MINIMO_PARADA[r.detalhes.parada]; return m === undefined ? null : m + diasDesde(r.occurred_on); };

export { nomeLugar } from '@/lib/padroes';

// Meu bairro: escolhido uma vez (na Água, na Limpeza…), fica guardado neste aparelho e vale
// em todas as páginas. Nada vai para o servidor.
const CHAVE_BAIRRO = 'ac-meu-bairro';
// Cada componente que usa o bairro escuta a troca: escolher no cartão da Água já muda o
// calendário da mesma página (evento próprio) e as outras abas abertas (evento storage).
const TROCOU_BAIRRO = 'ac-meu-bairro';
// O link de um vizinho (/agua?bairro=Centro) mostra aquele bairro nesta visita, sem trocar o que a pessoa guardou.
// Só bairro ou distrito: o nome de um sítio no link apontaria a família.
const bairroDoLink = () => { const b = new URLSearchParams(location.search).get('bairro'); return !b ? undefined : acharBairro(b)?.name ?? (bairroOuDistrito(b) ? semDistrito(b) : undefined); };
export function useMeuBairro() {
  const [bairro, setBairro] = useState('');
  useEffect(() => {
    const ler = () => { try { setBairro(bairroDoLink() ?? semDistrito(localStorage.getItem(CHAVE_BAIRRO) ?? '')); } catch { setBairro(bairroDoLink() ?? ''); } };
    ler();
    addEventListener(TROCOU_BAIRRO, ler);
    addEventListener('storage', ler);
    return () => { removeEventListener(TROCOU_BAIRRO, ler); removeEventListener('storage', ler); };
  }, []);
  const escolher = (b: string) => {
    // escolheu outro: o bairro do link já não vale
    if (bairroDoLink()) { const u = new URL(location.href); u.searchParams.delete('bairro'); history.replaceState(history.state, '', u); }
    setBairro(b);
    try { localStorage.setItem(CHAVE_BAIRRO, b); } catch { return; /* só nesta visita, só aqui */ }
    dispatchEvent(new Event(TROCOU_BAIRRO));
  };
  return [bairro, escolher] as const;
}
// Quem chega pelo link de um bairro vê a caixa dele, não o topo da página
export function useChegadaDoBairro() {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => { if (bairroDoLink()) caixa.current?.scrollIntoView({ block: 'center' }); }, []);
  return caixa;
}
