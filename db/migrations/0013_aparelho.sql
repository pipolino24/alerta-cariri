-- Identificador do aparelho: resumo dos sinais estáveis do navegador, para ligar
-- relatos do mesmo aparelho que chegaram por IPs diferentes (troca de rede, VPN).
-- É derivado do que já se coleta; fica só para o painel e sai no expurgo de 12 meses.
alter table reports add column if not exists device_hash text;
alter table report_flags add column if not exists device_hash text;
create index if not exists reports_aparelho_idx on reports (device_hash) where device_hash is not null;
create index if not exists report_flags_aparelho_idx on report_flags (device_hash) where device_hash is not null;
