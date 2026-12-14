create table public.orcamentacao_rascunhos (
  id uuid primary key,
  autor_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  orcamento_id uuid references public.orcamentacao_orcamentos(id) on delete cascade,
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 524288),
  revisao integer not null default 1 check (revisao > 0),
  actualizado_em timestamptz not null default now()
);

create unique index orcamentacao_rascunhos_autor_orcamento_idx
  on public.orcamentacao_rascunhos (autor_id, orcamento_id) where orcamento_id is not null;

alter table public.orcamentacao_rascunhos enable row level security;
revoke all on public.orcamentacao_rascunhos from public, anon, authenticated;
grant select on public.orcamentacao_rascunhos to authenticated;
create policy orcamentacao_rascunhos_ver on public.orcamentacao_rascunhos
  for select to authenticated using (autor_id = auth.uid() and public.orcamentacao_pode_gerir());

create function public.orcamentacao_guardar_rascunho(p_id uuid, p_orcamento_id uuid, p_revisao integer, p_dados jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_revisao integer;
begin
  if not coalesce(public.orcamentacao_pode_gerir(), false) then
    raise exception 'Não tem permissão para guardar rascunhos.' using errcode = '42501';
  end if;
  if p_id is null or p_revisao is null or p_revisao < 0 or jsonb_typeof(p_dados) is distinct from 'object'
    or pg_column_size(p_dados) > 524288 then
    raise exception 'O rascunho é inválido.';
  end if;
  if p_orcamento_id is not null and not exists (select 1 from public.orcamentacao_orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado.';
  end if;
  if p_revisao = 0 then
    insert into public.orcamentacao_rascunhos (id, autor_id, orcamento_id, dados)
    values (p_id, auth.uid(), p_orcamento_id, p_dados)
    on conflict do nothing
    returning revisao into v_revisao;
  else
    update public.orcamentacao_rascunhos
    set dados = p_dados, revisao = revisao + 1, actualizado_em = now()
    where id = p_id and autor_id = auth.uid() and orcamento_id is not distinct from p_orcamento_id and revisao = p_revisao
    returning revisao into v_revisao;
  end if;
  if v_revisao is null then
    raise exception 'O rascunho foi alterado noutra janela. Recarregue a página antes de continuar.';
  end if;
  return v_revisao;
end;
$$;

create function public.orcamentacao_eliminar_rascunho(p_id uuid, p_revisao integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(public.orcamentacao_pode_gerir(), false) then
    raise exception 'Não tem permissão para eliminar rascunhos.' using errcode = '42501';
  end if;
  delete from public.orcamentacao_rascunhos where id = p_id and autor_id = auth.uid() and revisao = p_revisao;
  if not found then raise exception 'O rascunho foi alterado ou já não existe. Recarregue a página.'; end if;
end;
$$;

create function public.orcamentacao_concluir_rascunho(p_id uuid, p_revisao integer, p_orcamento_id uuid, p_dados jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_orcamento uuid;
begin
  if not coalesce(public.orcamentacao_pode_gerir(), false) then
    raise exception 'Não tem permissão para guardar orçamentos.' using errcode = '42501';
  end if;
  perform 1 from public.orcamentacao_rascunhos
  where id = p_id and autor_id = auth.uid() and revisao = p_revisao
    and orcamento_id is not distinct from p_orcamento_id for update;
  if not found then raise exception 'O rascunho foi alterado noutra janela. Recarregue a página.'; end if;
  v_orcamento := public.orcamentacao_guardar(p_orcamento_id, p_dados);
  delete from public.orcamentacao_rascunhos where id = p_id;
  return v_orcamento;
end;
$$;

revoke all on function public.orcamentacao_guardar_rascunho(uuid, uuid, integer, jsonb),
  public.orcamentacao_eliminar_rascunho(uuid, integer),
  public.orcamentacao_concluir_rascunho(uuid, integer, uuid, jsonb) from public, anon;
grant execute on function public.orcamentacao_guardar_rascunho(uuid, uuid, integer, jsonb),
  public.orcamentacao_eliminar_rascunho(uuid, integer),
  public.orcamentacao_concluir_rascunho(uuid, integer, uuid, jsonb) to authenticated;
