// Busca de rua do Crato no navegador. A lista (lib/ruas-crato.json, gerada por
// scripts/gerar-ruas.mts a partir do OpenStreetMap) só é baixada quando alguém
// começa a digitar, e o que a pessoa digita não sai do aparelho.
export type Rua = { nome: string; lng: number; lat: number; perto: string; peso: number; tokens: string[] };

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// abreviações comuns em placa e em endereço: "Av. Dr. José" acha "Avenida Doutor José"
const ABREV: Record<string, string> = {
  r: 'rua', av: 'avenida', tv: 'travessa', trav: 'travessa', est: 'estrada', rod: 'rodovia', pc: 'praca', pca: 'praca',
  dr: 'doutor', dra: 'doutora', cel: 'coronel', pe: 'padre', sen: 'senador', dep: 'deputado', prof: 'professor',
  profa: 'professora', sto: 'santo', sta: 'santa', pres: 'presidente', mal: 'marechal', gen: 'general', ten: 'tenente',
  cap: 'capitao', gov: 'governador', vig: 'vigario', mons: 'monsenhor', sr: 'senhor', sra: 'senhora',
};
// tipo de via e ligação não contam: "rua pedro" e "pedro" acham a mesma rua
const IGNORA = new Set(['rua', 'avenida', 'travessa', 'estrada', 'rodovia', 'alameda', 'praca', 'beco', 'vila', 'largo', 'via', 'de', 'da', 'do', 'das', 'dos', 'e']);

export const tokens = (s: string) =>
  sem(s).split(/[^a-z0-9]+/).filter(Boolean).map((t) => ABREV[t] ?? t).filter((t) => !IGNORA.has(t));

let lista: Promise<Rua[]> | null = null;
export function carregarRuas() {
  lista ??= import('./ruas-crato.json')
    .then((m) => (m.default as [string, number, number, string, number][]).map(([nome, lng, lat, perto, peso]) => ({ nome, lng, lat, perto, peso, tokens: tokens(nome) })))
    .catch((e) => { lista = null; throw e; }); // falhou (rede): a próxima tecla tenta de novo
  return lista;
}

// Toda palavra digitada tem que ser começo de alguma palavra do nome. Vem primeiro
// a rua cujo nome começa pelo que foi digitado, depois as vias mais importantes.
export function buscarRuas(ruas: Rua[], termo: string, max = 5) {
  const q = tokens(termo);
  if (!q.length || q.join('').length < 3) return [];
  return ruas
    .filter((r) => q.every((w) => r.tokens.some((t) => t.startsWith(w))))
    .map((r) => ({ r, nota: (r.tokens[0]?.startsWith(q[0]) ? 10 : 0) + r.peso }))
    .sort((a, b) => b.nota - a.nota || a.r.nome.localeCompare(b.r.nome, 'pt-BR'))
    .slice(0, max)
    .map((x) => x.r);
}
