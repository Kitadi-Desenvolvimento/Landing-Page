alter table public.relatorios
  add column versao integer not null default 0 check (versao >= 0);

create function public.relatorios_iniciar()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  id_relatorio uuid;
  anterior uuid;
  hoje date := (now() at time zone 'Africa/Luanda')::date;
begin
  if public.relatorios_papel_actual() is null
     or public.relatorios_papel_actual() not in ('admin', 'manager', 'collaborator')
     or not exists (select 1 from public.staff_profiles where user_id = auth.uid() and activo) then
    raise exception 'Não tem acesso activo aos relatórios.' using errcode = '42501';
  end if;

  insert into public.relatorios (colaborador_id, data)
  values (auth.uid(), hoje)
  on conflict (colaborador_id, data) do nothing
  returning id into id_relatorio;

  if id_relatorio is null then
    select id into id_relatorio from public.relatorios
    where colaborador_id = auth.uid() and data = hoje;
    return id_relatorio;
  end if;

  select id into anterior from public.relatorios
  where colaborador_id = auth.uid() and estado = 'submetido' and data < hoje
  order by data desc limit 1;
  if anterior is not null then
    insert into public.relatorio_pendentes_ontem (relatorio_id, top3_id)
    select id_relatorio, id from public.tarefas_top3
    where relatorio_id = anterior order by posicao;
  end if;
  return id_relatorio;
end;
$$;
revoke all on function public.relatorios_iniciar() from public, anon;
grant execute on function public.relatorios_iniciar() to authenticated;

create function public.relatorios_guardar_rascunho(p_id uuid, p_versao integer, p_dados jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  rel public.relatorios%rowtype;
  elemento jsonb;
  pos integer;
begin
  if public.relatorios_papel_actual() not in ('admin', 'manager', 'collaborator')
     or public.relatorios_papel_actual() is null then
    raise exception 'Não tem acesso aos relatórios.' using errcode = '42501';
  end if;
  select r.* into rel from public.relatorios r
  join public.staff_profiles p on p.user_id = r.colaborador_id and p.activo
  where r.id = p_id and r.colaborador_id = auth.uid()
  for update of r;
  if not found then
    raise exception 'Relatório não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if rel.estado <> 'rascunho' then raise exception 'O relatório já foi submetido.'; end if;
  if rel.data <> (now() at time zone 'Africa/Luanda')::date then
    raise exception 'Só pode alterar o rascunho do dia actual.';
  end if;
  if rel.versao <> p_versao or p_versao is null then
    raise exception 'O rascunho foi alterado noutra janela. Actualize a página antes de continuar.';
  end if;
  if jsonb_typeof(p_dados) is distinct from 'object'
     or jsonb_typeof(p_dados -> 'pendentes') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'resultados') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'abertos') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'bloqueios') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'top3') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'resumoTexto') is distinct from 'string' then
    raise exception 'Os dados do rascunho são inválidos.';
  end if;
  if jsonb_array_length(p_dados -> 'pendentes') <> (select count(*) from public.relatorio_pendentes_ontem where relatorio_id = p_id)
     or (select count(distinct value ->> 'id') from jsonb_array_elements(p_dados -> 'pendentes'))
        <> jsonb_array_length(p_dados -> 'pendentes')
     or exists (
       select 1 from jsonb_array_elements(p_dados -> 'pendentes') item
       where not exists (
         select 1 from public.relatorio_pendentes_ontem p
         where p.relatorio_id = p_id and p.id::text = item ->> 'id'
       )
     )
     or jsonb_array_length(p_dados -> 'resultados') > 3
     or jsonb_array_length(p_dados -> 'top3') > 3 then
    raise exception 'Os pendentes ou as listas do rascunho são inválidos.';
  end if;

  for elemento in select value from jsonb_array_elements(p_dados -> 'pendentes') loop
    update public.relatorio_pendentes_ontem set
      estado = nullif(elemento ->> 'estado', ''),
      motivo = nullif(elemento ->> 'motivo', ''),
      tipo_causa = nullif(elemento ->> 'tipoCausa', ''),
      nova_data = nullif(elemento ->> 'novaData', '')::date,
      precisa_do = (elemento ->> 'precisaDo')::boolean,
      precisa_do_detalhe = nullif(elemento ->> 'precisaDoDetalhe', ''),
      incluir_top3 = (elemento ->> 'incluirTop3')::boolean
    where relatorio_id = p_id and id::text = elemento ->> 'id';
  end loop;

  delete from public.tarefas_top3 where relatorio_id = p_id;
  pos := 0;
  for elemento in select value from jsonb_array_elements(p_dados -> 'top3') loop
    pos := pos + 1;
    insert into public.tarefas_top3 (relatorio_id, posicao, tarefa, resultado_esperado, origem_id)
    values (p_id, pos, elemento ->> 'tarefa', elemento ->> 'resultadoEsperado',
      nullif(elemento ->> 'origemId', '')::uuid);
  end loop;

  delete from public.relatorio_resultados where relatorio_id = p_id;
  pos := 0;
  for elemento in select value from jsonb_array_elements(p_dados -> 'resultados') loop
    pos := pos + 1;
    insert into public.relatorio_resultados (relatorio_id, posicao, descricao, valor)
    values (p_id, pos, elemento ->> 'descricao', nullif(elemento ->> 'valor', ''));
  end loop;

  delete from public.relatorio_pendentes_abertos where relatorio_id = p_id;
  for elemento in select value from jsonb_array_elements(p_dados -> 'abertos') loop
    insert into public.relatorio_pendentes_abertos (relatorio_id, tarefa, dono, prazo, proximo_passo)
    values (p_id, elemento ->> 'tarefa', elemento ->> 'dono', nullif(elemento ->> 'prazo', '')::date, elemento ->> 'proximoPasso');
  end loop;

  delete from public.relatorio_bloqueios where relatorio_id = p_id;
  for elemento in select value from jsonb_array_elements(p_dados -> 'bloqueios') loop
    insert into public.relatorio_bloqueios (relatorio_id, descricao, urgencia, mitigacao, precisa_do)
    values (p_id, elemento ->> 'descricao', nullif(elemento ->> 'urgencia', ''),
      elemento ->> 'mitigacao', (elemento ->> 'precisaDo')::boolean);
  end loop;

  update public.relatorios
  set resumo_texto = p_dados ->> 'resumoTexto', versao = versao + 1
  where id = p_id returning versao into pos;
  return pos;
end;
$$;
revoke all on function public.relatorios_guardar_rascunho(uuid, integer, jsonb) from public, anon;
grant execute on function public.relatorios_guardar_rascunho(uuid, integer, jsonb) to authenticated;

create function public.relatorios_equipa()
returns table (user_id uuid, nome text, email text, funcao text, activo boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.relatorios_papel_actual() is distinct from 'admin' then
    raise exception 'Apenas a Direcção pode consultar a equipa.' using errcode = '42501';
  end if;
  return query
  select p.user_id, coalesce(nullif(btrim(p.display_name), ''), u.email, 'Nome não definido'),
    coalesce(u.email, ''), p.funcao, p.activo
  from public.staff_profiles p
  join auth.users u on u.id = p.user_id
  where u.raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator');
end;
$$;
revoke all on function public.relatorios_equipa() from public, anon;
grant execute on function public.relatorios_equipa() to authenticated;

create function public.relatorios_submeter_versao(p_id uuid, p_versao integer, p_resumo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actual integer;
begin
  select versao into actual from public.relatorios
  where id = p_id and colaborador_id = auth.uid() and estado = 'rascunho'
  for update;
  if not found then
    raise exception 'Relatório não encontrado ou já submetido.' using errcode = '42501';
  end if;
  if actual is distinct from p_versao then
    raise exception 'O rascunho foi alterado noutra janela. Actualize a página antes de continuar.';
  end if;
  perform public.relatorios_submeter(p_id, p_resumo);
end;
$$;
revoke all on function public.relatorios_submeter_versao(uuid, integer, text) from public, anon;
grant execute on function public.relatorios_submeter_versao(uuid, integer, text) to authenticated;

create function public.relatorios_actualizar_perfil(p_user_id uuid, p_funcao text, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.relatorios_papel_actual() is distinct from 'admin' then
    raise exception 'Apenas a Direcção pode gerir os perfis.' using errcode = '42501';
  end if;
  if p_funcao is null or char_length(btrim(p_funcao)) > 120 or p_activo is null then
    raise exception 'Os dados do perfil são inválidos.';
  end if;
  update public.staff_profiles set funcao = btrim(p_funcao), activo = p_activo
  where user_id = p_user_id;
  if not found then raise exception 'Perfil não encontrado.'; end if;
end;
$$;
revoke all on function public.relatorios_actualizar_perfil(uuid, text, boolean) from public, anon;
grant execute on function public.relatorios_actualizar_perfil(uuid, text, boolean) to authenticated;
