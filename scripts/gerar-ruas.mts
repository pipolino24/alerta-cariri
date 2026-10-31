// Gera lib/ruas-crato.json: nomes de rua do Crato com um ponto de referência cada,
// para a busca do mapa funcionar no navegador sem mandar o que a pessoa digita
// para serviço nenhum. Fonte: OpenStreetMap (ODbL), só dentro do limite municipal
// do Crato (código IBGE 2304202).
// Uso: node --experimental-strip-types scripts/gerar-ruas.mts [arquivo-overpass.json]
// Sem arquivo, consulta o Overpass (servidor público: rodar de vez em quando, não em build).
import { readFileSync, writeFileSync } from 'node:fs';
import { BAIRROS } from '../lib/bairros.ts';

const CONSULTA = `[out:json][timeout:120];
area["IBGE:GEOCODIGO"="2304202"]->.a;
way["highway"]["name"](area.a);
out tags center qt;`;

type Via = { tags: Record<string, string>; center?: { lat: number; lon: number } };
const arquivo = process.argv[2];
const dados: { elements: Via[] } = arquivo
  ? JSON.parse(readFileSync(arquivo, 'utf8'))
  : await (await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'user-agent': 'AlertaCariri/1.0 (projeto de extensao; alertacariri.dumbledore.com.br)' },
      body: new URLSearchParams({ data: CONSULTA }),
    })).json();

// trilha, calçada e escada não são endereço
const FORA = new Set(['path', 'footway', 'steps', 'cycleway', 'track', 'bridleway', 'corridor', 'proposed', 'construction']);
const IMPORTANCIA: Record<string, number> = { trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1 };
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// "RUa Pedro" e "rua pedro" viram "Rua Pedro"; o resto da grafia fica como está no mapa
const arruma = (n: string) => n.trim().replace(/\s+/g, ' ').replace(/^(\p{L})(\p{L}*)/u, (_, a: string, b: string) => a.toUpperCase() + b.toLowerCase());
const distKm = (a: [number, number], b: [number, number]) => {
  const dx = (a[0] - b[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180);
  const dy = (a[1] - b[1]) * 110.57;
  return Math.hypot(dx, dy);
};

// Agrupa trechos com o mesmo nome em cadeia: A perto de B e B perto de C viram uma
// rua só, mesmo com A e C longe (avenida que atravessa a cidade). Nomes iguais sem
// ligação a menos de 2 km (o meio de um trecho longo fica longe do meio do seguinte)
// continuam ruas diferentes (há "Rua São Francisco" em vários bairros).
type Grupo = { nome: string; pontos: [number, number][]; peso: number };
const porNome = new Map<string, { nome: string; p: [number, number]; peso: number }[]>();
for (const v of dados.elements) {
  if (!v.center || FORA.has(v.tags.highway)) continue;
  const nome = arruma(v.tags.name);
  const lista = porNome.get(sem(nome)) ?? [];
  lista.push({ nome, p: [v.center.lon, v.center.lat], peso: IMPORTANCIA[v.tags.highway] ?? 0 });
  porNome.set(sem(nome), lista);
}
const grupos: Grupo[] = [];
for (const trechos of porNome.values()) {
  const pai = trechos.map((_, i) => i);
  const raiz = (i: number): number => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  for (let i = 0; i < trechos.length; i++)
    for (let j = i + 1; j < trechos.length; j++)
      if (distKm(trechos[i].p, trechos[j].p) < 2) pai[raiz(i)] = raiz(j);
  const juntos = new Map<number, Grupo>();
  trechos.forEach((t, i) => {
    const g = juntos.get(raiz(i)) ?? { nome: t.nome, pontos: [], peso: 0 };
    g.pontos.push(t.p);
    g.peso = Math.max(g.peso, t.peso);
    juntos.set(raiz(i), g);
  });
  grupos.push(...juntos.values());
}

// Ponto de referência: o trecho mais perto do meio da rua (a média cairia fora dela numa curva).
const ruas = grupos.map((g) => {
  const media: [number, number] = [g.pontos.reduce((s, p) => s + p[0], 0) / g.pontos.length, g.pontos.reduce((s, p) => s + p[1], 0) / g.pontos.length];
  const ponto = g.pontos.reduce((m, p) => (distKm(p, media) < distKm(m, media) ? p : m));
  // bairro mais próximo, só como dica ("perto de"): os centros da lista são aproximados
  const bairro = BAIRROS.reduce((m, b) => (distKm(b.center, ponto) < distKm(m.center, ponto) ? b : m));
  const perto = distKm(bairro.center, ponto) < 2.5 ? bairro.name : '';
  return [g.nome, +ponto[0].toFixed(5), +ponto[1].toFixed(5), perto, g.peso] as const;
}).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  // mesmo nome com o mesmo bairro de referência: para quem busca, é a mesma rua
  .filter((r, i, todas) => !todas.slice(0, i).some((x) => sem(x[0]) === sem(r[0]) && x[3] === r[3]));

writeFileSync(new URL('../lib/ruas-crato.json', import.meta.url), JSON.stringify(ruas) + '\n');
console.log(`ruas: ${ruas.length} (de ${dados.elements.length} trechos)`);
