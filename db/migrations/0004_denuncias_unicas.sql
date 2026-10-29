-- Uma denúncia aberta por IP por relato. Sem isso, pedidos simultâneos do mesmo IP
-- passam juntos pela checagem e derrubam um relato verdadeiro sozinhos.
begin;

-- Limpa duplicatas já existentes, mantendo a denúncia mais antiga de cada IP.
delete from report_flags f
using report_flags g
where f.report_id = g.report_id
  and f.ip_hash is not distinct from g.ip_hash
  and f.resolved_at is null and g.resolved_at is null
  and f.created_at > g.created_at;

create unique index if not exists report_flags_um_por_ip
  on report_flags (report_id, ip_hash)
  where resolved_at is null;

commit;
