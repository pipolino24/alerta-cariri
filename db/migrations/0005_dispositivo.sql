-- Sinais do aparelho de quem envia (privado, só a administração vê).
begin;
alter table reports add column if not exists device jsonb;
alter table report_flags add column if not exists device jsonb;
alter table report_flags add column if not exists ip text;
commit;
