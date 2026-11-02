-- No máximo 4 fotos por relato, garantido pelo banco: pedidos em paralelo com a mesma
-- chave calculavam a mesma ordem e passavam juntos do limite. Com o índice único, o
-- segundo recebe erro; com o check, não existe a quinta foto.
create unique index if not exists report_photos_ordem on report_photos (report_id, ordem);
alter table report_photos drop constraint if exists report_photos_ordem_max;
alter table report_photos add constraint report_photos_ordem_max check (ordem between 0 and 3);
