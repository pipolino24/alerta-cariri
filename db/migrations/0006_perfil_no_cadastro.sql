-- Perfil criado no cadastro, não só quando a pessoa abre /conta.
-- Sem isso o painel mostra "Pessoas · 0" mesmo com gente cadastrada,
-- e os relatos de quem está logado aparecem sem e-mail do autor.

create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (user_id, email, name, birth_date)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(new.raw_user_meta_data ->> 'birth_date', '')::date
  )
  on conflict (user_id) do nothing;
  return new;
exception when others then
  -- cadastro nunca pode falhar por causa do perfil; /conta ainda cria depois
  return new;
end $$;

drop trigger if exists criar_perfil_apos_cadastro on auth.users;
create trigger criar_perfil_apos_cadastro
  after insert on auth.users
  for each row execute function public.criar_perfil();

-- Quem já se cadastrou antes deste gatilho.
insert into profiles (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

-- Ordenação do painel: "Todos os relatos" e a aba Retidos ordenam por created_at.
create index if not exists reports_criado_idx on reports (created_at desc);
create index if not exists reports_status_criado_idx on reports (status, created_at desc);
