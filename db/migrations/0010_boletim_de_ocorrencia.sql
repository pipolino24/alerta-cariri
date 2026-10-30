-- "Você registrou boletim de ocorrência?"
--
-- É o campo que permite medir subnotificação: o percentual de relatos que nunca
-- viraram registro policial. Por definição isso não existe em nenhuma fonte
-- oficial, porque o que não foi registrado não está no banco da polícia.
-- O IBGE estima ~60% de subnotificação para crime patrimonial em grandes centros;
-- com este campo o projeto mede o número do Crato em vez de citar o de fora.
--
-- A resposta NÃO vai para o mapa. Sai só agregada, em percentual.

alter table reports add column if not exists police_report text
  check (police_report in ('sim', 'nao', 'nao_sei'));

comment on column reports.police_report is
  'registrou BO? sim/nao/nao_sei. Nunca publicado por relato; só no agregado de subnotificação';

-- O agregado roda a cada visita à seção de números; sem índice seria varredura completa.
create index if not exists reports_boletim_idx
  on reports (occurred_on, police_report) where status = 'publicado';
