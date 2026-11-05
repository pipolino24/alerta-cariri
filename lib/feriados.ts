// ponytail: feriados de data fixa, nacionais e do Ceará, mais os móveis (Lei 9.093/1995, art. 2º). Carnaval e Corpus Christi são ponto
// facultativo, não feriado nacional, mas escola, posto e obra costumam parar: nenhum prova falha. Feriado municipal fica de fora
const FERIADOS = new Set(['01-01', '03-19', '03-25', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
// A Páscoa muda todo ano (algoritmo de Meeus/Jones/Butcher).
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(ano, Math.floor(n / 31) - 1, n % 31 + 1);
}
// segunda e terça de Carnaval, Sexta-feira Santa e Corpus Christi
const MOVEIS = [-48, -47, -2, 60];
export const ehFeriado = (iso: string) => FERIADOS.has(iso.slice(5)) || MOVEIS.some((d) => new Date(pascoa(+iso.slice(0, 4)) + d * 86400_000).toISOString().slice(5, 10) === iso.slice(5));
