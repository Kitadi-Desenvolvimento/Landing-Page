-- Executar apenas numa base local descartável, depois das migrações:
-- psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/orcamentacao_rascunhos.sql
begin;

create temporary table teste_orcamentacao_rascunho (
  autor uuid not null default gen_random_uuid(),
  outro uuid not null default gen_random_uuid(),
  cliente uuid not null default gen_random_uuid(),
  rascunho uuid not null default gen_random_uuid()
);
insert into teste_orcamentacao_rascunho default values;
grant select on teste_orcamentacao_rascunho to authenticated;

insert into auth.users (id, email, raw_app_meta_data)
select autor, autor::text || '@teste.invalid', '{"role":"admin"}'::jsonb from teste_orcamentacao_rascunho
union all
select outro, outro::text || '@teste.invalid', '{"role":"manager"}'::jsonb from teste_orcamentacao_rascunho;
insert into public.staff_profiles (user_id, display_name)
select autor, 'Autor de teste' from teste_orcamentacao_rascunho
union all
select outro, 'Outro utilizador de teste' from teste_orcamentacao_rascunho;
insert into public.crm_contacts (id, contact_type, name)
select cliente, 'person', 'Cliente de teste' from teste_orcamentacao_rascunho;

select set_config('request.jwt.claim.sub', autor::text, true) from teste_orcamentacao_rascunho;
set local role authenticated;
do $$
declare
  v_id uuid := (select rascunho from teste_orcamentacao_rascunho);
  v_cliente uuid := (select t.cliente from teste_orcamentacao_rascunho t);
  dados jsonb := '{"nome":"","etapa":1,"itens":[{"descricao":"Parcial","quantidade":""}]}'::jsonb;
  payload jsonb;
  budget uuid;
  segundo uuid := gen_random_uuid();
begin
  if public.orcamentacao_guardar_rascunho(v_id, null, 0, dados) <> 1 then
    raise exception 'Falha ao criar rascunho incompleto.';
  end if;
  if (select r.dados from public.orcamentacao_rascunhos r where r.id = v_id) <> dados then
    raise exception 'O rascunho não foi preservado.';
  end if;
  if public.orcamentacao_guardar_rascunho(v_id, null, 1, dados || '{"etapa":2}'::jsonb) <> 2 then
    raise exception 'A revisão não foi actualizada.';
  end if;
  begin
    perform public.orcamentacao_guardar_rascunho(v_id, null, 1, dados);
    raise exception 'Uma revisão desactualizada foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%outra janela%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', (select outro::text from teste_orcamentacao_rascunho), true);
  if exists (select 1 from public.orcamentacao_rascunhos where orcamentacao_rascunhos.id = v_id) then
    raise exception 'Outro utilizador conseguiu consultar o rascunho.';
  end if;
  begin
    perform public.orcamentacao_eliminar_rascunho(v_id, 2);
    raise exception 'Outro utilizador conseguiu eliminar o rascunho.';
  exception when raise_exception then
    if sqlerrm not like '%já não existe%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', (select autor::text from teste_orcamentacao_rascunho), true);
  payload := jsonb_build_object('nome', 'Orçamento de teste', 'clienteId', v_cliente, 'projectoId', null,
    'descricao', '', 'dataEvento', '', 'percentagemDespesasExtras', '0', 'observacoes', '',
    'itens', '[]'::jsonb, 'regrasFiscais', '[]'::jsonb);
  begin
    perform public.orcamentacao_concluir_rascunho(v_id, 1, null, payload);
    raise exception 'Foi possível concluir uma revisão desactualizada.';
  exception when raise_exception then
    if sqlerrm not like '%outra janela%' then raise; end if;
  end;
  begin
    perform public.orcamentacao_concluir_rascunho(v_id, 2, null, payload || '{"nome":""}'::jsonb);
    raise exception 'Um orçamento inválido foi aceite.';
  exception when raise_exception then
    if sqlerrm not like '%inválidos%' then raise; end if;
  end;
  if not exists (select 1 from public.orcamentacao_rascunhos where orcamentacao_rascunhos.id = v_id) then
    raise exception 'O rascunho foi perdido depois de uma falha.';
  end if;
  budget := public.orcamentacao_concluir_rascunho(v_id, 2, null, payload);
  if not exists (select 1 from public.orcamentacao_orcamentos where orcamentacao_orcamentos.id = budget)
    or exists (select 1 from public.orcamentacao_rascunhos where orcamentacao_rascunhos.id = v_id) then
    raise exception 'A conclusão não guardou o orçamento e removeu o rascunho.';
  end if;
  if public.orcamentacao_guardar_rascunho(segundo, budget, 0, dados) <> 1 then
    raise exception 'Não foi possível guardar alterações incompletas num orçamento existente.';
  end if;
  begin
    perform public.orcamentacao_guardar_rascunho(gen_random_uuid(), budget, 0, dados);
    raise exception 'Foram aceites dois rascunhos para o mesmo orçamento e utilizador.';
  exception when raise_exception then
    if sqlerrm not like '%outra janela%' then raise; end if;
  end;
  perform public.orcamentacao_eliminar(budget);
  if exists (select 1 from public.orcamentacao_rascunhos where orcamentacao_rascunhos.id = segundo) then
    raise exception 'O rascunho não foi eliminado com o orçamento.';
  end if;
end;
$$;
rollback;
