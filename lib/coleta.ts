import { hojeNoCrato, horaNoCrato } from './cities';
import { ehFeriado } from './feriados';
import { semAcento } from './padroes';

// Programação da coleta domiciliar publicada pela Prefeitura em 28/03/2024, a que a página da Secretaria de Serviços
// Públicos e Conservação ainda linka. Bairro fora daqui não está na programação: ninguém deve concluir que não há coleta.
export const LINK_COLETA = 'https://crato.ce.gov.br/arquivos/2736/PROGRAMACAO%20DA%20COLETA%20DE%20LIXO%20DOMICILIAR__2024_0000001.pdf';

export type Rota = { dias: readonly number[]; quando: string; de: number; ate: number };
const SQS = [1, 3, 5], TQS = [2, 4, 6];
const R = (dias: number[], quando: string, de: number, ate: number): Rota => ({ dias, quando, de, ate });
const TABELA: [Rota, string[]][] = [
  [R(SQS, 'segunda, quarta e sexta', 5, 15), ['Vila Alta', 'Parque Recreio', 'Parque Granjeiro', 'Parque Grangeiro', 'Sossego', 'Grangeiro', 'Novo Horizonte', 'Seminário', 'Franca Alencar', 'Dom Quintino', 'Sítio Ipueira da Palha', 'João Grande', 'Bréa', 'Boqueirão', 'Lagoa Rasa', 'Ponta da Serra', 'Rodeador', 'Palmeirinha dos Vilar', 'Sítio Juá', 'Sítio Altos', 'Vila São Francisco']],
  [R(SQS, 'segunda, quarta e sexta', 5, 11), ['Santa Luzia', 'São Miguel', 'Pinto Madeira', 'Centro', 'Cacimbas']],
  [R(SQS, 'segunda, quarta e sexta', 12, 22), ['Pimenta', 'Lameiro', 'Novo Lameiro']],
  [R(SQS, 'segunda, quarta e sexta', 16, 22), ['Ossian Araripe', 'Ossean Araripe', 'Zacarias Gonçalves', 'Centro']],
  [R(TQS, 'terça, quinta e sábado', 5, 15), ['Alto da Penha', 'Vila Lobo', 'Mirandão']],
  [R(TQS, 'terça, quinta e sábado', 5, 11), ['São Bento', 'Palmeiral', 'Gisélia Pinheiro', 'Gizelia Pinheiro', 'Sítio Alegre', 'Sítio Lagoinha', 'Centro', 'Barro Branco', 'Conjunto Monsenhor Montenegro']],
  [R(TQS, 'terça, quinta e sábado', 12, 22), ['Muriti', 'São José']],
  [R(TQS, 'terça, quinta e sábado', 16, 22), ['Centro', 'Conjunto São Bento', 'Pimenta', 'Novo Crato']],
  [R([2], 'só às terças', 5, 15), ['Vila Novo Horizonte', 'Bela Vista', 'Vila Carrapato', 'Vila Gregório', 'Clube Grangeiro', 'Serrinha', 'Guaribas', 'Campo Alegre', 'Posto da Sefaz', 'Manoel Côco', 'Cruzeiro', 'Baixa do Maracujá', 'Santo Antônio', 'Estrada de Santa Fé', 'Engenho da Serra', 'Valentim', 'Riacho Vermelho', 'Riacho Fundo', 'Monte Alverne', 'Assentamento 10 de Abril', 'Correntinho Boa Vista', 'Vila Nova', 'Tabocas', 'Poço Dantas', 'Corrente Grande', 'Corrente Pequena', 'Toca do Índio']],
  [R([4], 'só às quintas', 5, 15), ['Sítio Rosto', 'Bebida Nova', 'Sítio Corujá', 'Sítio Luanda', 'Coqueiro', 'São Vicente', 'Chico Gomes', 'Currais', 'Romualdo', 'Baixio das Palmeiras', 'Baixio do Muquem', 'Santa Rosa']],
  [R([6], 'só aos sábados', 12, 22), ['Vila Malhada', 'Bela Vista', 'Vila Guilherme', 'Vila Santo Expedito', 'Vila Mata', 'Palmeirinha dos Britos', 'Vila São Francisco']],
  [R([0], 'aos domingos', 5, 11), ['Centro', 'Encosta do Seminário']],
];
const chave = (b: string) => semAcento(b.trim()).replace(/^distrito de /, '');
const POR_BAIRRO = new Map<string, Rota[]>();
for (const [rota, lugares] of TABELA) for (const l of lugares) POR_BAIRRO.set(chave(l), [...(POR_BAIRRO.get(chave(l)) ?? []), rota]);

export const rotasDe = (bairro: string) => POR_BAIRRO.get(chave(bairro)) ?? [];
const diaDe = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
export const rotasDoDia = (bairro: string, iso: string) => rotasDe(bairro).filter((r) => r.dias.includes(diaDe(iso)));
// fora da programação não é falha de rota: "não passa às terças" em bairro sem rota na terça não vira padrão
export const diaDeColeta = (bairro: string, iso: string) => !rotasDe(bairro).length || rotasDoDia(bairro, iso).length > 0;
// O que é falha da coleta, e não só um relato. Fica de fora: feriado (a programação não diz se passa), dia sem rota,
// relato de antes de o horário acabar (Pimenta passa até as 22h: "não passou" de manhã não é falha) e o que "já passou" no
// mesmo dia (atrasou). Fora da programação não dá para saber a rota: só domingo fica de fora.
// Relato da manhã com "aqui também não passou" depois: o vizinho confirmou, e a falha conta.
// ("não passou ontem" chega aqui como noite: o servidor grava assim, porque o dia já acabou)
const FIM_DO_PERIODO: Record<string, number> = { madrugada: 6, manha: 12, tarde: 18, noite: 24 };
// "Ainda acontece? Não, já se resolveu", sem vizinho confirmando: atrasou, como o voto "já passou"
export const falhaDeColeta = (r: { subtype: string; neighborhood: string; occurred_on: string; period: string | null; resolvido_em: string | null; confirmacoes?: number; ainda_acontece?: string | null }) => {
  if (r.subtype !== 'Coleta não passou' || ehFeriado(r.occurred_on) || r.resolvido_em === r.occurred_on) return false;
  if (r.ainda_acontece === 'nao' && !r.confirmacoes) return false;
  if (!rotasDe(r.neighborhood).length) return diaDe(r.occurred_on) !== 0;
  const rs = rotasDoDia(r.neighborhood, r.occurred_on);
  if (!rs.length) return false;
  // com duas rotas no dia (Centro), cada rua tem a sua: vale o fim da primeira
  const fim = Math.min(...rs.map((x) => x.ate));
  // hoje, antes de o horário acabar, ainda vai passar: o topo dizia "não passou" ao lado da caixa dizendo "o horário vai até as 15h"
  if (r.occurred_on === hojeNoCrato() && Number(horaNoCrato().slice(0, 2)) < fim) return false;
  return (r.confirmacoes ?? 0) > 0 || (FIM_DO_PERIODO[r.period ?? ''] ?? 0) > fim;
};
// A próxima coleta depois de hoje. No Centro cada rua tem a sua. Dia de rota em feriado vem à parte: a programação não diz
// se passa, e pular calado dizia "a próxima é na segunda" na quinta e "não se sabe" na própria sexta
export function proximaColeta(bairro: string, hoje: string) {
  if (rotasDe(bairro).length > 2) return null;
  let feriado: { dias: number; diaDaSemana: number } | undefined;
  for (let n = 1; n <= 15; n++) { // rota semanal com a próxima em feriado: 8 dias não chegavam à seguinte
    const iso = new Date(Date.parse(`${hoje}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
    const [rota] = rotasDoDia(bairro, iso);
    if (!rota) continue;
    if (ehFeriado(iso)) { feriado ??= { dias: n, diaDaSemana: diaDe(iso) }; continue; }
    return { dias: n, diaDaSemana: diaDe(iso), rota, feriado };
  }
  return null;
}
// Lugares da programação que não estão na lista de bairros (distritos e sítios): sem isto, a programação só aparecia depois de alguém relatar
// as grafias que NÃO são as da lista de bairros (Parque Granjeiro, Ossian Araripe e Gizélia Pinheiro são as oficiais)
const OUTRA_GRAFIA = new Set(['Parque Grangeiro', 'Ossean Araripe', 'Gizelia Pinheiro']);
export const LUGARES_DA_COLETA = [...new Set(TABELA.flatMap(([, l]) => l))].filter((l) => !OUTRA_GRAFIA.has(l));
// no Centro cada rua tem a sua rota: a lista inteira não ajudaria ninguém
export const rotasEmTexto = (rs: readonly Rota[]) => (rs.length > 2 ? 'varia de rua para rua' : rs.map((r) => `${rs.length > 1 ? r.quando.replace(/^só /, '') : r.quando}, das ${r.de}h às ${r.ate}h`).join('; '));

// Coleta seletiva: rotas da Associação de Agentes Recicladores do Crato (AARC), de outubro de 2026. Só algumas ruas de cada bairro: o PDF diz quais.
export const LINK_SELETIVA = 'https://www.crato.ce.gov.br/arquivos/3628/Outros___0000001.pdf';
const SELETIVA: [string, string[]][] = [
  ['segunda, quarta e sexta, a partir das 7h', ['Seminário', 'Parque Recreio', 'Novo Crato', 'Vila Alta']],
  ['terça, a partir das 7h', ['Vila Lobo', 'Mirandão']],
  ['terça, a partir das 13h', ['Grangeiro', 'Parque Granjeiro']],
  ['quinta, a partir das 13h', ['Franca Alencar', 'Novo Lameiro', 'Zacarias Gonçalves']],
  ['segunda a sexta, a partir das 13h', ['Centro']],
];
export const seletivaDe = (bairro: string) => SELETIVA.find(([, l]) => l.some((b) => chave(b) === chave(bairro)))?.[0];
