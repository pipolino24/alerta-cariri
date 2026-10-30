// Tarja de censura do texto público.
//
// O trecho censurado é SUBSTITUÍDO no texto público por uma marca ⟦n⟧, e o que
// foi apagado fica guardado à parte, só para o painel. A view public_reports
// troca cada marca por TARJA. Nada do trecho original chega ao navegador.

// Tamanho fixo de propósito: tarja do tamanho da palavra denuncia o tamanho do nome.
export const TARJA = '█████';

const MARCA = /⟦(\d+)⟧/g;
const EH_MARCA = /^⟦\d+⟧$/;

export type Censura = { n: number; texto: string; em: string; por: string | null };

// Texto como o público vê. Igual ao que a view faz no banco; usado onde o texto
// sai por outro caminho (exportação).
export const paraPublico = (t: string) => t.replace(MARCA, TARJA);

// Censura todas as ocorrências de `trecho`, sem tocar em marcas que já existem:
// senão censurar "1" corromperia a marca ⟦1⟧.
export function censurar(texto: string, trecho: string, n: number) {
  let ocorrencias = 0;
  const novo = texto
    .split(/(⟦\d+⟧)/)
    .map((parte) => {
      if (EH_MARCA.test(parte)) return parte;
      const pedacos = parte.split(trecho);
      ocorrencias += pedacos.length - 1;
      return pedacos.join(`⟦${n}⟧`);
    })
    .join('');
  return { texto: novo, ocorrencias };
}

// Desfaz a censura n, devolvendo o trecho original ao texto público.
export const descensurar = (texto: string, c: Pick<Censura, 'n' | 'texto'>) => texto.split(`⟦${c.n}⟧`).join(c.texto);

// Pedaços para o painel desenhar: texto comum e trechos censurados, em ordem.
export type Parte = { tipo: 'texto'; valor: string } | { tipo: 'censura'; n: number };
export function partes(texto: string): Parte[] {
  return texto
    .split(/(⟦\d+⟧)/)
    .filter(Boolean)
    .map((p) => (EH_MARCA.test(p) ? { tipo: 'censura', n: Number(p.slice(1, -1)) } : { tipo: 'texto', valor: p }));
}

// Texto público com as marcas resolvidas: serve para comparar com o original e
// saber se houve outra mudança além da censura.
export const resolver = (texto: string, censuras: Pick<Censura, 'n' | 'texto'>[]) =>
  texto.replace(MARCA, (m, n) => censuras.find((c) => c.n === Number(n))?.texto ?? m);

export const proximoN = (censuras: Pick<Censura, 'n'>[]) => censuras.reduce((m, c) => Math.max(m, c.n), 0) + 1;
