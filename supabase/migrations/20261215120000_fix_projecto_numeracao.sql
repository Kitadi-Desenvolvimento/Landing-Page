create or replace function public.projecto_criar(p_cliente uuid, p_gestor uuid, p_patrocinador uuid)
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

  -- O upsert bloqueia o contador até ao fim da transacção, serializando criações do mesmo ano.
  insert into public.projecto_numeracao as n (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = n.ultimo + 1 returning ultimo into numero;

  update public.projecto_numeracao n
  set ultimo = greatest(n.ultimo, coalesce((
    select max(substring(p.codigo from ('^KG-PRJ-' || v_ano::text || '-([0-9]+)$'))::numeric)
    from public.projectos p
    where p.codigo like 'KG-PRJ-' || v_ano::text || '-%'
  ), 0) + 1)
  where n.ano = v_ano
  returning n.ultimo into numero;

  loop
    insert into public.projectos (codigo, cliente_id, gestor_id, patrocinador_id, criado_por)
    values ('KG-PRJ-' || v_ano::text || '-' || lpad(numero::text, greatest(3, length(numero::text)), '0'), p_cliente, p_gestor, p_patrocinador, actor)
    on conflict (codigo) do nothing
    returning id into projecto;
    exit when projecto is not null;

    update public.projecto_numeracao n set ultimo = n.ultimo + 1
    where n.ano = v_ano returning n.ultimo into numero;
  end loop;

  insert into public.projecto_eventos (projecto_id, actor_id, tipo) values (projecto, actor, 'criado');
  return projecto;
end;
$$;
