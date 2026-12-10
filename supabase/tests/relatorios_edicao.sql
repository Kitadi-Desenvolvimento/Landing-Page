-- Executar apenas numa base local descartável, depois de todas as migrações.
begin;

create temporary table teste_edicao (
  autor uuid not null default gen_random_uuid(),
  outro uuid not null default gen_random_uuid(),
  administrador uuid not null default gen_random_uuid(),
  anterior uuid not null default gen_random_uuid(),
  actual uuid not null default gen_random_uuid(),
  posterior uuid not null default gen_random_uuid(),
  tarefa_anterior uuid not null default gen_random_uuid(),
  pendente uuid not null default gen_random_uuid(),
  dados jsonb
);
insert into teste_edicao default values;
grant select, update on teste_edicao to authenticated;

insert into auth.users (id, email, raw_app_meta_data)
select autor, autor::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from teste_edicao
union all
select outro, outro::text || '@teste.invalid', '{"role":"collaborator"}'::jsonb from teste_edicao
union all
select administrador, administrador::text || '@teste.invalid', '{"role":"admin"}'::jsonb from teste_edicao;

insert into public.relatorios (id, colaborador_id, data, estado, semaforo, semaforo_motivo, submetido_em, resumo_texto)
select anterior, autor, (now() at time zone 'Africa/Luanda')::date - 1, 'submetido', 'verde', 'Teste', now(), 'Anterior' from teste_edicao;
insert into public.tarefas_top3 (id, relatorio_id, posicao, tarefa, resultado_esperado, estado_final, encerrado)
select tarefa_anterior, anterior, 1, 'Tarefa anterior', 'Concluída', 'feito', true from teste_edicao
union all
select gen_random_uuid(), anterior, 2, 'Anterior 2', 'Concluída', 'feito', false from teste_edicao
union all
select gen_random_uuid(), anterior, 3, 'Anterior 3', 'Concluída', 'feito', false from teste_edicao;
insert into public.relatorios (id, colaborador_id, data, estado, semaforo, semaforo_motivo, submetido_em, resumo_texto)
select actual, autor, (now() at time zone 'Africa/Luanda')::date, 'submetido', 'verde', 'Teste', now() - interval '1 hour', 'Original' from teste_edicao;
insert into public.relatorio_pendentes_ontem (id, relatorio_id, top3_id, estado)
select pendente, actual, tarefa_anterior, 'feito' from teste_edicao;
insert into public.relatorio_pendentes_ontem (relatorio_id, top3_id, estado)
select e.actual, t.id, 'feito' from teste_edicao e join public.tarefas_top3 t on t.relatorio_id = e.anterior and t.id <> e.tarefa_anterior;
insert into public.tarefas_top3 (relatorio_id, posicao, tarefa, resultado_esperado)
select actual, 1, 'Original 1', 'Resultado 1' from teste_edicao
union all select actual, 2, 'Original 2', 'Resultado 2' from teste_edicao
union all select actual, 3, 'Original 3', 'Resultado 3' from teste_edicao;
insert into public.relatorio_resultados (relatorio_id, posicao, descricao)
select actual, 1, 'Resultado original' from teste_edicao;

update teste_edicao e set dados = jsonb_build_object(
  'pendentes', (select jsonb_agg(jsonb_build_object(
    'id', p.id, 'estado', case when p.id = e.pendente then 'parcial' else 'feito' end,
    'motivo', case when p.id = e.pendente then 'Aguarda resposta' else '' end,
    'tipoCausa', case when p.id = e.pendente then 'outro' else '' end,
    'novaData', case when p.id = e.pendente then (now() at time zone 'Africa/Luanda')::date::text else '' end,
    'precisaDo', false, 'precisaDoDetalhe', '', 'incluirTop3', p.id = e.pendente
  )) from public.relatorio_pendentes_ontem p where p.relatorio_id = e.actual),
  'resultados', jsonb_build_array(jsonb_build_object('descricao', 'Resultado corrigido', 'valor', '')),
  'abertos', '[]'::jsonb, 'bloqueios', '[]'::jsonb,
  'top3', jsonb_build_array(
    jsonb_build_object('tarefa', 'Tarefa anterior', 'resultadoEsperado', 'Concluída', 'origemId', e.tarefa_anterior),
    jsonb_build_object('tarefa', 'Nova 2', 'resultadoEsperado', 'Resultado 2', 'origemId', ''),
    jsonb_build_object('tarefa', 'Nova 3', 'resultadoEsperado', 'Resultado 3', 'origemId', '')
  ), 'resumoTexto', 'Resumo corrigido'
);

select set_config('request.jwt.claim.sub', outro::text, true) from teste_edicao;
set local role authenticated;
do $$
begin
  begin
    perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 0, (select dados from teste_edicao));
    raise exception 'Falha: outro colaborador conseguiu editar.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', administrador::text, true) from teste_edicao;
do $$
begin
  begin
    perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 0, (select dados from teste_edicao));
    raise exception 'Falha: a Direcção conseguiu editar o relatório de outra pessoa.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub', autor::text, true) from teste_edicao;
do $$
begin
  begin
    perform public.relatorios_actualizar_submetido((select anterior from teste_edicao), 0, (select dados from teste_edicao));
    raise exception 'Falha: foi possível editar um relatório anterior.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 0, jsonb_set((select dados from teste_edicao), '{resultados}', '[]'));
    raise exception 'Falha: uma edição inválida foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%resultados%' then raise; end if;
  end;
  if not exists (select 1 from public.relatorios where id = (select actual from teste_edicao) and estado = 'submetido' and resumo_texto = 'Original' and versao = 0) then
    raise exception 'Falha: edição inválida alterou o relatório.';
  end if;
end;
$$;
select public.relatorios_actualizar_submetido(actual, 0, dados) from teste_edicao;
do $$
begin
  if not exists (select 1 from public.relatorios where id = (select actual from teste_edicao) and estado = 'submetido' and semaforo = 'amarelo' and resumo_texto = 'Resumo corrigido' and versao = 1 and submetido_em = now() - interval '1 hour')
     or not exists (select 1 from public.tarefas_top3 where id = (select tarefa_anterior from teste_edicao) and estado_final = 'parcial' and not encerrado) then
    raise exception 'Falha: a edição ou a reabertura não foi aplicada.';
  end if;
  begin
    perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 0, (select dados from teste_edicao));
    raise exception 'Falha: versão antiga foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%noutra janela%' then raise; end if;
  end;
end;
$$;

reset role;
insert into public.relatorios (id, colaborador_id, data)
select posterior, autor, (now() at time zone 'Africa/Luanda')::date + 1 from teste_edicao;
insert into public.relatorio_pendentes_ontem (relatorio_id, top3_id)
select e.posterior, t.id from teste_edicao e join public.tarefas_top3 t on t.relatorio_id = e.actual and t.posicao = 1;
set local role authenticated;
do $$
declare dados jsonb := (select teste_edicao.dados from teste_edicao);
begin
  if not public.relatorios_top3_usado((select actual from teste_edicao)) then
    raise exception 'Falha: o Top 3 utilizado não foi detectado.';
  end if;
  begin
    perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 1, jsonb_set(dados, '{top3,0,tarefa}', '"Alteração proibida"'));
    raise exception 'Falha: foi possível alterar o Top 3 utilizado.';
  exception when raise_exception then
    if sqlerrm not like '%não pode ser alterado%' then raise; end if;
  end;
  select jsonb_set(dados, '{pendentes}', jsonb_agg(
    case when item ->> 'id' = (select pendente::text from teste_edicao)
      then jsonb_set(item, '{estado}', '"feito"') else item end
  )) into dados from jsonb_array_elements(dados -> 'pendentes') item;
  perform public.relatorios_actualizar_submetido((select actual from teste_edicao), 1, dados);
  if not exists (
    select 1 from public.relatorios where id = (select actual from teste_edicao) and estado = 'submetido' and semaforo = 'verde' and versao = 2
  ) or not exists (
    select 1 from public.relatorio_pendentes_ontem p join public.tarefas_top3 t on t.id = p.top3_id
    where p.relatorio_id = (select posterior from teste_edicao) and t.relatorio_id = (select actual from teste_edicao)
  ) then raise exception 'Falha: a edição com Top 3 bloqueado alterou a ligação ou não actualizou o estado.'; end if;
end;
$$;
rollback;
