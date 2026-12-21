-- Ocorrência avulsa, etapa 1. O banco de laboratório desfaz estes dados no final.
-- Não grava manutenção, ocorrência de visita, agenda, saldo nem comprovante.

begin;

select set_config('app.lab_token', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJK123456', true);
select set_config('app.lab_hash', public.hash_token_confirmacao(current_setting('app.lab_token')), true);
select set_config('app.lab_cifrado', 'v1.' || repeat('b', 80), true);

select public._exige(char_length(current_setting('app.lab_token')) = 43, 'token de laboratorio tem 43 caracteres');
select public._exige(public.limite_observacao_ocorrencia_avulsa() = 1800, 'limite medido no layout do comprovante');
select public._exige(current_setting('app.lab_hash') like 'sha256$%', 'o laboratorio guarda so o hash');
select set_config('app.lab_confirmacoes', (select count(*) from public.confirmacoes_sindico)::text, true);

select public._exige(
  has_table_privilege('authenticated', 'public.ocorrencias_avulsas', 'select')
  and not has_table_privilege('authenticated', 'public.ocorrencias_avulsas', 'insert')
  and not has_table_privilege('authenticated', 'public.ocorrencias_avulsas', 'update')
  and not has_table_privilege('authenticated', 'public.ocorrencias_avulsas', 'delete')
  and not has_table_privilege('anon', 'public.ocorrencias_avulsas', 'select')
  and not has_table_privilege('authenticated', 'public.links_ocorrencia_avulsa_cifrado', 'select')
  and not has_table_privilege('anon', 'public.confirmacoes_ocorrencia_avulsa', 'select')
  and has_function_privilege('authenticated', 'public.criar_ocorrencia_avulsa(uuid, uuid, date, text)', 'execute')
  and not has_function_privilege('anon', 'public.criar_ocorrencia_avulsa(uuid, uuid, date, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.registrar_confirmacao_ocorrencia_avulsa(text)', 'execute')
  and not has_function_privilege('anon', 'public.registrar_confirmacao_ocorrencia_avulsa(text)', 'execute'),
  'o cadastro fica com o ADM e a confirmacao publica fica no servidor'
);

select public._exige(
  not exists (
    select 1
    from pg_proc procedimento
    join pg_namespace espaco on espaco.oid = procedimento.pronamespace
    where espaco.nspname = 'public'
      and procedimento.proname like '%ocorrencia_avulsa%'
      and (
        pg_get_functiondef(procedimento.oid) ~ 'public\.manutencoes'
        or pg_get_functiondef(procedimento.oid) ~ 'public\.ocorrencias([^_]|$)'
        or pg_get_functiondef(procedimento.oid) ~ 'public\.itens_manutencao'
        or pg_get_functiondef(procedimento.oid) ~ 'public\.confirmacoes_sindico'
      )
  ),
  'a ocorrencia avulsa nao escreve na visita nem no comprovante'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  condominio uuid := '00000000-0000-4000-8000-000000000010';
  outro uuid := '00000000-0000-4000-8000-000000000011';
  contrato uuid := '00000000-0000-4000-8000-000000000020';
  contrato_extra uuid := '00000000-0000-4000-8000-000000000021';
  nova uuid;
  documento uuid;
  repetido uuid;
  correcao uuid;
  fotos text[];
  muitas text[];
  indice integer;
  total_manutencoes integer;
  total_ocorrencias integer;
  total_itens integer;
  previsto text;
begin
  select count(*) into total_manutencoes from public.manutencoes;
  select count(*) into total_ocorrencias from public.ocorrencias;
  select count(*) into total_itens from public.itens_manutencao;

  perform public._exige(
    (select status = 'realizada' from public.manutencoes where id = '00000000-0000-4000-8000-000000000060')
    and (
      select descricao_original = 'Correia solta' and foto_url = 'fotos/correia.jpg'
      from public.ocorrencias
      where item_manutencao_id = '00000000-0000-4000-8000-000000000074'
    ),
    'visita e ocorrencia ja gravadas permanecem antes do teste'
  );

  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L)',
    condominio, contrato, '2026-12-12', '   '
  ), 'Informe as observações');
  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L)',
    condominio, contrato, '2026-12-12', repeat('a', 2500)
  ), '1800');
  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L)',
    outro, contrato, '2026-12-12', 'Texto de outro condominio.'
  ), 'Selecione um contrato ativo deste condomínio');

  update public.contratos set status = 'cancelado' where id = contrato_extra;
  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L)',
    condominio, contrato_extra, '2026-12-12', 'Contrato encerrado.'
  ), 'Selecione um contrato ativo deste condomínio');
  update public.contratos set status = 'ativo' where id = contrato_extra;

  perform public._teste_recusa(
    format(
      'insert into public.ocorrencias_avulsas (condominio_id, contrato_id, data_ocorrencia, observacoes, registrado_por, responsavel_nome) values (%L,%L,%L,%L,%L,%L)',
      condominio, contrato, '2026-12-12', 'Direto', '00000000-0000-4000-8000-000000000001', 'Ana ADM'
    ),
    'permission denied'
  );

  nova := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-12', repeat('a', 1800));
  perform set_config('app.lab_ocorrencia', nova::text, true);
  perform public._exige(
    (select char_length(observacoes) = 1800 and responsavel_nome = (select nome from public.usuarios where id = auth.uid())
     from public.ocorrencias_avulsas where id = nova),
    'o cadastro guarda 1800 caracteres e o responsavel da sessao'
  );

  fotos := array[
    'avulsas/' || nova || '/11111111-1111-4111-8111-111111111111.jpg',
    'avulsas/' || nova || '/22222222-2222-4222-8222-222222222222.jpg'
  ];
  perform public.editar_ocorrencia_avulsa(nova, date '2026-12-12', 'Piso da piscina molhado.', fotos);
  perform public._teste_recusa(
    format(
      'select public.editar_ocorrencia_avulsa(%L,%L,%L,%L)',
      nova, '2026-12-12', 'Foto fora da pasta.', array['fotos/x.jpg']
    ),
    'A foto precisa ficar na pasta da ocorrência avulsa'
  );
  perform public._teste_recusa(
    format(
      'select public.editar_ocorrencia_avulsa(%L,%L,%L,%L)',
      nova, '2026-12-12', 'Foto HEIC.', array['avulsas/' || nova || '/33333333-3333-4333-8333-333333333333.heic']
    ),
    'A foto precisa ficar na pasta da ocorrência avulsa'
  );
  perform public._teste_recusa(
    format(
      'select public.editar_ocorrencia_avulsa(%L,%L,%L,%L)',
      nova, '2026-12-12', 'Foto WEBP.', array['avulsas/' || nova || '/44444444-4444-4444-8444-444444444444.webp']
    ),
    'A foto precisa ficar na pasta da ocorrência avulsa'
  );

  muitas := array[]::text[];
  for indice in 1..7 loop
    muitas := muitas || ('avulsas/' || nova || '/' || lpad(indice::text, 8, '0') || '-1111-4111-8111-111111111111.jpg');
  end loop;
  perform public._teste_recusa(
    format('select public.editar_ocorrencia_avulsa(%L,%L,%L,%L)', nova, '2026-12-12', 'Sete fotos.', muitas),
    'até 6 fotos'
  );
  perform public._exige(
    (select count(*) = 2 from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova),
    'a tentativa invalida nao troca as fotos ja aceitas'
  );

  previsto := public.caminho_pdf_ocorrencia_avulsa(nova);
  perform public._exige(previsto = 'avulsas/' || nova || '/comunicado.pdf', 'o primeiro pdf tem caminho proprio');
  documento := public.registrar_pdf_ocorrencia_avulsa(nova, previsto);
  repetido := public.registrar_pdf_ocorrencia_avulsa(nova, previsto);
  perform public._exige(
    documento = repetido
    and (select count(*) = 1 from public.documentos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova)
    and (select count(*) = 1 from public.ocorrencias_avulsas where id = nova),
    'nova tentativa de pdf nao duplica o cadastro'
  );
  perform public._exige(
    (select count(*) = 2 and bool_and(documento_id = documento) from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova),
    'as fotos passam para o comunicado sem nova ocorrencia'
  );

  perform public._teste_recusa(
    format('select public.corrigir_ocorrencia_avulsa(%L,%L,%L,%L,%L)', nova, '2026-12-13', 'Cedo demais.', previsto, null),
    'A correção fica disponível depois do envio'
  );
  perform public.editar_ocorrencia_avulsa(nova, date '2026-12-12', 'Piso da piscina molhado e sinalizado.', null);
  perform public._exige(
    (select caminho is null and observacoes = 'Piso da piscina molhado e sinalizado.'
     from public.documentos_ocorrencia_avulsa where id = documento)
    and (select count(*) = 1 from public.documentos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova)
    and (select count(*) = 2 from public.fotos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova),
    'antes do envio a edicao invalida o pdf e preserva as fotos'
  );
  perform public._teste_recusa(
    format(
      'select public.emitir_link_ocorrencia_avulsa(%L,%L,%L)',
      nova, current_setting('app.lab_hash'), current_setting('app.lab_cifrado')
    ),
    'O comunicado ainda não tem PDF'
  );
  documento := public.registrar_pdf_ocorrencia_avulsa(nova, previsto);
  perform public._exige(
    documento = repetido
    and (select caminho = previsto and observacoes = 'Piso da piscina molhado e sinalizado.'
         from public.documentos_ocorrencia_avulsa where id = documento),
    'a nova geracao reaproveita o mesmo comunicado'
  );

  perform public.emitir_link_ocorrencia_avulsa(nova, current_setting('app.lab_hash'), current_setting('app.lab_cifrado'));
  perform public.registrar_comunicacao_ocorrencia_avulsa(nova, 'confirmar', null);
  perform public.registrar_comunicacao_ocorrencia_avulsa(nova, 'confirmar', null);
  perform public._exige(
    jsonb_array_length(public.historico_ocorrencia_avulsa(nova)->'envios') = 2
    and (public.historico_ocorrencia_avulsa(nova)->'envios') @> '[{"classe":"envio"}]'::jsonb
    and (public.historico_ocorrencia_avulsa(nova)->'envios') @> '[{"classe":"lembrete"}]'::jsonb,
    'envio e lembrete permanecem no historico'
  );

  perform public._teste_recusa(
    format('select public.editar_ocorrencia_avulsa(%L,%L,%L,%L)', nova, '2026-12-13', 'Depois do envio.', array[]::text[]),
    'O comunicado já foi enviado'
  );
  perform public._teste_recusa(
    format('select public.registrar_pdf_ocorrencia_avulsa(%L,%L)', nova, previsto),
    'O comunicado já foi enviado'
  );

  correcao := public.corrigir_ocorrencia_avulsa(
    nova,
    date '2026-12-13',
    'Texto corrigido da piscina.',
    public.caminho_pdf_ocorrencia_avulsa(nova),
    array['avulsas/' || nova || '/33333333-3333-4333-8333-333333333333.jpg']
  );
  perform public._exige(
    (select count(*) = 1 from public.ocorrencias_avulsas where id = nova)
    and (select count(*) = 2 from public.documentos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova)
    and (select caminho = previsto and observacoes = 'Piso da piscina molhado e sinalizado.' and classe = 'original'
         from public.documentos_ocorrencia_avulsa where id = documento)
    and (select classe = 'correcao' and documento_origem_id = documento and observacoes = 'Texto corrigido da piscina.'
         from public.documentos_ocorrencia_avulsa where id = correcao)
    and (select observacoes = 'Texto corrigido da piscina.' from public.ocorrencias_avulsas where id = nova),
    'a correcao preserva o documento original'
  );

  perform public._exige(
    position('cifrado' in public.historico_ocorrencia_avulsa(nova)::text) = 0
    and position('sha256$' in public.historico_ocorrencia_avulsa(nova)::text) = 0
    and (public.historico_ocorrencia_avulsa(nova)->'envios') @> '[{"classe":"envio"}]'::jsonb
    and (public.historico_ocorrencia_avulsa(nova)->'envios') @> '[{"classe":"lembrete"}]'::jsonb,
    'o historico do ADM nao devolve token nem bloco cifrado'
  );

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  perform public._teste_recusa(format(
    'select public.criar_ocorrencia_avulsa(%L,%L,%L,%L)',
    condominio, contrato, '2026-12-12', 'Prestador nao registra.'
  ), 'Somente o ADM registra a ocorrência avulsa');
  perform public._exige(
    (select count(*) = 0 from public.ocorrencias_avulsas),
    'prestador nao ve a ocorrencia avulsa'
  );

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  perform public._exige(
    (select count(*) from public.manutencoes) = total_manutencoes
    and (select count(*) from public.ocorrencias) = total_ocorrencias
    and (select count(*) from public.itens_manutencao) = total_itens
    and (select status = 'realizada' from public.manutencoes where id = '00000000-0000-4000-8000-000000000060')
    and (
      select descricao_original = 'Correia solta' and foto_url = 'fotos/correia.jpg'
      from public.ocorrencias
      where item_manutencao_id = '00000000-0000-4000-8000-000000000074'
    ),
    'manutencao, ocorrencia da visita e comprovante permanecem intactos'
  );
end;
$$;

reset role;

select public._exige(
  (select count(*) from public.confirmacoes_sindico) = current_setting('app.lab_confirmacoes')::integer,
  'as confirmacoes do comprovante permanecem intactas'
);

select public.registrar_confirmacao_ocorrencia_avulsa(current_setting('app.lab_token'));
select public._exige(
  (select count(*) = 1 from public.confirmacoes_ocorrencia_avulsa)
  and (select token_hash = current_setting('app.lab_hash') and token_hash <> current_setting('app.lab_token')
       from public.confirmacoes_ocorrencia_avulsa),
  'a confirmacao fica no historico e nao guarda o token'
);
select public._teste_recusa(
  format('select public.registrar_confirmacao_ocorrencia_avulsa(%L)', current_setting('app.lab_token')),
  'Este comunicado já tem confirmação'
);

select public._teste_recusa(
  format('delete from public.ocorrencias_avulsas where id = %L', current_setting('app.lab_ocorrencia')),
  'não pode ser excluída'
);
select public._teste_recusa(
  'delete from public.documentos_ocorrencia_avulsa',
  'não pode ser excluído'
);
select public._teste_recusa(
  'delete from public.comunicacoes_ocorrencia_avulsa',
  'não pode ser alterado'
);
select public._teste_recusa(
  'delete from public.confirmacoes_ocorrencia_avulsa',
  'não pode ser alterada'
);

set local role authenticated;
select public._teste_recusa(
  format('select public.registrar_confirmacao_ocorrencia_avulsa(%L)', current_setting('app.lab_token')),
  'permission denied'
);

rollback;
