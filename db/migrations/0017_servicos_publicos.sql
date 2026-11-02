-- Serviços públicos: o Alerta Cariri passa a receber relatos de água, esgoto, saúde,
-- ruas, iluminação, lixo, obras, educação e meio ambiente, além da segurança pública.
-- Tudo aditivo: relato antigo vira área "seguranca" e nada do que já existe muda.

alter table reports add column if not exists area text not null default 'seguranca'
  check (area in ('seguranca', 'agua', 'esgoto', 'saude', 'ruas', 'iluminacao', 'limpeza', 'obras', 'educacao', 'ambiente', 'outros'));
-- respostas das perguntas da área: as públicas (aparecem na ficha) e as privadas (protocolo do órgão, motivo)
alter table reports add column if not exists detalhes jsonb not null default '{}'::jsonb;
alter table reports add column if not exists detalhes_privados jsonb not null default '{}'::jsonb;
-- "você comunicou ao órgão?" nas áreas de serviço (na segurança continua sendo police_report)
alter table reports add column if not exists comunicado text check (comunicado in ('sim', 'nao', 'nao_sei'));
alter table reports add column if not exists ainda_acontece text check (ainda_acontece in ('sim', 'nao', 'nao_sei'));
-- resolução: quem disse que resolveu e quando
alter table reports add column if not exists resolvido_em date;
alter table reports add column if not exists resolvido_por text check (resolvido_por in ('autor', 'comunidade', 'moderacao'));
-- chave curta para mandar as fotos depois do relato (guardada como hash, vale 30 min)
alter table reports add column if not exists fotos_token text;
alter table reports add column if not exists fotos_token_ate timestamptz;

create index if not exists reports_area_publicados on reports (area, occurred_on desc) where status = 'publicado';

-- Fotos: escondidas até um moderador aprovar. Guardadas aqui mesmo (JPEG reprocessado,
-- sem metadados); "external" porque JPEG não comprime e não vale gastar CPU tentando.
create table if not exists report_photos (
  id           uuid primary key default gen_random_uuid(),
  report_id    uuid not null references reports(id) on delete cascade,
  ordem        smallint not null default 0,
  status       text not null default 'pendente' check (status in ('pendente', 'aprovada', 'recusada', 'quarentena')),
  dados        bytea,                 -- some quando recusada
  largura      int,
  altura       int,
  bytes        int,
  hash         text not null,         -- sha-256 do arquivo reprocessado
  ip_hash      text,
  motivo       text,
  moderado_em  timestamptz,
  moderado_por uuid,
  created_at   timestamptz not null default now()
);
alter table report_photos alter column dados set storage external;
create index if not exists report_photos_relato on report_photos (report_id, ordem);
create index if not exists report_photos_fila on report_photos (created_at) where status = 'pendente';

-- Foto recusada não volta: o mesmo arquivo é barrado na próxima tentativa.
create table if not exists fotos_bloqueadas (
  hash       text primary key,
  motivo     text,
  created_at timestamptz not null default now()
);

-- "Ainda está assim" / "já foi resolvido", um voto por conexão.
create table if not exists report_status_votes (
  report_id  uuid not null references reports(id) on delete cascade,
  ip_hash    text not null,
  voto       text not null check (voto in ('aberto', 'resolvido')),
  created_at timestamptz not null default now(),
  primary key (report_id, ip_hash)
);

alter table report_photos enable row level security;
alter table fotos_bloqueadas enable row level security;
alter table report_status_votes enable row level security;
revoke all on table report_photos, fotos_bloqueadas, report_status_votes from anon, authenticated;

-- A view pública ganha as colunas novas NO FIM (é o que "create or replace view" aceita).
-- Nada de detalhes_privados, protocolo do órgão nem foto não aprovada.
create or replace view public_reports as
select
  id,
  city,
  category,
  subtype,
  neighborhood,
  regexp_replace(public_summary, '⟦[0-9]+⟧', '█████', 'g') as public_summary,
  case when sensitive then date_trunc('month', occurred_on)::date else occurred_on end as occurred_on,
  case when sensitive then null else period end as period,
  round(lat::numeric, case when sensitive then 2 else 3 end)::double precision as lat,
  round(lng::numeric, case when sensitive then 2 else 3 end)::double precision as lng,
  sensitive,
  area,
  case when area = 'seguranca' then '{}'::jsonb else detalhes end as detalhes,
  case when area = 'seguranca' then null else comunicado end as comunicado,
  case when area = 'seguranca' then null else ainda_acontece end as ainda_acontece,
  case when area = 'seguranca' then null else resolvido_em end as resolvido_em,
  (select coalesce(array_agg(p.id order by p.ordem), '{}') from report_photos p where p.report_id = s.id and p.status = 'aprovada') as fotos,
  (select count(*)::int from report_status_votes v where v.report_id = s.id and v.voto = 'resolvido') as votos_resolvido,
  (select count(*)::int from report_status_votes v where v.report_id = s.id and v.voto = 'aberto') as votos_aberto
from (
  select r.*,
         (r.sensitive_lock
          or r.category = 'sexual'
          or r.subtype in ('Feminicídio', 'Violência doméstica')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;

-- create or replace pode perder as opções da view: reaplica a de 0014
alter view public_reports set (security_invoker = on);
revoke all on table public_reports from anon, authenticated;
