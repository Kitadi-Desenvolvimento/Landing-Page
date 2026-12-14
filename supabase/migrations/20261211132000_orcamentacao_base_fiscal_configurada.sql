alter table public.orcamentacao_regras_fiscais
  add column if not exists base_fixa_centimos bigint;

update public.orcamentacao_regras_fiscais r
set base_fixa_centimos = coalesce((
  select i.base_centimos
  from public.orcamentacao_impostos i
  join public.orcamentacao_componentes c on c.id = i.componente_id
  join public.orcamentacao_orcamentos o on o.id = c.orcamento_id
  where i.regra_id = r.id
    and i.base_tipo_snapshot = 'valor_manual'
  order by o.actualizado_em desc
  limit 1
), 0)
where r.base_tipo = 'valor_manual'
  and r.base_fixa_centimos is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orcamentacao_regras_fiscais_base_fixa_range_check'
      and conrelid = 'public.orcamentacao_regras_fiscais'::regclass
  ) then
    alter table public.orcamentacao_regras_fiscais
      add constraint orcamentacao_regras_fiscais_base_fixa_range_check
      check (base_fixa_centimos is null or base_fixa_centimos between 0 and 9007199254740991);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'orcamentacao_regras_fiscais_base_fixa_tipo_check'
      and conrelid = 'public.orcamentacao_regras_fiscais'::regclass
  ) then
    alter table public.orcamentacao_regras_fiscais
      add constraint orcamentacao_regras_fiscais_base_fixa_tipo_check
      check (base_tipo <> 'valor_manual' or base_fixa_centimos is not null);
  end if;
end;
$$;

create or replace function public.orcamentacao_guardar_regra_fiscal(
  p_id uuid, p_nome text, p_natureza text, p_percentagem numeric, p_base_tipo text,
  p_base_fixa_centimos bigint, p_efeito text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  if not public.orcamentacao_pode_gerir() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if length(btrim(p_nome)) not between 1 and 120
    or p_natureza not in ('iva', 'retencao', 'outro')
    or p_percentagem < 0
    or p_base_tipo not in ('valor_bruto', 'valor_manual')
    or (p_base_tipo = 'valor_manual' and p_base_fixa_centimos is null)
    or (p_base_fixa_centimos is not null and p_base_fixa_centimos not between 0 and 9007199254740991)
    or p_efeito not in ('deducao', 'acrescimo') then
    raise exception 'A configuração fiscal é inválida.';
  end if;
  if p_id is not null then
    update public.orcamentacao_regras_fiscais set activo = false where id = p_id and activo;
    if not found then raise exception 'Configuração fiscal não encontrada ou inactiva.'; end if;
  end if;
  insert into public.orcamentacao_regras_fiscais (
    id, nome, natureza, percentagem, base_tipo, base_fixa_centimos, efeito, criado_por
  ) values (v_id, btrim(p_nome), p_natureza, p_percentagem, p_base_tipo, p_base_fixa_centimos, p_efeito, auth.uid());
  return v_id;
end;
$$;

revoke all on function public.orcamentacao_guardar_regra_fiscal(uuid, text, text, numeric, text, bigint, text)
  from public, anon;
grant execute on function public.orcamentacao_guardar_regra_fiscal(uuid, text, text, numeric, text, bigint, text)
  to authenticated;

do $$
begin
  if to_regprocedure('public.orcamentacao_guardar_regra_fiscal(uuid,text,text,numeric,text,text)') is not null then
    execute 'revoke all on function public.orcamentacao_guardar_regra_fiscal(uuid, text, text, numeric, text, text) from public, anon, authenticated';
  end if;
end;
$$;

notify pgrst, 'reload schema';
