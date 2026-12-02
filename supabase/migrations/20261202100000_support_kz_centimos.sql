-- Suporta cêntimos sem alterar o valor nominal dos montantes existentes.
alter table public.payment_orders
  alter column amount_kz type numeric(14, 2) using amount_kz::numeric(14, 2),
  alter column discount_amount_kz type numeric(14, 2) using discount_amount_kz::numeric(14, 2),
  alter column original_amount_kz type numeric(14, 2) using original_amount_kz::numeric(14, 2);

alter table public.wipay_withdrawals
  alter column amount_kz type numeric(14, 2) using amount_kz::numeric(14, 2);

alter table public.expenses
  alter column amount_kz type numeric(14, 2) using amount_kz::numeric(14, 2);

alter table public.recurring_expenses
  alter column amount_kz type numeric(14, 2) using amount_kz::numeric(14, 2);

alter table public.crm_opportunities
  alter column amount_kz type numeric(14, 2) using amount_kz::numeric(14, 2);

create or replace function public.backoffice_create_crm_opportunity(
  p_contact jsonb,
  p_opportunity jsonb,
  p_actor_id uuid,
  p_actor_email text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  contact_id uuid;
  opportunity_id uuid;
  organization_id uuid;
  owner_id uuid := nullif(p_contact->>'owner_id', '')::uuid;
begin
  perform set_config('app.crm_actor_id', p_actor_id::text, true);
  perform set_config('app.crm_actor_email', coalesce(p_actor_email, ''), true);

  if p_contact->>'contact_type' = 'person' then
    if nullif(p_contact->>'company_id', '') is not null then
      organization_id := (p_contact->>'company_id')::uuid;
      if not exists (
        select 1 from public.crm_contacts
        where id = organization_id and contact_type = 'company'
      ) then
        raise exception 'Empresa inválida.';
      end if;
    elsif nullif(btrim(p_contact->>'company_name'), '') is not null then
      perform pg_advisory_xact_lock(
        hashtextextended('company:' || lower(btrim(p_contact->>'company_name')), 0)
      );
      select id into organization_id
      from public.crm_contacts
      where contact_type = 'company'
        and lower(name) = lower(btrim(p_contact->>'company_name'))
      order by created_at
      limit 1;
      if organization_id is null then
        insert into public.crm_contacts (
          contact_type, name, source, created_by, owner_id
        ) values (
          'company', btrim(p_contact->>'company_name'), 'manual', p_actor_id, owner_id
        )
        returning id into organization_id;
      end if;
    end if;
  end if;

  insert into public.crm_contacts (
    contact_type, name, email, phone, company_id, source, created_by, owner_id
  ) values (
    p_contact->>'contact_type',
    p_contact->>'name',
    nullif(btrim(p_contact->>'email'), ''),
    nullif(btrim(p_contact->>'phone'), ''),
    organization_id,
    'manual',
    p_actor_id,
    owner_id
  )
  returning id into contact_id;

  insert into public.crm_opportunities (
    contact_id, title, product_slug, product_title, amount_kz,
    stage, source, notes, follow_up_at, created_by
  ) values (
    contact_id,
    p_opportunity->>'title',
    nullif(p_opportunity->>'product_slug', ''),
    nullif(p_opportunity->>'product_title', ''),
    nullif(p_opportunity->>'amount_kz', '')::numeric(14, 2),
    coalesce(nullif(p_opportunity->>'stage', ''), 'new_contact'),
    'manual',
    coalesce(p_opportunity->>'notes', ''),
    nullif(p_opportunity->>'follow_up_at', '')::timestamptz,
    p_actor_id
  )
  returning id into opportunity_id;

  return opportunity_id;
end;
$$;

alter table public.vouchers
  alter column discount_value type numeric(14, 2) using discount_value::numeric(14, 2),
  drop constraint if exists vouchers_check;

alter table public.vouchers
  add constraint vouchers_discount_value_check check (
    (kind = 'gift' and discount_type is null and discount_value is null and product_slug is not null)
    or (
      kind = 'discount'
      and discount_type in ('percent', 'fixed')
      and discount_type is not null
      and discount_value is not null
      and discount_value > 0
      and (discount_type <> 'percent' or (discount_value < 100 and discount_value = trunc(discount_value)))
    )
  );

alter table public.voucher_redemptions
  alter column discount_amount_kz type numeric(14, 2) using discount_amount_kz::numeric(14, 2);

alter table public.period_closures
  alter column entries_kz type numeric(14, 2) using entries_kz::numeric(14, 2),
  alter column refunds_kz type numeric(14, 2) using refunds_kz::numeric(14, 2),
  alter column withdrawals_kz type numeric(14, 2) using withdrawals_kz::numeric(14, 2),
  alter column expenses_kz type numeric(14, 2) using expenses_kz::numeric(14, 2),
  alter column result_kz type numeric(14, 2) using result_kz::numeric(14, 2);

drop function if exists public.reserve_voucher_redemption(text, text, text, integer, integer);

create function public.reserve_voucher_redemption(
  p_code text,
  p_payment_reference text,
  p_customer_email text,
  p_discount_amount_kz numeric,
  p_subtotal_kz numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  voucher_row public.vouchers;
  active_uses integer;
begin
  select * into voucher_row
  from public.vouchers
  where code = upper(btrim(p_code))
  for update;

  if not found
    or not voucher_row.active
    or (voucher_row.expires_at is not null and voucher_row.expires_at <= now())
    or p_discount_amount_kz <= 0
    or p_subtotal_kz <= 0
    or p_discount_amount_kz > p_subtotal_kz
    or (voucher_row.recipient_email is not null
      and lower(btrim(voucher_row.recipient_email)) <> lower(btrim(p_customer_email))) then
    raise exception 'voucher_unavailable';
  end if;

  select count(*) into active_uses
  from public.voucher_redemptions
  where voucher_id = voucher_row.id
    and status in ('reserved', 'redeemed');

  if active_uses >= voucher_row.max_uses then
    raise exception 'voucher_unavailable';
  end if;

  insert into public.voucher_redemptions (
    voucher_id,
    payment_reference,
    customer_email,
    discount_amount_kz
  ) values (
    voucher_row.id,
    p_payment_reference,
    lower(btrim(p_customer_email)),
    p_discount_amount_kz
  );

  return voucher_row.id;
end;
$$;

revoke all on function public.reserve_voucher_redemption(text, text, text, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.reserve_voucher_redemption(text, text, text, numeric, numeric)
  to service_role;

create or replace function public.backoffice_launch_recurring_expenses(
  p_month date,
  p_user uuid,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_today date := (now() at time zone 'Africa/Luanda')::date;
  v_item jsonb;
  v_rec public.recurring_expenses;
  v_amount numeric(14, 2);
  v_last integer;
  v_day date;
  v_count integer := 0;
begin
  if v_month > date_trunc('month', v_today)::date then
    raise exception 'period_not_started';
  end if;

  perform pg_advisory_xact_lock(hashtext('finance_period_closures'));
  v_last := extract(day from (v_month + interval '1 month' - interval '1 day'))::integer;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_rec
    from public.recurring_expenses r
    where r.id = (v_item->>'id')::uuid
      and r.start_month <= v_month
      and (r.end_month is null or r.end_month >= v_month);
    continue when not found;

    v_amount := (v_item->>'amount_kz')::numeric(14, 2);
    if v_amount is null or v_amount <= 0 then
      raise exception 'invalid_amount';
    end if;

    v_day := least(v_month + (least(v_rec.day_of_month, v_last) - 1), v_today);
    insert into public.expenses (
      spent_on, category, supplier, description, amount_kz,
      created_by, recurring_expense_id, fixed_month
    ) values (
      v_day, v_rec.category, v_rec.supplier, v_rec.description, v_amount,
      p_user, v_rec.id, v_month
    )
    on conflict (recurring_expense_id, fixed_month) do nothing;

    if found then
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

drop function if exists public.backoffice_payment_summary();

create function public.backoffice_payment_summary()
returns table (
  total_count bigint,
  accepted_count bigint,
  pending_count bigint,
  failed_count bigint,
  refunded_count bigint,
  accepted_amount_kz numeric,
  pending_amount_kz numeric,
  refunded_amount_kz numeric,
  success_rate numeric,
  average_ticket_kz numeric,
  checkout_accepted_kz numeric,
  manual_accepted_kz numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::bigint,
    count(*) filter (where status = 'accepted')::bigint,
    count(*) filter (where status = 'pending')::bigint,
    count(*) filter (where status in ('rejected', 'expired', 'canceled'))::bigint,
    count(*) filter (where status = 'refunded')::bigint,
    coalesce(sum(amount_kz) filter (where status = 'accepted'), 0)::numeric,
    coalesce(sum(amount_kz) filter (where status = 'pending'), 0)::numeric,
    coalesce(sum(amount_kz) filter (where status = 'refunded'), 0)::numeric,
    coalesce(
      round(
        count(*) filter (where status = 'accepted' and payment_provider not in ('manual', 'voucher'))::numeric * 100 /
        nullif(count(*) filter (
          where payment_provider not in ('manual', 'voucher')
            and status in ('accepted', 'rejected', 'expired', 'canceled')
        ), 0),
        1
      ),
      0
    ),
    coalesce(round(avg(amount_kz) filter (
      where status = 'accepted' and payment_provider <> 'voucher'
    ), 2), 0),
    coalesce(sum(amount_kz) filter (
      where status = 'accepted' and payment_provider not in ('manual', 'voucher')
    ), 0)::numeric,
    coalesce(sum(amount_kz) filter (
      where status = 'accepted' and payment_provider = 'manual'
    ), 0)::numeric
  from public.payment_orders;
$$;

revoke all on function public.backoffice_payment_summary() from public, anon, authenticated;
grant execute on function public.backoffice_payment_summary() to service_role;

drop function if exists public.backoffice_cash_summary();

create function public.backoffice_cash_summary()
returns table (
  entries_kz numeric,
  entries_count bigint,
  manual_entries_kz numeric,
  manual_entries_count bigint,
  reconciled_entries_kz numeric,
  unreconciled_entries_count bigint,
  withdrawals_kz numeric,
  withdrawals_count bigint,
  reconciled_withdrawals_kz numeric,
  unreconciled_withdrawals_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(sum(o.amount_kz) filter (where o.payment_provider <> 'voucher'), 0)::numeric,
    count(o.*) filter (where o.payment_provider <> 'voucher')::bigint,
    coalesce(sum(o.amount_kz) filter (where o.payment_provider = 'manual'), 0)::numeric,
    count(o.*) filter (where o.payment_provider = 'manual')::bigint,
    coalesce(sum(o.amount_kz) filter (
      where o.payment_provider not in ('manual', 'voucher') and o.reconciled_at is not null
    ), 0)::numeric,
    count(o.*) filter (
      where o.payment_provider not in ('manual', 'voucher') and o.reconciled_at is null
    )::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w where w.status = 'active')::numeric,
    (select count(*) from public.wipay_withdrawals w where w.status = 'active')::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w
      where w.status = 'active' and w.reconciled_at is not null)::numeric,
    (select count(*) from public.wipay_withdrawals w
      where w.status = 'active' and w.reconciled_at is null)::bigint
  from public.payment_orders o
  where o.status = 'accepted' and o.payment_provider <> 'voucher';
$$;

revoke all on function public.backoffice_cash_summary() from public, anon, authenticated;
grant execute on function public.backoffice_cash_summary() to service_role;

drop function if exists public.backoffice_period_summaries(integer);
drop function if exists public.backoffice_period_summary(date);

create function public.backoffice_period_summary(p_month date)
returns table (
  month date,
  entries_kz numeric,
  entries_count bigint,
  refunds_kz numeric,
  refunds_count bigint,
  withdrawals_kz numeric,
  withdrawals_count bigint,
  expenses_kz numeric,
  expenses_count bigint,
  unreconciled_entries_count bigint,
  unreconciled_withdrawals_count bigint,
  pending_fixed_count bigint,
  checkout_entries_kz numeric,
  manual_entries_kz numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    m.month,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status in ('accepted', 'refunded') and o.payment_provider <> 'voucher'
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::numeric,
    (select count(*) from public.payment_orders o
      where o.status in ('accepted', 'refunded') and o.payment_provider <> 'voucher'
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status = 'refunded' and o.payment_provider <> 'voucher'
        and public.finance_month_of(coalesce(o.refunded_at, o.updated_at)) = m.month)::numeric,
    (select count(*) from public.payment_orders o
      where o.status = 'refunded' and o.payment_provider <> 'voucher'
        and public.finance_month_of(coalesce(o.refunded_at, o.updated_at)) = m.month)::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w
      where w.status = 'active'
        and public.finance_month_of(public.finance_action_at(w.created_at, w.withdrawn_at)) = m.month)::numeric,
    (select count(*) from public.wipay_withdrawals w
      where w.status = 'active'
        and public.finance_month_of(public.finance_action_at(w.created_at, w.withdrawn_at)) = m.month)::bigint,
    (select coalesce(sum(e.amount_kz), 0) from public.expenses e
      where e.status = 'active' and public.finance_month_of(e.created_at) = m.month)::numeric,
    (select count(*) from public.expenses e
      where e.status = 'active' and public.finance_month_of(e.created_at) = m.month)::bigint,
    (select count(*) from public.payment_orders o
      where o.status = 'accepted' and o.payment_provider not in ('manual', 'voucher')
        and o.reconciled_at is null
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint,
    (select count(*) from public.wipay_withdrawals w
      where w.status = 'active' and w.reconciled_at is null
        and public.finance_month_of(public.finance_action_at(w.created_at, w.withdrawn_at)) = m.month)::bigint,
    (select count(*) from public.recurring_expenses r
      where r.start_month <= m.month
        and (r.end_month is null or r.end_month >= m.month)
        and not exists (
          select 1 from public.expenses e
          where e.recurring_expense_id = r.id and e.fixed_month = m.month
        ))::bigint,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status in ('accepted', 'refunded')
        and o.payment_provider not in ('manual', 'voucher')
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::numeric,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status in ('accepted', 'refunded') and o.payment_provider = 'manual'
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::numeric
  from (select date_trunc('month', p_month)::date as month) m;
$$;

create function public.backoffice_period_summaries(p_months integer default 12)
returns table (
  month date,
  entries_kz numeric,
  entries_count bigint,
  refunds_kz numeric,
  refunds_count bigint,
  withdrawals_kz numeric,
  withdrawals_count bigint,
  expenses_kz numeric,
  expenses_count bigint,
  unreconciled_entries_count bigint,
  unreconciled_withdrawals_count bigint,
  pending_fixed_count bigint,
  checkout_entries_kz numeric,
  manual_entries_kz numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select s.*
  from generate_series(
    public.finance_month_of(now()) - make_interval(months => least(greatest(p_months, 1), 36) - 1),
    public.finance_month_of(now()),
    interval '1 month'
  ) g(month)
  cross join lateral public.backoffice_period_summary(g.month::date) s
  order by s.month desc;
$$;

revoke all on function public.backoffice_period_summary(date) from public, anon, authenticated;
revoke all on function public.backoffice_period_summaries(integer) from public, anon, authenticated;
grant execute on function public.backoffice_period_summary(date) to service_role;
grant execute on function public.backoffice_period_summaries(integer) to service_role;
