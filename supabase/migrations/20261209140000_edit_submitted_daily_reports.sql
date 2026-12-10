create function public.relatorios_top3_usado(p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.relatorios r
    join public.staff_profiles p on p.user_id = r.colaborador_id and p.activo
    where r.id = p_id and r.colaborador_id = auth.uid()
      and r.data = (now() at time zone 'Africa/Luanda')::date
      and r.estado = 'submetido'
      and public.relatorios_papel_actual() in ('admin', 'manager', 'collaborator')
  ) then
    raise exception 'Relatório não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  return exists (
    select 1 from public.tarefas_top3 t
    where t.relatorio_id = p_id and (
      exists (select 1 from public.relatorio_pendentes_ontem p where p.top3_id = t.id)
      or exists (select 1 from public.tarefas_top3 filho where filho.origem_id = t.id)
    )
  );
end;
$$;
revoke all on function public.relatorios_top3_usado(uuid) from public, anon;
grant execute on function public.relatorios_top3_usado(uuid) to authenticated;

create function public.relatorios_submeter_edicao_vinculada(p_id uuid, p_resumo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rel public.relatorios%rowtype;
  anterior uuid;
  total integer;
  feitos integer;
  parciais integer;
  nao_feitos integer;
  mais_adiado integer;
  cor text;
  motivo text;
begin
  select * into rel from public.relatorios r where r.id = p_id and r.colaborador_id = auth.uid()
    and r.estado = 'rascunho' and r.data = (now() at time zone 'Africa/Luanda')::date for update;
  if not found then raise exception 'Relatório não encontrado ou sem permissão.' using errcode = '42501'; end if;
  if p_resumo is null or length(btrim(p_resumo)) = 0 or char_length(p_resumo) > 20000 then
    raise exception 'Gere e reveja o resumo antes de guardar.';
  end if;
  select id into anterior from public.relatorios
  where colaborador_id = rel.colaborador_id and estado = 'submetido' and data < rel.data
  order by data desc limit 1;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_id and not exists (
      select 1 from public.tarefas_top3 t where t.id = p.top3_id and t.relatorio_id = anterior
    )
  ) or exists (
    select 1 from public.tarefas_top3 t where t.relatorio_id = anterior and not exists (
      select 1 from public.relatorio_pendentes_ontem p where p.relatorio_id = p_id and p.top3_id = t.id
    )
  ) or (anterior is not null and (select count(*) from public.tarefas_top3 where relatorio_id = anterior) <> 3) then
    raise exception 'Os pendentes de ontem não correspondem ao último relatório submetido.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p where p.relatorio_id = p_id and (
      p.estado is null or (p.estado in ('parcial', 'nao_feito') and (
        nullif(btrim(p.motivo), '') is null or p.tipo_causa is null
        or p.nova_data is null or p.nova_data < (now() at time zone 'Africa/Luanda')::date
        or p.precisa_do is null or (p.precisa_do and nullif(btrim(p.precisa_do_detalhe), '') is null)
      ))
    )
  ) then raise exception 'Preencha o estado e a justificação dos pendentes de ontem.'; end if;
  if (select count(*) from public.relatorio_resultados where relatorio_id = p_id) not between 1 and 3
     or exists (select 1 from public.relatorio_resultados where relatorio_id = p_id and btrim(descricao) = '') then
    raise exception 'Indique entre um e três resultados do dia.';
  end if;
  if (select count(*) from public.tarefas_top3 where relatorio_id = p_id) <> 3
     or exists (select 1 from public.tarefas_top3 where relatorio_id = p_id and (btrim(tarefa) = '' or btrim(resultado_esperado) = '')) then
    raise exception 'Preencha exactamente três tarefas e os respectivos resultados esperados.';
  end if;
  if exists (select 1 from public.relatorio_pendentes_abertos where relatorio_id = p_id
    and (btrim(tarefa) = '' or btrim(dono) = '' or prazo is null or btrim(proximo_passo) = '')) then
    raise exception 'Preencha todos os campos dos pendentes abertos.';
  end if;
  if exists (select 1 from public.relatorio_bloqueios where relatorio_id = p_id
    and (btrim(descricao) = '' or urgencia is null or btrim(mitigacao) = '' or precisa_do is null)) then
    raise exception 'Preencha todos os campos dos bloqueios e riscos.';
  end if;
  select count(*)::integer, count(*) filter (where p.estado = 'feito')::integer,
    count(*) filter (where p.estado = 'parcial')::integer,
    count(*) filter (where p.estado = 'nao_feito')::integer,
    coalesce(max(t.vezes_adiada + case when p.estado in ('parcial', 'nao_feito') then 1 else 0 end), 0)
  into total, feitos, parciais, nao_feitos, mais_adiado
  from public.relatorio_pendentes_ontem p join public.tarefas_top3 t on t.id = p.top3_id
  where p.relatorio_id = p_id;
  cor := case when nao_feitos >= 2 or mais_adiado >= 3 then 'vermelho'
    when parciais > 0 or nao_feitos > 0 then 'amarelo' else 'verde' end;
  motivo := case when total = 0 then 'Sem pendentes de ontem'
    else format('%s de %s %s', feitos, total, case when total = 1 then 'pendente cumprido' else 'pendentes cumpridos' end) end;
  if parciais > 0 then motivo := motivo || format('; %s %s', parciais, case when parciais = 1 then 'parcial' else 'parciais' end); end if;
  if nao_feitos > 0 then motivo := motivo || format('; %s %s', nao_feitos, case when nao_feitos = 1 then 'não feito' else 'não feitos' end); end if;
  if mais_adiado >= 3 then motivo := motivo || '; há um pendente adiado 3 ou mais vezes'; end if;
  update public.tarefas_top3 t set estado_final = p.estado from public.relatorio_pendentes_ontem p
  where p.relatorio_id = p_id and t.id = p.top3_id;
  with recursive concluidas(id) as (
    select p.top3_id from public.relatorio_pendentes_ontem p where p.relatorio_id = p_id and p.estado = 'feito'
    union select t.origem_id from public.tarefas_top3 t join concluidas c on c.id = t.id where t.origem_id is not null
  )
  update public.tarefas_top3 set encerrado = true where id in (select id from concluidas)
    and estado_final in ('parcial', 'nao_feito');
  update public.relatorios set estado = 'submetido', semaforo = cor, semaforo_motivo = motivo,
    resumo_texto = p_resumo, submetido_em = now() where id = p_id;
end;
$$;
revoke all on function public.relatorios_submeter_edicao_vinculada(uuid, text) from public, anon, authenticated;

create function public.relatorios_actualizar_submetido(p_id uuid, p_versao integer, p_dados jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rel public.relatorios%rowtype;
  elemento jsonb;
  actual integer;
  pos integer;
  bloqueado boolean;
  top_actual jsonb;
  top_novo jsonb;
  reabrir uuid[];
begin
  if public.relatorios_papel_actual() is null
     or public.relatorios_papel_actual() not in ('admin', 'manager', 'collaborator') then
    raise exception 'Não tem acesso aos relatórios.' using errcode = '42501';
  end if;
  select r.* into rel from public.relatorios r
  join public.staff_profiles p on p.user_id = r.colaborador_id and p.activo
  where r.id = p_id and r.colaborador_id = auth.uid()
  for update of r;
  if not found or rel.estado <> 'submetido'
     or rel.data <> (now() at time zone 'Africa/Luanda')::date then
    raise exception 'Só pode editar o seu relatório submetido do dia actual.' using errcode = '42501';
  end if;
  if rel.versao is distinct from p_versao then
    raise exception 'O relatório foi alterado noutra janela. Actualize a página antes de continuar.';
  end if;
  if jsonb_typeof(p_dados) is distinct from 'object'
     or jsonb_typeof(p_dados -> 'pendentes') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'resultados') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'abertos') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'bloqueios') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'top3') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'resumoTexto') is distinct from 'string' then
    raise exception 'Os dados do relatório são inválidos.';
  end if;
  if jsonb_array_length(p_dados -> 'pendentes') <> (select count(*) from public.relatorio_pendentes_ontem where relatorio_id = p_id)
     or (select count(distinct value ->> 'id') from jsonb_array_elements(p_dados -> 'pendentes')) <> jsonb_array_length(p_dados -> 'pendentes')
     or exists (
       select 1 from jsonb_array_elements(p_dados -> 'pendentes') item
       where not exists (select 1 from public.relatorio_pendentes_ontem p where p.relatorio_id = p_id and p.id::text = item ->> 'id')
     )
     or jsonb_array_length(p_dados -> 'resultados') > 3
     or jsonb_array_length(p_dados -> 'top3') > 3
     or jsonb_array_length(p_dados -> 'abertos') > 50
     or jsonb_array_length(p_dados -> 'bloqueios') > 50 then
    raise exception 'Os pendentes ou as listas do relatório são inválidos.';
  end if;

  bloqueado := public.relatorios_top3_usado(p_id);
  if bloqueado then
    select coalesce(jsonb_agg(jsonb_build_object('tarefa', t.tarefa, 'resultadoEsperado', t.resultado_esperado,
      'origemId', coalesce(t.origem_id::text, '')) order by t.posicao), '[]'::jsonb)
    into top_actual from public.tarefas_top3 t where t.relatorio_id = p_id;
    select coalesce(jsonb_agg(jsonb_build_object('tarefa', x ->> 'tarefa', 'resultadoEsperado', x ->> 'resultadoEsperado',
      'origemId', coalesce(x ->> 'origemId', '')) order by n), '[]'::jsonb)
    into top_novo from jsonb_array_elements(p_dados -> 'top3') with ordinality as lista(x, n);
    if top_actual is distinct from top_novo then
      raise exception 'O Top 3 já foi utilizado noutro relatório e não pode ser alterado.';
    end if;
  end if;

  with recursive anteriores(id) as (
    select p.top3_id from public.relatorio_pendentes_ontem p
    join jsonb_array_elements(p_dados -> 'pendentes') x on x ->> 'id' = p.id::text
    where p.relatorio_id = p_id and p.estado = 'feito' and x ->> 'estado' in ('parcial', 'nao_feito')
    union
    select t.origem_id from public.tarefas_top3 t join anteriores a on a.id = t.id
    where t.origem_id is not null
  )
  select coalesce(array_agg(id), array[]::uuid[]) into reabrir from anteriores;

  update public.relatorios set estado = 'rascunho', semaforo = null, semaforo_motivo = null, submetido_em = null where id = p_id;
  if not bloqueado then
    actual := public.relatorios_guardar_rascunho(p_id, p_versao, p_dados);
  else
    for elemento in select value from jsonb_array_elements(p_dados -> 'pendentes') loop
      update public.relatorio_pendentes_ontem set
        estado = nullif(elemento ->> 'estado', ''), motivo = nullif(elemento ->> 'motivo', ''),
        tipo_causa = nullif(elemento ->> 'tipoCausa', ''), nova_data = nullif(elemento ->> 'novaData', '')::date,
        precisa_do = (elemento ->> 'precisaDo')::boolean, precisa_do_detalhe = nullif(elemento ->> 'precisaDoDetalhe', ''),
        incluir_top3 = (elemento ->> 'incluirTop3')::boolean
      where relatorio_id = p_id and id::text = elemento ->> 'id';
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
      values (p_id, elemento ->> 'descricao', nullif(elemento ->> 'urgencia', ''), elemento ->> 'mitigacao', (elemento ->> 'precisaDo')::boolean);
    end loop;
    update public.relatorios set resumo_texto = p_dados ->> 'resumoTexto', versao = versao + 1 where id = p_id returning versao into actual;
  end if;

  update public.tarefas_top3 set encerrado = false where id = any(reabrir);
  if bloqueado then
    perform public.relatorios_submeter_edicao_vinculada(p_id, p_dados ->> 'resumoTexto');
  else
    perform public.relatorios_submeter_versao(p_id, actual, p_dados ->> 'resumoTexto');
  end if;
  with recursive outras_concluidas(id) as (
    select p.top3_id from public.relatorio_pendentes_ontem p
    join public.relatorios r on r.id = p.relatorio_id
    where r.estado = 'submetido' and r.id <> p_id and r.colaborador_id = rel.colaborador_id and p.estado = 'feito'
    union
    select t.origem_id from public.tarefas_top3 t join outras_concluidas c on c.id = t.id
    where t.origem_id is not null
  )
  update public.tarefas_top3 set encerrado = true
  where id = any(reabrir) and id in (select id from outras_concluidas)
    and estado_final in ('parcial', 'nao_feito');
  update public.relatorios set submetido_em = rel.submetido_em where id = p_id;
end;
$$;
revoke all on function public.relatorios_actualizar_submetido(uuid, integer, jsonb) from public, anon;
grant execute on function public.relatorios_actualizar_submetido(uuid, integer, jsonb) to authenticated;
