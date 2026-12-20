-- Ocorrência avulsa: leitura pública, resumo e fotos reaproveitadas na correção.
-- O banco de laboratório desfaz estes dados no final.

begin;

select set_config('app.lab_token', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJK123456', true);
select set_config('app.lab_hash', public.hash_token_confirmacao(current_setting('app.lab_token')), true);
select set_config('app.lab_cifrado', 'v1.' || repeat('c', 80), true);

select public._exige(
  has_function_privilege('authenticated', 'public.resumo_link_ocorrencia_avulsa(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.resumo_envio_ocorrencia_avulsa(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.ler_link_ocorrencia_avulsa(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.ler_link_ocorrencia_avulsa(text)', 'execute'),
  'a leitura publica do comunicado fica no servidor'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  condominio uuid := '00000000-0000-4000-8000-000000000010';
  contrato uuid := '00000000-0000-4000-8000-000000000020';
  nova uuid;
  original uuid;
  correcao uuid;
  foto text;
  leitura jsonb;
  total_manutencoes integer;
begin
  select count(*) into total_manutencoes from public.manutencoes;

  nova := public.criar_ocorrencia_avulsa(condominio, contrato, date '2026-12-20', 'Piso da piscina molhado.', '00000000-0000-4000-8000-00000000aa20');
  foto := 'avulsas/' || nova || '/11111111-1111-4111-8111-111111111111.jpg';
  perform public.editar_ocorrencia_avulsa(nova, date '2026-12-20', 'Piso da piscina molhado.', array[foto]);
  original := public.registrar_pdf_ocorrencia_avulsa(nova, public.caminho_pdf_ocorrencia_avulsa(nova));
  perform public.emitir_link_ocorrencia_avulsa(nova, current_setting('app.lab_hash'), current_setting('app.lab_cifrado'));
  perform public.registrar_comunicacao_ocorrencia_avulsa(nova, 'confirmar', null);

  leitura := public.resumo_envio_ocorrencia_avulsa(nova);
  perform public._exige(
    (leitura->>'pode_preparar')::boolean
    and jsonb_array_length(leitura->'historico') = 1,
    'depois do envio o lembrete continua disponivel'
  );
  perform public._exige(
    (public.resumo_link_ocorrencia_avulsa(nova)->>'link_ativo')::boolean,
    'o resumo do ADM mostra o link ativo sem devolver o token'
  );
  perform public._exige(
    position('sha256$' in public.resumo_link_ocorrencia_avulsa(nova)::text) = 0
    and position('cifrado' in public.ler_cifrado_ocorrencia_avulsa(nova)::text) > 0,
    'o envio le o bloco cifrado e o resumo nao devolve o hash'
  );

  perform set_config('app.lab_ocorrencia_doc', nova::text, true);
  perform set_config('app.lab_original_doc', original::text, true);
  perform set_config('app.lab_foto_doc', foto, true);
  perform set_config('app.lab_manutencoes_doc', total_manutencoes::text, true);
end;
$$;

reset role;

select public._exige(
  public.ler_link_ocorrencia_avulsa(current_setting('app.lab_token'))->>'situacao' = 'aberta'
  and public.ler_link_ocorrencia_avulsa(current_setting('app.lab_token'))->>'caminho_pdf'
    = 'avulsas/' || current_setting('app.lab_ocorrencia_doc') || '/comunicado.pdf',
  'o link publico abre o comunicado vigente'
);

select public.registrar_confirmacao_ocorrencia_avulsa(current_setting('app.lab_token'));
select public._exige(
  public.ler_link_ocorrencia_avulsa(current_setting('app.lab_token'))->>'situacao' = 'encerrada',
  'depois da confirmacao o link fica encerrado'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  nova uuid := current_setting('app.lab_ocorrencia_doc')::uuid;
  original uuid := current_setting('app.lab_original_doc')::uuid;
  foto text := current_setting('app.lab_foto_doc');
  correcao uuid;
begin
  correcao := public.corrigir_ocorrencia_avulsa(
    nova,
    date '2026-12-20',
    'Piso da piscina molhado e sinalizado.',
    public.caminho_pdf_ocorrencia_avulsa(nova),
    array[foto]
  );
  perform public._exige(
    (select count(*) = 2 from public.documentos_ocorrencia_avulsa where ocorrencia_avulsa_id = nova)
    and (select observacoes = 'Piso da piscina molhado.' from public.documentos_ocorrencia_avulsa where id = original)
    and (select count(*) = 1 from public.fotos_ocorrencia_avulsa where documento_id = original and caminho = foto)
    and (select count(*) = 1 from public.fotos_ocorrencia_avulsa where documento_id = correcao and caminho = foto)
    and (select count(*) from public.manutencoes) = current_setting('app.lab_manutencoes_doc')::integer,
    'a correcao reaproveita a foto e preserva o documento original'
  );
end;
$$;

reset role;
rollback;
