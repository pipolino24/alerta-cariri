-- A proteção de caso sensível não pode sumir por um clique de reclassificação.
--
-- Hoje "sensível" é calculado da categoria/tipo ATUAL. Um admin que troque
-- "Feminicídio" por "Agressão" move o ponto público de ~1,1 km para ~110 m e
-- revela o dia exato, sem aviso nenhum. Medido num relato real do banco.
--
-- A partir daqui a proteção fica marcada na linha e só sai por ação deliberada:
-- reclassificar pode ACRESCENTAR proteção, nunca tirar.

alter table reports add column if not exists sensitive_lock boolean not null default false;

-- Quem já está protegido pela regra continua protegido para sempre.
update reports
set sensitive_lock = true
where not sensitive_lock
  and (category = 'sexual' or subtype in ('Feminicídio', 'Violência doméstica'));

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
  sensitive
from (
  select r.*,
         (r.sensitive_lock
          or r.category = 'sexual'
          or r.subtype in ('Feminicídio', 'Violência doméstica')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;
