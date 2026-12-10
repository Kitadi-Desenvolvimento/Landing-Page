create or replace function public.relatorios_equipa()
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
  select p.user_id, coalesce(nullif(btrim(p.display_name), ''), u.email::text, 'Nome não definido'),
    coalesce(u.email::text, ''), p.funcao, p.activo
  from public.staff_profiles p
  join auth.users u on u.id = p.user_id
  where u.raw_app_meta_data ->> 'role' in ('admin', 'manager', 'collaborator');
end;
$$;
