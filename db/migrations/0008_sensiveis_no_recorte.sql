-- Relatos sensíveis sumiam do mapa nos recortes curtos de data.
--
-- A view publica a data dos casos sensíveis arredondada para o dia 1º do mês, para
-- proteger a vítima. Só que a API filtrava "occurred_on between from and to" nessa
-- mesma coluna: um estupro do dia 27 vira 01, fica fora da janela "últimos 7 dias"
-- e desaparece do mapa. Medido em 29/10/2026: 6 relatos reais, 0 entregues.
--
-- A view passa a expor o próprio sinalizador que já calculava, para a API poder
-- comparar a janela com o MÊS quando o relato é sensível. Nada novo é revelado:
-- category e subtype já saem na view.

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
  select r.*, (r.category = 'sexual' or r.subtype in ('Feminicídio', 'Violência doméstica')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;
