-- Caso sensível com o lugar digitado à mão ("Outro lugar…": um sítio, uma vila) publicava o nome como
-- foi escrito. Com o tipo do crime e o mês, o nome de um sítio aponta para poucas casas e desfaz o ponto
-- de ~1,1 km. Agora, no caso sensível, só bairro da lista sai pelo nome; o resto vira "Outra localidade".
-- E cárcere privado e violência contra vulneráveis (idoso, criança, pessoa com deficiência) entram nos
-- casos sensíveis: acontecem quase sempre em casa, como a violência doméstica.

-- 1) os bairros da lista (lib/bairros.ts; scripts/check-servicos.ts confere que são os mesmos)
create table if not exists bairros_oficiais (nome text primary key);
insert into bairros_oficiais (nome) values
  ('Alto da Penha'),
  ('Baixio das Palmeiras'),
  ('Barro Branco'),
  ('Batateiras'),
  ('Belmonte'),
  ('Cacimbas'),
  ('Campo Alegre'),
  ('Centro'),
  ('Franciscanos'),
  ('Gisélia Pinheiro'),
  ('Grangeiro'),
  ('Independência'),
  ('José Araújo'),
  ('Lameiro'),
  ('Lobo'),
  ('Mirandão'),
  ('Muriti'),
  ('Novo Crato'),
  ('Novo Horizonte'),
  ('Ossian Araripe'),
  ('Palmeiral'),
  ('Parque Granjeiro'),
  ('Parque Recreio'),
  ('Pimenta'),
  ('Pinto Madeira'),
  ('Santa Luzia'),
  ('Santa Rosa'),
  ('São Bento'),
  ('São Miguel'),
  ('Seminário'),
  ('Sossego'),
  ('Vila Alta'),
  ('Vila Lobo'),
  ('Zacarias Gonçalves')
on conflict do nothing;
alter table bairros_oficiais enable row level security;
revoke all on table bairros_oficiais from anon, authenticated;

-- 2) a proteção fica travada na linha, como em 0009 e 0019
update reports
set sensitive_lock = true
where not sensitive_lock
  and subtype in ('Cárcere privado', 'Violência contra vulneráveis');

-- 3) a view: a de 0019, com o bairro generalizado e a lista nova (a mesma de SUBTIPOS_SENSIVEIS_SQL)
create or replace view public_reports as
select
  id,
  city,
  category,
  subtype,
  case when sensitive and not exists (select 1 from bairros_oficiais b where b.nome = s.neighborhood)
       then 'Outra localidade' else neighborhood end as neighborhood,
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
          or r.subtype in ('Feminicídio', 'Violência doméstica', 'Descumprimento de medida protetiva', 'Perseguição',
                           'Cárcere privado', 'Violência contra vulneráveis')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;

-- create or replace pode perder as opções da view: reaplica a de 0014
alter view public_reports set (security_invoker = on);
revoke all on table public_reports from anon, authenticated;
