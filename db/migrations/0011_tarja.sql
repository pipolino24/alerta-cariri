-- Tarja de censura, no estilo de documento oficial com trecho apagado.
--
-- O admin seleciona um trecho no painel e censura. No texto público o trecho é
-- SUBSTITUÍDO por uma marca ⟦n⟧, e a view troca a marca por █████. O trecho
-- original não existe no que sai para o navegador: nem no HTML, nem no JSON da
-- API, nem no console. Tarja desenhada por cima do texto vaza pelo inspetor;
-- esta não, porque não há texto embaixo.
--
-- A tarja tem tamanho fixo. Uma tarja do tamanho da palavra apagada denuncia o
-- tamanho do nome, que é o vazamento clássico de documento mal censurado.
--
-- O que foi apagado fica em `redactions`, visível só no painel, para o admin
-- saber o que censurou e poder desfazer.

alter table reports add column if not exists redactions jsonb not null default '[]'::jsonb;

comment on column reports.redactions is
  'trechos censurados do texto público: [{n, texto, em, por}]. ⟦n⟧ no public_summary aponta para o item n. Só o painel lê.';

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
  sensitive
from (
  select r.*,
         (r.sensitive_lock
          or r.category = 'sexual'
          or r.subtype in ('Feminicídio', 'Violência doméstica')) as sensitive
  from reports r
  where r.status = 'publicado'
) s;
