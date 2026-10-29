-- Migração local v2 → v3: contas, autor e IP do relato.
begin;
alter table reports add column if not exists user_id uuid;
alter table reports add column if not exists ip text;
alter table reports add column if not exists ip_hash text;
alter table reports add column if not exists edited_at timestamptz;
alter table reports add column if not exists edited_by uuid;
create index if not exists reports_user_idx on reports (user_id);
create table if not exists profiles (
  user_id     uuid primary key,
  email       text,
  name        text,
  birth_date  date,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
commit;
