// Popula o banco com relatos de demonstração, para medir o site com volume real.
// Todos recebem protocolo AC-DEMO…, então saem com um comando só antes do lançamento:
//   node --env-file-if-exists=.env.local --experimental-strip-types scripts/seed-demo.mts --apagar
// Uso: ... scripts/seed-demo.mts [quantidade]
import postgres from 'postgres';
import { BAIRROS } from '../lib/bairros.ts';
import { CATEGORIES, CATEGORY_IDS } from '../lib/categories.ts';

const apagar = process.argv.includes('--apagar');
const QUANTIDADE = Number(process.argv[2]) || 1500;

const bruta = process.env.DATABASE_URL ?? 'postgres://localhost:5432/alertacariri';
// mesmo ajuste do site: modo transação no pooler do Supabase
const url = bruta.replace(/(pooler\.supabase\.com):5432/, '$1:6543');
const supabase = /supabase\.(co|com)/.test(url);
const sql = postgres(url, { max: 1, ssl: supabase ? 'require' : undefined, prepare: !supabase, connect_timeout: 15 });

// Peso por categoria: patrimônio domina os relatos reais.
const PESOS: Record<string, number> = { patrimonio: 46, transito: 16, pessoa: 14, outros: 12, ambiental: 6, discriminacao: 4, sexual: 2 };
const PERIODOS = ['madrugada', 'manha', 'tarde', 'noite'];
const RELACOES = ['vitima', 'testemunha', 'terceiro'];

const TEXTOS: Record<string, string[]> = {
  Assalto: [
    'Dois homens em uma moto abordaram um pedestre e levaram o celular e a carteira.',
    'Abordagem com arma na saída do comércio, levaram bolsa e aparelho.',
    'Pedestre rendido por dois rapazes que fugiram a pé em direção à avenida.',
  ],
  'Furto de celular': [
    'Celular levado do bolso durante a espera no ponto de ônibus.',
    'Aparelho furtado de cima do balcão enquanto a vítima atendia um cliente.',
  ],
  Furto: ['Furto de ferramentas em obra durante a madrugada.', 'Levaram roupas do varal nos fundos da casa.'],
  'Roubo de veículo': ['Moto levada da frente da residência durante a noite.', 'Carro abordado no semáforo e levado por dois homens.'],
  Arrombamento: ['Arrombaram o portão dos fundos e levaram eletrodomésticos.', 'Casa invadida durante a viagem dos moradores.'],
  Golpe: ['Pagamento feito a um vendedor que nunca entregou o produto combinado.', 'Cobrança falsa em nome de uma loja da cidade.'],
  'Assalto a comércio': ['Dois homens armados renderam o caixa e levaram o dinheiro.'],
  Vandalismo: ['Depredaram o ponto de ônibus e quebraram o vidro da parada.'],
  Extorsão: ['Cobrança indevida com ameaça para liberar passagem na rua.'],
  'Embriaguez ao volante': ['Motorista visivelmente embriagado dirigindo em zigue-zague pela avenida.'],
  Racha: ['Carros em alta velocidade disputando corrida na avenida durante a madrugada.'],
  Atropelamento: ['Pedestre atingido na faixa e socorrido por populares.'],
  'Fuga após acidente': ['Veículo atingiu uma moto e deixou o local sem prestar socorro.'],
  'Direção perigosa': ['Motociclista em alta velocidade na contramão perto da escola.'],
  Ameaça: ['Vizinho fez ameaças durante discussão e houve necessidade de intervenção.'],
  Agressão: ['Briga entre duas pessoas em via pública, com agressão física.'],
  'Violência doméstica': ['Situação de violência dentro de residência, com pedido de socorro.'],
  Perseguição: ['Pessoa sendo seguida repetidamente no trajeto para o trabalho.'],
  Homicídio: ['Ocorrência grave com vítima fatal registrada na área.'],
  'Tentativa de homicídio': ['Ocorrência grave com vítima socorrida em estado delicado.'],
  'Cárcere privado': ['Pessoa impedida de sair de uma residência contra a vontade.'],
  Feminicídio: ['Ocorrência grave contra mulher registrada na área.'],
  Estupro: ['Ocorrência de violência sexual registrada na área.'],
  'Estupro de vulnerável': ['Ocorrência de violência sexual contra vulnerável registrada na área.'],
  'Importunação sexual': ['Importunação em transporte e via pública, com fuga do autor.'],
  'Assédio sexual': ['Assédio em ambiente de trabalho relatado por testemunha.'],
  'Exploração sexual': ['Suspeita de exploração sexual registrada na área.'],
  Racismo: ['Ofensas de cunho racial dirigidas a cliente em estabelecimento.'],
  'Injúria racial': ['Ofensas raciais durante discussão em via pública.'],
  LGBTfobia: ['Ofensas e hostilidade contra casal em via pública.'],
  Discriminação: ['Atendimento negado de forma discriminatória em estabelecimento.'],
  'Violência contra vulneráveis': ['Situação de maus-tratos contra pessoa idosa em residência.'],
  'Maus-tratos a animais': ['Cachorro preso ao sol, sem água e sem comida, há vários dias.'],
  Desmatamento: ['Corte de árvores em área de preservação na encosta.'],
  'Queimada criminosa': ['Fogo posto em terreno baldio, com risco para as casas vizinhas.'],
  'Descarte irregular': ['Descarte de entulho e lixo em terreno às margens da estrada.'],
  'Tráfico de drogas': ['Movimentação intensa e venda de drogas em ponto fixo da rua.'],
  Tiros: ['Disparos de arma de fogo ouvidos durante a madrugada na região.'],
  'Porte ilegal de arma': ['Indivíduo exibindo arma de fogo em via pública.'],
  'Perturbação do sossego': ['Som alto durante a madrugada, repetidamente, impedindo o descanso.'],
  'Descumprimento de medida protetiva': ['Pessoa com medida protetiva se aproximou da vítima novamente.'],
  Corrupção: ['Cobrança indevida para liberar um serviço público.'],
  'Facção criminosa': ['Grupo organizado impondo regras aos moradores da área.'],
};

const sorteio = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const protocolo = (i: number) => 'AC-DEMO' + String(i).padStart(5, '0');

function categoriaSorteada() {
  const total = Object.values(PESOS).reduce((s, n) => s + n, 0);
  let r = Math.random() * total;
  for (const id of CATEGORY_IDS) {
    r -= PESOS[id] ?? 1;
    if (r <= 0) return id;
  }
  return 'patrimonio' as const;
}

try {
  if (apagar) {
    const del = await sql`delete from reports where protocol like 'AC-DEMO%' returning protocol`;
    console.log(`apagados: ${del.length}`);
    console.log('Agora mude DEMONSTRACAO_NO_AR para false em lib/demonstracao.ts: o aviso de demonstração sai do site.');
  } else {
    const linhas = [];
    const hoje = new Date();
    for (let i = 1; i <= QUANTIDADE; i++) {
      const categoria = categoriaSorteada();
      const sub = sorteio(CATEGORIES[categoria].subtypes as readonly { label: string }[]).label;
      const bairro = sorteio(BAIRROS);
      // Mais relatos nas semanas recentes, como num serviço que vai ganhando uso.
      const diasAtras = Math.floor(Math.pow(Math.random(), 1.6) * 365);
      const data = new Date(hoje.getTime() - diasAtras * 86400000);
      const texto = sorteio(TEXTOS[sub] ?? [`Ocorrência do tipo ${sub} registrada na área.`]);
      // Uma parte fica retida ou removida, como aconteceria de verdade.
      const sorte = Math.random();
      const status = sorte < 0.05 ? 'retido' : sorte < 0.08 ? 'removido' : 'publicado';
      linhas.push({
        protocol: protocolo(i),
        city: 'crato',
        cep: '631' + String(10000 + (i % 400)).slice(0, 5),
        category: categoria,
        subtype: sub,
        occurred_on: data.toISOString().slice(0, 10),
        period: sorteio(PERIODOS),
        neighborhood: bairro.name,
        lat: bairro.center[1] + (Math.random() - 0.5) * 0.012,
        lng: bairro.center[0] + (Math.random() - 0.5) * 0.012,
        description: texto,
        relation: sorteio(RELACOES),
        status,
        public_summary: texto,
        ip: `191.${20 + (i % 200)}.${i % 250}.${1 + (i % 250)}`,
        created_at: new Date(data.getTime() + Math.random() * 86400000).toISOString(),
      });
    }
    for (let i = 0; i < linhas.length; i += 250) {
      await sql`insert into reports ${sql(linhas.slice(i, i + 250))}`;
      process.stdout.write(`\rinseridos ${Math.min(i + 250, linhas.length)}/${linhas.length}`);
    }
    // Algumas denúncias espalhadas, de IPs distintos.
    const alvos = await sql`select id from reports where protocol like 'AC-DEMO%' and status = 'publicado' order by random() limit 40`;
    const motivos = ['identifica_pessoa', 'falso', 'ofensivo', 'nao_e_ocorrencia', 'duplicado', 'outro'];
    const flags = alvos.flatMap((a, i) =>
      Array.from({ length: 1 + (i % 3) }, (_, k) => ({ report_id: a.id, reason: sorteio(motivos), ip_hash: `demo${i}${k}` })),
    );
    if (flags.length) await sql`insert into report_flags ${sql(flags)} on conflict do nothing`;
    const [c] = await sql`select count(*)::int as n from reports`;
    const [f] = await sql`select count(*)::int as n from report_flags where resolved_at is null`;
    console.log(`\nrelatos no banco: ${c.n} | denúncias abertas: ${f.n}`);
  }
} catch (e) {
  console.error(`falhou: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
