-- Descumprimento de medida protetiva e perseguição (stalking) passam a ser caso sensível, como a
-- violência doméstica: no mapa público, só o mês, sem período e o ponto a ~1,1 km. Publicados com o
-- dia e o ponto de ~110 m, mostravam onde a vítima mora e a rotina dela.
--
-- 1) a proteção fica travada na linha (sensitive_lock), como em 0009: reclassificar não tira
update reports
set sensitive_lock = true
where not sensitive_lock
  and subtype in ('Descumprimento de medida protetiva', 'Perseguição');

-- 2) a view usa a lista nova (a mesma de lib/categories.ts, SUBTIPOS_SENSIVEIS_SQL)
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
          or r.subtype in ('Feminicídio', 'Violência doméstica', 'Descumprimento de medida protetiva', 'Perseguição')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;

-- create or replace pode perder as opções da view: reaplica a de 0014
alter view public_reports set (security_invoker = on);
revoke all on table public_reports from anon, authenticated;
