-- Executar apenas numa base local descartável, depois das migrações:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/projecto_numeracao.sql
begin;

create temporary table projecto_numeracao_teste (
  actor uuid not null default gen_random_uuid(),
  cliente uuid not null default gen_random_uuid(),
  ano integer not null default extract(year from now() at time zone 'Africa/Luanda')
);
insert into projecto_numeracao_teste default values;
grant select on projecto_numeracao_teste to authenticated;

insert into auth.users (id, email, raw_app_meta_data)
select actor, actor::text || '@teste.invalid', '{"role":"admin"}'::jsonb from projecto_numeracao_teste;
insert into public.staff_profiles (user_id, display_name)
select actor, 'Administrador de teste' from projecto_numeracao_teste;
insert into public.crm_contacts (id, contact_type, name)
select cliente, 'person', 'Cliente de teste' from projecto_numeracao_teste;

do $$
begin
  if exists (
    select 1 from public.projectos p, projecto_numeracao_teste t
    where p.codigo like 'KG-PRJ-' || t.ano::text || '-%'
  ) then
    raise exception 'O teste requer uma base descartável sem projectos do ano actual.';
  end if;
end;
$$;

delete from public.projecto_numeracao where ano = (select ano from projecto_numeracao_teste);
select set_config('request.jwt.claim.sub', actor::text, true) from projecto_numeracao_teste;
set local role authenticated;
do $$
declare
  t projecto_numeracao_teste%rowtype;
  projecto uuid;
begin
  select * into t from projecto_numeracao_teste;
  projecto := public.projecto_criar(t.cliente, t.actor, t.actor);
  if not exists (select 1 from public.projectos p where p.id = projecto and p.codigo = 'KG-PRJ-' || t.ano::text || '-001') then
    raise exception 'O primeiro projecto do ano não recebeu o código esperado.';
  end if;
end;
$$;
reset role;

delete from public.projecto_numeracao where ano = (select ano from projecto_numeracao_teste);
insert into public.projectos (codigo, cliente_id, gestor_id, patrocinador_id, criado_por)
select 'KG-PRJ-' || ano::text || '-' || sufixo, cliente, actor, actor, actor
from projecto_numeracao_teste cross join (values ('1000'), ('ignorar')) s(sufixo);

set local role authenticated;
do $$
declare
  t projecto_numeracao_teste%rowtype;
  projecto uuid;
begin
  select * into t from projecto_numeracao_teste;
  projecto := public.projecto_criar(t.cliente, t.actor, t.actor);
  if not exists (select 1 from public.projectos p where p.id = projecto and p.codigo = 'KG-PRJ-' || t.ano::text || '-1001')
    or not exists (select 1 from public.projecto_eventos e where e.projecto_id = projecto and e.tipo = 'criado') then
    raise exception 'O contador em falta não foi reconciliado com os projectos existentes.';
  end if;
end;
$$;
reset role;

update public.projecto_numeracao set ultimo = 1 where ano = (select ano from projecto_numeracao_teste);
set local role authenticated;
do $$
declare
  t projecto_numeracao_teste%rowtype;
  projecto uuid;
begin
  select * into t from projecto_numeracao_teste;
  projecto := public.projecto_criar(t.cliente, t.actor, t.actor);
  if not exists (select 1 from public.projectos p where p.id = projecto and p.codigo = 'KG-PRJ-' || t.ano::text || '-1002') then
    raise exception 'O contador desactualizado não foi reconciliado.';
  end if;
end;
$$;
reset role;

update public.projecto_numeracao set ultimo = 1200 where ano = (select ano from projecto_numeracao_teste);
set local role authenticated;
do $$
declare
  t projecto_numeracao_teste%rowtype;
  projecto uuid;
begin
  select * into t from projecto_numeracao_teste;
  projecto := public.projecto_criar(t.cliente, t.actor, t.actor);
  if not exists (select 1 from public.projectos p where p.id = projecto and p.codigo = 'KG-PRJ-' || t.ano::text || '-1201') then
    raise exception 'O contador avançado não foi preservado.';
  end if;
end;
$$;
rollback;
