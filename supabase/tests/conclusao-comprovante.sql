-- Versão 1.26: a liberação do comprovante conclui a visita.
-- A ocorrência permanece independente. O saldo, o histórico, o PDF
-- e a confirmação do síndico permanecem. Os dados deste arquivo são desfeitos no final.

begin;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

insert into public.manutencoes (
  id, condominio_id, contrato_id, numero_visita,
  data_programada_original, data_programada_atual, prestador_id, tipo, origem
) values
  ('c2610000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 261, date '2027-05-31', date '2027-05-31', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica'),
  ('c2610000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 263, date '2027-06-30', date '2027-06-30', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica'),
  ('c2610000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 264, date '2027-07-31', date '2027-07-31', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica'),
  ('c2610000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 265, date '2027-08-31', date '2027-08-31', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica');

insert into public.itens_manutencao (id, manutencao_id, equipamento_contrato_id, nome_identificacao) values
  ('c2610000-0000-4000-8000-0000000000b1', 'c2610000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000050', 'Esteira 01'),
  ('c2610000-0000-4000-8000-0000000000b3', 'c2610000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-000000000050', 'Esteira 01'),
  ('c2610000-0000-4000-8000-0000000000b4', 'c2610000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-000000000050', 'Esteira 01'),
  ('c2610000-0000-4000-8000-0000000000b5', 'c2610000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-000000000050', 'Esteira 01');

select public.liberar_execucao('c2610000-0000-4000-8000-0000000000a1');
select public.liberar_execucao('c2610000-0000-4000-8000-0000000000a3');
select public.liberar_execucao('c2610000-0000-4000-8000-0000000000a4');
select public.liberar_execucao('c2610000-0000-4000-8000-0000000000a5');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.registrar_ocorrencia(
  'c2610000-0000-4000-8000-0000000000b1',
  false,
  'SEGREDO-DESCRICAO correia aberta',
  'fotos/correia-126.jpg'
);
select public.registrar_ocorrencia(
  'c2610000-0000-4000-8000-0000000000b3',
  false,
  'SEGREDO-DESCRICAO eixo legado',
  'fotos/eixo-126.jpg'
);
select public.registrar_ocorrencia(
  'c2610000-0000-4000-8000-0000000000b4',
  false,
  'SEGREDO-DESCRICAO ainda sem comprovante',
  'fotos/pendente-126.jpg'
);
select public.registrar_ok('c2610000-0000-4000-8000-0000000000b5');

select public._exige(
  public.finalizar_manutencao('c2610000-0000-4000-8000-0000000000a1') = 'aguardando_administracao',
  'pendencia nasce aguardando administracao'
);
select public._exige(
  public.finalizar_manutencao('c2610000-0000-4000-8000-0000000000a3') = 'aguardando_administracao',
  'visita legada nasce aguardando administracao'
);
select public._exige(
  public.finalizar_manutencao('c2610000-0000-4000-8000-0000000000a4') = 'aguardando_administracao',
  'visita sem comprovante nasce aguardando administracao'
);
select public._exige(
  public.finalizar_manutencao('c2610000-0000-4000-8000-0000000000a5') = 'realizada',
  'visita sem pendencia continua realizada'
);
select set_config('app.finalizando', 'off', true);
select set_config('app.executando', 'off', true);

select public._teste_recusa(
  $$select public.registrar_comprovante(
    'c2610000-0000-4000-8000-0000000000a1',
    'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf',
    false
  )$$,
  'O comprovante aguarda autorização'
);
select public._exige(
  (
    select status = 'aguardando_administracao'
      and pdf_url is null
      and numero_visita = 261
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a1'
  ),
  'sem ressalva a visita permanece aguardando administracao'
);
select public._exige(
  (
    select status_ocorrencia = 'aberta'
      and resolvida_no_local = false
      and descricao_original = 'SEGREDO-DESCRICAO correia aberta'
    from public.ocorrencias
    where item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b1'
  ),
  'a recusa nao mexe na ocorrencia aberta'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public._teste_recusa(
  $$select public.registrar_comprovante(
    'c2610000-0000-4000-8000-0000000000a1',
    'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf',
    true,
    '   '
  )$$,
  'Informe a observação da administração'
);
select public._exige(
  (
    select status = 'aguardando_administracao' and pdf_url is null
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a1'
  ),
  'ressalva vazia nao conclui a visita'
);
select public._teste_recusa(
  $$update public.manutencoes
    set status = 'realizada'
    where id = 'c2610000-0000-4000-8000-0000000000a1'$$,
  'Finalização inválida'
);
select set_config('app.comprovante', 'on', true);
select public._teste_recusa(
  $$update public.manutencoes
    set status = 'realizada'
    where id = 'c2610000-0000-4000-8000-0000000000a4'$$,
  'Finalização inválida'
);
select set_config('app.comprovante', 'off', true);

select set_config(
  'teste.saldo_126',
  (
    select count(*)::text
    from public.manutencoes
    where contrato_id = '00000000-0000-4000-8000-000000000020'
      and tipo = 'preventiva'
      and registro_anterior is not true
      and status in ('realizada', 'aguardando_administracao')
  ),
  true
);
select set_config(
  'teste.quantidade_126',
  (select quantidade_visitas::text from public.contratos where id = '00000000-0000-4000-8000-000000000020'),
  true
);

select public._exige(
  public.registrar_comprovante(
    'c2610000-0000-4000-8000-0000000000a1',
    'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf',
    true,
    'A visita foi realizada. Há uma questão em acompanhamento.'
  ) = 'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf',
  'a ressalva libera o comprovante'
);
select public._exige(
  (
    select status = 'realizada'
      and numero_visita = 261
      and contrato_id = '00000000-0000-4000-8000-000000000020'
      and prestador_id = '00000000-0000-4000-8000-000000000030'
      and pdf_url = 'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf'
      and position('://' in pdf_url) = 0
      and comprovante_liberado_em is not null
      and comprovante_autorizado_por = '00000000-0000-4000-8000-000000000001'
      and observacao_administracao = 'A visita foi realizada. Há uma questão em acompanhamento.'
      and position('SEGREDO' in observacao_administracao) = 0
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a1'
  ),
  'a liberacao passa a visita para realizada e guarda o pdf'
);
select public._exige(
  (
    select status_ocorrencia = 'aberta'
      and resolvida_no_local = false
      and descricao_original = 'SEGREDO-DESCRICAO correia aberta'
      and foto_url = 'fotos/correia-126.jpg'
    from public.ocorrencias
    where item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b1'
  ),
  'a ocorrencia continua aberta depois da liberacao'
);
select public._exige(
  exists (
    select 1
    from public.auditoria
    where tabela = 'manutencoes'
      and registro_id = 'c2610000-0000-4000-8000-0000000000a1'
      and acao = 'status'
      and detalhe->>'de' = 'aguardando_administracao'
      and detalhe->>'para' = 'realizada'
  ),
  'o historico registra a passagem para realizada'
);
select public._exige(
  (
    select detalhe->>'observacao_administracao' = 'A visita foi realizada. Há uma questão em acompanhamento.'
      and detalhe->>'caminho' = 'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf'
    from public.auditoria
    where tabela = 'manutencoes'
      and registro_id = 'c2610000-0000-4000-8000-0000000000a1'
      and acao = 'comprovante'
  ),
  'o historico do comprovante permanece'
);
select public._exige(
  (
    select count(*)::text = current_setting('teste.saldo_126')
    from public.manutencoes
    where contrato_id = '00000000-0000-4000-8000-000000000020'
      and tipo = 'preventiva'
      and registro_anterior is not true
      and status in ('realizada', 'aguardando_administracao')
  )
  and (select quantidade_visitas::text from public.contratos where id = '00000000-0000-4000-8000-000000000020') = current_setting('teste.quantidade_126'),
  'o saldo e a quantidade contratada permanecem'
);

select set_config('request.jwt.claim.sub', '', true);
select public._exige(
  public.emitir_link_confirmacao_sindico(
    'c2610000-0000-4000-8000-0000000000a1',
    'libera126abcdefghijklmnopqrstuvwxyzABCDEFGH',
    '00000000-0000-4000-8000-000000000001'
  ) is not null,
  'a visita realizada continua recebendo o link do sindico'
);
select public._exige(
  public.registrar_confirmacao_sindico('libera126abcdefghijklmnopqrstuvwxyzABCDEFGH') is not null,
  'o sindico confirma a visita ja realizada'
);
select public._exige(
  (
    select m.status = 'realizada'
      and m.pdf_url = 'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf'
      and m.numero_visita = 261
      and c.confirmado_em is not null
    from public.manutencoes m
    join public.confirmacoes_sindico c on c.manutencao_id = m.id
    where m.id = 'c2610000-0000-4000-8000-0000000000a1'
  ),
  'a confirmacao nao altera status, pdf nem numeracao'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public.registrar_tratamento_ocorrencia(
  (select id from public.ocorrencias where item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b3'),
  'em_analise',
  'A ELEVA segue com a ocorrencia',
  false
);
select public._exige(
  (
    select m.status = 'aguardando_administracao'
      and o.status_ocorrencia = 'em_analise'
      and o.descricao_original = 'SEGREDO-DESCRICAO eixo legado'
    from public.manutencoes m
    join public.itens_manutencao i on i.manutencao_id = m.id
    join public.ocorrencias o on o.item_manutencao_id = i.id
    where m.id = 'c2610000-0000-4000-8000-0000000000a3'
  ),
  'o tratamento administrativo nao conclui a visita'
);

select set_config('app.comprovante', 'on', true);
select set_config('app.liberando_execucao', 'on', true);
update public.manutencoes
  set pdf_url = 'c2610000-0000-4000-8000-0000000000a3/comprovante.pdf',
      comprovante_liberado_em = timestamptz '2026-11-20 15:04:00+00',
      comprovante_autorizado_por = '00000000-0000-4000-8000-000000000001',
      observacao_administracao = 'Ressalva ja gravada no comprovante.',
      execucao_liberada_em = null,
      execucao_liberada_por = null
  where id = 'c2610000-0000-4000-8000-0000000000a3';
select set_config('app.comprovante', 'off', true);
select set_config('app.liberando_execucao', 'off', true);
select public._exige(
  (
    select status = 'aguardando_administracao'
      and pdf_url = 'c2610000-0000-4000-8000-0000000000a3/comprovante.pdf'
      and execucao_liberada_em is null
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a3'
  ),
  'o registro antigo conserva aguardando administracao com comprovante'
);

select set_config('request.jwt.claim.sub', '', true);
select public._exige(
  public.emitir_link_confirmacao_sindico(
    'c2610000-0000-4000-8000-0000000000a3',
    'legado126abcdefghijklmnopqrstuvwxyzABCDEFGH',
    '00000000-0000-4000-8000-000000000001'
  ) is not null,
  'a visita legada ainda recebe o link'
);
select public._exige(
  public.registrar_confirmacao_sindico('legado126abcdefghijklmnopqrstuvwxyzABCDEFGH') is not null,
  'a confirmacao da visita legada fica gravada antes da atualizacao'
);
select set_config(
  'teste.confirmacao_126',
  (select id::text || '|' || confirmado_em::text from public.confirmacoes_sindico where manutencao_id = 'c2610000-0000-4000-8000-0000000000a3'),
  true
);
select set_config(
  'teste.historico_126',
  (
    select count(*)::text
    from public.historico_ocorrencias h
    join public.ocorrencias o on o.id = h.ocorrencia_id
    where o.item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b3'
  ),
  true
);
select set_config(
  'teste.execucao_126',
  (select count(*)::text from public.historico_execucao where manutencao_id = 'c2610000-0000-4000-8000-0000000000a3'),
  true
);

select public._exige(
  public.concluir_visitas_com_comprovante_liberado() = 1,
  'a atualizacao conclui so a visita que ja tinha comprovante'
);
select public._exige(
  (
    select status = 'realizada'
      and numero_visita = 263
      and contrato_id = '00000000-0000-4000-8000-000000000020'
      and prestador_id = '00000000-0000-4000-8000-000000000030'
      and pdf_url = 'c2610000-0000-4000-8000-0000000000a3/comprovante.pdf'
      and comprovante_liberado_em = timestamptz '2026-11-20 15:04:00+00'
      and comprovante_autorizado_por = '00000000-0000-4000-8000-000000000001'
      and observacao_administracao = 'Ressalva ja gravada no comprovante.'
      and data_realizada is not null
      and execucao_liberada_em is null
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a3'
  ),
  'a visita legada fica realizada sem reescrever o comprovante'
);
select public._exige(
  (
    select o.status_ocorrencia = 'em_analise'
      and o.resolvida_no_local = false
      and o.descricao_original = 'SEGREDO-DESCRICAO eixo legado'
      and o.foto_url = 'fotos/eixo-126.jpg'
      and o.observacoes_administrativas = 'A ELEVA segue com a ocorrencia'
    from public.ocorrencias o
    where o.item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b3'
  ),
  'o tratamento e o registro do prestador permanecem'
);
select public._exige(
  (
    select count(*)::text = current_setting('teste.historico_126')
    from public.historico_ocorrencias h
    join public.ocorrencias o on o.id = h.ocorrencia_id
    where o.item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b3'
  )
  and (select count(*)::text from public.historico_execucao where manutencao_id = 'c2610000-0000-4000-8000-0000000000a3') = current_setting('teste.execucao_126')
  and (select id::text || '|' || confirmado_em::text from public.confirmacoes_sindico where manutencao_id = 'c2610000-0000-4000-8000-0000000000a3') = current_setting('teste.confirmacao_126'),
  'historico e confirmacao do sindico permanecem iguais'
);
select public._exige(
  exists (
    select 1
    from public.auditoria
    where tabela = 'manutencoes'
      and registro_id = 'c2610000-0000-4000-8000-0000000000a3'
      and acao = 'status'
      and detalhe->>'de' = 'aguardando_administracao'
      and detalhe->>'para' = 'realizada'
  ),
  'a atualizacao da visita legada fica no historico'
);
select public._exige(
  (
    select status = 'aguardando_administracao'
      and pdf_url is null
      and numero_visita = 264
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a4'
  ),
  'visita sem comprovante continua aguardando administracao'
);
select public._exige(
  (
    select status_ocorrencia = 'aberta'
      and descricao_original = 'SEGREDO-DESCRICAO ainda sem comprovante'
    from public.ocorrencias
    where item_manutencao_id = 'c2610000-0000-4000-8000-0000000000b4'
  ),
  'a ocorrencia sem comprovante continua aberta'
);
select public._exige(
  public.concluir_visitas_com_comprovante_liberado() = 0,
  'a segunda atualizacao nao encontra visita pendente'
);
select public._exige(
  (
    select count(*)::text = current_setting('teste.saldo_126')
    from public.manutencoes
    where contrato_id = '00000000-0000-4000-8000-000000000020'
      and tipo = 'preventiva'
      and registro_anterior is not true
      and status in ('realizada', 'aguardando_administracao')
  )
  and (select quantidade_visitas::text from public.contratos where id = '00000000-0000-4000-8000-000000000020') = current_setting('teste.quantidade_126'),
  'o saldo permanece depois de atualizar a visita legada'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public._exige(
  public.registrar_comprovante(
    'c2610000-0000-4000-8000-0000000000a5',
    'c2610000-0000-4000-8000-0000000000a5/comprovante.pdf',
    false
  ) = 'c2610000-0000-4000-8000-0000000000a5/comprovante.pdf',
  'conclusao normal continua liberando sem ressalva'
);
select public._exige(
  (
    select status = 'realizada'
      and numero_visita = 265
      and observacao_administracao is null
      and comprovante_autorizado_por is null
      and pdf_url = 'c2610000-0000-4000-8000-0000000000a5/comprovante.pdf'
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a5'
  ),
  'visita sem pendencia permanece realizada'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select public._teste_recusa(
  $$update public.manutencoes
    set status = 'realizada'
    where id = 'c2610000-0000-4000-8000-0000000000a4'$$,
  'Finalização inválida'
);
select set_config('app.comprovante', 'on', true);
select public._teste_recusa(
  $$update public.manutencoes
    set status = 'aguardando_administracao'
    where id = 'c2610000-0000-4000-8000-0000000000a1'$$,
  'Finalização inválida'
);
select set_config('app.comprovante', 'off', true);
select public._exige(
  (
    select status = 'realizada'
      and pdf_url = 'c2610000-0000-4000-8000-0000000000a1/comprovante.pdf'
      and observacao_administracao = 'A visita foi realizada. Há uma questão em acompanhamento.'
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a1'
  )
  and (
    select status = 'aguardando_administracao' and pdf_url is null
    from public.manutencoes
    where id = 'c2610000-0000-4000-8000-0000000000a4'
  ),
  'a alteracao direta nao muda as visitas'
);

select public._exige(
  not has_function_privilege('anon', 'public.concluir_visitas_com_comprovante_liberado()', 'execute')
  and not has_function_privilege('authenticated', 'public.concluir_visitas_com_comprovante_liberado()', 'execute'),
  'a atualizacao das visitas legadas nao fica aberta ao aplicativo'
);

rollback;
