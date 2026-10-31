// Relatar fatos, não pessoas: cor da pele de "um homem", "o suspeito", "dois rapazes"
// não ajuda a entender o que aconteceu e é como o perfilamento racial entra num mapa
// de crime (o Nextdoor reduziu 75% dos posts com perfilamento pedindo isso na hora
// de escrever). O relato com essa descrição vai para revisão humana em vez de publicar
// direto, e o formulário avisa antes de enviar.
//
// Roupa, veículo e objeto não contam: "homem de camisa preta" e "rapaz numa moto
// branca" descrevem o fato, não a pessoa.
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const PESSOA_COR =
  /\b(?:hom(?:em|ens)|rapaz(?:es)?|mulher(?:es)?|sujeitos?|individuos?|caras?|suspeit[oa]s?|menin[oa]s?|jove(?:m|ns)|elementos?|moleques?|senhor(?:a|es)?)\b((?:\s+[a-z]+){0,3}?)\s+(?:moren[oa]s?|negr[oa]s?|pret[oa]s?|pard[oa]s?|branc[oa]s?|galeg[oa]s?|mulat[oa]s?|escurinh[oa]s?)\b/g;
const OBJETO =
  /\b(?:camisa|camiseta|blusa|bone|roupa|calca|bermuda|short|casaco|jaqueta|moletom|mochila|capacete|moto|carro|bicicleta|bike|tenis|chinelo|saia|vestido|farda|uniforme|mascara|touca|oculos|cabelo|bolsa|carro|caminhonete|van|celular|sacola|arma)\b/;
const PELE = /\bpele\s+(?:clara|escura|negra|morena|parda|branca)\b/;

export function descreveAparencia(texto: string): string | null {
  const t = sem(texto);
  for (const m of t.matchAll(PESSOA_COR)) if (!OBJETO.test(m[1])) return m[0].trim();
  return t.match(PELE)?.[0] ?? null;
}
