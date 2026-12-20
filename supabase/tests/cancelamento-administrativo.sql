-- Cancelamento administrativo de preventiva e corretiva.
-- Avulsa permanece no fluxo antigo. Ocorrências, comprovante, numeração
-- e demais visitas permanecem. Os dados deste arquivo são desfeitos no final.

begin;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

insert into public.contratos (
  id, numero_contrato, condominio_id, data_inicio_contrato, data_fim_contrato,
  data_inicio_manutencao, quantidade_visitas, visitas_anteriores, prestador_padrao_id, status
) values (
  'c2026000-0000-4000-8000-0000000000c1',
  'TESTE-CANC-ADM',
  '00000000-0000-4000-8000-000000000010',
  date '2026-04-15',
  date '2026-06-15',
  date '2026-04-15',
  3,
  0,
  '00000000-0000-4000-8000-000000000030',
  'ativo'
);

insert into public.equipamentos_contrato (
  id, contrato_id, equipamento_matriz_id, nome_identificacao, data_entrada
) values (
  'c2026000-0000-4000-8000-0000000000e1',
  'c2026000-0000-4000-8000-0000000000c1',
  '00000000-0000-4000-8000-000000000040',
  'Bike 01',
  date '2026-04-15'
);

select public._exige(
  public.gerar_programacao_contrato(
    'c2026000-0000-4000-8000-0000000000c1',
    0,
    array[]::date[],
    false
  ) = 3,
  'contrato de teste gera as tres preventivas'
);

select set_config(
  'teste.prev1',
  (select id::text from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1' and numero_visita = 1),
  true
);
select set_config(
  'teste.prev2',
  (select id::text from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1' and numero_visita = 2),
  true
);
select set_config(
  'teste.prev3',
  (select id::text from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1' and numero_visita = 3),
  true
);

select public._teste_recusa(
  $$select public.cancelar_manutencao(current_setting('teste.prev1')::uuid)$$,
  'Visita preventiva do contrato não pode ser cancelada'
);

select public._teste_recusa(
  $$select public.cancelar_manutencao_administrativa(current_setting('teste.prev1')::uuid, '   ')$$,
  'Informe a justificativa do cancelamento'
);

select public.cancelar_manutencao_administrativa(
  current_setting('teste.prev1')::uuid,
  'Visita programada em duplicidade no laboratório.'
);

select public._exige(
  (
    select status = 'cancelada'
      and numero_visita = 1
      and tipo = 'preventiva'
      and cancelada_em is not null
      and cancelada_por = '00000000-0000-4000-8000-000000000001'
      and nullif(btrim(cancelada_por_nome), '') is not null
      and justificativa_cancelamento = 'Visita programada em duplicidade no laboratório.'
    from public.manutencoes
    where id = current_setting('teste.prev1')::uuid
  ),
  'preventiva programada cancela e preserva numero e justificativa'
);

select public._exige(
  (
    select count(*) = 2
      and bool_and(status = 'programada')
      and bool_and(numero_visita in (2, 3))
    from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1'
      and tipo = 'preventiva'
      and id <> current_setting('teste.prev1')::uuid
  ),
  'cancelar a preventiva nao renumera nem move as demais visitas'
);

select public._teste_recusa(
  $$select public.cancelar_manutencao_administrativa(
    current_setting('teste.prev1')::uuid,
    'Tentativa duplicada.'
  )$$,
  'Esta manutenção já está cancelada'
);

select public.liberar_execucao(current_setting('teste.prev2')::uuid);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.registrar_ok(
  (select id from public.itens_manutencao where manutencao_id = current_setting('teste.prev2')::uuid)
);
select public._exige(
  public.finalizar_manutencao(current_setting('teste.prev2')::uuid) = 'realizada',
  'preventiva 2 termina realizada'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.registrar_comprovante(
  current_setting('teste.prev2')::uuid,
  current_setting('teste.prev2') || '/comprovante.pdf',
  false,
  null
);

select public._exige(
  public.emitir_link_confirmacao_sindico(
    current_setting('teste.prev2')::uuid,
    'cancelaPrevLinkabcdefghijklmnopqrstuvwxyzAB',
    '00000000-0000-4000-8000-000000000001'
  ) is not null,
  'link emitido antes do cancelamento'
);

select public.cancelar_manutencao_administrativa(
  current_setting('teste.prev2')::uuid,
  'Preventiva lançada como realizada por engano.'
);

select public._exige(
  (
    select status = 'cancelada'
      and pdf_url = current_setting('teste.prev2') || '/comprovante.pdf'
      and comprovante_liberado_em is not null
      and data_realizada is not null
    from public.manutencoes
    where id = current_setting('teste.prev2')::uuid
  ),
  'cancelar preventiva realizada preserva o comprovante gerado'
);

select public._exige(
  public.ler_link_confirmacao_sindico('cancelaPrevLinkabcdefghijklmnopqrstuvwxyzAB')->>'situacao' = 'invalidada',
  'link publico identifica a invalidacao do comprovante'
);

select public._teste_recusa(
  $$select public.registrar_confirmacao_sindico('cancelaPrevLinkabcdefghijklmnopqrstuvwxyzAB')$$,
  'Manutenção cancelada não recebe confirmação'
);

select public._exige(
  public.fato_acompanhamento_comprovante(
    (select visita from public.manutencoes visita where id = current_setting('teste.prev2')::uuid)
  ) is null,
  'comprovante cancelado sai das pendencias de acompanhamento'
);

select set_config(
  'teste.corr',
  public.criar_manutencao_corretiva(
    '00000000-0000-4000-8000-000000000010',
    'c2026000-0000-4000-8000-0000000000c1',
    date '2026-05-20',
    '00000000-0000-4000-8000-000000000030',
    array['c2026000-0000-4000-8000-0000000000e1']::uuid[]
  )::text,
  true
);

select public.liberar_execucao(current_setting('teste.corr')::uuid);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.registrar_ocorrencia(
  (select id from public.itens_manutencao where manutencao_id = current_setting('teste.corr')::uuid),
  true,
  'Cabo da adutora ajustado no local.',
  current_setting('teste.corr') || '/foto-canc.jpg'
);
select public._exige(
  public.finalizar_manutencao(current_setting('teste.corr')::uuid) = 'realizada',
  'corretiva termina realizada'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.registrar_comprovante(
  current_setting('teste.corr')::uuid,
  current_setting('teste.corr') || '/comprovante.pdf',
  false,
  null
);

select public._exige(
  (
    select quantidade_visitas = 3
    from public.contratos
    where id = 'c2026000-0000-4000-8000-0000000000c1'
  )
  and (
    select count(*) = 1
    from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1'
      and tipo = 'preventiva'
      and status = 'programada'
      and numero_visita = 3
  ),
  'antes de cancelar a corretiva a preventiva 3 permanece programada'
);

select public.cancelar_manutencao_administrativa(
  current_setting('teste.corr')::uuid,
  'Corretiva preenchida no lugar da preventiva executada.'
);

select public._exige(
  (
    select status = 'cancelada'
      and tipo = 'corretiva'
      and pdf_url is not null
    from public.manutencoes
    where id = current_setting('teste.corr')::uuid
  )
  and (
    select status_ocorrencia = 'resolvida'
    from public.ocorrencias o
    join public.itens_manutencao i on i.id = o.item_manutencao_id
    where i.manutencao_id = current_setting('teste.corr')::uuid
  )
  and (
    select count(*) = 1
    from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1'
      and tipo = 'preventiva'
      and status = 'programada'
      and numero_visita = 3
  )
  and (
    select count(*) = 3
    from public.manutencoes
    where contrato_id = 'c2026000-0000-4000-8000-0000000000c1'
      and tipo = 'preventiva'
  ),
  'cancelar corretiva preserva ocorrencia, comprovante e preventivas'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public._teste_recusa(
  $$select public.registrar_ok(
    (select id from public.itens_manutencao where manutencao_id = current_setting('teste.corr')::uuid)
  )$$,
  'Visita encerrada para edição do prestador'
);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select set_config(
  'teste.avulsa',
  public.criar_manutencao_avulsa(
    '00000000-0000-4000-8000-000000000010',
    date '2036-02-10',
    '00000000-0000-4000-8000-000000000030',
    jsonb_build_array('00000000-0000-4000-8000-000000000040'::uuid)
  )::text,
  true
);

select public.cancelar_manutencao(current_setting('teste.avulsa')::uuid);
select public._exige(
  (
    select status = 'cancelada' and tipo = 'avulsa' and cancelada_em is not null
    from public.manutencoes
    where id = current_setting('teste.avulsa')::uuid
  ),
  'avulsa continua cancelavel pelo fluxo ja existente'
);

select public._teste_recusa(
  $$select public.cancelar_manutencao_administrativa(
    current_setting('teste.avulsa')::uuid,
    'Nao deve usar o fluxo novo.'
  )$$,
  'Esta manutenção já está cancelada'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public._teste_recusa(
  $$select public.cancelar_manutencao_administrativa(
    current_setting('teste.prev3')::uuid,
    'Prestador nao cancela.'
  )$$,
  'Somente o ADM pode cancelar uma visita'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public._exige(
  (select status = 'programada' from public.manutencoes where id = current_setting('teste.prev3')::uuid),
  'tentativa do prestador nao cancela a preventiva restante'
);

select public._teste_recusa(
  $$update public.manutencoes
      set status = 'cancelada'
    where id = current_setting('teste.prev3')::uuid$$,
  'Somente o ADM pode cancelar uma visita'
);

rollback;
