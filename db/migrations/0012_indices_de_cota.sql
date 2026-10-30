-- As cotas por IP passaram a ser contadas no banco (valem entre instâncias da
-- Vercel). Sem índice, cada envio faria uma varredura da tabela inteira.
create index if not exists reports_cota_idx on reports (ip_hash, created_at desc);
create index if not exists report_flags_cota_idx on report_flags (ip_hash, created_at desc);
create index if not exists privacy_requests_cota_idx on privacy_requests (ip, created_at desc);
