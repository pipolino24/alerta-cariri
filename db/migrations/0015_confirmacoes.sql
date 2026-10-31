-- "Também sei de algo parecido aqui": confirmação anônima de um relato publicado.
-- Uma por conexão (hash do IP, o mesmo das denúncias) por relato. O número aparece
-- na ficha do mapa e no painel; não muda o tamanho nem o destaque do ponto.
-- Casos sensíveis não recebem confirmação (a rota recusa).
create table if not exists report_confirmations (
  report_id  uuid not null references reports(id) on delete cascade,
  ip_hash    text not null,
  created_at timestamptz not null default now(),
  primary key (report_id, ip_hash)
);

alter table report_confirmations enable row level security;
revoke all on table report_confirmations from anon, authenticated;
