update public.products
set data = data - 'coverImage'
where slug = 'bussola-do-kitadi'
  and data->>'coverImage' = '/produtos/bussola.jpg';

update public.products
set data = jsonb_set(data, '{course}', (data->'course') - 'coverImage')
where slug = 'bussola-do-kitadi'
  and data#>>'{course,coverImage}' = '/produtos/bussola.jpg';
