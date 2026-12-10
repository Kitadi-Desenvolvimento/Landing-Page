-- Executar apenas numa base local descartável, depois das migrações:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/relatorios_rls.sql
-- Todos os dados de teste são revertidos no fim da transacção.
begin;

create temporary table relatorios_teste_ids (
  admin_id uuid not null default gen_random_uuid(),
  colaborador_id uuid not null default gen_random_uuid(),
  outro_id uuid not null default gen_random_uuid(),
  relatorio_id uuid not null default gen_random_uuid(),
  anterior_id uuid not null default gen_random_uuid(),
  tarefa_id uuid not null default gen_random_uuid()
);
insert into relatorios_teste_ids default values;
grant select on relatorios_teste_ids to authenticated;

insert into auth.users (id, email, raw_app_meta_data)
select admin_id, admin_id::text || '@teste.invalid', '{"role":"admin"}'::jsonb from relatorios_teste_ids
union all
select colaborador_id, colaborador_id::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from relatorios_teste_ids
union all
select outro_id, outro_id::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from relatorios_teste_ids;

insert into public.relatorios (id, colaborador_id, data, estado, semaforo, semaforo_motivo, submetido_em)
select anterior_id, colaborador_id, (now() at time zone 'Africa/Luanda')::date - 1,
  'submetido', 'verde', 'Teste', now()
from relatorios_teste_ids;
insert into public.tarefas_top3 (id, relatorio_id, posicao, tarefa, resultado_esperado)
select tarefa_id, anterior_id, 1, 'Tarefa de teste', 'Resultado de teste'
from relatorios_teste_ids;

select set_config('request.jwt.claim.sub', colaborador_id::text, true) from relatorios_teste_ids;
set local role authenticated;

insert into public.relatorios (id, colaborador_id, data)
select relatorio_id, colaborador_id, (now() at time zone 'Africa/Luanda')::date
from relatorios_teste_ids;
insert into public.relatorio_pendentes_ontem (
  relatorio_id, top3_id, estado, motivo, tipo_causa, nova_data, precisa_do
)
select relatorio_id, tarefa_id, 'nao_feito', 'Motivo de teste', 'outro',
  (now() at time zone 'Africa/Luanda')::date, false
from relatorios_teste_ids;

do $$
begin
  begin
    insert into public.relatorios (colaborador_id, data)
    select outro_id, (now() at time zone 'Africa/Luanda')::date from relatorios_teste_ids;
    raise exception 'Falha: foi possível criar um relatório para outro colaborador.';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.relatorios set estado = 'submetido'
    where id = (select relatorio_id from relatorios_teste_ids);
    raise exception 'Falha: foi possível submeter directamente, sem a função transaccional.';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.relatorios_encerrar_pendente((select tarefa_id from relatorios_teste_ids));
    raise exception 'Falha: um colaborador consegue encerrar pendentes da Direcção.';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', outro_id::text, true) from relatorios_teste_ids;
do $$
begin
  if exists (select 1 from public.relatorios where id = (select relatorio_id from relatorios_teste_ids)) then
    raise exception 'Falha: outro colaborador consegue ler o relatório.';
  end if;
  if exists (select 1 from public.relatorio_pendentes_ontem where relatorio_id = (select relatorio_id from relatorios_teste_ids)) then
    raise exception 'Falha: outro colaborador consegue ler os dados do relatório.';
  end if;
  if exists (select 1 from public.pendentes_em_aberto) then
    raise exception 'Falha: outro colaborador consegue aceder à view da Direcção.';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', admin_id::text, true) from relatorios_teste_ids;
do $$
begin
  if not exists (select 1 from public.relatorios where id = (select relatorio_id from relatorios_teste_ids)) then
    raise exception 'Falha: a Direcção não consegue ler o relatório.';
  end if;
end;
$$;

reset role;
update public.relatorios
set estado = 'submetido', semaforo = 'verde', semaforo_motivo = 'Teste', submetido_em = now()
where id = (select relatorio_id from relatorios_teste_ids);
update public.tarefas_top3 set estado_final = 'nao_feito'
where id = (select tarefa_id from relatorios_teste_ids);
select set_config('request.jwt.claim.sub', admin_id::text, true) from relatorios_teste_ids;
set local role authenticated;
do $$
begin
  if not exists (select 1 from public.pendentes_em_aberto where top3_id = (select tarefa_id from relatorios_teste_ids)) then
    raise exception 'Falha: o pendente não aparece para a Direcção.';
  end if;
  perform public.relatorios_encerrar_pendente((select tarefa_id from relatorios_teste_ids));
  if exists (select 1 from public.pendentes_em_aberto where top3_id = (select tarefa_id from relatorios_teste_ids)) then
    raise exception 'Falha: o pendente continua aberto depois do encerramento.';
  end if;
end;
$$;
reset role;
select set_config('request.jwt.claim.sub', colaborador_id::text, true) from relatorios_teste_ids;
set local role authenticated;
do $$
begin
  update public.relatorios set resumo_texto = 'Alteração não permitida'
  where id = (select relatorio_id from relatorios_teste_ids);
  if found then
    raise exception 'Falha: o proprietário consegue alterar um relatório submetido.';
  end if;
  if not exists (select 1 from public.relatorios where id = (select relatorio_id from relatorios_teste_ids)) then
    raise exception 'Falha: o proprietário não consegue consultar o histórico submetido.';
  end if;
  update public.relatorio_pendentes_ontem set motivo = 'Alteração não permitida'
  where relatorio_id = (select relatorio_id from relatorios_teste_ids);
  if found then
    raise exception 'Falha: o proprietário consegue alterar os dados de um relatório submetido.';
  end if;
end;
$$;

rollback;
