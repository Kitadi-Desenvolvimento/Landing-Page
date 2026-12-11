create table public.projectos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  cliente_id uuid not null references public.crm_contacts(id) on delete restrict,
  gestor_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  patrocinador_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  estado text not null default 'rascunho' check (estado in ('rascunho', 'aprovado', 'em_execucao', 'concluido')),
  rascunho jsonb not null default '{}'::jsonb,
  revisao integer not null default 0 check (revisao >= 0),
  em_edicao boolean not null default true,
  motivo_alteracao text,
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  concluido_em timestamptz,
  criado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  check (octet_length(rascunho::text) <= 500000)
);

create table public.projecto_numeracao (
  ano integer primary key,
  ultimo integer not null check (ultimo > 0)
);

create table public.projecto_documentos (
  id uuid primary key default gen_random_uuid(),
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  tipo text not null check (tipo in ('dip', 'licoes')),
  versao integer not null check (versao > 0),
  dip_versao integer not null check (dip_versao > 0),
  dados jsonb not null,
  pdf bytea not null check (octet_length(pdf) between 1 and 20000000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  codigo_verificacao uuid not null unique,
  aprovado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  aprovado_em timestamptz not null,
  motivo text,
  unique (projecto_id, tipo, versao)
);

create table public.projecto_equipa (
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  user_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  papel text not null,
  activo boolean not null default true,
  primary key (projecto_id, user_id)
);

create table public.projecto_marcos (
  id uuid primary key,
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  descricao text not null,
  responsavel_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  data_planeada date not null,
  estado text not null default 'por_iniciar' check (estado in ('por_iniciar', 'em_curso', 'concluido', 'atrasado')),
  data_real date,
  activo boolean not null default true,
  check ((estado = 'concluido') = (data_real is not null))
);

create table public.projecto_entregaveis (
  id uuid primary key,
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  descricao text not null,
  responsavel_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  data_planeada date not null,
  estado text not null default 'por_iniciar' check (estado in ('por_iniciar', 'em_curso', 'concluido', 'atrasado')),
  data_real date,
  activo boolean not null default true,
  check ((estado = 'concluido') = (data_real is not null))
);

create table public.projecto_riscos (
  id uuid primary key,
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  descricao text not null,
  mitigacao text not null,
  responsavel_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  origem text not null default 'dip' check (origem in ('dip', 'execucao')),
  estado text not null default 'aberto' check (estado in ('aberto', 'mitigado', 'concretizado')),
  activo boolean not null default true
);

create table public.projecto_resultados (
  id uuid primary key,
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  descricao text not null,
  indicador text not null,
  meta numeric not null,
  unidade text not null default '',
  realizado numeric,
  activo boolean not null default true
);

create table public.projecto_licoes (
  projecto_id uuid primary key references public.projectos(id) on delete restrict,
  dados jsonb not null default '{}'::jsonb,
  actualizado_em timestamptz not null default now(),
  actualizado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  check (octet_length(dados::text) <= 500000)
);

create table public.projecto_despesas (
  id uuid primary key default gen_random_uuid(),
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  categoria text not null check (length(btrim(categoria)) between 1 and 300),
  valor_centimos bigint not null check (valor_centimos between 0 and 9007199254740991),
  data date not null,
  nota text not null check (length(btrim(nota)) between 1 and 2000),
  criado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  criado_em timestamptz not null default now()
);

create table public.projecto_eventos (
  id bigint generated always as identity primary key,
  projecto_id uuid not null references public.projectos(id) on delete restrict,
  actor_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  tipo text not null,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create index projecto_documentos_projecto_idx on public.projecto_documentos (projecto_id, tipo, versao desc);
create index projecto_marcos_projecto_idx on public.projecto_marcos (projecto_id, activo, data_planeada);
create index projecto_eventos_projecto_idx on public.projecto_eventos (projecto_id, criado_em desc);

create function public.projecto_papel(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select u.raw_app_meta_data ->> 'role' from auth.users u
  join public.staff_profiles p on p.user_id = u.id and p.activo
  where u.id = p_user and (u.banned_until is null or u.banned_until <= now())
    and u.raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator');
$$;

create function public.projecto_pode_ver(p_projecto uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() and public.projecto_papel(p_user) is not null and exists (
    select 1 from public.projectos p where p.id = p_projecto and (
      public.projecto_papel(p_user) = 'admin' or p.gestor_id = p_user or p.patrocinador_id = p_user
      or exists (select 1 from public.projecto_equipa e where e.projecto_id = p.id and e.user_id = p_user and e.activo)
    )
  );
$$;

create function public.projecto_imutavel()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Os registos de arquivo não podem ser alterados nem apagados.' using errcode = '42501';
end;
$$;

create trigger projecto_documentos_imutaveis before update or delete on public.projecto_documentos
for each row execute function public.projecto_imutavel();
create trigger projecto_eventos_imutaveis before update or delete on public.projecto_eventos
for each row execute function public.projecto_imutavel();
create trigger projecto_despesas_imutaveis before update or delete on public.projecto_despesas
for each row execute function public.projecto_imutavel();
create trigger projectos_sem_apagar before delete on public.projectos
for each row execute function public.projecto_imutavel();
create trigger projecto_marcos_sem_apagar before delete on public.projecto_marcos
for each row execute function public.projecto_imutavel();
create trigger projecto_entregaveis_sem_apagar before delete on public.projecto_entregaveis
for each row execute function public.projecto_imutavel();
create trigger projecto_riscos_sem_apagar before delete on public.projecto_riscos
for each row execute function public.projecto_imutavel();
create trigger projecto_resultados_sem_apagar before delete on public.projecto_resultados
for each row execute function public.projecto_imutavel();
create trigger projecto_licoes_sem_apagar before delete on public.projecto_licoes
for each row execute function public.projecto_imutavel();

alter table public.projectos enable row level security;
alter table public.projecto_numeracao enable row level security;
alter table public.projecto_documentos enable row level security;
alter table public.projecto_equipa enable row level security;
alter table public.projecto_marcos enable row level security;
alter table public.projecto_entregaveis enable row level security;
alter table public.projecto_riscos enable row level security;
alter table public.projecto_resultados enable row level security;
alter table public.projecto_licoes enable row level security;
alter table public.projecto_despesas enable row level security;
alter table public.projecto_eventos enable row level security;

revoke all on public.projectos, public.projecto_numeracao, public.projecto_documentos,
  public.projecto_equipa, public.projecto_marcos, public.projecto_entregaveis, public.projecto_riscos, public.projecto_resultados, public.projecto_licoes, public.projecto_despesas, public.projecto_eventos
  from public, anon, authenticated;
grant select on public.projectos, public.projecto_documentos, public.projecto_equipa,
  public.projecto_marcos, public.projecto_entregaveis, public.projecto_riscos, public.projecto_resultados, public.projecto_licoes, public.projecto_despesas, public.projecto_eventos to authenticated;

create policy projectos_ver on public.projectos for select to authenticated using (public.projecto_pode_ver(id, auth.uid()));
create policy projecto_documentos_ver on public.projecto_documentos for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_equipa_ver on public.projecto_equipa for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_marcos_ver on public.projecto_marcos for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_entregaveis_ver on public.projecto_entregaveis for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_riscos_ver on public.projecto_riscos for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_resultados_ver on public.projecto_resultados for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_licoes_ver on public.projecto_licoes for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_despesas_ver on public.projecto_despesas for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));
create policy projecto_eventos_ver on public.projecto_eventos for select to authenticated using (public.projecto_pode_ver(projecto_id, auth.uid()));

revoke all on function public.projecto_papel(uuid), public.projecto_pode_ver(uuid, uuid),
  public.projecto_imutavel() from public, anon;
revoke all on function public.projecto_papel(uuid) from authenticated;
grant execute on function public.projecto_pode_ver(uuid, uuid) to authenticated;

create function public.projecto_criar(p_cliente uuid, p_gestor uuid, p_patrocinador uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  v_ano integer := extract(year from now() at time zone 'Africa/Luanda');
  numero integer;
  projecto uuid;
begin
  if public.projecto_papel(actor) not in ('admin', 'manager') or public.projecto_papel(actor) is null then
    raise exception 'Não tem permissão para criar projectos.' using errcode = '42501';
  end if;
  if public.projecto_papel(actor) <> 'admin' and p_gestor <> actor then
    raise exception 'Só um administrador pode criar projectos para outro gestor.' using errcode = '42501';
  end if;
  if public.projecto_papel(p_gestor) is null or public.projecto_papel(p_gestor) not in ('admin', 'manager')
    or public.projecto_papel(p_patrocinador) is null then
    raise exception 'Seleccione um gestor e um patrocinador activos.';
  end if;
  if not exists (
    select 1 from public.crm_contacts c where c.id = p_cliente
      and (public.projecto_papel(actor) = 'admin' or c.owner_id = actor)
  ) then
    raise exception 'Seleccione um cliente existente.';
  end if;
  insert into public.projecto_numeracao as n (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = n.ultimo + 1 returning ultimo into numero;
  insert into public.projectos (codigo, cliente_id, gestor_id, patrocinador_id, criado_por)
  values ('KG-PRJ-' || v_ano::text || '-' || lpad(numero::text, greatest(3, length(numero::text)), '0'), p_cliente, p_gestor, p_patrocinador, actor)
  returning id into projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo) values (projecto, actor, 'criado');
  return projecto;
end;
$$;

create function public.projecto_guardar(p_id uuid, p_revisao integer, p_dados jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  projecto public.projectos%rowtype;
  actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_id for update;
  if not found or public.projecto_papel(actor) is null
    or (projecto.gestor_id <> actor and public.projecto_papel(actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if not projecto.em_edicao or projecto.estado = 'concluido' then
    raise exception 'Não existe um rascunho editável.';
  end if;
  if projecto.revisao <> p_revisao then raise exception 'O rascunho foi alterado noutra janela. Actualize a página.'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or octet_length(p_dados::text) > 500000 then
    raise exception 'Os dados do projecto são inválidos.';
  end if;
  update public.projectos set rascunho = p_dados, revisao = revisao + 1
  where id = p_id returning revisao into p_revisao;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_id, actor, 'rascunho_actualizado', jsonb_build_object('revisao', p_revisao));
  return p_revisao;
end;
$$;

create function public.projecto_nova_versao(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  projecto public.projectos%rowtype;
  actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_id for update;
  if not found or public.projecto_papel(actor) is null
    or (projecto.gestor_id <> actor and public.projecto_papel(actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado not in ('aprovado', 'em_execucao') or projecto.em_edicao then
    raise exception 'Não é possível iniciar outra versão neste estado.';
  end if;
  if p_motivo is null or length(btrim(p_motivo)) not between 1 and 2000 then
    raise exception 'Indique o motivo da alteração.';
  end if;
  update public.projectos set em_edicao = true, motivo_alteracao = btrim(p_motivo), revisao = revisao + 1 where id = p_id;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_id, actor, 'nova_versao', jsonb_build_object('motivo', btrim(p_motivo)));
end;
$$;

create function public.projecto_iniciar_execucao(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_id for update;
  if not found or public.projecto_papel(actor) is null
    or (projecto.gestor_id <> actor and public.projecto_papel(actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'aprovado' or projecto.em_edicao then raise exception 'O DIP deve estar aprovado.'; end if;
  update public.projectos set estado = 'em_execucao', iniciado_em = now(), revisao = revisao + 1 where id = p_id;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo) values (p_id, actor, 'execucao_iniciada');
end;
$$;

create function public.projecto_actualizar_marco(p_projecto uuid, p_marco uuid, p_estado text, p_data date, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; marco public.projecto_marcos%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  select * into marco from public.projecto_marcos where id = p_marco and projecto_id = p_projecto for update;
  if projecto.id is null or marco.id is null or not marco.activo or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor
      and (marco.responsavel_id <> actor or not public.projecto_pode_ver(p_projecto, actor))) then
    raise exception 'Marco não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_estado not in ('por_iniciar', 'em_curso', 'concluido', 'atrasado')
    or p_estado is null or (p_estado = 'concluido') <> (p_data is not null)
    or p_nota is null or length(btrim(p_nota)) not between 1 and 2000 then
    raise exception 'Indique o estado, a nota e, para marcos concluídos, a data real.';
  end if;
  update public.projecto_marcos set estado = p_estado, data_real = p_data where id = p_marco;
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'marco_actualizado', jsonb_build_object(
    'marco', p_marco, 'estado_anterior', marco.estado, 'data_anterior', marco.data_real,
    'estado', p_estado, 'data_real', p_data, 'nota', btrim(p_nota)));
end;
$$;

create function public.projecto_registar_despesa(p_projecto uuid, p_categoria text, p_centimos bigint, p_data date, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; actor uuid := auth.uid(); despesa uuid;
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  if not found or public.projecto_papel(actor) is null
    or (projecto.gestor_id <> actor and public.projecto_papel(actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_categoria is null or length(btrim(p_categoria)) not between 1 and 300
    or p_centimos is null or p_centimos < 0 or p_centimos > 9007199254740991
    or p_data is null or p_nota is null or length(btrim(p_nota)) not between 1 and 2000 then
    raise exception 'Preencha a categoria, o valor, a data e a nota da despesa.';
  end if;
  insert into public.projecto_despesas (projecto_id, categoria, valor_centimos, data, nota, criado_por)
  values (p_projecto, btrim(p_categoria), p_centimos, p_data, btrim(p_nota), actor) returning id into despesa;
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'despesa_registada', jsonb_build_object('despesa', despesa));
end;
$$;

revoke all on function public.projecto_criar(uuid, uuid, uuid), public.projecto_guardar(uuid, integer, jsonb),
  public.projecto_nova_versao(uuid, text), public.projecto_iniciar_execucao(uuid),
  public.projecto_actualizar_marco(uuid, uuid, text, date, text),
  public.projecto_registar_despesa(uuid, text, bigint, date, text) from public, anon;
grant execute on function public.projecto_criar(uuid, uuid, uuid), public.projecto_guardar(uuid, integer, jsonb),
  public.projecto_nova_versao(uuid, text), public.projecto_iniciar_execucao(uuid),
  public.projecto_actualizar_marco(uuid, uuid, text, date, text),
  public.projecto_registar_despesa(uuid, text, bigint, date, text) to authenticated;

create function public.projecto_aprovar_dip(
  p_projecto uuid, p_revisao integer, p_actor uuid, p_pdf text, p_verificacao uuid, p_aprovado_em timestamptz
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  projecto public.projectos%rowtype;
  versao integer;
  ficheiro bytea;
  membro jsonb;
  marco jsonb;
  entregavel jsonb;
  risco jsonb;
  objectivo jsonb;
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  if not found or public.projecto_papel(p_actor) is null
    or (projecto.patrocinador_id <> p_actor and public.projecto_papel(p_actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado = 'concluido' or not projecto.em_edicao or projecto.revisao <> p_revisao then
    raise exception 'O rascunho foi alterado ou já não está disponível. Actualize a página.';
  end if;
  if projecto.rascunho #>> '{identificacao,clienteId}' is distinct from projecto.cliente_id::text
    or projecto.rascunho #>> '{identificacao,gestorId}' is distinct from projecto.gestor_id::text
    or projecto.rascunho #>> '{identificacao,patrocinadorId}' is distinct from projecto.patrocinador_id::text then
    raise exception 'O cliente, gestor e patrocinador não correspondem ao projecto.';
  end if;
  if p_pdf is null or p_verificacao is null or p_aprovado_em is null
    or p_aprovado_em > now() + interval '1 minute' or p_aprovado_em < now() - interval '10 minutes' then
    raise exception 'Documento de aprovação inválido.';
  end if;
  ficheiro := decode(p_pdf, 'base64');
  if octet_length(ficheiro) not between 1 and 20000000 then raise exception 'PDF inválido.'; end if;
  select coalesce(max(d.versao), 0) + 1 into versao
  from public.projecto_documentos d where d.projecto_id = p_projecto and d.tipo = 'dip';
  insert into public.projecto_documentos (projecto_id, tipo, versao, dip_versao, dados, pdf, sha256, codigo_verificacao, aprovado_por, aprovado_em, motivo)
  values (p_projecto, 'dip', versao, versao, projecto.rascunho, ficheiro,
    encode(sha256(ficheiro), 'hex'), p_verificacao, p_actor, p_aprovado_em, projecto.motivo_alteracao);
  update public.projecto_equipa set activo = false where projecto_id = p_projecto;
  for membro in select * from jsonb_array_elements(projecto.rascunho -> 'equipa') loop
    if public.projecto_papel((membro ->> 'userId')::uuid) is null then raise exception 'A equipa contém um utilizador inactivo.'; end if;
    insert into public.projecto_equipa (projecto_id, user_id, papel, activo)
    values (p_projecto, (membro ->> 'userId')::uuid, membro ->> 'papel', true)
    on conflict (projecto_id, user_id) do update set papel = excluded.papel, activo = true;
  end loop;
  update public.projecto_marcos set activo = false where projecto_id = p_projecto;
  for marco in select * from jsonb_array_elements(projecto.rascunho -> 'marcos') loop
    insert into public.projecto_marcos (id, projecto_id, descricao, responsavel_id, data_planeada, activo)
    values ((marco ->> 'id')::uuid, p_projecto, marco ->> 'descricao',
      (marco ->> 'responsavelId')::uuid, (marco ->> 'data')::date, true)
    on conflict (id) do update set descricao = excluded.descricao, responsavel_id = excluded.responsavel_id,
      data_planeada = excluded.data_planeada, activo = true
    where public.projecto_marcos.projecto_id = p_projecto;
    if not found then raise exception 'Um marco pertence a outro projecto.'; end if;
  end loop;
  update public.projecto_entregaveis set activo = false where projecto_id = p_projecto;
  for entregavel in select * from jsonb_array_elements(projecto.rascunho -> 'entregaveis') loop
    insert into public.projecto_entregaveis (id, projecto_id, descricao, responsavel_id, data_planeada, activo)
    values ((entregavel ->> 'id')::uuid, p_projecto, entregavel ->> 'descricao',
      (entregavel ->> 'responsavelId')::uuid, (entregavel ->> 'prazo')::date, true)
    on conflict (id) do update set descricao = excluded.descricao, responsavel_id = excluded.responsavel_id,
      data_planeada = excluded.data_planeada, activo = true
    where public.projecto_entregaveis.projecto_id = p_projecto;
    if not found then raise exception 'Um entregável pertence a outro projecto.'; end if;
  end loop;
  update public.projecto_riscos set activo = false where projecto_id = p_projecto and origem = 'dip';
  for risco in select * from jsonb_array_elements(projecto.rascunho -> 'riscos') loop
    insert into public.projecto_riscos (id, projecto_id, descricao, mitigacao, responsavel_id, activo)
    values ((risco ->> 'id')::uuid, p_projecto, risco ->> 'descricao', risco ->> 'mitigacao',
      (risco ->> 'responsavelId')::uuid, true)
    on conflict (id) do update set descricao = excluded.descricao, mitigacao = excluded.mitigacao,
      responsavel_id = excluded.responsavel_id, activo = true
    where public.projecto_riscos.projecto_id = p_projecto and public.projecto_riscos.origem = 'dip';
    if not found then raise exception 'Um risco pertence a outro projecto.'; end if;
  end loop;
  update public.projecto_resultados set activo = false where projecto_id = p_projecto;
  for objectivo in select * from jsonb_array_elements(projecto.rascunho -> 'objectivos') loop
    insert into public.projecto_resultados (id, projecto_id, descricao, indicador, meta, unidade, activo)
    values ((objectivo ->> 'id')::uuid, p_projecto, objectivo ->> 'descricao', objectivo ->> 'indicador',
      replace(objectivo ->> 'meta', ',', '.')::numeric, objectivo ->> 'unidade', true)
    on conflict (id) do update set descricao = excluded.descricao, indicador = excluded.indicador,
      meta = excluded.meta, unidade = excluded.unidade, activo = true
    where public.projecto_resultados.projecto_id = p_projecto;
    if not found then raise exception 'Um objectivo pertence a outro projecto.'; end if;
  end loop;
  update public.projectos set em_edicao = false, motivo_alteracao = null,
    revisao = revisao + 1,
    estado = case when estado = 'rascunho' then 'aprovado' else estado end
  where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, p_actor, 'dip_aprovado', jsonb_build_object('versao', versao, 'motivo', projecto.motivo_alteracao));
  return versao;
end;
$$;
revoke all on function public.projecto_aprovar_dip(uuid, integer, uuid, text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.projecto_aprovar_dip(uuid, integer, uuid, text, uuid, timestamptz) to service_role;

create function public.projecto_clientes()
returns table (id uuid, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.projecto_papel(auth.uid()) is null or public.projecto_papel(auth.uid()) not in ('admin', 'manager') then
    raise exception 'Não tem permissão para consultar os clientes.' using errcode = '42501';
  end if;
  return query select c.id, c.name from public.crm_contacts c
    where public.projecto_papel(auth.uid()) = 'admin' or c.owner_id = auth.uid()
    order by c.name;
end;
$$;

create function public.projecto_pessoas(p_projecto uuid default null)
returns table (id uuid, nome text, papel text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.projecto_papel(auth.uid()) is null
    or (p_projecto is null and public.projecto_papel(auth.uid()) not in ('admin', 'manager'))
    or (p_projecto is not null and not public.projecto_pode_ver(p_projecto, auth.uid())) then
    raise exception 'Não tem permissão para consultar a equipa.' using errcode = '42501';
  end if;
  return query
    select u.id, coalesce(nullif(btrim(p.display_name), ''), u.email::text, 'Nome não definido'),
      u.raw_app_meta_data ->> 'role'
    from public.staff_profiles p join auth.users u on u.id = p.user_id
    where public.projecto_papel(u.id) is not null and (
      (p_projecto is null and public.projecto_papel(auth.uid()) in ('admin', 'manager'))
      or (p_projecto is not null and (
        u.raw_app_meta_data ->> 'role' = 'admin'
        or u.id = (select pr.gestor_id from public.projectos pr where pr.id = p_projecto)
        or u.id = (select pr.patrocinador_id from public.projectos pr where pr.id = p_projecto)
        or exists (select 1 from public.projecto_equipa e where e.projecto_id = p_projecto and e.user_id = u.id and e.activo)
      ))
    )
    order by 2;
end;
$$;

create function public.projecto_cliente_nome(p_projecto uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare nome text;
begin
  if not public.projecto_pode_ver(p_projecto, auth.uid()) then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  select c.name into nome from public.projectos p join public.crm_contacts c on c.id = p.cliente_id
  where p.id = p_projecto;
  return nome;
end;
$$;

revoke all on function public.projecto_clientes(), public.projecto_pessoas(uuid), public.projecto_cliente_nome(uuid) from public, anon;
grant execute on function public.projecto_clientes(), public.projecto_pessoas(uuid), public.projecto_cliente_nome(uuid) to authenticated;

create function public.projecto_actualizar_entregavel(p_projecto uuid, p_id uuid, p_estado text, p_data date, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; item public.projecto_entregaveis%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  select * into item from public.projecto_entregaveis where id = p_id and projecto_id = p_projecto for update;
  if projecto.id is null or item.id is null or not item.activo or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor
      and (item.responsavel_id <> actor or not public.projecto_pode_ver(p_projecto, actor))) then
    raise exception 'Entregável não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_estado is null or p_estado not in ('por_iniciar', 'em_curso', 'concluido', 'atrasado')
    or (p_estado = 'concluido') <> (p_data is not null)
    or p_nota is null or length(btrim(p_nota)) not between 1 and 2000 then
    raise exception 'Indique o estado, a nota e, para entregáveis concluídos, a data real.';
  end if;
  update public.projecto_entregaveis set estado = p_estado, data_real = p_data where id = p_id;
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'entregavel_actualizado', jsonb_build_object('entregavel', p_id, 'estado_anterior', item.estado,
    'data_anterior', item.data_real, 'estado', p_estado, 'data_real', p_data, 'nota', btrim(p_nota)));
end;
$$;

create function public.projecto_actualizar_risco(p_projecto uuid, p_id uuid, p_estado text, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; item public.projecto_riscos%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  select * into item from public.projecto_riscos where id = p_id and projecto_id = p_projecto for update;
  if projecto.id is null or item.id is null or not item.activo or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor
      and (item.responsavel_id <> actor or not public.projecto_pode_ver(p_projecto, actor))) then
    raise exception 'Risco não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_estado is null or p_estado not in ('aberto', 'mitigado', 'concretizado')
    or p_nota is null or length(btrim(p_nota)) not between 1 and 2000 then
    raise exception 'Indique o estado e uma nota para o risco.';
  end if;
  update public.projecto_riscos set estado = p_estado where id = p_id;
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'risco_actualizado', jsonb_build_object('risco', p_id, 'estado_anterior', item.estado,
    'estado', p_estado, 'nota', btrim(p_nota)));
end;
$$;
revoke all on function public.projecto_actualizar_entregavel(uuid, uuid, text, date, text),
  public.projecto_actualizar_risco(uuid, uuid, text, text) from public, anon;
grant execute on function public.projecto_actualizar_entregavel(uuid, uuid, text, date, text),
  public.projecto_actualizar_risco(uuid, uuid, text, text) to authenticated;

create function public.projecto_registar_resultado(p_projecto uuid, p_id uuid, p_valor numeric, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; item public.projecto_resultados%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  select * into item from public.projecto_resultados where id = p_id and projecto_id = p_projecto for update;
  if projecto.id is null or item.id is null or not item.activo or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor) then
    raise exception 'Objectivo não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_valor is null or p_valor::text in ('NaN', 'Infinity', '-Infinity') or abs(p_valor) > 1000000000000000
    or p_nota is null or length(btrim(p_nota)) not between 1 and 2000 then
    raise exception 'Indique um resultado numérico e uma nota.';
  end if;
  update public.projecto_resultados set realizado = p_valor where id = p_id;
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'resultado_registado', jsonb_build_object('objectivo', p_id,
    'valor_anterior', item.realizado, 'valor', p_valor, 'nota', btrim(p_nota)));
end;
$$;

create function public.projecto_registar_risco(p_projecto uuid, p_descricao text, p_mitigacao text, p_responsavel uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; actor uuid := auth.uid(); risco uuid := gen_random_uuid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  if not found or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor) then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' then raise exception 'O projecto não está em execução.'; end if;
  if p_descricao is null or length(btrim(p_descricao)) not between 1 and 300
    or p_mitigacao is null or length(btrim(p_mitigacao)) not between 1 and 10000
    or not exists (select 1 from public.projecto_equipa e where e.projecto_id = p_projecto and e.user_id = p_responsavel and e.activo)
    or public.projecto_papel(p_responsavel) is null then
    raise exception 'Indique o risco, a mitigação e um responsável da equipa.';
  end if;
  insert into public.projecto_riscos (id, projecto_id, descricao, mitigacao, responsavel_id, origem)
  values (risco, p_projecto, btrim(p_descricao), btrim(p_mitigacao), p_responsavel, 'execucao');
  update public.projectos set revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'risco_registado', jsonb_build_object('risco', risco, 'descricao', btrim(p_descricao), 'mitigacao', btrim(p_mitigacao)));
end;
$$;

create function public.projecto_guardar_licoes(p_projecto uuid, p_revisao integer, p_dados jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare projecto public.projectos%rowtype; actor uuid := auth.uid();
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  if not found or public.projecto_papel(actor) is null
    or (public.projecto_papel(actor) <> 'admin' and projecto.gestor_id <> actor) then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' or projecto.em_edicao then raise exception 'O projecto deve estar em execução e sem uma versão pendente.'; end if;
  if projecto.revisao <> p_revisao then raise exception 'O projecto foi alterado noutra janela. Actualize a página.'; end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' or octet_length(p_dados::text) > 500000 then
    raise exception 'Os dados das lições são inválidos.';
  end if;
  insert into public.projecto_licoes (projecto_id, dados, actualizado_por)
  values (p_projecto, p_dados, actor)
  on conflict (projecto_id) do update set dados = excluded.dados, actualizado_por = actor, actualizado_em = now();
  update public.projectos set revisao = revisao + 1 where id = p_projecto returning revisao into p_revisao;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, actor, 'licoes_actualizadas', jsonb_build_object('revisao', p_revisao));
  return p_revisao;
end;
$$;
revoke all on function public.projecto_registar_resultado(uuid, uuid, numeric, text),
  public.projecto_registar_risco(uuid, text, text, uuid), public.projecto_guardar_licoes(uuid, integer, jsonb) from public, anon;
grant execute on function public.projecto_registar_resultado(uuid, uuid, numeric, text),
  public.projecto_registar_risco(uuid, text, text, uuid), public.projecto_guardar_licoes(uuid, integer, jsonb) to authenticated;

create function public.projecto_concluir(
  p_projecto uuid, p_revisao integer, p_actor uuid, p_dip_versao integer,
  p_dados jsonb, p_pdf text, p_verificacao uuid, p_aprovado_em timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare
  projecto public.projectos%rowtype;
  actual_versao integer;
  licoes jsonb;
  ficheiro bytea;
begin
  select * into projecto from public.projectos where id = p_projecto for update;
  if not found or public.projecto_papel(p_actor) is null
    or (projecto.patrocinador_id <> p_actor and public.projecto_papel(p_actor) <> 'admin') then
    raise exception 'Projecto não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if projecto.estado <> 'em_execucao' or projecto.em_edicao or projecto.revisao <> p_revisao then
    raise exception 'O projecto foi alterado ou não está pronto para conclusão. Actualize a página.';
  end if;
  select max(d.versao) into actual_versao from public.projecto_documentos d
    where d.projecto_id = p_projecto and d.tipo = 'dip';
  if actual_versao is null or actual_versao <> p_dip_versao then
    raise exception 'A versão de referência do DIP foi alterada.';
  end if;
  select dados into licoes from public.projecto_licoes where projecto_id = p_projecto;
  if licoes is null or licoes = '{}'::jsonb or p_dados -> 'licoes' is distinct from licoes then
    raise exception 'Preencha e guarde as lições aprendidas antes da conclusão.';
  end if;
  if exists (select 1 from public.projecto_resultados r where r.projecto_id = p_projecto and r.activo and r.realizado is null) then
    raise exception 'Registe o resultado real de todos os objectivos.';
  end if;
  if p_pdf is null or p_verificacao is null or p_aprovado_em is null
    or p_aprovado_em > now() + interval '1 minute' or p_aprovado_em < now() - interval '10 minutes' then
    raise exception 'Documento de aprovação inválido.';
  end if;
  ficheiro := decode(p_pdf, 'base64');
  if octet_length(ficheiro) not between 1 and 20000000 then raise exception 'PDF inválido.'; end if;
  insert into public.projecto_documentos (projecto_id, tipo, versao, dip_versao, dados, pdf, sha256, codigo_verificacao, aprovado_por, aprovado_em)
  values (p_projecto, 'licoes', 1, actual_versao, p_dados, ficheiro,
    encode(sha256(ficheiro), 'hex'), p_verificacao, p_actor, p_aprovado_em);
  update public.projectos set estado = 'concluido', concluido_em = p_aprovado_em, revisao = revisao + 1 where id = p_projecto;
  insert into public.projecto_eventos (projecto_id, actor_id, tipo, detalhes)
  values (p_projecto, p_actor, 'projecto_concluido', jsonb_build_object('dip_versao', actual_versao));
end;
$$;
revoke all on function public.projecto_concluir(uuid, integer, uuid, integer, jsonb, text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.projecto_concluir(uuid, integer, uuid, integer, jsonb, text, uuid, timestamptz) to service_role;
