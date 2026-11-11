-- Ônibus que não passou num sítio: o nome do sítio virava pública (vira "Outra localidade"). Saúde: o turno sai como "dia";
-- atendimento em casa e ponto de apoio ficam sensíveis pela própria view, não só pela trava do envio.
create or replace view public_reports as
select
  id,
  city,
  category,
  subtype,
  -- lugar digitado à mão (um sítio) em crime, queimada, som alto, fumaça, transporte escolar, vaga ou na casa de alguém: o nome é a família de lá
  case when (area = 'saude' and sensitive) or ((sensitive or area = 'seguranca' or subtype in ('Queimada', 'Som alto recorrente', 'Fumaça ou cheiro forte', 'Corte de árvore irregular', 'Ocupação de área protegida', 'Animal abandonado', 'Veículo abandonado', 'Ônibus ou topic não passou') or category = 'educacao_transporte' or subtype = 'Falta de vaga em creche ou escola' or subtype = 'Vazamento no hidrômetro' or detalhes->>'dentro' = 'Sim' or detalhes->>'alcance' = 'Só a minha casa' or detalhes->>'vizinhos' = 'Não' or (area = 'saude' and detalhes->>'unidade' is null) or category = 'limpeza_descarte' or (category = 'educacao_ensino' and coalesce(detalhes->>'escola', '') = '') or area in ('ambiente', 'outros')) and fora_da_lista)
       then 'Outra localidade' else neighborhood end as neighborhood,
  case when sensitive then null else regexp_replace(public_summary, '⟦[0-9]+⟧', '█████', 'g') end as public_summary,
  case when sensitive then date_trunc('month', occurred_on)::date else occurred_on end as occurred_on,
  -- na saúde, o turno com o posto e o dia diz à equipe quem foi (a ficha já não mostra): sai só "dia"
  case when sensitive then null when area = 'saude' then 'dia' else period end as period,
  -- transporte escolar e falta de vaga: o ponto pode ser a parada da criança ou a casa da família
  round(lat::numeric, case when (area = 'saude' or fora_da_lista) and sensitive then 1 when sensitive or subtype in ('Som alto recorrente', 'Perturbação do sossego', 'Maus-tratos a animais', 'Arrombamento', 'Agressão', 'Atropelamento', 'Corte de árvore irregular', 'Ocupação de área protegida') or category = 'educacao_transporte' or subtype = 'Falta de vaga em creche ou escola' or ((area in ('seguranca', 'agua', 'esgoto', 'iluminacao', 'limpeza', 'ambiente', 'outros') or subtype in ('Queimada', 'Som alto recorrente', 'Fumaça ou cheiro forte', 'Corte de árvore irregular', 'Ocupação de área protegida', 'Animal abandonado', 'Veículo abandonado', 'Ônibus ou topic não passou')) and fora_da_lista) or subtype = 'Vazamento no hidrômetro' or detalhes->>'dentro' = 'Sim' or detalhes->>'alcance' = 'Só a minha casa' or detalhes->>'vizinhos' = 'Não' or (area = 'saude' and detalhes->>'unidade' is null) then 2 else 3 end)::double precision as lat,
  round(lng::numeric, case when (area = 'saude' or fora_da_lista) and sensitive then 1 when sensitive or subtype in ('Som alto recorrente', 'Perturbação do sossego', 'Maus-tratos a animais', 'Arrombamento', 'Agressão', 'Atropelamento', 'Corte de árvore irregular', 'Ocupação de área protegida') or category = 'educacao_transporte' or subtype = 'Falta de vaga em creche ou escola' or ((area in ('seguranca', 'agua', 'esgoto', 'iluminacao', 'limpeza', 'ambiente', 'outros') or subtype in ('Queimada', 'Som alto recorrente', 'Fumaça ou cheiro forte', 'Corte de árvore irregular', 'Ocupação de área protegida', 'Animal abandonado', 'Veículo abandonado', 'Ônibus ou topic não passou')) and fora_da_lista) or subtype = 'Vazamento no hidrômetro' or detalhes->>'dentro' = 'Sim' or detalhes->>'alcance' = 'Só a minha casa' or detalhes->>'vizinhos' = 'Não' or (area = 'saude' and detalhes->>'unidade' is null) then 2 else 3 end)::double precision as lng,
  sensitive,
  area,
  -- a hora não sai na saúde (a equipe do posto sabe quem reclamou), no lixo (o vizinho denunciado sabe quem olhava) nem
  -- em "só a minha casa" (a hora em que a pessoa estava em casa), na escola (a hora em que a criança espera), na repartição
  -- (quem atendia), na obra (o mestre de obras sabe quem estava lá), no ambiente, salvo o fogo (som alto: a rotina do vizinho), na rua, salvo ônibus, nem no poste ("plaqueta 10432, 23h40" é quem chegou em casa), salvo queda de energia. Ver reports/route.ts
  case when area = 'seguranca' or (area = 'saude' and sensitive) then '{}'::jsonb when sensitive or area in ('saude', 'limpeza', 'educacao', 'outros', 'obras') or (area = 'ambiente' and (subtype not in ('Queimada', 'Fumaça ou cheiro forte') or fora_da_lista)) or detalhes->>'alcance' = 'Só a minha casa' or detalhes->>'vizinhos' = 'Não' or detalhes->>'dentro' = 'Sim' or subtype = 'Vazamento no hidrômetro' or (area in ('agua', 'esgoto') and fora_da_lista) or (area = 'ruas' and (subtype <> 'Ônibus ou topic não passou' or fora_da_lista)) or (area = 'iluminacao' and (subtype not in ('Falta de energia', 'Energia oscilando') or fora_da_lista)) then (detalhes - 'hora') - (case when area = 'iluminacao' and fora_da_lista then 'plaqueta' else '' end) else detalhes end as detalhes,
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
                           'Tráfico de drogas', 'Facção criminosa', 'Porte ilegal de arma', 'Homicídio', 'Tentativa de homicídio')
          -- atendimento em casa e transporte de paciente: a trava do envio (0021) também na view, para linha que entrou sem ela
          or (r.area = 'saude' and (r.subtype = 'Transporte de paciente não veio' or coalesce(r.detalhes->>'unidade', '') ~* 'domiciliar|paliativ|ponto de apoio'))) as sensitive,
         not exists (select 1 from bairros_oficiais b where b.nome = r.neighborhood) as fora_da_lista
  from reports r
  where r.status = 'publicado'
) s;

-- create or replace pode perder as opções da view: reaplica a de 0014
alter view public_reports set (security_invoker = on);
revoke all on table public_reports from anon, authenticated;
