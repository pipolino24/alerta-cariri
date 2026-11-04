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
// no Centro cada rua tem a sua rota: a lista inteira não ajudaria ninguém
export const rotasEmTexto = (rs: readonly Rota[]) => (rs.length > 2 ? 'varia de rua para rua' : rs.map((r) => `${r.quando}, das ${r.de}h às ${r.ate}h`).join('; '));
