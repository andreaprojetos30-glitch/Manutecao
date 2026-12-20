-- A mesma tentativa de cadastro não cria outra ocorrência avulsa.
-- O banco de laboratório desfaz estes dados no final.

begin;

select public._exige(
  has_function_privilege('authenticated', 'public.criar_ocorrencia_avulsa(uuid, uuid, date, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.criar_ocorrencia_avulsa(uuid, uuid, date, text, uuid)', 'execute')
  and not exists (
    select 1
    from pg_proc procedimento
    join pg_namespace espaco on espaco.oid = procedimento.pronamespace
    where espaco.nspname = 'public'
      and procedimento.proname = 'criar_ocorrencia_avulsa'
      and pg_get_function_identity_arguments(procedimento.oid) = 'p_condominio uuid, p_contrato uuid, p_data date, p_observacoes text, p_chave uuid'
      and (
        pg_get_functiondef(procedimento.oid) ~ 'public\.manutencoes'
        or pg_get_functiondef(procedimento.oid) ~ 'public\.ocorrencias([^_]|$)'
      )
  ),
  'a nova tentativa continua fora da visita e do comprovante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  condominio uuid := '00000000-0000-4000-8000-000000000010';
  contrato uuid := '00000000-0000-4000-8000-000000000020';
  outro uuid := '00000000-0000-4000-8000-000000000021';
  chave uuid := '00000000-0000-4000-8000-0000000000aa';
  primeira uuid;
  segunda uuid;
  total integer;
begin
  select count(*) into total from public.manutencoes;
  primeira := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-12', 'Piso molhado.', chave);
  segunda := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-13', 'Piso molhado e sinalizado.', chave);
  perform public._exige(
    primeira = segunda
    and (select count(*) = 1 from public.ocorrencias_avulsas where chave_idempotencia = chave)
    and (select data_ocorrencia = date '2026-12-13' and observacoes = 'Piso molhado e sinalizado.'
         from public.ocorrencias_avulsas where id = primeira),
    'repetir o cadastro atualiza a mesma ocorrencia'
  );
  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L,%L)',
    condominio, outro, '2026-12-13', 'Outro contrato.', chave
  ), 'Esta ocorrência já foi salva com outro contrato');
  perform public._exige(
    (select count(*) = 1 from public.ocorrencias_avulsas)
    and (select count(*) from public.manutencoes) = total
    and (select status = 'realizada' from public.manutencoes where id = '00000000-0000-4000-8000-000000000060'),
    'a tentativa repetida nao cria manutencao'
  );
end;
$$;

-- A interrupção no meio das fotos continua a mesma ocorrência.
-- A nova tentativa substitui a lista e não duplica o registro.

do $$
declare
  condominio uuid := '00000000-0000-4000-8000-000000000010';
  contrato uuid := '00000000-0000-4000-8000-000000000020';
  chave uuid := '00000000-0000-4000-8000-0000000000ab';
  ocorrencia uuid;
  repetida uuid;
  foto1 text;
  foto2 text;
  fotos text[];
  manutencoes integer;
begin
  select count(*) into manutencoes from public.manutencoes;
  ocorrencia := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-12', 'Piso da piscina.', chave);
  perform public._exige(
    (select count(*) = 0 from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = ocorrencia),
    'a interrupcao antes das fotos nao grava foto'
  );
  repetida := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-12', 'Piso da piscina molhado.', chave);
  foto1 := 'avulsas/' || ocorrencia::text || '/11111111-1111-4111-8111-111111111111.jpg';
  foto2 := 'avulsas/' || ocorrencia::text || '/22222222-2222-4222-8222-222222222222.jpg';
  fotos := array[foto1, foto2];
  perform public._exige(
    repetida = ocorrencia
    and (select count(*) = 1 from public.ocorrencias_avulsas where chave_idempotencia = chave)
    and (select observacoes = 'Piso da piscina molhado.' from public.ocorrencias_avulsas where id = ocorrencia),
    'a nova tentativa conserva o texto na mesma ocorrencia'
  );
  perform public.editar_ocorrencia_avulsa(ocorrencia, date '2026-12-12', 'Piso da piscina molhado.', fotos);
  perform public.editar_ocorrencia_avulsa(ocorrencia, date '2026-12-12', 'Piso da piscina molhado.', fotos);
  repetida := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-12', 'Piso da piscina molhado.', chave);
  perform public.editar_ocorrencia_avulsa(repetida, date '2026-12-12', 'Piso da piscina molhado.', fotos);
  perform public._exige(
    repetida = ocorrencia
    and (select count(*) = 1 from public.ocorrencias_avulsas where chave_idempotencia = chave)
    and (select count(*) = 2 from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = ocorrencia)
    and (select count(distinct caminho) = 2 from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = ocorrencia)
    and (select observacoes = 'Piso da piscina molhado.' from public.ocorrencias_avulsas where id = ocorrencia)
    and (select count(*) from public.manutencoes) = manutencoes,
    'repetir o salvamento das fotos nao duplica nem apaga o texto'
  );
end;
$$;

select public._exige(
  (select public = false from storage.buckets where id = 'fotos'),
  'o bucket de fotos permanece privado'
);

insert into storage.objects (bucket_id, name)
values ('fotos', 'avulsas/00000000-0000-4000-8000-0000000000aa/11111111-1111-4111-8111-111111111111.jpg');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);

select public._exige(
  (select count(*) = 0 from storage.objects where bucket_id = 'fotos' and name like 'avulsas/%'),
  'prestador nao le foto da ocorrencia avulsa'
);
select public._teste_recusa(
  $$insert into storage.objects (bucket_id, name) values ('fotos', 'avulsas/00000000-0000-4000-8000-0000000000aa/22222222-2222-4222-8222-222222222222.jpg')$$,
  'row-level security'
);
select public._exige(
  (select count(*) = 0 from public.fotos_ocorrencia_avulsa),
  'prestador nao le o registro da foto avulsa'
);

set local role anon;
select public._teste_recusa(
  $$insert into storage.objects (bucket_id, name) values ('fotos', 'avulsas/00000000-0000-4000-8000-0000000000aa/33333333-3333-4333-8333-333333333333.jpg')$$,
  'permission denied'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select public._exige(
  (select count(*) = 1 from storage.objects where bucket_id = 'fotos' and name like 'avulsas/%'),
  'somente o ADM le a foto avulsa'
);
select public._teste_recusa(
  $$insert into public.fotos_ocorrencia_avulsa (ocorrencia_avulsa_id, ordem, caminho) values ('00000000-0000-4000-8000-0000000000aa', 1, 'avulsas/00000000-0000-4000-8000-0000000000aa/11111111-1111-4111-8111-111111111111.jpg')$$,
  'permission denied'
);

rollback;
