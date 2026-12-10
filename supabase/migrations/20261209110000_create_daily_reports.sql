alter table public.staff_profiles
  add column if not exists funcao text not null default '',
  add column if not exists activo boolean not null default true;

alter table public.staff_profiles drop constraint if exists staff_profiles_display_name_check;
alter table public.staff_profiles
  add constraint staff_profiles_display_name_check check (length(btrim(display_name)) <= 80),
  add constraint staff_profiles_funcao_check check (length(btrim(funcao)) <= 120);

insert into public.staff_profiles (user_id, display_name)
select id, ''
from auth.users
where raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator')
on conflict (user_id) do nothing;

update public.staff_profiles p
set activo = false
from auth.users u
where u.id = p.user_id
  and coalesce(u.raw_app_meta_data ->> 'role', '') not in ('admin', 'manager', 'collaborator');

create function public.relatorios_criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator') then
    insert into public.staff_profiles (user_id, display_name)
    values (new.id, '')
    on conflict (user_id) do nothing;
    if tg_op = 'UPDATE' and coalesce(old.raw_app_meta_data ->> 'role', '') not in ('admin', 'manager', 'collaborator') then
      update public.staff_profiles set activo = true where user_id = new.id;
    end if;
  elsif tg_op = 'UPDATE' and old.raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator') then
    update public.staff_profiles set activo = false where user_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.relatorios_criar_perfil() from public, anon, authenticated;
create trigger relatorios_criar_perfil
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function public.relatorios_criar_perfil();

create table public.relatorios (
  id uuid primary key default gen_random_uuid(),
  colaborador_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  data date not null,
  semaforo text check (semaforo in ('verde', 'amarelo', 'vermelho')),
  semaforo_motivo text,
  resumo_texto text not null default '' check (char_length(resumo_texto) <= 20000),
  estado text not null default 'rascunho' check (estado in ('rascunho', 'submetido')),
  submetido_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (colaborador_id, data),
  check (
    (estado = 'rascunho' and submetido_em is null and semaforo is null and semaforo_motivo is null)
    or (estado = 'submetido' and submetido_em is not null and semaforo is not null and semaforo_motivo is not null)
  )
);

create table public.tarefas_top3 (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  posicao smallint not null check (posicao between 1 and 3),
  tarefa text not null default '' check (char_length(tarefa) <= 500),
  resultado_esperado text not null default '' check (char_length(resultado_esperado) <= 500),
  origem_id uuid references public.tarefas_top3(id) on delete restrict,
  vezes_adiada integer not null default 0 check (vezes_adiada >= 0),
  estado_final text check (estado_final in ('feito', 'parcial', 'nao_feito')),
  encerrado boolean not null default false,
  unique (relatorio_id, posicao),
  unique (relatorio_id, origem_id),
  check (id <> origem_id)
);

create table public.relatorio_pendentes_ontem (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  top3_id uuid not null references public.tarefas_top3(id) on delete restrict,
  estado text check (estado in ('feito', 'parcial', 'nao_feito')),
  motivo text check (char_length(motivo) <= 500),
  tipo_causa text check (tipo_causa in ('dependencia_terceiros', 'falta_recurso', 'prioridade_mudou', 'esquecimento', 'outro')),
  nova_data date,
  precisa_do boolean,
  precisa_do_detalhe text check (char_length(precisa_do_detalhe) <= 500),
  incluir_top3 boolean not null default true,
  unique (relatorio_id, top3_id),
  unique (top3_id)
);

create table public.relatorio_resultados (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  posicao smallint not null check (posicao between 1 and 3),
  descricao text not null default '' check (char_length(descricao) <= 500),
  valor text check (char_length(valor) <= 120),
  unique (relatorio_id, posicao)
);

create table public.relatorio_pendentes_abertos (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  tarefa text not null default '' check (char_length(tarefa) <= 500),
  dono text not null default '' check (char_length(dono) <= 120),
  prazo date,
  proximo_passo text not null default '' check (char_length(proximo_passo) <= 500)
);

create table public.relatorio_bloqueios (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  descricao text not null default '' check (char_length(descricao) <= 500),
  urgencia text check (urgencia in ('baixa', 'media', 'alta')),
  mitigacao text not null default '' check (char_length(mitigacao) <= 500),
  precisa_do boolean
);

create index relatorios_colaborador_data_idx on public.relatorios (colaborador_id, data desc);
create index relatorios_estado_idx on public.relatorios (estado);
create index tarefas_top3_estado_encerrado_idx on public.tarefas_top3 (estado_final, encerrado);
create index tarefas_top3_origem_idx on public.tarefas_top3 (origem_id) where origem_id is not null;
create index relatorio_pendentes_abertos_relatorio_idx on public.relatorio_pendentes_abertos (relatorio_id);
create index relatorio_bloqueios_relatorio_idx on public.relatorio_bloqueios (relatorio_id);

create function public.relatorios_papel_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.raw_app_meta_data ->> 'role'
  from auth.users u
  where u.id = auth.uid()
    and (u.banned_until is null or u.banned_until <= now());
$$;

create function public.relatorios_pode_ver(p_relatorio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.relatorios r
    where r.id = p_relatorio_id
      and (
        public.relatorios_papel_actual() = 'admin'
        or (
          public.relatorios_papel_actual() in ('admin', 'manager', 'collaborator')
          and r.colaborador_id = auth.uid()
        )
      )
  );
$$;

create function public.relatorios_pode_editar(p_relatorio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.relatorios r
    join public.staff_profiles p on p.user_id = r.colaborador_id
    where r.id = p_relatorio_id and r.colaborador_id = auth.uid()
      and r.estado = 'rascunho' and p.activo
      and public.relatorios_papel_actual() in ('admin', 'manager', 'collaborator')
  );
$$;

create function public.relatorios_pendente_valido(p_relatorio_id uuid, p_top3_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.relatorios r
    join public.tarefas_top3 t on t.id = p_top3_id
    join public.relatorios anterior on anterior.id = t.relatorio_id
    where r.id = p_relatorio_id and r.colaborador_id = auth.uid()
      and r.colaborador_id = anterior.colaborador_id
      and anterior.estado = 'submetido'
      and anterior.data = (
        select max(r2.data) from public.relatorios r2
        where r2.colaborador_id = r.colaborador_id
          and r2.estado = 'submetido' and r2.data < r.data
      )
  );
$$;

revoke all on function public.relatorios_papel_actual() from public, anon;
revoke all on function public.relatorios_pode_ver(uuid) from public, anon;
revoke all on function public.relatorios_pode_editar(uuid) from public, anon;
revoke all on function public.relatorios_pendente_valido(uuid, uuid) from public, anon;
grant execute on function public.relatorios_papel_actual() to authenticated;
grant execute on function public.relatorios_pode_ver(uuid) to authenticated;
grant execute on function public.relatorios_pode_editar(uuid) to authenticated;
grant execute on function public.relatorios_pendente_valido(uuid, uuid) to authenticated;

alter table public.staff_profiles enable row level security;
create policy relatorios_ler_perfis on public.staff_profiles for select to authenticated
  using (
    public.relatorios_papel_actual() = 'admin'
    or (user_id = auth.uid() and public.relatorios_papel_actual() in ('manager', 'collaborator'))
  );
grant select on public.staff_profiles to authenticated;

alter table public.relatorios enable row level security;
revoke all on public.relatorios from public, anon, authenticated;
grant select, delete on public.relatorios to authenticated;
grant insert (id, colaborador_id, data) on public.relatorios to authenticated;
grant update (resumo_texto) on public.relatorios to authenticated;
grant all on public.relatorios to service_role;

create policy relatorios_ler on public.relatorios for select to authenticated
  using (public.relatorios_pode_ver(id));
create policy relatorios_criar on public.relatorios for insert to authenticated
  with check (
    colaborador_id = auth.uid()
    and data = (now() at time zone 'Africa/Luanda')::date
    and estado = 'rascunho'
    and public.relatorios_papel_actual() in ('admin', 'manager', 'collaborator')
    and exists (select 1 from public.staff_profiles p where p.user_id = auth.uid() and p.activo)
  );
create policy relatorios_editar on public.relatorios for update to authenticated
  using (public.relatorios_pode_editar(id))
  with check (public.relatorios_pode_editar(id));
create policy relatorios_apagar on public.relatorios for delete to authenticated
  using (public.relatorios_pode_editar(id));

do $$
declare nome text;
begin
  foreach nome in array array[
    'tarefas_top3', 'relatorio_pendentes_ontem', 'relatorio_resultados',
    'relatorio_pendentes_abertos', 'relatorio_bloqueios'
  ] loop
    execute format('alter table public.%I enable row level security', nome);
    execute format('revoke all on public.%I from public, anon, authenticated', nome);
    execute format('grant select, delete on public.%I to authenticated', nome);
    execute format('grant all on public.%I to service_role', nome);
    execute format(
      'create policy ler on public.%I for select to authenticated using (public.relatorios_pode_ver(relatorio_id))', nome
    );
    execute format(
      'create policy editar on public.%I for update to authenticated using (public.relatorios_pode_editar(relatorio_id)) with check (public.relatorios_pode_editar(relatorio_id))', nome
    );
    execute format(
      'create policy apagar on public.%I for delete to authenticated using (public.relatorios_pode_editar(relatorio_id))', nome
    );
  end loop;
end;
$$;

grant insert (id, relatorio_id, posicao, tarefa, resultado_esperado, origem_id),
  update (posicao, tarefa, resultado_esperado, origem_id) on public.tarefas_top3 to authenticated;
grant insert (id, relatorio_id, top3_id, estado, motivo, tipo_causa, nova_data, precisa_do, precisa_do_detalhe, incluir_top3),
  update (estado, motivo, tipo_causa, nova_data, precisa_do, precisa_do_detalhe, incluir_top3)
  on public.relatorio_pendentes_ontem to authenticated;
grant insert (id, relatorio_id, posicao, descricao, valor),
  update (posicao, descricao, valor) on public.relatorio_resultados to authenticated;
grant insert (id, relatorio_id, tarefa, dono, prazo, proximo_passo),
  update (tarefa, dono, prazo, proximo_passo) on public.relatorio_pendentes_abertos to authenticated;
grant insert (id, relatorio_id, descricao, urgencia, mitigacao, precisa_do),
  update (descricao, urgencia, mitigacao, precisa_do) on public.relatorio_bloqueios to authenticated;

create policy inserir on public.tarefas_top3 for insert to authenticated
  with check (public.relatorios_pode_editar(relatorio_id));
create policy inserir on public.relatorio_pendentes_ontem for insert to authenticated
  with check (public.relatorios_pode_editar(relatorio_id) and public.relatorios_pendente_valido(relatorio_id, top3_id));
create policy inserir on public.relatorio_resultados for insert to authenticated
  with check (public.relatorios_pode_editar(relatorio_id));
create policy inserir on public.relatorio_pendentes_abertos for insert to authenticated
  with check (public.relatorios_pode_editar(relatorio_id));
create policy inserir on public.relatorio_bloqueios for insert to authenticated
  with check (public.relatorios_pode_editar(relatorio_id));

create function public.relatorios_definir_continuacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare adiamentos integer;
begin
  if new.origem_id is null then
    new.vezes_adiada := 0;
  else
    select t.vezes_adiada into adiamentos
    from public.relatorio_pendentes_ontem p
    join public.tarefas_top3 t on t.id = p.top3_id
    where p.relatorio_id = new.relatorio_id and p.top3_id = new.origem_id
      and p.estado in ('parcial', 'nao_feito') and p.incluir_top3;
    if not found then
      raise exception 'A continuação deve corresponder a um pendente por concluir deste relatório.';
    end if;
    new.vezes_adiada := adiamentos + 1;
  end if;
  return new;
end;
$$;

revoke all on function public.relatorios_definir_continuacao() from public, anon, authenticated;
create trigger relatorios_definir_continuacao
  before insert or update of origem_id on public.tarefas_top3
  for each row execute function public.relatorios_definir_continuacao();

create function public.relatorios_bloquear_alteracoes_submetidas()
returns trigger
language plpgsql
set search_path = ''
as $$
declare estado_relatorio text;
begin
  if current_user = 'authenticated' then
    select r.estado into estado_relatorio
    from public.relatorios r
    where r.id = case when tg_op = 'DELETE' then old.relatorio_id else new.relatorio_id end
    for key share;
    if estado_relatorio is distinct from 'rascunho' then
      raise exception 'O relatório já não pode ser alterado.' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.relatorios_bloquear_alteracoes_submetidas() from public, anon, authenticated;
do $$
declare nome text;
begin
  foreach nome in array array[
    'tarefas_top3', 'relatorio_pendentes_ontem', 'relatorio_resultados',
    'relatorio_pendentes_abertos', 'relatorio_bloqueios'
  ] loop
    execute format(
      'create trigger relatorios_bloquear_alteracoes before insert or update or delete on public.%I for each row execute function public.relatorios_bloquear_alteracoes_submetidas()', nome
    );
  end loop;
end;
$$;

create function public.relatorios_submeter(p_relatorio_id uuid, p_resumo_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  relatorio public.relatorios%rowtype;
  anterior_id uuid;
  total integer;
  feitos integer;
  parciais integer;
  nao_feitos integer;
  mais_adiado integer;
  cor text;
  motivo_automatico text;
begin
  if public.relatorios_papel_actual() not in ('admin', 'manager', 'collaborator')
     or public.relatorios_papel_actual() is null then
    raise exception 'Não tem permissão para submeter relatórios.' using errcode = '42501';
  end if;
  select r.* into relatorio
  from public.relatorios r
  join public.staff_profiles p on p.user_id = r.colaborador_id
  where r.id = p_relatorio_id and r.colaborador_id = auth.uid() and p.activo
  for update of r;
  if not found then
    raise exception 'Relatório não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if relatorio.estado <> 'rascunho' then
    raise exception 'O relatório já foi submetido.';
  end if;
  if relatorio.data <> (now() at time zone 'Africa/Luanda')::date then
    raise exception 'Só pode submeter o relatório do dia actual.';
  end if;
  if p_resumo_texto is null or length(btrim(p_resumo_texto)) = 0 or char_length(p_resumo_texto) > 20000 then
    raise exception 'Gere e reveja o resumo antes de submeter.';
  end if;

  select r.id into anterior_id
  from public.relatorios r
  where r.colaborador_id = relatorio.colaborador_id
    and r.estado = 'submetido' and r.data < relatorio.data
  order by r.data desc limit 1;

  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id
      and not exists (
        select 1 from public.tarefas_top3 t
        where t.id = p.top3_id and t.relatorio_id = anterior_id
      )
  ) or exists (
    select 1 from public.tarefas_top3 t
    where t.relatorio_id = anterior_id
      and not exists (
        select 1 from public.relatorio_pendentes_ontem p
        where p.relatorio_id = p_relatorio_id and p.top3_id = t.id
      )
  ) or (anterior_id is not null and (select count(*) from public.tarefas_top3 where relatorio_id = anterior_id) <> 3) then
    raise exception 'Os pendentes de ontem não correspondem ao último relatório submetido.';
  end if;

  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado is null
  ) then
    raise exception 'Indique o estado de todos os pendentes de ontem.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado in ('parcial', 'nao_feito')
      and nullif(btrim(p.motivo), '') is null
  ) then
    raise exception 'Indique o motivo de cada pendente parcial ou não feito.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado in ('parcial', 'nao_feito') and p.tipo_causa is null
  ) then
    raise exception 'Indique o tipo de causa de cada pendente parcial ou não feito.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado in ('parcial', 'nao_feito')
      and (p.nova_data is null or p.nova_data < (now() at time zone 'Africa/Luanda')::date)
  ) then
    raise exception 'Indique uma nova data de conclusão que não seja anterior a hoje.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado in ('parcial', 'nao_feito')
      and (p.precisa_do is null or (p.precisa_do and nullif(btrim(p.precisa_do_detalhe), '') is null))
  ) then
    raise exception 'Indique se precisa da Direcção e, caso sim, em quê.';
  end if;

  if (select count(*) from public.relatorio_resultados where relatorio_id = p_relatorio_id) not between 1 and 3
     or exists (select 1 from public.relatorio_resultados where relatorio_id = p_relatorio_id and btrim(descricao) = '') then
    raise exception 'Indique entre um e três resultados do dia.';
  end if;
  if (select count(*) from public.tarefas_top3 where relatorio_id = p_relatorio_id) <> 3
     or exists (select 1 from public.tarefas_top3 where relatorio_id = p_relatorio_id and (btrim(tarefa) = '' or btrim(resultado_esperado) = '')) then
    raise exception 'Preencha exactamente três tarefas e os respectivos resultados esperados.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado in ('parcial', 'nao_feito') and p.incluir_top3
      and not exists (select 1 from public.tarefas_top3 t where t.relatorio_id = p_relatorio_id and t.origem_id = p.top3_id)
  ) or exists (
    select 1 from public.tarefas_top3 t
    where t.relatorio_id = p_relatorio_id and t.origem_id is not null
      and not exists (
        select 1 from public.relatorio_pendentes_ontem p
        where p.relatorio_id = p_relatorio_id and p.top3_id = t.origem_id
          and p.estado in ('parcial', 'nao_feito') and p.incluir_top3
      )
  ) then
    raise exception 'Confirme as continuações incluídas no Top 3.';
  end if;
  if exists (
    select 1 from public.relatorio_pendentes_abertos
    where relatorio_id = p_relatorio_id
      and (btrim(tarefa) = '' or btrim(dono) = '' or prazo is null or btrim(proximo_passo) = '')
  ) then
    raise exception 'Preencha todos os campos dos pendentes abertos.';
  end if;
  if exists (
    select 1 from public.relatorio_bloqueios
    where relatorio_id = p_relatorio_id
      and (btrim(descricao) = '' or urgencia is null or btrim(mitigacao) = '' or precisa_do is null)
  ) then
    raise exception 'Preencha todos os campos dos bloqueios e riscos.';
  end if;

  select count(*)::integer,
    count(*) filter (where p.estado = 'feito')::integer,
    count(*) filter (where p.estado = 'parcial')::integer,
    count(*) filter (where p.estado = 'nao_feito')::integer,
    coalesce(max(t.vezes_adiada + case when p.estado in ('parcial', 'nao_feito') then 1 else 0 end), 0)
  into total, feitos, parciais, nao_feitos, mais_adiado
  from public.relatorio_pendentes_ontem p
  join public.tarefas_top3 t on t.id = p.top3_id
  where p.relatorio_id = p_relatorio_id;

  cor := case when nao_feitos >= 2 or mais_adiado >= 3 then 'vermelho'
    when parciais > 0 or nao_feitos > 0 then 'amarelo' else 'verde' end;
  if total = 0 then
    motivo_automatico := 'Sem pendentes de ontem';
  else
    motivo_automatico := format('%s de %s %s', feitos, total,
      case when total = 1 then 'pendente cumprido' else 'pendentes cumpridos' end);
  end if;
  if parciais > 0 then
    motivo_automatico := motivo_automatico || format('; %s %s', parciais,
      case when parciais = 1 then 'parcial' else 'parciais' end);
  end if;
  if nao_feitos > 0 then
    motivo_automatico := motivo_automatico || format('; %s %s', nao_feitos,
      case when nao_feitos = 1 then 'não feito' else 'não feitos' end);
  end if;
  if mais_adiado >= 3 then
    motivo_automatico := motivo_automatico || '; há um pendente adiado 3 ou mais vezes';
  end if;

  update public.tarefas_top3 t set estado_final = p.estado
  from public.relatorio_pendentes_ontem p
  where p.relatorio_id = p_relatorio_id and t.id = p.top3_id;

  with recursive concluidas(id) as (
    select p.top3_id from public.relatorio_pendentes_ontem p
    where p.relatorio_id = p_relatorio_id and p.estado = 'feito'
    union
    select t.origem_id from public.tarefas_top3 t
    join concluidas c on c.id = t.id where t.origem_id is not null
  )
  update public.tarefas_top3
  set encerrado = true
  where id in (select id from concluidas) and estado_final in ('parcial', 'nao_feito');

  update public.relatorios
  set estado = 'submetido', semaforo = cor, semaforo_motivo = motivo_automatico,
    resumo_texto = p_resumo_texto, submetido_em = now()
  where id = p_relatorio_id;
end;
$$;

revoke all on function public.relatorios_submeter(uuid, text) from public, anon;
grant execute on function public.relatorios_submeter(uuid, text) to authenticated;

create view public.pendentes_em_aberto
with (security_invoker = true)
as
select
  t.id as top3_id, r.colaborador_id, s.display_name as colaborador,
  s.funcao, t.tarefa, t.estado_final, p.motivo, p.tipo_causa,
  p.nova_data, t.vezes_adiada + 1 as vezes_adiada, p.precisa_do, p.precisa_do_detalhe,
  r.data as data_relatorio
from public.tarefas_top3 t
join public.relatorio_pendentes_ontem p on p.top3_id = t.id
join public.relatorios r on r.id = p.relatorio_id and r.estado = 'submetido'
join public.staff_profiles s on s.user_id = r.colaborador_id
where t.estado_final in ('parcial', 'nao_feito')
  and not t.encerrado and public.relatorios_papel_actual() = 'admin';

revoke all on public.pendentes_em_aberto from public, anon, authenticated;
grant select on public.pendentes_em_aberto to authenticated;

create function public.relatorios_encerrar_pendente(p_top3_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.relatorios_papel_actual() is distinct from 'admin' then
    raise exception 'Não tem permissão para encerrar pendentes.' using errcode = '42501';
  end if;
  update public.tarefas_top3
  set encerrado = true
  where id = p_top3_id and estado_final in ('parcial', 'nao_feito') and not encerrado;
  if not found then
    raise exception 'O pendente não existe ou já está encerrado.';
  end if;
end;
$$;

revoke all on function public.relatorios_encerrar_pendente(uuid) from public, anon;
grant execute on function public.relatorios_encerrar_pendente(uuid) to authenticated;
