create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  description text not null default '' check (length(description) <= 1000),
  reference_amount_kz numeric(14, 2) check (
    reference_amount_kz is null or reference_amount_kz > 0
  ),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists services_active_name_idx
  on public.services (active, lower(name));

alter table public.services enable row level security;
revoke all on public.services from anon, authenticated;
grant all on public.services to service_role;

drop trigger if exists services_updated_at on public.services;
create trigger services_updated_at
  before update on public.services
  for each row execute function public.set_crm_updated_at();

alter table public.payment_orders
  add column if not exists item_type text not null default 'product',
  add column if not exists service_id uuid references public.services(id) on delete restrict,
  add constraint payment_orders_item_type_check
    check (item_type in ('product', 'service')),
  add constraint payment_orders_item_reference_check
    check (
      (item_type = 'product' and service_id is null)
      or (item_type = 'service' and service_id is not null)
    );

alter table public.crm_opportunities
  add column if not exists service_id uuid references public.services(id) on delete restrict;

create or replace function public.sync_payment_order_to_crm_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  opportunity_id uuid;
begin
  opportunity_id := nullif(
    current_setting('app.crm_payment_opportunity_id', true),
    ''
  )::uuid;

  if opportunity_id is not null then
    update public.crm_opportunities
    set payment_reference = new.reference,
        payment_status = new.status,
        payment_reason = new.reason,
        product_slug = case when new.item_type = 'service' then null else new.course_slug end,
        product_title = new.product_title,
        amount_kz = new.amount_kz,
        service_id = new.service_id,
        stage = case when new.status = 'accepted' then 'converted' else stage end,
        converted_at = case
          when new.status = 'accepted' then coalesce(converted_at, new.paid_at, now())
          else converted_at
        end
    where id = opportunity_id
      and source = 'manual'
      and payment_reference is null;

    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'crm_opportunity_payment_conflict';
    end if;
  else
    perform public.sync_payment_order_to_crm(new);
    if new.item_type = 'service' then
      update public.crm_opportunities
      set product_slug = null,
          service_id = new.service_id
      where payment_reference = new.reference;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.backoffice_register_crm_opportunity_payment(
  p_opportunity_id uuid,
  p_reference text,
  p_item_type text,
  p_service_id uuid,
  p_amount_kz numeric,
  p_course_slug text,
  p_product_title text,
  p_edition text,
  p_variant_id text,
  p_variant_label text,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_payment_method text,
  p_provider_transaction_id text,
  p_paid_at timestamptz,
  p_actor_id uuid,
  p_actor_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  opportunity_row public.crm_opportunities;
  linked_company_name text;
  linked_contact_email text;
  linked_contact_phone text;
  service_row public.services;
  order_course_slug text;
  order_product_title text;
  order_edition text;
  order_variant_id text;
  order_variant_label text;
begin
  select * into opportunity_row
  from public.crm_opportunities
  where id = p_opportunity_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'opportunity_not_found';
  end if;

  if opportunity_row.source <> 'manual' then
    raise exception using errcode = 'P0001', message = 'opportunity_not_payable';
  end if;

  if opportunity_row.payment_reference is not null then
    return jsonb_build_object(
      'reference', opportunity_row.payment_reference,
      'alreadyLinked', true
    );
  end if;

  if p_reference is null
    or p_reference !~ '^KT[A-Z0-9]{13}$'
    or p_amount_kz is null
    or p_amount_kz <= 0
    or p_item_type is null
    or p_item_type not in ('product', 'service')
    or p_customer_name is null
    or length(btrim(p_customer_name)) = 0
    or p_payment_method is null
    or p_payment_method not in (
      'Numerário',
      'Transferência bancária',
      'Depósito',
      'Multicaixa Express',
      'Outro'
    )
    or (p_provider_transaction_id is not null and length(p_provider_transaction_id) > 80)
    or p_paid_at is null then
    raise exception using errcode = 'P0001', message = 'invalid_crm_payment';
  end if;

  if p_item_type = 'service' then
    if p_service_id is null then
      raise exception using errcode = 'P0001', message = 'service_not_found';
    end if;

    select * into service_row
    from public.services
    where id = p_service_id and active
    for key share;

    if not found then
      raise exception using errcode = 'P0001', message = 'service_not_found';
    end if;

    order_course_slug := 'service-' || replace(service_row.id::text, '-', '');
    order_product_title := service_row.name;
    order_edition := null;
    order_variant_id := 'service';
    order_variant_label := 'Serviço';
  else
    if p_service_id is not null
      or p_course_slug is null
      or length(btrim(p_course_slug)) = 0
      or p_product_title is null
      or length(btrim(p_product_title)) = 0
      or p_variant_id is null
      or length(btrim(p_variant_id)) = 0
      or p_variant_label is null
      or length(btrim(p_variant_label)) = 0 then
      raise exception using errcode = 'P0001', message = 'invalid_crm_payment';
    end if;

    order_course_slug := btrim(p_course_slug);
    order_product_title := btrim(p_product_title);
    order_edition := nullif(btrim(coalesce(p_edition, '')), '');
    order_variant_id := btrim(p_variant_id);
    order_variant_label := btrim(p_variant_label);
  end if;

  select
    case
      when contact.contact_type = 'company' then contact.name
      else company.name
    end,
    contact.email,
    contact.phone
  into linked_company_name, linked_contact_email, linked_contact_phone
  from public.crm_contacts as contact
  left join public.crm_contacts as company
    on company.id = contact.company_id
   and company.contact_type = 'company'
  where contact.id = opportunity_row.contact_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'opportunity_not_found';
  end if;

  perform set_config('app.crm_actor_id', p_actor_id::text, true);
  perform set_config('app.crm_actor_email', coalesce(p_actor_email, ''), true);
  perform set_config('app.crm_payment_opportunity_id', p_opportunity_id::text, true);

  insert into public.payment_orders (
    reference,
    amount_kz,
    course_slug,
    product_title,
    edition,
    item_type,
    service_id,
    variant_id,
    variant_label,
    customer_name,
    customer_email,
    customer_phone,
    customer_company,
    status,
    payment_provider,
    payment_method,
    provider_transaction_id,
    created_by,
    paid_at
  ) values (
    p_reference,
    p_amount_kz,
    order_course_slug,
    order_product_title,
    order_edition,
    p_item_type,
    p_service_id,
    order_variant_id,
    order_variant_label,
    btrim(p_customer_name),
    coalesce(nullif(lower(btrim(coalesce(p_customer_email, ''))), ''), lower(btrim(coalesce(linked_contact_email, ''))), ''),
    coalesce(nullif(btrim(coalesce(p_customer_phone, '')), ''), btrim(coalesce(linked_contact_phone, '')), ''),
    linked_company_name,
    'accepted',
    'manual',
    p_payment_method,
    nullif(btrim(coalesce(p_provider_transaction_id, '')), ''),
    p_actor_id,
    p_paid_at
  );

  return jsonb_build_object('reference', p_reference, 'alreadyLinked', false);
end;
$$;

revoke all on function public.backoffice_register_crm_opportunity_payment(
  uuid, text, text, uuid, numeric, text, text, text, text, text, text, text, text, text, text, timestamptz, uuid, text
) from public, anon, authenticated;
grant execute on function public.backoffice_register_crm_opportunity_payment(
  uuid, text, text, uuid, numeric, text, text, text, text, text, text, text, text, text, text, timestamptz, uuid, text
) to service_role;
