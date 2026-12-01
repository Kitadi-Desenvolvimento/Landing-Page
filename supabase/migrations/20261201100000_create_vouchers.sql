create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    check (code = upper(btrim(code)) and char_length(code) between 4 and 40),
  kind text not null check (kind in ('gift', 'discount')),
  discount_type text,
  discount_value integer,
  product_slug text,
  variant_id text,
  recipient_email text,
  max_uses integer not null default 1 check (max_uses > 0),
  active boolean not null default true,
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (kind = 'gift' and discount_type is null and discount_value is null and product_slug is not null)
    or (
      kind = 'discount'
      and discount_type in ('percent', 'fixed')
      and discount_type is not null
      and discount_value is not null
      and discount_value > 0
      and (discount_type <> 'percent' or discount_value < 100)
    )
  )
);

create index if not exists vouchers_active_expires_at_idx
  on public.vouchers (active, expires_at);

alter table public.vouchers enable row level security;
revoke all on public.vouchers from public, anon, authenticated;
grant all on public.vouchers to service_role;

create table if not exists public.voucher_redemptions (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references public.vouchers(id) on delete restrict,
  payment_reference text not null unique,
  customer_email text not null,
  discount_amount_kz integer not null check (discount_amount_kz > 0),
  status text not null default 'reserved'
    check (status in ('reserved', 'redeemed', 'released')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create index if not exists voucher_redemptions_voucher_status_idx
  on public.voucher_redemptions (voucher_id, status);
create index if not exists voucher_redemptions_email_idx
  on public.voucher_redemptions (voucher_id, lower(customer_email));

alter table public.voucher_redemptions enable row level security;
revoke all on public.voucher_redemptions from public, anon, authenticated;
grant all on public.voucher_redemptions to service_role;

alter table public.payment_orders
  add column if not exists discount_amount_kz integer not null default 0
    check (discount_amount_kz >= 0),
  add column if not exists voucher_id uuid references public.vouchers(id) on delete set null,
  add column if not exists voucher_code text;

alter table public.payment_orders
  drop constraint if exists payment_orders_amount_kz_check;
alter table public.payment_orders
  add constraint payment_orders_amount_kz_check check (amount_kz >= 0);

create or replace function public.reserve_voucher_redemption(
  p_code text,
  p_payment_reference text,
  p_customer_email text,
  p_discount_amount_kz integer,
  p_subtotal_kz integer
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

revoke all on function public.reserve_voucher_redemption(text, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.reserve_voucher_redemption(text, text, text, integer, integer)
  to service_role;

create or replace function public.sync_voucher_redemption_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'accepted' then
    update public.voucher_redemptions
    set status = 'redeemed',
        redeemed_at = coalesce(redeemed_at, new.paid_at, now())
    where payment_reference = new.reference and status = 'reserved';
  elsif new.status in ('rejected', 'expired', 'canceled') then
    update public.voucher_redemptions
    set status = 'released'
    where payment_reference = new.reference and status = 'reserved';
  end if;
  return new;
end;
$$;

drop trigger if exists payment_orders_sync_voucher_redemption on public.payment_orders;
create trigger payment_orders_sync_voucher_redemption
  after insert or update of status on public.payment_orders
  for each row execute function public.sync_voucher_redemption_status();

drop function if exists public.backoffice_payment_summary();

create function public.backoffice_payment_summary()
returns table (
  total_count bigint,
  accepted_count bigint,
  pending_count bigint,
  failed_count bigint,
  refunded_count bigint,
  accepted_amount_kz bigint,
  pending_amount_kz bigint,
  refunded_amount_kz bigint,
  success_rate numeric,
  average_ticket_kz numeric,
  checkout_accepted_kz bigint,
  manual_accepted_kz bigint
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
    coalesce(sum(amount_kz) filter (where status = 'accepted'), 0)::bigint,
    coalesce(sum(amount_kz) filter (where status = 'pending'), 0)::bigint,
    coalesce(sum(amount_kz) filter (where status = 'refunded'), 0)::bigint,
    coalesce(
      round(
        count(*) filter (where status = 'accepted' and payment_provider not in ('manual', 'voucher'))::numeric * 100 /
        nullif(
          count(*) filter (
            where payment_provider not in ('manual', 'voucher')
              and status in ('accepted', 'rejected', 'expired', 'canceled')
          ),
          0
        ),
        1
      ),
      0
    ),
    coalesce(round(avg(amount_kz) filter (
      where status = 'accepted' and payment_provider <> 'voucher'
    ), 0), 0),
    coalesce(sum(amount_kz) filter (
      where status = 'accepted' and payment_provider not in ('manual', 'voucher')
    ), 0)::bigint,
    coalesce(sum(amount_kz) filter (
      where status = 'accepted' and payment_provider = 'manual'
    ), 0)::bigint
  from public.payment_orders;
$$;

revoke all on function public.backoffice_payment_summary() from public, anon, authenticated;
grant execute on function public.backoffice_payment_summary() to service_role;

create or replace function public.backoffice_cash_summary()
returns table (
  entries_kz bigint,
  entries_count bigint,
  manual_entries_kz bigint,
  manual_entries_count bigint,
  reconciled_entries_kz bigint,
  unreconciled_entries_count bigint,
  withdrawals_kz bigint,
  withdrawals_count bigint,
  reconciled_withdrawals_kz bigint,
  unreconciled_withdrawals_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(sum(o.amount_kz) filter (where o.payment_provider <> 'voucher'), 0)::bigint,
    count(o.*) filter (where o.payment_provider <> 'voucher')::bigint,
    coalesce(sum(o.amount_kz) filter (where o.payment_provider = 'manual'), 0)::bigint,
    count(o.*) filter (where o.payment_provider = 'manual')::bigint,
    coalesce(sum(o.amount_kz) filter (
      where o.payment_provider not in ('manual', 'voucher') and o.reconciled_at is not null
    ), 0)::bigint,
    count(o.*) filter (
      where o.payment_provider not in ('manual', 'voucher') and o.reconciled_at is null
    )::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w where w.status = 'active')::bigint,
    (select count(*) from public.wipay_withdrawals w where w.status = 'active')::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w
      where w.status = 'active' and w.reconciled_at is not null)::bigint,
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
  entries_kz bigint,
  entries_count bigint,
  refunds_kz bigint,
  refunds_count bigint,
  withdrawals_kz bigint,
  withdrawals_count bigint,
  expenses_kz bigint,
  expenses_count bigint,
  unreconciled_entries_count bigint,
  unreconciled_withdrawals_count bigint,
  pending_fixed_count bigint,
  checkout_entries_kz bigint,
  manual_entries_kz bigint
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
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint,
    (select count(*) from public.payment_orders o
      where o.status in ('accepted', 'refunded') and o.payment_provider <> 'voucher'
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status = 'refunded' and o.payment_provider <> 'voucher'
        and public.finance_month_of(coalesce(o.refunded_at, o.updated_at)) = m.month)::bigint,
    (select count(*) from public.payment_orders o
      where o.status = 'refunded' and o.payment_provider <> 'voucher'
        and public.finance_month_of(coalesce(o.refunded_at, o.updated_at)) = m.month)::bigint,
    (select coalesce(sum(w.amount_kz), 0) from public.wipay_withdrawals w
      where w.status = 'active'
        and public.finance_month_of(public.finance_action_at(w.created_at, w.withdrawn_at)) = m.month)::bigint,
    (select count(*) from public.wipay_withdrawals w
      where w.status = 'active'
        and public.finance_month_of(public.finance_action_at(w.created_at, w.withdrawn_at)) = m.month)::bigint,
    (select coalesce(sum(e.amount_kz), 0) from public.expenses e
      where e.status = 'active' and public.finance_month_of(e.created_at) = m.month)::bigint,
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
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint,
    (select coalesce(sum(o.amount_kz), 0) from public.payment_orders o
      where o.status in ('accepted', 'refunded') and o.payment_provider = 'manual'
        and public.finance_month_of(public.finance_action_at(o.created_at, o.paid_at)) = m.month)::bigint
  from (select date_trunc('month', p_month)::date as month) m;
$$;

create function public.backoffice_period_summaries(p_months integer default 12)
returns table (
  month date,
  entries_kz bigint,
  entries_count bigint,
  refunds_kz bigint,
  refunds_count bigint,
  withdrawals_kz bigint,
  withdrawals_count bigint,
  expenses_kz bigint,
  expenses_count bigint,
  unreconciled_entries_count bigint,
  unreconciled_withdrawals_count bigint,
  pending_fixed_count bigint,
  checkout_entries_kz bigint,
  manual_entries_kz bigint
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
