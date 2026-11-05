// ponytail: feriados de data fixa, nacionais e do Ceará. Carnaval, Sexta-feira Santa, Corpus Christi e feriado municipal ficam de fora
const FERIADOS = new Set(['01-01', '03-19', '03-25', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
export const ehFeriado = (iso: string) => FERIADOS.has(iso.slice(5));
