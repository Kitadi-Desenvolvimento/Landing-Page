create table public.orcamentacao_numeracao (
  ano integer primary key,
  ultimo integer not null check (ultimo > 0)
);

create table public.orcamentacao_orcamentos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nome text not null check (length(btrim(nome)) between 1 and 160),
  cliente_id uuid not null references public.crm_contacts(id) on delete restrict,
  projecto_id uuid references public.projectos(id) on delete set null,
  descricao text not null default '' check (length(descricao) <= 5000),
  data_evento date,
  responsavel_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  estado text not null default 'em_elaboracao' check (estado in ('em_elaboracao', 'finalizado')),
  percentagem_despesas_extras numeric(12, 4) not null default 0 check (percentagem_despesas_extras >= 0),
  total_facilitadores_centimos bigint not null default 0 check (total_facilitadores_centimos between 0 and 9007199254740991),
  total_merchandising_centimos bigint not null default 0 check (total_merchandising_centimos between 0 and 9007199254740991),
  total_logistica_centimos bigint not null default 0 check (total_logistica_centimos between 0 and 9007199254740991),
  subtotal_base_centimos bigint not null default 0 check (subtotal_base_centimos between 0 and 9007199254740991),
  despesas_extras_centimos bigint not null default 0 check (despesas_extras_centimos between 0 and 9007199254740991),
  valor_total_centimos bigint not null default 0 check (valor_total_centimos between 0 and 9007199254740991),
  observacoes text not null default '' check (length(observacoes) <= 10000),
  criado_em timestamptz not null default now(),
  actualizado_em timestamptz not null default now()
);

create table public.orcamentacao_catalogo (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 180),
  descricao text not null default '' check (length(descricao) <= 1000),
  categoria text not null check (categoria in ('facilitadores', 'merchandising', 'logistica')),
  preco_referencia_centimos bigint check (preco_referencia_centimos is null or preco_referencia_centimos between 0 and 9007199254740991),
  activo boolean not null default true,
  criado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  criado_em timestamptz not null default now(),
  actualizado_em timestamptz not null default now()
);

create table public.orcamentacao_regras_fiscais (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 120),
  natureza text not null check (natureza in ('iva', 'retencao', 'outro')),
  percentagem numeric(12, 4) not null check (percentagem >= 0),
  base_tipo text not null check (base_tipo in ('valor_bruto', 'valor_manual')),
  base_fixa_centimos bigint check (base_fixa_centimos is null or base_fixa_centimos between 0 and 9007199254740991),
  efeito text not null default 'deducao' check (efeito in ('deducao', 'acrescimo')),
  activo boolean not null default true,
  criado_por uuid not null references public.staff_profiles(user_id) on delete restrict,
  criado_em timestamptz not null default now()
);

create unique index orcamentacao_regras_fiscais_nome_activo_idx
  on public.orcamentacao_regras_fiscais (lower(nome)) where activo;

create table public.orcamentacao_itens (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.orcamentacao_orcamentos(id) on delete cascade,
  catalogo_id uuid references public.orcamentacao_catalogo(id) on delete set null,
  categoria text not null check (categoria in ('facilitadores', 'merchandising', 'logistica')),
  descricao text not null check (length(btrim(descricao)) between 1 and 500),
  preco_unitario_centimos bigint not null check (preco_unitario_centimos between 0 and 9007199254740991),
  quantidade numeric(14, 4) not null check (quantidade > 0),
  subtotal_centimos bigint not null check (subtotal_centimos between 0 and 9007199254740991),
  posicao integer not null default 0 check (posicao >= 0)
);

create table public.orcamentacao_componentes (
  id uuid primary key default gen_random_uuid(),
  orcamento_id uuid not null references public.orcamentacao_orcamentos(id) on delete cascade,
  descricao text not null check (length(btrim(descricao)) between 1 and 300),
  valor_bruto_centimos bigint not null check (valor_bruto_centimos between 0 and 9007199254740991),
  valor_disponivel_centimos bigint not null check (valor_disponivel_centimos between -9007199254740991 and 9007199254740991),
  posicao integer not null default 0 check (posicao >= 0)
);

create table public.orcamentacao_impostos (
  id uuid primary key default gen_random_uuid(),
  componente_id uuid not null references public.orcamentacao_componentes(id) on delete cascade,
  regra_id uuid references public.orcamentacao_regras_fiscais(id) on delete set null,
  nome_snapshot text not null check (length(btrim(nome_snapshot)) between 1 and 120),
  natureza_snapshot text not null check (natureza_snapshot in ('iva', 'retencao', 'outro')),
  percentagem_snapshot numeric(12, 4) not null check (percentagem_snapshot >= 0),
  base_tipo_snapshot text not null check (base_tipo_snapshot in ('valor_bruto', 'valor_manual')),
  efeito_snapshot text not null check (efeito_snapshot in ('deducao', 'acrescimo')),
  base_centimos bigint not null check (base_centimos between 0 and 9007199254740991),
  valor_centimos bigint not null check (valor_centimos between 0 and 9007199254740991),
  modo text not null check (modo in ('automatico', 'manual'))
);

create index orcamentacao_orcamentos_criado_idx on public.orcamentacao_orcamentos (criado_em desc);
create index orcamentacao_orcamentos_projecto_idx on public.orcamentacao_orcamentos (projecto_id);
create index orcamentacao_orcamentos_cliente_idx on public.orcamentacao_orcamentos (cliente_id);
create index orcamentacao_itens_orcamento_idx on public.orcamentacao_itens (orcamento_id, posicao);
create index orcamentacao_componentes_orcamento_idx on public.orcamentacao_componentes (orcamento_id, posicao);

create function public.orcamentacao_papel(p_user uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select u.raw_app_meta_data ->> 'role'
  from auth.users u
  join public.staff_profiles p on p.user_id = u.id and p.activo
  where u.id = p_user
    and (u.banned_until is null or u.banned_until <= now())
    and u.raw_app_meta_data ->> 'role' in ('admin', 'manager');
$$;

create function public.orcamentacao_pode_gerir()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.orcamentacao_papel(auth.uid()) in ('admin', 'manager');
$$;

create function public.orcamentacao_opcoes()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.orcamentacao_pode_gerir() then
    raise exception 'Não tem permissão para consultar a orçamentação.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) order by c.name)
      from public.crm_contacts c
    ), '[]'::jsonb),
    'responsaveis', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.user_id, 'nome', nullif(p.display_name, '')) order by p.display_name)
      from public.staff_profiles p
      where p.activo
    ), '[]'::jsonb),
    'projectos', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'codigo', p.codigo, 'nome', p.nome) order by p.criado_em desc)
      from (
        select pr.id, pr.codigo, coalesce(nullif(pr.rascunho #>> '{identificacao,nome}', ''), pr.codigo) as nome, pr.criado_em
        from public.projectos pr
      ) p
    ), '[]'::jsonb)
  );
end;
$$;

create function public.orcamentacao_guardar(p_id uuid, p_dados jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_ano integer := extract(year from now() at time zone 'Africa/Luanda');
  v_numero integer;
  v_codigo text;
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_nome text := btrim(coalesce(p_dados ->> 'nome', ''));
  v_cliente uuid := (p_dados ->> 'clienteId')::uuid;
  v_projecto uuid := nullif(p_dados ->> 'projectoId', '')::uuid;
  v_percentagem numeric := coalesce(nullif(p_dados ->> 'percentagemDespesasExtras', '')::numeric, 0);
  v_facilitadores bigint := 0;
  v_merchandising bigint := 0;
  v_logistica bigint := 0;
  v_base bigint := 0;
  v_extra bigint := 0;
  v_total bigint := 0;
  v_item jsonb;
  v_regra public.orcamentacao_regras_fiscais%rowtype;
  v_regra_id uuid;
  v_regra_ids uuid[] := '{}'::uuid[];
  v_preco bigint;
  v_quantidade numeric;
  v_subtotal bigint;
  v_bruto bigint;
  v_disponivel bigint;
  v_base_imposto bigint;
  v_valor_imposto bigint;
  v_taxa numeric;
  v_nome_imposto text;
  v_natureza text;
  v_base_tipo text;
  v_efeito text;
  v_catalogo uuid;
  v_componente_id uuid;
  v_posicao integer;
begin
  if not public.orcamentacao_pode_gerir() then
    raise exception 'Não tem permissão para guardar orçamentos.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_dados) <> 'object'
    or length(v_nome) not between 1 and 160
    or v_cliente is null
    or v_percentagem < 0
    or jsonb_typeof(coalesce(p_dados -> 'itens', '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_dados -> 'regrasFiscais', '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_dados -> 'regrasFiscais', '[]'::jsonb)) > 30 then
    raise exception 'Os dados do orçamento são inválidos.';
  end if;
  if not exists (select 1 from public.crm_contacts c where c.id = v_cliente) then
    raise exception 'Seleccione um cliente existente.';
  end if;
  if v_projecto is not null and not exists (select 1 from public.projectos p where p.id = v_projecto) then
    raise exception 'Seleccione um projecto existente.';
  end if;

  if p_id is null then
    insert into public.orcamentacao_numeracao (ano, ultimo) values (v_ano, 1)
    on conflict (ano) do update set ultimo = public.orcamentacao_numeracao.ultimo + 1
    returning ultimo into v_numero;
    v_codigo := format('ORC-%s-%s', v_ano, lpad(v_numero::text, 4, '0'));
    insert into public.orcamentacao_orcamentos (
      id, codigo, nome, cliente_id, projecto_id, descricao, data_evento, responsavel_id,
      percentagem_despesas_extras, observacoes
    ) values (
      v_id, v_codigo, v_nome, v_cliente, v_projecto,
      left(coalesce(p_dados ->> 'descricao', ''), 5000),
      nullif(p_dados ->> 'dataEvento', '')::date,
      v_actor,
      v_percentagem,
      left(coalesce(p_dados ->> 'observacoes', ''), 10000)
    );
  else
    perform 1 from public.orcamentacao_orcamentos where id = p_id for update;
    if not found then raise exception 'Orçamento não encontrado.'; end if;
    update public.orcamentacao_orcamentos set
      nome = v_nome,
      cliente_id = v_cliente,
      projecto_id = v_projecto,
      descricao = left(coalesce(p_dados ->> 'descricao', ''), 5000),
      data_evento = nullif(p_dados ->> 'dataEvento', '')::date,
      percentagem_despesas_extras = v_percentagem,
      observacoes = left(coalesce(p_dados ->> 'observacoes', ''), 10000),
      actualizado_em = now()
    where id = p_id;
    delete from public.orcamentacao_itens where orcamento_id = p_id;
    delete from public.orcamentacao_componentes where orcamento_id = p_id;
  end if;

  v_posicao := 0;
  for v_item in select value from jsonb_array_elements(coalesce(p_dados -> 'itens', '[]'::jsonb)) loop
    if v_posicao >= 500 then raise exception 'Um orçamento não pode ter mais de 500 itens.'; end if;
    if v_item ->> 'categoria' not in ('facilitadores', 'merchandising', 'logistica')
      or length(btrim(coalesce(v_item ->> 'descricao', ''))) not between 1 and 500 then
      raise exception 'Uma linha do orçamento tem categoria ou descrição inválida.';
    end if;
    v_preco := (v_item ->> 'precoUnitarioCentimos')::bigint;
    v_quantidade := (v_item ->> 'quantidade')::numeric;
    v_catalogo := nullif(v_item ->> 'catalogoId', '')::uuid;
    if v_preco not between 0 and 9007199254740991
      or v_quantidade <= 0 or v_quantidade > 100000000
      or v_quantidade <> round(v_quantidade, 4) then
      raise exception 'Os preços e as quantidades devem ser valores válidos e não negativos.';
    end if;
    if v_catalogo is not null and not exists (
      select 1 from public.orcamentacao_catalogo c where c.id = v_catalogo
    ) then raise exception 'Um item do catálogo já não existe.'; end if;
    v_subtotal := round(v_preco * v_quantidade)::bigint;
    if v_subtotal not between 0 and 9007199254740991 then raise exception 'O subtotal excede o limite permitido.'; end if;
    insert into public.orcamentacao_itens (
      orcamento_id, catalogo_id, categoria, descricao, preco_unitario_centimos,
      quantidade, subtotal_centimos, posicao
    ) values (
      v_id, v_catalogo, v_item ->> 'categoria', btrim(v_item ->> 'descricao'),
      v_preco, v_quantidade, v_subtotal, v_posicao
    );
    if v_item ->> 'categoria' = 'facilitadores' then v_facilitadores := v_facilitadores + v_subtotal;
    elsif v_item ->> 'categoria' = 'merchandising' then v_merchandising := v_merchandising + v_subtotal;
    else v_logistica := v_logistica + v_subtotal;
    end if;
    v_posicao := v_posicao + 1;
  end loop;

  v_base := v_facilitadores + v_merchandising + v_logistica;
  v_extra := round(v_base * v_percentagem / 100)::bigint;
  v_total := v_base + v_extra;
  if greatest(v_base, v_extra, v_total) > 9007199254740991 then
    raise exception 'O valor total excede o limite permitido.';
  end if;

  if jsonb_array_length(coalesce(p_dados -> 'regrasFiscais', '[]'::jsonb)) > 0 then
    v_bruto := v_total;
    v_disponivel := v_bruto;
    insert into public.orcamentacao_componentes (
      orcamento_id, descricao, valor_bruto_centimos, valor_disponivel_centimos, posicao
    ) values (v_id, 'Valor total operacional', v_bruto, v_bruto, 0)
    returning id into v_componente_id;

    v_regra_ids := '{}'::uuid[];
    for v_regra_id in
      select value::uuid
      from jsonb_array_elements_text(coalesce(p_dados -> 'regrasFiscais', '[]'::jsonb)) as selected(value)
    loop
      if v_regra_id = any(v_regra_ids) then raise exception 'Uma regra fiscal não pode ser seleccionada mais de uma vez.'; end if;
      v_regra_ids := array_append(v_regra_ids, v_regra_id);
      select * into v_regra from public.orcamentacao_regras_fiscais where id = v_regra_id;
      if not found then raise exception 'Uma configuração fiscal seleccionada já não existe.'; end if;

      v_nome_imposto := v_regra.nome;
      v_natureza := v_regra.natureza;
      v_taxa := v_regra.percentagem;
      v_base_tipo := v_regra.base_tipo;
      v_efeito := v_regra.efeito;
      v_base_imposto := case
        when v_base_tipo = 'valor_bruto' then v_bruto
        else v_regra.base_fixa_centimos
      end;
      if v_base_imposto is null or v_base_imposto not between 0 and 9007199254740991 then
        raise exception 'A base fiscal configurada é inválida.';
      end if;
      v_valor_imposto := round(v_base_imposto * v_taxa / 100)::bigint;
      if v_valor_imposto not between 0 and 9007199254740991 then raise exception 'O valor fiscal é inválido.'; end if;
      insert into public.orcamentacao_impostos (
        componente_id, regra_id, nome_snapshot, natureza_snapshot, percentagem_snapshot,
        base_tipo_snapshot, efeito_snapshot, base_centimos, valor_centimos, modo
      ) values (
        v_componente_id, v_regra.id, v_nome_imposto, v_natureza, v_taxa,
        v_base_tipo, v_efeito, v_base_imposto, v_valor_imposto, 'automatico'
      );
      if v_efeito = 'deducao' then v_disponivel := v_disponivel - v_valor_imposto;
      else v_disponivel := v_disponivel + v_valor_imposto;
      end if;
    end loop;
    if v_disponivel not between -9007199254740991 and 9007199254740991 then
      raise exception 'O valor disponível excede o limite permitido.';
    end if;
    update public.orcamentacao_componentes set valor_disponivel_centimos = v_disponivel where id = v_componente_id;
  end if;

  update public.orcamentacao_orcamentos set
    total_facilitadores_centimos = v_facilitadores,
    total_merchandising_centimos = v_merchandising,
    total_logistica_centimos = v_logistica,
    subtotal_base_centimos = v_base,
    despesas_extras_centimos = v_extra,
    valor_total_centimos = v_total,
    actualizado_em = now()
  where id = v_id;
  return v_id;
end;
$$;

create function public.orcamentacao_mudar_estado(p_id uuid, p_estado text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.orcamentacao_pode_gerir() then
    raise exception 'Não tem permissão para actualizar o orçamento.' using errcode = '42501';
  end if;
  if p_estado not in ('em_elaboracao', 'finalizado') then raise exception 'Estado inválido.'; end if;
  if p_estado = 'finalizado' and not exists (
    select 1 from public.orcamentacao_itens i where i.orcamento_id = p_id
  ) then raise exception 'Adicione pelo menos um item antes de finalizar o orçamento.'; end if;
  update public.orcamentacao_orcamentos set estado = p_estado, actualizado_em = now() where id = p_id;
  if not found then raise exception 'Orçamento não encontrado.'; end if;
end;
$$;

create function public.orcamentacao_duplicar(p_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_original public.orcamentacao_orcamentos%rowtype;
  v_novo uuid := gen_random_uuid();
  v_ano integer := extract(year from now() at time zone 'Africa/Luanda');
  v_numero integer;
  v_codigo text;
  v_componente_antigo public.orcamentacao_componentes%rowtype;
  v_componente_novo uuid;
begin
  if not public.orcamentacao_pode_gerir() then
    raise exception 'Não tem permissão para duplicar orçamentos.' using errcode = '42501';
  end if;
  select * into v_original from public.orcamentacao_orcamentos where id = p_id;
  if not found then raise exception 'Orçamento não encontrado.'; end if;
  insert into public.orcamentacao_numeracao (ano, ultimo) values (v_ano, 1)
  on conflict (ano) do update set ultimo = public.orcamentacao_numeracao.ultimo + 1
  returning ultimo into v_numero;
  v_codigo := format('ORC-%s-%s', v_ano, lpad(v_numero::text, 4, '0'));
  insert into public.orcamentacao_orcamentos (
    id, codigo, nome, cliente_id, projecto_id, descricao, data_evento, responsavel_id,
    estado, percentagem_despesas_extras, total_facilitadores_centimos,
    total_merchandising_centimos, total_logistica_centimos, subtotal_base_centimos,
    despesas_extras_centimos, valor_total_centimos, observacoes
  ) values (
    v_novo, v_codigo, left(v_original.nome || ' (cópia)', 160), v_original.cliente_id, v_original.projecto_id,
    v_original.descricao, v_original.data_evento, v_actor, 'em_elaboracao',
    v_original.percentagem_despesas_extras, v_original.total_facilitadores_centimos,
    v_original.total_merchandising_centimos, v_original.total_logistica_centimos,
    v_original.subtotal_base_centimos, v_original.despesas_extras_centimos,
    v_original.valor_total_centimos, v_original.observacoes
  );
  insert into public.orcamentacao_itens (
    orcamento_id, catalogo_id, categoria, descricao, preco_unitario_centimos, quantidade,
    subtotal_centimos, posicao
  )
  select v_novo, catalogo_id, categoria, descricao, preco_unitario_centimos, quantidade, subtotal_centimos, posicao
  from public.orcamentacao_itens where orcamento_id = p_id;
  for v_componente_antigo in
    select * from public.orcamentacao_componentes where orcamento_id = p_id order by posicao
  loop
    v_componente_novo := gen_random_uuid();
    insert into public.orcamentacao_componentes (
      id, orcamento_id, descricao, valor_bruto_centimos, valor_disponivel_centimos, posicao
    ) values (
      v_componente_novo, v_novo, v_componente_antigo.descricao,
      v_componente_antigo.valor_bruto_centimos, v_componente_antigo.valor_disponivel_centimos,
      v_componente_antigo.posicao
    );
    insert into public.orcamentacao_impostos (
      componente_id, regra_id, nome_snapshot, natureza_snapshot, percentagem_snapshot,
      base_tipo_snapshot, efeito_snapshot, base_centimos, valor_centimos, modo
    )
    select v_componente_novo, regra_id, nome_snapshot, natureza_snapshot, percentagem_snapshot,
      base_tipo_snapshot, efeito_snapshot, base_centimos, valor_centimos, modo
    from public.orcamentacao_impostos where componente_id = v_componente_antigo.id;
  end loop;
  return v_novo;
end;
$$;

create function public.orcamentacao_eliminar(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.orcamentacao_pode_gerir() then
    raise exception 'Não tem permissão para eliminar orçamentos.' using errcode = '42501';
  end if;
  delete from public.orcamentacao_orcamentos where id = p_id;
  if not found then raise exception 'Orçamento não encontrado.'; end if;
end;
$$;

create function public.orcamentacao_guardar_catalogo(
  p_id uuid, p_nome text, p_descricao text, p_categoria text, p_preco_centimos bigint, p_activo boolean
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if not public.orcamentacao_pode_gerir() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if length(btrim(p_nome)) not between 1 and 180
    or length(p_descricao) > 1000
    or p_categoria not in ('facilitadores', 'merchandising', 'logistica')
    or (p_preco_centimos is not null and p_preco_centimos not between 0 and 9007199254740991) then
    raise exception 'Os dados do item de catálogo são inválidos.';
  end if;
  if p_id is null then
    insert into public.orcamentacao_catalogo (id, nome, descricao, categoria, preco_referencia_centimos, activo, criado_por)
    values (v_id, btrim(p_nome), p_descricao, p_categoria, p_preco_centimos, p_activo, auth.uid());
  else
    update public.orcamentacao_catalogo set
      nome = btrim(p_nome), descricao = p_descricao, categoria = p_categoria,
      preco_referencia_centimos = p_preco_centimos, activo = p_activo, actualizado_em = now()
    where id = p_id;
    if not found then raise exception 'Item de catálogo não encontrado.'; end if;
  end if;
  return v_id;
end;
$$;

create function public.orcamentacao_guardar_regra_fiscal(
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

create function public.orcamentacao_desactivar_regra_fiscal(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.orcamentacao_pode_gerir() then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  update public.orcamentacao_regras_fiscais set activo = false where id = p_id and activo;
  if not found then raise exception 'Configuração fiscal não encontrada ou inactiva.'; end if;
end;
$$;

alter table public.orcamentacao_numeracao enable row level security;
alter table public.orcamentacao_orcamentos enable row level security;
alter table public.orcamentacao_catalogo enable row level security;
alter table public.orcamentacao_regras_fiscais enable row level security;
alter table public.orcamentacao_itens enable row level security;
alter table public.orcamentacao_componentes enable row level security;
alter table public.orcamentacao_impostos enable row level security;

revoke all on public.orcamentacao_numeracao, public.orcamentacao_orcamentos,
  public.orcamentacao_catalogo, public.orcamentacao_regras_fiscais,
  public.orcamentacao_itens, public.orcamentacao_componentes, public.orcamentacao_impostos
from public, anon, authenticated;
grant select on public.orcamentacao_orcamentos, public.orcamentacao_catalogo,
  public.orcamentacao_regras_fiscais, public.orcamentacao_itens,
  public.orcamentacao_componentes, public.orcamentacao_impostos to authenticated;

create policy orcamentacao_orcamentos_ver on public.orcamentacao_orcamentos
  for select to authenticated using (public.orcamentacao_pode_gerir());
create policy orcamentacao_catalogo_ver on public.orcamentacao_catalogo
  for select to authenticated using (public.orcamentacao_pode_gerir());
create policy orcamentacao_regras_fiscais_ver on public.orcamentacao_regras_fiscais
  for select to authenticated using (public.orcamentacao_pode_gerir());
create policy orcamentacao_itens_ver on public.orcamentacao_itens
  for select to authenticated using (
    exists (select 1 from public.orcamentacao_orcamentos o where o.id = orcamento_id)
  );
create policy orcamentacao_componentes_ver on public.orcamentacao_componentes
  for select to authenticated using (
    exists (select 1 from public.orcamentacao_orcamentos o where o.id = orcamento_id)
  );
create policy orcamentacao_impostos_ver on public.orcamentacao_impostos
  for select to authenticated using (
    exists (
      select 1 from public.orcamentacao_componentes c
      join public.orcamentacao_orcamentos o on o.id = c.orcamento_id
      where c.id = componente_id
    )
  );

revoke all on function public.orcamentacao_papel(uuid), public.orcamentacao_pode_gerir(),
  public.orcamentacao_opcoes(), public.orcamentacao_guardar(uuid, jsonb),
  public.orcamentacao_mudar_estado(uuid, text), public.orcamentacao_duplicar(uuid),
  public.orcamentacao_eliminar(uuid),
  public.orcamentacao_guardar_catalogo(uuid, text, text, text, bigint, boolean),
  public.orcamentacao_guardar_regra_fiscal(uuid, text, text, numeric, text, bigint, text),
  public.orcamentacao_desactivar_regra_fiscal(uuid)
from public, anon;
revoke all on function public.orcamentacao_papel(uuid) from authenticated;
grant execute on function public.orcamentacao_papel(uuid), public.orcamentacao_pode_gerir(),
  public.orcamentacao_opcoes(), public.orcamentacao_guardar(uuid, jsonb),
  public.orcamentacao_mudar_estado(uuid, text), public.orcamentacao_duplicar(uuid),
  public.orcamentacao_eliminar(uuid),
  public.orcamentacao_guardar_catalogo(uuid, text, text, text, bigint, boolean),
  public.orcamentacao_guardar_regra_fiscal(uuid, text, text, numeric, text, bigint, text),
  public.orcamentacao_desactivar_regra_fiscal(uuid)
to authenticated;
