-- Alerta Cariri — esquema v2 (publicação direta com filtro automático, denúncias e painel de administração)
-- ponytail: lat/lng em double precision; migrar para PostGIS geography(Point,4326) quando houver consultas espaciais.

create table if not exists reports (
  id              uuid primary key default gen_random_uuid(),
  protocol        text not null unique,
  city            text not null default 'crato',
  cep             text,                      -- CEP informado (só CEPs da cidade ativa são aceitos)
  created_at      timestamptz not null default now(),
  category        text not null,
  subtype         text not null,
  occurred_on     date not null,
  period          text not null check (period in ('madrugada','manha','tarde','noite')),
  neighborhood    text not null,
  lat             double precision not null check (lat between -7.6 and -6.9),
  lng             double precision not null check (lng between -39.8 and -39.1),
  description     text not null,             -- texto original (privado)
  relation        text not null check (relation in ('vitima','testemunha','terceiro')),
  -- publicado: visível no mapa | retido: aguarda um admin (filtro em dúvida ou denúncias) | removido: tirado do ar
  status          text not null default 'publicado' check (status in ('publicado','retido','removido')),
  public_summary  text,                      -- texto público (descrição passada pelo filtro)
  filter_issues   jsonb not null default '[]'::jsonb,  -- o que o filtro automático encontrou
  removed_reason  text,
  removed_at      timestamptz,
  removed_by      uuid,
  moderation_note text,
  moderated_at    timestamptz,
  user_id         uuid,                      -- autor, se estava logado (auth.users.id)
  ip              text,                      -- IP de envio: dado pessoal, acesso só pela administração
  ip_hash         text,
  device          jsonb,                     -- sinais do aparelho (privado): navegador, tela, fuso, idioma, origem do IP
  edited_at       timestamptz,
  edited_by       uuid,
  -- Proteção reforçada travada na linha. Reclassificar um caso sensível só pode
  -- ACRESCENTAR proteção: sem esta coluna, trocar "Feminicídio" por "Agressão"
  -- levava o ponto público de ~1,1 km para ~110 m e revelava o dia exato.
  sensitive_lock  boolean not null default false
);
create index if not exists reports_user_idx on reports (user_id);
create index if not exists reports_status_occurred_idx on reports (status, occurred_on);
create index if not exists reports_city_status_idx on reports (city, status, occurred_on desc);

-- Denúncias feitas por quem vê um relato no mapa ("Reportar").
create table if not exists report_flags (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid not null references reports(id) on delete cascade,
  reason        text not null check (reason in ('identifica_pessoa','falso','ofensivo','nao_e_ocorrencia','duplicado','outro')),
  details       text,
  ip            text,
  ip_hash       text,
  device        jsonb,
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz,
  resolved_by   uuid,
  resolution    text check (resolution in ('removido','mantido'))
);
create index if not exists report_flags_open_idx on report_flags (created_at desc) where resolved_at is null;
-- Uma denúncia aberta por IP por relato (evita que um só denunciante derrube um relato).
create unique index if not exists report_flags_um_por_ip on report_flags (report_id, ip_hash) where resolved_at is null;

-- Perfil de quem cria conta (os dados além do e-mail são opcionais, a critério da pessoa).
create table if not exists profiles (
  user_id     uuid primary key,
  email       text,
  name        text,
  birth_date  date,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);

-- Quem pode entrar no painel (user_id = auth.users.id no Supabase).
create table if not exists admins (
  user_id     uuid primary key,
  email       text,
  created_at  timestamptz not null default now()
);

-- Registro de decisões (o plano exige rastreabilidade).
create table if not exists moderation_log (
  id          bigserial primary key,
  report_id   uuid references reports(id) on delete set null,
  action      text not null,   -- publicado | retido | removido | restaurado | denuncia_ignorada | auto_retido
  reason      text,
  admin_id    uuid,
  created_at  timestamptz not null default now()
);

-- Versão pública: só publicados; coordenadas generalizadas (~110 m);
-- casos sensíveis (dignidade sexual, feminicídio, violência doméstica) ~1,1 km, só mês, sem período.
create or replace view public_reports as
select
  id,
  city,
  category,
  subtype,
  neighborhood,
  public_summary,
  case when sensitive then date_trunc('month', occurred_on)::date else occurred_on end as occurred_on,
  case when sensitive then null else period end as period,
  round(lat::numeric, case when sensitive then 2 else 3 end)::double precision as lat,
  round(lng::numeric, case when sensitive then 2 else 3 end)::double precision as lng,
  -- no fim da lista de propósito: "create or replace view" só aceita coluna nova no fim.
  -- A API usa isto para comparar a janela de datas com o mês nos casos sensíveis.
  sensitive
from (
  select r.*,
         (r.sensitive_lock
          or r.category = 'sexual'
          or r.subtype in ('Feminicídio', 'Violência doméstica', 'Descumprimento de medida protetiva', 'Perseguição')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;

-- O app acessa o banco pelo servidor (postgres.js); a API REST do Supabase fica fechada por padrão.
alter table reports enable row level security;
alter table report_flags enable row level security;
alter table admins enable row level security;
alter table moderation_log enable row level security;
alter table profiles enable row level security;
