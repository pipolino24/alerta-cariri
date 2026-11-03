-- Verificação das regras de privacidade da view pública. Roda em transação e desfaz tudo.
\set ON_ERROR_STOP on
begin;
insert into reports (protocol, category, subtype, occurred_on, period, neighborhood, lat, lng, description, relation, status) values
  ('AC-CHK-PEND', 'patrimonio', 'Furto', '2026-03-15', 'noite', 'Centro', -7.2335123, -39.4097456, 'relato retido de teste', 'vitima', 'retido'),
  ('AC-CHK-REJ',  'patrimonio', 'Furto', '2026-03-15', 'noite', 'Centro', -7.2335123, -39.4097456, 'relato removido de teste', 'vitima', 'removido'),
  ('AC-CHK-OK',   'patrimonio', 'Furto', '2026-03-15', 'noite', 'Centro', -7.2335123, -39.4097456, 'relato publicado de teste', 'vitima', 'publicado'),
  ('AC-CHK-SENS', 'sexual', 'Importunação sexual', '2026-03-15', 'noite', 'Centro', -7.2335123, -39.4097456, 'relato sensível de teste', 'vitima', 'publicado'),
  ('AC-CHK-VD',   'pessoa', 'Violência doméstica', '2026-03-15', 'noite', 'Centro', -7.2335123, -39.4097456, 'relato sensível de teste', 'vitima', 'publicado');
do $$
begin
  assert not exists (select 1 from public_reports p join reports r using (id) where r.status <> 'publicado'),
    'view expõe relato não publicado';
  assert (select count(*) from public_reports p join reports r using (id) where r.protocol like 'AC-CHK-%') = 3,
    'view deveria conter exatamente os 3 publicados de teste';
  assert not exists (select 1 from public_reports where lat::numeric <> round(lat::numeric, 3) or lng::numeric <> round(lng::numeric, 3)),
    'coordenada pública com precisão acima de 3 casas';
  assert not exists (
    select 1 from public_reports
    where (category = 'sexual' or subtype in ('Feminicídio','Violência doméstica','Descumprimento de medida protetiva','Perseguição'))
      and (lat::numeric <> round(lat::numeric, 2) or lng::numeric <> round(lng::numeric, 2)
           or extract(day from occurred_on) <> 1 or period is not null)),
    'relato sensível publicado com precisão indevida';
  assert not exists (
    select 1 from information_schema.columns
    where table_name = 'public_reports' and column_name in ('description','moderation_note','protocol','created_at','cep','filter_issues','removed_reason','user_id','ip','ip_hash','device','detalhes_privados','fotos_token','fotos_token_ate','police_report','redactions')),
    'view expõe coluna privada';
  -- foto só aparece aprovada; detalhe e "comunicado" de segurança nunca saem por relato
  assert not exists (
    select 1 from public_reports p, unnest(p.fotos) f join report_photos ph on ph.id = f where ph.status <> 'aprovada'),
    'view expõe foto não aprovada';
  assert not exists (select 1 from public_reports where area = 'seguranca' and (detalhes <> '{}'::jsonb or comunicado is not null)),
    'view expõe detalhe ou comunicação de relato de segurança';
  raise notice 'check.sql: ok';
end $$;
rollback;
