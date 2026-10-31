-- Função criada no futuro não nasce executável pela API pública do Supabase: o padrão do
-- Postgres dá EXECUTE a PUBLIC, e o revoke da 0014 (anon, authenticated) não cobria isso.
-- Não mexe nas funções que já existem (o gatilho de perfil do cadastro continua igual).
alter default privileges in schema public revoke execute on functions from public;
