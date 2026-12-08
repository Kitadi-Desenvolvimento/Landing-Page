create table public.product_waitlist (
  id uuid primary key default gen_random_uuid(),
  product_slug text not null references public.products(slug) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text not null check (length(btrim(phone)) between 6 and 30),
  email text not null check (length(btrim(email)) between 3 and 254),
  created_at timestamptz not null default now()
);

create unique index product_waitlist_product_email_idx
  on public.product_waitlist (product_slug, lower(email));
create index product_waitlist_created_at_idx
  on public.product_waitlist (created_at desc, id desc);

alter table public.product_waitlist enable row level security;
revoke all on public.product_waitlist from anon, authenticated;
grant all on public.product_waitlist to service_role;

update public.products
set data = jsonb_set(
  jsonb_set(data, '{waitlistEnabled}', 'true'::jsonb, true),
  '{checkoutEnabled}', 'false'::jsonb, true
)
where slug <> 'o-negocio-e-meu';

update public.products
set data = jsonb_set(data, '{statusLabel}', '"16 Jan 2027"'::jsonb, true)
where slug = 'o-negocio-e-meu';

update public.products
set data = replace(replace(replace(replace(data::text,
  ' · 28 Novembro 2026', ''),
  '28 Nov 2026', 'Experiência presencial'),
  'Reservar o lugar na sessão de 28 de Novembro', 'Reservar o lugar na sessão'),
  'No dia 28 de Novembro, em Morro Bento', 'Em Morro Bento')::jsonb
where slug = 'tea-and-money-talks';

update public.products
set data = replace(replace(replace(data::text,
  ' · 30 Novembro 2026', ''),
  '30 Nov 2026', '15 dias'),
  ' O início é a 30 de Novembro de 2026.', '')::jsonb
where slug = 'desafio-aprendiz';

update public.products
set data = replace(data::text,
  'No dia 28 de Novembro, em Morro Bento', 'Em Morro Bento')::jsonb
where data::text like '%No dia 28 de Novembro, em Morro Bento%';
