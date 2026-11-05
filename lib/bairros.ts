// Bairros e localidades do Crato com centro APROXIMADO (lng, lat), só para pré-centralizar o mapa de marcação.
// ponytail: lista manual; trocar por geometria oficial (IBGE/prefeitura) quando houver.
export const BAIRROS: readonly { name: string; center: [number, number] }[] = [
  { name: 'Alto da Penha', center: [-39.408, -7.247] },
  { name: 'Baixio das Palmeiras', center: [-39.39, -7.262] },
  { name: 'Barro Branco', center: [-39.382, -7.242] },
  { name: 'Batateiras', center: [-39.398, -7.25] },
  { name: 'Belmonte', center: [-39.42, -7.266] },
  { name: 'Cacimbas', center: [-39.43, -7.23] },
  { name: 'Campo Alegre', center: [-39.43, -7.2] },
  { name: 'Centro', center: [-39.41, -7.234] },
  { name: 'Franciscanos', center: [-39.41, -7.215] },
  { name: 'Gisélia Pinheiro', center: [-39.43, -7.218] },
  { name: 'Grangeiro', center: [-39.406, -7.256] },
  { name: 'Independência', center: [-39.39, -7.225] },
  { name: 'José Araújo', center: [-39.433, -7.247] },
  { name: 'Lameiro', center: [-39.435, -7.26] },
  { name: 'Lobo', center: [-39.399, -7.256] },
  { name: 'Mirandão', center: [-39.395, -7.24] },
  { name: 'Muriti', center: [-39.385, -7.228] },
  { name: 'Novo Crato', center: [-39.428, -7.238] },
  { name: 'Novo Horizonte', center: [-39.425, -7.26] },
  { name: 'Ossian Araripe', center: [-39.423, -7.247] },
  { name: 'Palmeiral', center: [-39.398, -7.225] },
  { name: 'Parque Granjeiro', center: [-39.412, -7.256] },
  { name: 'Parque Recreio', center: [-39.418, -7.212] },
  { name: 'Pimenta', center: [-39.415, -7.242] },
  { name: 'Pinto Madeira', center: [-39.404, -7.239] },
  { name: 'Santa Luzia', center: [-39.392, -7.233] },
  { name: 'Santa Rosa', center: [-39.38, -7.27] },
  { name: 'São Bento', center: [-39.395, -7.213] },
  { name: 'São Miguel', center: [-39.403, -7.22] },
  { name: 'Seminário', center: [-39.421, -7.229] },
  { name: 'Sossego', center: [-39.426, -7.25] },
  { name: 'Vila Alta', center: [-39.411, -7.248] },
  { name: 'Vila Lobo', center: [-39.415, -7.255] },
  { name: 'Zacarias Gonçalves', center: [-39.419, -7.245] },
];
export const BAIRRO_OUTRO = 'outro';
// o que a view mostra no caso sensível com lugar digitado à mão (migração 0020): vários sítios, nenhum em particular
export const OUTRA_LOCALIDADE = 'Outra localidade';

// O bairro da lista com a grafia oficial: "centro", "CENTRO" e "parque  granjeiro" (espaço a mais,
// sem acento) caem no mesmo. Sem isso o relato ficava fora do "seu bairro", do calendário e dos padrões.
const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const acharBairro = (nome: string) => BAIRROS.find((b) => chave(b.name) === chave(nome));
// A lista de postos escreve "Distrito de Ponta da Serra"; o relato de buraco, "Ponta da Serra". É o mesmo lugar.
export const semDistrito = (nome: string) => nome.replace(/^Distrito de /i, '');
// Distrito não é sítio: tem muita gente, e o nome não aponta uma família. Estes ainda não têm centro conferido, por isso ficam fora de BAIRROS.
const DISTRITOS = new Set(['dom quintino', 'monte alverne', 'ponta da serra', 'santa fe']);
export const bairroOuDistrito = (nome: string) => !!acharBairro(semDistrito(nome)) || DISTRITOS.has(chave(semDistrito(nome)));
