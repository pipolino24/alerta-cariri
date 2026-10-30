-- O site fala com o banco só pelo servidor, como dono das tabelas. Nenhum acesso
-- pela API REST do Supabase, nem com a chave pública nem com usuário logado.
--
-- Hoje isso já é verdade em produção (testado: 401 em tudo). Esta migração deixa
-- escrito, para valer também em banco novo montado a partir do repositório, e
-- para tabela criada no futuro não nascer aberta.
revoke all on table reports, report_flags, profiles, admins, moderation_log, privacy_requests from anon, authenticated;
revoke all on table public_reports from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- A view passa a respeitar as permissões de quem consulta. O servidor consulta como
-- dono e nada muda; se um dia alguém conceder leitura nela por engano, quem não tem
-- acesso às tabelas de baixo continua sem ver nada.
alter view public_reports set (security_invoker = on);
