-- Correção do comprovante PDF. Os dados deste arquivo são desfeitos no final.

begin;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

insert into public.sindicos (id, condominio_id, nome, whatsapp, data_inicio, ativo)
select
  'c2520000-0000-4000-8000-0000000000c1',
  '00000000-0000-4000-8000-000000000010',
  'Síndico Comprovante',
  '11999990000',
  date '2026-01-01',
  true
where not exists (
  select 1
  from public.sindicos
  where condominio_id = '00000000-0000-4000-8000-000000000010'
    and ativo
);

insert into public.manutencoes (
  id, condominio_id, contrato_id, numero_visita,
  data_programada_original, data_programada_atual, prestador_id, tipo, origem
) values
  ('c2520000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 271, date '2027-09-30', date '2027-09-30', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica'),
  ('c2520000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 272, date '2027-10-31', date '2027-10-31', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica'),
  ('c2520000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000020', 273, date '2027-11-30', date '2027-11-30', '00000000-0000-4000-8000-000000000030', 'preventiva', 'automatica');

insert into public.itens_manutencao (id, manutencao_id, equipamento_contrato_id, nome_identificacao) values
  ('c2520000-0000-4000-8000-0000000000b1', 'c2520000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000050', 'Esteira 01'),
  ('c2520000-0000-4000-8000-0000000000b2', 'c2520000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-000000000050', 'Esteira 01'),
  ('c2520000-0000-4000-8000-0000000000b3', 'c2520000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-000000000050', 'Esteira 01');

select public.liberar_execucao('c2520000-0000-4000-8000-0000000000a1');
select public.liberar_execucao('c2520000-0000-4000-8000-0000000000a2');
select public.liberar_execucao('c2520000-0000-4000-8000-0000000000a3');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select public.registrar_ok('c2520000-0000-4000-8000-0000000000b1');
select public.registrar_ocorrencia(
  'c2520000-0000-4000-8000-0000000000b2',
  true,
  'Correia frouxa resolvida no local.',
  'fotos/correia-252.jpg'
);
select public.registrar_ocorrencia(
  'c2520000-0000-4000-8000-0000000000b3',
  false,
  'Motor com ruído encaminhado.',
  'fotos/motor-252.jpg'
);

select public._exige(
  public.finalizar_manutencao('c2520000-0000-4000-8000-0000000000a1') = 'realizada',
  'visita sem ocorrencia finaliza realizada'
);
select public._exige(
  public.finalizar_manutencao('c2520000-0000-4000-8000-0000000000a2') = 'realizada',
  'ocorrencia resolvida no local finaliza realizada'
);
select public._exige(
  public.finalizar_manutencao('c2520000-0000-4000-8000-0000000000a3') = 'aguardando_administracao',
  'ocorrencia nao resolvida aguarda administracao'
);
select set_config('app.finalizando', 'off', true);
select set_config('app.executando', 'off', true);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

select public._exige(
  public.registrar_comprovante(
    'c2520000-0000-4000-8000-0000000000a1',
    'c2520000-0000-4000-8000-0000000000a1/comprovante.pdf',
    false,
    'Observação opcional da conclusão normal.'
  ) = 'c2520000-0000-4000-8000-0000000000a1/comprovante.pdf',
  'conclusao normal aceita observacoes opcionais'
);

select public.definir_inclusao_ocorrencia_pdf(
  (select id from public.ocorrencias where item_manutencao_id = 'c2520000-0000-4000-8000-0000000000b2'),
  true
);
select public._exige(
  (
    select o.incluir_no_pdf
      and o.status_ocorrencia = 'resolvida'
      and o.resolvida_no_local
      and m.status = 'realizada'
      and m.numero_visita = 272
    from public.ocorrencias o
    join public.itens_manutencao i on i.id = o.item_manutencao_id
    join public.manutencoes m on m.id = i.manutencao_id
    where i.id = 'c2520000-0000-4000-8000-0000000000b2'
  ),
  'a selecao do PDF nao muda a situacao da ocorrencia nem da visita'
);

select public.registrar_comprovante(
  'c2520000-0000-4000-8000-0000000000a2',
  'c2520000-0000-4000-8000-0000000000a2/comprovante.pdf',
  false
);

select public._teste_recusa(
  $$select public.registrar_comprovante(
    'c2520000-0000-4000-8000-0000000000a3',
    'c2520000-0000-4000-8000-0000000000a3/comprovante.pdf',
    true,
    '   '
  )$$,
  'Informe as Observações da ELEVA'
);

select public.registrar_comprovante(
  'c2520000-0000-4000-8000-0000000000a3',
  'c2520000-0000-4000-8000-0000000000a3/comprovante.pdf',
  true,
  'A visita foi realizada. Há uma questão em acompanhamento.'
);

select public._exige(
  (
    select count(*) = 1
      and bool_and(classe = 'original')
      and bool_and(ordem = 1)
    from public.documentos_comprovante
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
  ),
  'a liberacao grava o comprovante original'
);

select public.emitir_link_confirmacao_sindico(
  'c2520000-0000-4000-8000-0000000000a2',
  'tokenComprovantePdfAabcdefghijklmnopqrstuvw',
  '00000000-0000-4000-8000-000000000001'
);

select public._exige(
  public.gravar_versao_comprovante(
    'c2520000-0000-4000-8000-0000000000a2',
    'c2520000-0000-4000-8000-0000000000a2/comprovante-2.pdf',
    'Observações da ELEVA na atualização.',
    'atualizacao'
  ) = 'c2520000-0000-4000-8000-0000000000a2/comprovante-2.pdf',
  'comprovante enviado e ainda nao confirmado pode ser atualizado'
);

select public._exige(
  (
    select m.pdf_url = 'c2520000-0000-4000-8000-0000000000a2/comprovante-2.pdf'
      and m.status = 'realizada'
      and m.numero_visita = 272
      and m.data_realizada is not null
      and m.comprovante_liberado_em is not null
    from public.manutencoes m
    where m.id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and (
    select count(*) = 2
    from public.documentos_comprovante
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and exists (
    select 1
    from public.documentos_comprovante
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
      and classe = 'original'
      and caminho = 'c2520000-0000-4000-8000-0000000000a2/comprovante.pdf'
  )
  and not exists (
    select 1
    from public.links_confirmacao_sindico
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
      and revogado_em is null
  ),
  'a atualizacao preserva o original, a visita e revoga o link antigo'
);

select public._teste_recusa(
  $$select public.registrar_confirmacao_sindico('tokenComprovantePdfAabcdefghijklmnopqrstuvw')$$,
  'Este link foi revogado'
);

select public.emitir_link_confirmacao_sindico(
  'c2520000-0000-4000-8000-0000000000a2',
  'tokenComprovantePdfBabcdefghijklmnopqrstuvw',
  '00000000-0000-4000-8000-000000000001'
);
select public.registrar_confirmacao_sindico('tokenComprovantePdfBabcdefghijklmnopqrstuvw');

select public._exige(
  (public.resumo_confirmacao_comprovante(
    '00000000-0000-4000-8000-000000000001',
    'c2520000-0000-4000-8000-0000000000a2'
  )->>'origem_vigente') = 'link'
  and (public.resumo_link_confirmacao_sindico('c2520000-0000-4000-8000-0000000000a2')->>'confirmado_em') is not null,
  'a confirmacao vigente permanece ligada ao comprovante atual'
);

select public._teste_recusa(
  $$select public.gravar_versao_comprovante(
    'c2520000-0000-4000-8000-0000000000a2',
    'c2520000-0000-4000-8000-0000000000a2/comprovante-3.pdf',
    null,
    'atualizacao'
  )$$,
  'O comprovante confirmado exige correção formal'
);

select public._exige(
  public.gravar_versao_comprovante(
    'c2520000-0000-4000-8000-0000000000a2',
    'c2520000-0000-4000-8000-0000000000a2/comprovante-3.pdf',
    'Correção formal do comprovante confirmado.',
    'correcao'
  ) = 'c2520000-0000-4000-8000-0000000000a2/comprovante-3.pdf',
  'comprovante confirmado gera correcao formal'
);

select public._exige(
  (
    select count(*) = 3
    from public.documentos_comprovante
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and (
    select count(*) = 1
    from public.confirmacoes_sindico
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and public.comprovante_confirmado_vigente('c2520000-0000-4000-8000-0000000000a2') is not true
  and (public.resumo_confirmacao_comprovante(
    '00000000-0000-4000-8000-000000000001',
    'c2520000-0000-4000-8000-0000000000a2'
  )->>'origem_vigente') is null
  and (public.resumo_confirmacao_comprovante(
    '00000000-0000-4000-8000-000000000001',
    'c2520000-0000-4000-8000-0000000000a2'
  )->>'pode_registrar') = 'true'
  and (public.resumo_link_confirmacao_sindico('c2520000-0000-4000-8000-0000000000a2')->>'confirmado_em') is null
  and (
    select m.status = 'realizada' and m.numero_visita = 272
    from public.manutencoes m
    where m.id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and (
    select o.status_ocorrencia = 'resolvida'
    from public.ocorrencias o
    where o.item_manutencao_id = 'c2520000-0000-4000-8000-0000000000b2'
  ),
  'a correcao preserva a confirmacao anterior, o status e a ocorrencia'
);

select public.emitir_link_confirmacao_sindico(
  'c2520000-0000-4000-8000-0000000000a2',
  'tokenComprovantePdfCabcdefghijklmnopqrstuvw',
  '00000000-0000-4000-8000-000000000001'
);
select public.registrar_confirmacao_sindico('tokenComprovantePdfCabcdefghijklmnopqrstuvw');

select public._exige(
  (
    select count(*) = 2
    from public.confirmacoes_sindico
    where manutencao_id = 'c2520000-0000-4000-8000-0000000000a2'
  )
  and public.comprovante_confirmado_vigente('c2520000-0000-4000-8000-0000000000a2'),
  'a nova versao pode ser confirmada de novo'
);

select public._exige(
  public.caminho_comprovante_valido(
    'c2520000-0000-4000-8000-0000000000a2',
    'c2520000-0000-4000-8000-0000000000a2/comprovante-10.pdf'
  ),
  'o caminho da decima versao permanece privado e valido'
);

rollback;
