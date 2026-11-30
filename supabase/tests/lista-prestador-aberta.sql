-- O prestador lê programada liberada e em execução.
-- Realizada, cancelada e aguardando administração ficam invisíveis para ele.
-- A finalização e o comprovante continuam. O ADM continua lendo o registro.

reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);

select set_config(
  'teste.concluida',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2034-01-15',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);
select set_config(
  'teste.cancelada',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2034-01-16',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);
select set_config(
  'teste.andamento',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2034-01-17',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);
select set_config(
  'teste.atrasada',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2026-11-01',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);
select set_config(
  'teste.fechada',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2034-01-18',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);
select set_config(
  'teste.pendente',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2034-01-19',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  false
);

select public.liberar_execucao(current_setting('teste.concluida')::uuid);
select public.liberar_execucao(current_setting('teste.cancelada')::uuid);
select public.liberar_execucao(current_setting('teste.andamento')::uuid);
select public.liberar_execucao(current_setting('teste.atrasada')::uuid);
select public.liberar_execucao(current_setting('teste.pendente')::uuid);

select public.cancelar_manutencao(current_setting('teste.cancelada')::uuid);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false);
select public.registrar_ok(
  (select id from public.itens_manutencao where manutencao_id = current_setting('teste.concluida')::uuid)
);
select public.registrar_ok(
  (select id from public.itens_manutencao where manutencao_id = current_setting('teste.andamento')::uuid)
);
select public.registrar_ocorrencia(
  (select id from public.itens_manutencao where manutencao_id = current_setting('teste.pendente')::uuid),
  false,
  'Eixo com folga',
  current_setting('teste.pendente') || '/eixo.jpg'
);

select public._exige(
  public.finalizar_manutencao(current_setting('teste.concluida')::uuid) = 'realizada',
  'concluir continua gravando realizada'
);
select public._exige(
  public.finalizar_manutencao(current_setting('teste.pendente')::uuid) = 'aguardando_administracao',
  'pendencia continua aguardando a administracao'
);

insert into storage.objects (bucket_id, name)
values
  ('fotos', current_setting('teste.concluida') || '/foto.jpg'),
  ('fotos', current_setting('teste.andamento') || '/foto.jpg');

set role authenticated;
select public._exige(
  (
    select count(*) = 2
      and bool_and(status in ('programada', 'em_execucao'))
    from public.manutencoes
    where id in (
      current_setting('teste.concluida')::uuid,
      current_setting('teste.cancelada')::uuid,
      current_setting('teste.andamento')::uuid,
      current_setting('teste.atrasada')::uuid,
      current_setting('teste.fechada')::uuid,
      current_setting('teste.pendente')::uuid
    )
  ),
  'o celular ve a atrasada liberada e a que esta em execucao'
);
select public._exige(
  (
    select count(*) = 0
    from public.itens_manutencao
    where manutencao_id in (
      current_setting('teste.concluida')::uuid,
      current_setting('teste.cancelada')::uuid,
      current_setting('teste.pendente')::uuid
    )
  ),
  'item de visita encerrada fica fora da leitura'
);
select public._exige(
  (
    select count(*) = 1
    from public.itens_manutencao
    where manutencao_id = current_setting('teste.andamento')::uuid
  ),
  'item da visita em execucao continua visivel'
);
select public._exige(
  (
    select count(*) = 0
    from public.ocorrencias o
    join public.itens_manutencao i on i.id = o.item_manutencao_id
    where i.manutencao_id = current_setting('teste.pendente')::uuid
  ),
  'ocorrencia da visita encerrada fica fora da leitura'
);
select public._exige(
  (
    select count(*) = 1
      and bool_and(name = current_setting('teste.andamento') || '/foto.jpg')
    from storage.objects
    where bucket_id = 'fotos'
      and name in (
        current_setting('teste.concluida') || '/foto.jpg',
        current_setting('teste.andamento') || '/foto.jpg'
      )
  ),
  'foto da visita encerrada fica fora da leitura'
);
select public._exige(
  public.registrar_comprovante(
    current_setting('teste.concluida')::uuid,
    lower(current_setting('teste.concluida')) || '/comprovante.pdf',
    false,
    null
  ) = lower(current_setting('teste.concluida')) || '/comprovante.pdf',
  'o comprovante e gravado sem a ficha continuar visivel'
);
select public._teste_recusa(
  $$select public.registrar_comprovante(
    current_setting('teste.pendente')::uuid,
    lower(current_setting('teste.pendente')) || '/comprovante.pdf',
    false,
    null
  )$$,
  'O comprovante aguarda autorização'
);
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
set role authenticated;
select public._exige(
  (
    select count(*) = 6
      and bool_or(status = 'realizada' and pdf_url = lower(id::text) || '/comprovante.pdf')
      and bool_or(status = 'aguardando_administracao' and pdf_url is null)
      and bool_or(status = 'cancelada')
      and bool_or(status = 'em_execucao')
      and bool_or(status = 'programada' and data_programada_atual = date '2026-11-01')
      and bool_or(status = 'programada' and execucao_liberada_em is null)
    from public.manutencoes
    where id in (
      current_setting('teste.concluida')::uuid,
      current_setting('teste.cancelada')::uuid,
      current_setting('teste.andamento')::uuid,
      current_setting('teste.atrasada')::uuid,
      current_setting('teste.fechada')::uuid,
      current_setting('teste.pendente')::uuid
    )
  ),
  'o ADM continua vendo concluida, pendente, cancelada e programada'
);
reset role;

select public._exige(
  (
    select count(*) = 6
    from public.manutencoes
    where contrato_id = '00000000-0000-4000-8000-000000000020'
      and tipo = 'preventiva'
  ),
  'a programacao contratual permanece inteira'
);
