-- Transporte de paciente e atendimento em casa: o ponto, o dia e a hora são os da casa de quem está doente.
-- Desde 04/11/2026 o site trava esses relatos ao receber; aqui, os que já estavam publicados.
-- E o caso sensível de serviço público ainda deixava sair, pela view, o dia em que foi resolvido (quem
-- relata costuma marcar no mesmo dia, e isso publicava o dia escondido), a hora e as fotos.

-- 1) a proteção fica travada na linha, como em 0009, 0019 e 0020
update reports
set sensitive_lock = true
where not sensitive_lock
  and area = 'saude'
  and (subtype = 'Transporte de paciente não veio' or detalhes->>'unidade' ~* 'domiciliar|paliativ');

-- Ameaça, extorsão e discriminação apontam a vítima; tráfico, facção e arma, quem relatou: entram como caso sensível
update reports
set sensitive_lock = true
where not sensitive_lock
  and subtype in ('Ameaça', 'Extorsão', 'Racismo', 'Injúria racial', 'LGBTfobia', 'Discriminação', 'Tráfico de drogas', 'Facção criminosa', 'Porte ilegal de arma');

-- 2) a view: a de 0020, com resolvido_em só no mês, sem a hora e sem fotos no caso sensível
create or replace view public_reports as
select
  id,
  city,
  category,
  subtype,
  -- lugar digitado à mão (um sítio) em crime ou queimada: o nome é a família de lá
  case when (sensitive or area = 'seguranca' or subtype = 'Queimada') and fora_da_lista
       then 'Outra localidade' else neighborhood end as neighborhood,
  regexp_replace(public_summary, '⟦[0-9]+⟧', '█████', 'g') as public_summary,
  case when sensitive then date_trunc('month', occurred_on)::date else occurred_on end as occurred_on,
  case when sensitive then null else period end as period,
  -- transporte escolar e falta de vaga: o ponto pode ser a parada da criança ou a casa da família
  round(lat::numeric, case when sensitive or category = 'educacao_transporte' or subtype = 'Falta de vaga em creche ou escola' or ((area in ('seguranca', 'agua', 'esgoto') or subtype = 'Queimada') and fora_da_lista) or subtype = 'Vazamento no hidrômetro' or detalhes->>'dentro' = 'Sim' then 2 else 3 end)::double precision as lat,
  round(lng::numeric, case when sensitive or category = 'educacao_transporte' or subtype = 'Falta de vaga em creche ou escola' or ((area in ('seguranca', 'agua', 'esgoto') or subtype = 'Queimada') and fora_da_lista) or subtype = 'Vazamento no hidrômetro' or detalhes->>'dentro' = 'Sim' then 2 else 3 end)::double precision as lng,
  sensitive,
  area,
  -- a hora não sai na saúde (a equipe do posto sabe quem reclamou), no lixo (o vizinho denunciado sabe quem olhava) nem
  -- em "só a minha casa" (a hora em que a pessoa estava em casa), na escola (a hora em que a criança espera), na repartição
  -- (quem atendia) nem no ambiente, salvo o fogo (som alto: a rotina do vizinho). Ver reports/route.ts
  case when area = 'seguranca' then '{}'::jsonb when sensitive or area in ('saude', 'limpeza', 'educacao', 'outros') or (area = 'ambiente' and subtype not in ('Queimada', 'Fumaça ou cheiro forte')) or detalhes->>'alcance' = 'Só a minha casa' or detalhes->>'dentro' = 'Sim' or subtype = 'Vazamento no hidrômetro' or (area in ('agua', 'esgoto') and fora_da_lista) then detalhes - 'hora' else detalhes end as detalhes,
  case when area = 'seguranca' then null else comunicado end as comunicado,
  case when area = 'seguranca' then null else ainda_acontece end as ainda_acontece,
  case when area = 'seguranca' then null when sensitive then date_trunc('month', resolvido_em)::date else resolvido_em end as resolvido_em,
  case when sensitive then '{}'::uuid[] else (select coalesce(array_agg(p.id order by p.ordem), '{}') from report_photos p where p.report_id = s.id and p.status = 'aprovada') end as fotos,
  (select count(*)::int from report_status_votes v where v.report_id = s.id and v.voto = 'resolvido') as votos_resolvido,
  (select count(*)::int from report_status_votes v where v.report_id = s.id and v.voto = 'aberto') as votos_aberto
from (
  select r.*,
         (r.sensitive_lock
          or r.category = 'sexual'
          or r.subtype in ('Feminicídio', 'Violência doméstica', 'Descumprimento de medida protetiva', 'Perseguição',
                           'Cárcere privado', 'Violência contra vulneráveis',
                           'Ameaça', 'Extorsão', 'Racismo', 'Injúria racial', 'LGBTfobia', 'Discriminação',
                           'Tráfico de drogas', 'Facção criminosa', 'Porte ilegal de arma')) as sensitive,
         not exists (select 1 from bairros_oficiais b where b.nome = r.neighborhood) as fora_da_lista
  from reports r
  where r.status = 'publicado'
) s;

-- create or replace pode perder as opções da view: reaplica a de 0014
alter view public_reports set (security_invoker = on);
revoke all on table public_reports from anon, authenticated;
