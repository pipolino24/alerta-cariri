// Classificação preliminar do relato, em linguagem do dia a dia (não é tipificação jurídica).
// `label` é o que a pessoa vê e o que fica no banco; `legal` é a referência jurídica mostrada como ajuda.
// Crimes puramente digitais ficaram de fora: o mapa é de fatos locais.
export type Subtype = { readonly label: string; readonly legal?: string };

export const CATEGORIES = {
  patrimonio: {
    label: 'Furto, roubo e golpe',
    color: '#E4AF61',
    subtypes: [
      { label: 'Assalto', legal: 'Roubo a pessoa (art. 157 CP)' },
      { label: 'Assalto a comércio', legal: 'Roubo a estabelecimento' },
      { label: 'Furto', legal: 'Furto, sem violência (art. 155 CP)' },
      { label: 'Furto de celular', legal: 'Furto ou roubo de aparelho celular' },
      { label: 'Roubo de veículo', legal: 'Roubo ou furto de veículo' },
      { label: 'Arrombamento', legal: 'Furto qualificado ou invasão de domicílio' },
      { label: 'Golpe', legal: 'Estelionato (art. 171 CP)' },
      { label: 'Extorsão', legal: 'Extorsão (art. 158 CP)' },
      { label: 'Vandalismo', legal: 'Dano (art. 163 CP)' },
    ],
  },
  transito: {
    label: 'Trânsito',
    color: '#5DADE2',
    subtypes: [
      { label: 'Embriaguez ao volante', legal: 'Art. 306 CTB' },
      { label: 'Racha', legal: 'Art. 308 CTB' },
      { label: 'Atropelamento', legal: 'Lesão ou homicídio culposo no trânsito' },
      { label: 'Fuga após acidente', legal: 'Fuga do local do acidente (art. 305 CTB)' },
      { label: 'Direção perigosa', legal: 'Direção perigosa (art. 34 da Lei de Contravenções)' },
    ],
  },
  pessoa: {
    label: 'Contra a pessoa',
    color: '#FF6F9C',
    subtypes: [
      { label: 'Homicídio' },
      { label: 'Tentativa de homicídio' },
      { label: 'Agressão', legal: 'Lesão corporal (art. 129 CP)' },
      { label: 'Ameaça', legal: 'Art. 147 CP' },
      { label: 'Perseguição', legal: 'Stalking (art. 147-A CP)' },
      { label: 'Cárcere privado' },
      { label: 'Feminicídio' },
      { label: 'Violência doméstica', legal: 'Lei Maria da Penha' },
    ],
  },
  sexual: {
    label: 'Violência sexual',
    color: '#C77DFF',
    subtypes: [
      { label: 'Estupro' },
      { label: 'Estupro de vulnerável' },
      { label: 'Importunação sexual', legal: 'Art. 215-A CP' },
      { label: 'Assédio sexual' },
      { label: 'Exploração sexual' },
    ],
  },
  discriminacao: {
    label: 'Discriminação e direitos',
    color: '#2EC4B6',
    subtypes: [
      { label: 'Racismo', legal: 'Lei 7.716/1989' },
      { label: 'Injúria racial' },
      { label: 'LGBTfobia', legal: 'Equiparada ao racismo (STF, ADO 26)' },
      { label: 'Discriminação' },
      { label: 'Violência contra vulneráveis', legal: 'Idosos, crianças, pessoas com deficiência' },
    ],
  },
  ambiental: {
    label: 'Ambiental e animais',
    color: '#7BD389',
    subtypes: [
      { label: 'Maus-tratos a animais', legal: 'Art. 32 da Lei 9.605/1998' },
      { label: 'Desmatamento' },
      { label: 'Queimada criminosa' },
      { label: 'Descarte irregular', legal: 'Poluição (art. 54 da Lei 9.605/1998)' },
    ],
  },
  outros: {
    label: 'Outros',
    color: '#C9D1D9',
    subtypes: [
      { label: 'Tráfico de drogas' },
      { label: 'Tiros', legal: 'Disparo de arma de fogo' },
      { label: 'Porte ilegal de arma' },
      { label: 'Perturbação do sossego', legal: 'Contravenção penal' },
      { label: 'Descumprimento de medida protetiva' },
      { label: 'Corrupção' },
      { label: 'Facção criminosa', legal: 'Organização criminosa' },
    ],
  },
} as const satisfies Record<string, { label: string; color: string; subtypes: readonly Subtype[] }>;

export type CategoryId = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];
export const ALL_SUBTYPES: readonly string[] = Object.values(CATEGORIES).flatMap((c) => c.subtypes.map((s) => s.label));
export const categoryOf = (label: string) => CATEGORY_IDS.find((id) => CATEGORIES[id].subtypes.some((s) => s.label === label));
export const legalOf = (label: string) =>
  Object.values(CATEGORIES).flatMap((c) => c.subtypes as readonly Subtype[]).find((s) => s.label === label)?.legal;

export const PERIODS = {
  madrugada: 'Madrugada (0h–6h)',
  manha: 'Manhã (6h–12h)',
  tarde: 'Tarde (12h–18h)',
  noite: 'Noite (18h–24h)',
} as const;
export type PeriodId = keyof typeof PERIODS;
export const PERIOD_IDS = Object.keys(PERIODS) as PeriodId[];

export const RELATIONS = {
  vitima: 'Fui a vítima',
  testemunha: 'Presenciei',
  terceiro: 'Soube por terceiros',
} as const;
export type RelationId = keyof typeof RELATIONS;
export const RELATION_IDS = Object.keys(RELATIONS) as RelationId[];

// Casos em que o mapa público mostra menos: ponto com 2 casas (~1,1 km), só o mês
// do fato e sem período. A mesma regra está na view public_reports; aqui ela serve
// para o site marcar a coluna sensitive_lock, que trava a proteção na linha.
//
// A proteção só pode ser ACRESCENTADA por reclassificação. Tirar exige ação
// deliberada do admin, porque um clique errado expõe a vítima: num relato real,
// o ponto saltaria de ~1,1 km para ~110 m e o dia exato apareceria.
// Descumprimento de medida protetiva e perseguição (stalking) entram pelo mesmo motivo da violência
// doméstica: o dia, o período e o ponto de ~110 m mostram onde a vítima mora e a rotina dela.
// A lista vale também nas consultas SQL (SUBTIPOS_SENSIVEIS_SQL) e na view (migração 0019).
// Cárcere privado e violência contra idoso, criança ou pessoa com deficiência acontecem quase sempre em casa:
// o mesmo motivo (migração 0020).
// Ameaça, extorsão e discriminação apontam a vítima: dia e ponto são a casa ou o trabalho de alguém conhecido. Tráfico, facção e
// arma apontam quem relatou: o vizinho que olhou pela janela, e o risco é de retaliação (migração 0021).
// Homicídio e tentativa: o dia e o ponto apontam a família e quem viu (migração 0027).
export const SUBTIPOS_SENSIVEIS_SQL = ['Feminicídio', 'Violência doméstica', 'Descumprimento de medida protetiva', 'Perseguição', 'Cárcere privado', 'Violência contra vulneráveis',
  'Ameaça', 'Extorsão', 'Racismo', 'Injúria racial', 'LGBTfobia', 'Discriminação', 'Tráfico de drogas', 'Facção criminosa', 'Porte ilegal de arma',
  'Homicídio', 'Tentativa de homicídio'];
const SUBTIPOS_SENSIVEIS = new Set(SUBTIPOS_SENSIVEIS_SQL);

// Transporte de paciente e atendimento em casa, na saúde: o ponto, o dia e a hora são os da casa de quem está doente.
// Não entra na lista acima porque depende da área e da unidade: o site trava a linha ao receber (migração 0021).
export const ehDomiciliar = (area: string | null, subtype: string, unidade?: string | null) =>
  area === 'saude' && (subtype === 'Transporte de paciente não veio' || /domiciliar|paliativ|ponto de apoio/i.test(unidade ?? ''));

export const ehSensivel = (category: string, subtype: string) =>
  category === 'sexual' || SUBTIPOS_SENSIVEIS.has(subtype);

// "Você registrou boletim de ocorrência?" — é a resposta que permite medir
// subnotificação, o número que nenhuma fonte oficial pode ter: o que não foi
// registrado na polícia não está no banco da polícia. Nunca sai por relato,
// só agregado em percentual.
export const BOLETIM = {
  sim: { label: 'Sim, registrei', hint: 'Na delegacia ou pela delegacia eletrônica.' },
  nao: { label: 'Não registrei', hint: 'Por qualquer motivo, inclusive não ter dado tempo ainda.' },
  nao_sei: { label: 'Não sei dizer', hint: 'Comum em quem presenciou ou soube por terceiros.' },
} as const;

export type BoletimId = keyof typeof BOLETIM;
export const BOLETIM_IDS = Object.keys(BOLETIM) as BoletimId[];
