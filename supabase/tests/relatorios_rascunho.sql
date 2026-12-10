-- Executar apenas numa base local descartável, depois das migrações:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/relatorios_rascunho.sql
begin;

create temporary table teste_rascunho (
  admin uuid not null default gen_random_uuid(),
  colaborador uuid not null default gen_random_uuid(),
  outro uuid not null default gen_random_uuid(),
  anterior uuid not null default gen_random_uuid(),
  relatorio uuid,
  primeiro uuid not null default gen_random_uuid(),
  segundo uuid not null default gen_random_uuid(),
  terceiro uuid not null default gen_random_uuid()
);
insert into teste_rascunho default values;
grant select, update on teste_rascunho to authenticated;

insert into auth.users (id, email, raw_app_meta_data)
select colaborador, colaborador::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from teste_rascunho
union all
select outro, outro::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from teste_rascunho
union all
select admin, admin::text || '@teste.invalid', '{"role":"admin"}'::jsonb from teste_rascunho;

insert into public.relatorios (id, colaborador_id, data, estado, semaforo, semaforo_motivo, submetido_em)
select anterior, colaborador, (now() at time zone 'Africa/Luanda')::date - 1, 'submetido', 'verde', 'Teste', now()
from teste_rascunho;
insert into public.tarefas_top3 (id, relatorio_id, posicao, tarefa, resultado_esperado)
select primeiro, anterior, 1, 'Primeiro', 'Concluído' from teste_rascunho
union all
select segundo, anterior, 2, 'Segundo', 'Concluído' from teste_rascunho
union all
select terceiro, anterior, 3, 'Terceiro', 'Concluído' from teste_rascunho;

select set_config('request.jwt.claim.sub', colaborador::text, true) from teste_rascunho;
set local role authenticated;
update teste_rascunho set relatorio = public.relatorios_iniciar();

do $$
declare
  id_relatorio uuid := (select relatorio from teste_rascunho);
  dados jsonb;
  alterados jsonb;
  versao integer;
begin
  if public.relatorios_iniciar() <> id_relatorio then
    raise exception 'Falha: não retomou o rascunho do dia.';
  end if;
  if (select count(*) from public.relatorio_pendentes_ontem where relatorio_id = id_relatorio) <> 3 then
    raise exception 'Falha: não carregou os três pendentes do relatório anterior.';
  end if;

  select jsonb_build_object(
    'pendentes', jsonb_agg(jsonb_build_object(
      'id', id, 'estado', 'feito', 'motivo', '', 'tipoCausa', '', 'novaData', '',
      'precisaDo', null, 'precisaDoDetalhe', '', 'incluirTop3', true
    )), 'resultados', jsonb_build_array(jsonb_build_object('descricao', 'Resultado', 'valor', '')),
    'abertos', '[]'::jsonb, 'bloqueios', '[]'::jsonb,
    'top3', jsonb_build_array(
      jsonb_build_object('tarefa', 'A', 'resultadoEsperado', 'A concluído', 'origemId', ''),
      jsonb_build_object('tarefa', 'B', 'resultadoEsperado', 'B concluído', 'origemId', ''),
      jsonb_build_object('tarefa', 'C', 'resultadoEsperado', 'C concluído', 'origemId', '')
    ), 'resumoTexto', 'Resumo'
  ) into dados from public.relatorio_pendentes_ontem where relatorio_id = id_relatorio;

  versao := public.relatorios_guardar_rascunho(id_relatorio, 0, dados);
  if versao <> 1 then raise exception 'Falha: versão incorrecta.'; end if;
  begin
    perform public.relatorios_guardar_rascunho(id_relatorio, 0, dados);
    raise exception 'Falha: uma versão desactualizada foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%noutra janela%' then raise; end if;
  end;
  alterados := jsonb_set(dados, '{top3,0,origemId}', to_jsonb((select primeiro::text from teste_rascunho)));
  begin
    perform public.relatorios_guardar_rascunho(id_relatorio, 1, alterados);
    raise exception 'Falha: uma continuação inválida foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%continuação%' then raise; end if;
  end;
  if (select count(*) from public.tarefas_top3 where relatorio_id = id_relatorio) <> 3
     or (select r.versao from public.relatorios r where r.id = id_relatorio) <> 1 then
    raise exception 'Falha: o rascunho foi parcialmente alterado após erro.';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', outro::text, true) from teste_rascunho;
do $$
begin
  begin
    perform public.relatorios_guardar_rascunho((select relatorio from teste_rascunho), 1, '{}'::jsonb);
    raise exception 'Falha: outro colaborador conseguiu guardar o relatório.';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', colaborador::text, true) from teste_rascunho;
do $$
begin
  begin
    perform public.relatorios_equipa();
    raise exception 'Falha: colaborador conseguiu consultar a equipa.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.relatorios_submeter_versao((select relatorio from teste_rascunho), 0, 'Resumo');
    raise exception 'Falha: foi possível submeter uma versão desactualizada.';
  exception when raise_exception then
    if sqlerrm not like '%noutra janela%' then raise; end if;
  end;
  begin
    perform public.relatorios_actualizar_perfil((select outro from teste_rascunho), 'Direcção', true);
    raise exception 'Falha: colaborador conseguiu alterar outro perfil.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select public.relatorios_submeter_versao(relatorio, 1, 'Resumo') from teste_rascunho;
do $$
begin
  begin
    perform public.relatorios_guardar_rascunho((select relatorio from teste_rascunho), 1, '{}'::jsonb);
    raise exception 'Falha: foi possível guardar um relatório submetido.';
  exception when raise_exception then
    if sqlerrm not like '%já foi submetido%' then raise; end if;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', admin::text, true) from teste_rascunho;
select public.relatorios_actualizar_perfil(outro, 'Comercial', false) from teste_rascunho;
do $$
begin
  if not exists (
    select 1 from public.relatorios_equipa()
    where user_id = (select outro from teste_rascunho) and funcao = 'Comercial' and not activo
      and email = (select outro::text || '@teste.invalid' from teste_rascunho)
  ) then raise exception 'Falha: a actualização do perfil não foi guardada.'; end if;
end;
$$;
rollback;
