# Alerta Cariri

> **A community safety map for Crato, Ceará, Brazil — built independently, for the people who live there.**

## Why this project exists

Alerta Cariri is a free, open-source map where anyone can report violence and public-service failures — and where the whole community can see what is happening on its own streets.

It was created and is maintained independently by one person, with no company, NGO or funding behind it, built entirely with AI tools. It started as a university extension project in Criminal Law, but it is run as an independent community project.

### The problem

In Crato, violence — especially **domestic violence and violence against children** — is often invisible: people don't know where it happens, don't know how to report it safely, and when they do report, nothing seems to change. At the same time, basic public services fail every day: streets without light, water and sewage problems, health posts that don't work, trash piling up.

### What the map does

- **Report violence in about 2 minutes, with no account** — domestic violence, violence against children, robbery, theft, assault, sexual violence, discrimination — and receive a protocol number to follow up.
- **Report public-service failures** — broken street lighting, water, sewage, health, streets, trash, public works, education, environment.
- **See the most dangerous places and the types of crime in each area**, on a public map anyone can open.
- **Know who is responsible** — every report shows which public authority (*Quem resolve*) must act on that problem.
- **Protection for victims** — sensitive cases always pass human review; locations are generalized (about 100 m, about 1 km and month-only for sensitive cases); personal data is automatically filtered out.
- **Open data and a monthly public bulletin** — the reports become public evidence, so the community can demand action from the authorities — and, when they fail to act, request penalties and hold them accountable.

### What it is not

- It is not a police system and does not replace official channels. Community reports are not confirmed police occurrences.
- It does not rank neighborhoods — no community is stigmatized.

### Where it is going

Today only Crato is active. The next step is expanding to Juazeiro do Norte and Barbalha, the other cities of the Cariri region.

### A note to reviewers

This project is new and small — and that is the point. It has no stars, no downloads and no budget yet. What it has is a real community using it to make violence visible and to demand that the public authorities do their job. Please judge it by its social impact, not by its metrics.

---

Mapa colaborativo por um Cariri mais seguro — projeto de extensão em Direito Penal. Nesta fase só o **Crato** está ativo; as demais cidades do Cariri aparecem como "em breve" (`lib/cities.ts`).
Relatos comunitários **não** são ocorrências policiais confirmadas; a plataforma não substitui os canais oficiais.

Plano de produto: `docs/plano-alerta-cariri-2026-10.pdf` (o PDF ainda usa o nome provisório "Crato Radar").
Spec do MVP: `docs/superpowers/specs/2026-10-29-alerta-cariri-mvp-design.md`.

## Interface e fluxo

- **Mapa primeiro**: a home abre com o mapa em tela cheia (relatos aprovados), controles flutuando em vidro (categorias, período, pontos/calor, contagem). Números e "como funciona" ficam abaixo, ao rolar.
- **Relatar** em destaque no cabeçalho; a **cidade é escolhida dentro do formulário** (Crato ativa; Juazeiro do Norte e Barbalha "em breve").
- Estilo: Apple em modo escuro — pílulas, cartões translúcidos de cantos amplos, Montserrat, laranja `#FF5A3D` como acento e âmbar `#E4AF61` de apoio sobre `#0B0E12` / `#1A2229`. Marca pino + ondas em `components/Logo.tsx` e `app/icon.svg`.

## Páginas

- `/` mapa em tela cheia com barra de filtros (categoria, tipo, período, pontos/calor), números e "como funciona".
- `/relatar` formulário em quatro etapas (Onde, O que aconteceu, Quando, Você) com validação inline em português. Na etapa Onde: **CEP obrigatório e só do Crato** (busca automática ao completar 8 dígitos; preenche bairro e centraliza o mapa), **usar minha localização** (computador, Android e iPhone, via navegador) e toque no mapa com marcador arrastável.
- `/protocolo` consulta de andamento pelo protocolo.

## Categorias

Sete categorias locais (Patrimônio, Trânsito, Contra a pessoa, Dignidade sexual, Discriminação e direitos, Ambiental e animais, Outros) com tipos em linguagem do dia a dia (`label`) e referência jurídica opcional (`legal`), definidos em `lib/categories.ts`. Bairros do Crato com centro aproximado em `lib/bairros.ts`. Crimes puramente digitais ficaram de fora por decisão do responsável.

## Cabeçalhos de segurança

Definidos em `next.config.ts` para todas as rotas: política de conteúdo (só a própria origem, `tiles.openfreemap.org` e o Supabase), `frame-ancestors 'none'` e `X-Frame-Options: DENY` contra clickjacking, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (só geolocalização, e apenas para o próprio site) e `Cross-Origin-Opener-Policy`. `/admin` e `/conta` ainda recebem `noindex` e `no-store`.

## Stack

Next.js 16 (App Router, TypeScript) · Tailwind v4 · MapLibre GL (tiles OpenFreeMap) · PostgreSQL 14+ · zod · postgres.js

## Rodar localmente

```bash
createdb alertacariri
psql -d alertacariri -f db/schema.sql
psql -d alertacariri -f db/seed.sql      # 90 relatos FICTÍCIOS já aprovados
psql -d alertacariri -f db/check.sql     # verifica as regras de privacidade da view pública
cp .env.example .env.local
npm install   # o postinstall copia o worker do MapLibre para public/maplibre (Turbopack não resolve a URL do worker)
npm run dev
```

## Publicação

- Código: `https://github.com/pipolino24/alerta-cariri`.
- Licença: MIT — veja o arquivo LICENSE.
- Site: `https://alertacariri.dumbledore.com.br` (também em `alerta-cariri.vercel.app`).
- Hospedagem: Vercel, projeto `alerta-cariri`, conectado ao repositório — cada `git push` na `main` publica.
- Variáveis na Vercel (production, preview e development): `DATABASE_URL`, `IP_SALT`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Para reenviar as variáveis depois de mudar o `.env.local`:

```bash
node scripts/vercel-env.mjs
```

## Banco no Supabase

O schema (`db/schema.sql`) já está aplicado no projeto `azsjyutszaibhpkvhocz`, com a API REST fechada para `anon`/`authenticated` (todo acesso passa pelo servidor Next). Para o app usá-lo, defina em `.env.local`:

```
DATABASE_URL=postgresql://postgres.azsjyutszaibhpkvhocz:[SENHA]@aws-0-us-east-1.pooler.supabase.com:5432/postgres
```

A senha vem de Project Settings → Database → Reset database password. Depois:

```bash
npm run db:check
```

O comando lê o `.env.local` sozinho, não imprime a senha e mostra host, tabelas e contagens. Reinicie o `npm run dev` em seguida.

## Publicação, denúncias e administração

- **Publicação direta com filtro automático** (`lib/content-filter.ts`), aplicado à descrição **e à localidade digitada à mão**: bloqueia telefone (inclusive com espaços e pontos), e-mail, link, CPF, CEP, placa, perfil de rede social, endereço com número, nome de pessoa (dicionário, com ou sem maiúscula, honoríficos e apelidos) e palavrão/ofensa (inclusive ofuscados, como `v*gabundo` ou `v a g a b u n d o`); fica **retido** se tiver ameaça, possível nome, caixa alta, repetição ou texto repetido em 24 h. O texto público sai sem marcação HTML. `npm run check:filter` roda a bateria de regressão.
- **Reportar**: cada relato no mapa tem o botão "Reportar" (motivos: identifica alguém, falso, ofensivo, não é ocorrência, repetido, outro). Com 3 denúncias abertas o relato sai do ar até a administração decidir.
- **Contas (opcionais)** via Supabase Auth: `/cadastro`, `/entrar`, `/conta` (perfil com nome, nascimento e telefone opcionais; histórico dos próprios relatos; tirar do ar um relato seu). Relatos de quem está logado guardam `user_id`.
- **IP e aparelho**: relatos e denúncias guardam `ip`, `ip_hash` e `device` (navegador, idioma, tela, fuso, plataforma, núcleos, memória, tipo de conexão e a localização aproximada do IP que a Vercel informa). Fica em coluna privada, nunca aparece no mapa, e serve para apurar relato falso e abuso. **Precisa constar da política de privacidade, com finalidade e prazo de retenção.** Dados pessoais (nome, nascimento, telefone) só existem para quem cria conta.
- **Limites por IP**: 2 relatos por hora, 10 denúncias por hora, 20 consultas de CEP a cada 10 minutos, 30 consultas de protocolo a cada 10 minutos. Uma denúncia aberta por IP por relato, garantida por índice único; a ocultação automática conta denunciantes distintos, não linhas.
- **Painel** `/admin` (usuário do Supabase presente na tabela `admins`): denúncias, retidos, busca de todos os relatos (texto, protocolo, bairro, e-mail do autor, IP), editar/censurar (categoria, tipo, bairro, texto público), tirar do ar, restaurar, excluir, e busca de pessoas cadastradas. Toda ação vai para `moderation_log`.

Para tornar alguém admin: `insert into admins (user_id, email) select id, email from auth.users where email = 'pessoa@exemplo.com';` (no Supabase) — localmente, `insert into admins (user_id, email) values ('<uuid>', 'pessoa@exemplo.com');`.

## Regras de publicação (view `public_reports`)

- só `status = 'publicado'`;
- coordenadas arredondadas a 3 casas (~110 m); casos sensíveis (dignidade sexual, feminicídio, violência doméstica) a 2 casas (~1,1 km), só o mês e sem período;
- descrição original, protocolo, autor, IP e notas de moderação nunca saem da tabela privada; o texto público é a descrição depois do filtro;
- mapa de calor só com 5 ou mais relatos no filtro atual.

## API

- `POST /api/reports` — envia relato com `city` e `cep`; o servidor consulta o CEP e recusa qualquer um que não seja da cidade ativa (Crato). Validação zod, honeypot e 5 envios/hora por IP. Retorna `{ protocol }`.
- `GET /api/reports?from=AAAA-MM-DD&to=AAAA-MM-DD&category=a,b&subtype=Furto&city=crato` — GeoJSON dos relatos públicos.
- `GET /api/reports/:protocol` — andamento de um relato.
- `POST /api/flags/:id` — denúncia de um relato publicado.
- `PUT /api/account/profile`, `DELETE /api/account/reports/:id` — conta da pessoa (sessão Supabase).
- `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, `PATCH /api/admin/flags/:id`, `GET /api/admin/users` — painel (admin).
- `GET /api/geocode?cep=63105010` — endereço (BrasilAPI) e coordenada da rua (Nominatim/OpenStreetMap); cai para o centro do bairro ou da cidade quando a rua não é encontrada. Limite de 20 consultas por IP a cada 10 minutos, cache em memória de acertos **e** de CEPs inexistentes, e intervalo mínimo de 1,1 s entre chamadas ao Nominatim (se a fila passar de 1,5 s, pula a consulta e usa o centro do bairro). ponytail: cache por processo; trocar por KV quando houver várias instâncias.
