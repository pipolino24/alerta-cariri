-- Migração local v1 → v2 (banco de desenvolvimento). No Supabase, rode db/schema.sql inteiro.
begin;
alter table reports drop constraint if exists reports_status_check;
update reports set status = case status when 'aprovado' then 'publicado' when 'pendente' then 'publicado' when 'rejeitado' then 'removido' else status end;
alter table reports alter column status set default 'publicado';
alter table reports add constraint reports_status_check check (status in ('publicado','retido','removido'));
alter table reports add column if not exists filter_issues jsonb not null default '[]'::jsonb;
alter table reports add column if not exists removed_reason text;
alter table reports add column if not exists removed_at timestamptz;
alter table reports add column if not exists removed_by uuid;
update reports set public_summary = coalesce(public_summary, description) where public_summary is null;
create index if not exists reports_city_status_idx on reports (city, status, occurred_on desc);
commit;
