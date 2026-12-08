update public.products
set data = jsonb_set(data, '{whatsappCta}', 'true'::jsonb, true)
where slug = 'bussola-do-kitadi';
