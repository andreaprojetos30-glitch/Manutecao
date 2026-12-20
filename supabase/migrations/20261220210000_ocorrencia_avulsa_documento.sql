-- ELEVA Manutenção — Ocorrência avulsa, documento, link e confirmação.
-- Acrescenta só a leitura pública e o reaproveitamento das fotos na correção.
-- Não altera manutenção, ocorrência da visita, agenda, saldo nem comprovante.

alter table public.fotos_ocorrencia_avulsa
  drop constraint if exists fotos_ocorrencia_avulsa_caminho_unico;

create unique index if not exists fotos_ocorrencia_avulsa_rascunho_caminho
  on public.fotos_ocorrencia_avulsa (caminho)
  where documento_id is null;

create unique index if not exists fotos_ocorrencia_avulsa_documento_caminho
  on public.fotos_ocorrencia_avulsa (documento_id, caminho)
  where documento_id is not null;

create function public.ler_link_ocorrencia_avulsa(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hash text;
  link public.links_ocorrencia_avulsa%rowtype;
  documento public.documentos_ocorrencia_avulsa%rowtype;
  ocorrencia public.ocorrencias_avulsas%rowtype;
  condominio_nome text;
  confirmacao public.confirmacoes_ocorrencia_avulsa%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;

  hash := public.hash_token_confirmacao(p_token);

  select * into link
  from public.links_ocorrencia_avulsa
  where token_hash = hash
    and revogado_em is null;
  if not found then
    return null;
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where id = link.documento_id;
  if not found or documento.caminho is null then
    return null;
  end if;

  select * into ocorrencia
  from public.ocorrencias_avulsas
  where id = documento.ocorrencia_avulsa_id;
  if not found then
    return null;
  end if;

  select trim(nome) into condominio_nome
  from public.condominios
  where id = ocorrencia.condominio_id;
  if coalesce(condominio_nome, '') = '' then
    return null;
  end if;

  select * into confirmacao
  from public.confirmacoes_ocorrencia_avulsa
  where documento_id = documento.id;

  if confirmacao.id is not null then
    return jsonb_build_object(
      'situacao', 'encerrada',
      'ocorrencia_id', ocorrencia.id,
      'documento_id', documento.id,
      'caminho_pdf', documento.caminho
    );
  end if;

  return jsonb_build_object(
    'situacao', 'aberta',
    'ocorrencia_id', ocorrencia.id,
    'documento_id', documento.id,
    'condominio', condominio_nome,
    'data', documento.data_ocorrencia,
    'caminho_pdf', documento.caminho,
    'confirmado_em', null,
    'destinatario_nome', link.destinatario_nome
  );
end;
$$;

create function public.resumo_link_ocorrencia_avulsa(p_ocorrencia uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  documento public.documentos_ocorrencia_avulsa%rowtype;
  link public.links_ocorrencia_avulsa%rowtype;
  confirmacao public.confirmacoes_ocorrencia_avulsa%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM consulta a ocorrência avulsa';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = p_ocorrencia
  order by ordem desc
  limit 1;
  if not found then
    return jsonb_build_object(
      'link_ativo', false,
      'emitido_em', null,
      'confirmado_em', null,
      'destinatario_nome', null,
      'destinatario_papel', null
    );
  end if;

  select * into link
  from public.links_ocorrencia_avulsa
  where documento_id = documento.id
    and revogado_em is null;

  select * into confirmacao
  from public.confirmacoes_ocorrencia_avulsa
  where documento_id = documento.id;

  return jsonb_build_object(
    'link_ativo', link.id is not null,
    'emitido_em', link.emitido_em,
    'confirmado_em', confirmacao.confirmado_em,
    'destinatario_nome', coalesce(confirmacao.destinatario_nome, link.destinatario_nome),
    'destinatario_papel', coalesce(confirmacao.destinatario_papel, link.destinatario_papel)
  );
end;
$$;

create function public.resumo_envio_ocorrencia_avulsa(p_ocorrencia uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  documento public.documentos_ocorrencia_avulsa%rowtype;
  link public.links_ocorrencia_avulsa%rowtype;
  historico jsonb;
  motivo text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM consulta a ocorrência avulsa';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = p_ocorrencia
  order by ordem desc
  limit 1;

  if documento.id is null or documento.caminho is null then
    motivo := 'sem_link';
  elsif exists (
    select 1 from public.confirmacoes_ocorrencia_avulsa where documento_id = documento.id
  ) then
    motivo := 'confirmada';
  else
    select * into link
    from public.links_ocorrencia_avulsa
    where documento_id = documento.id
      and revogado_em is null;
    if link.id is null then
      motivo := 'sem_link';
    elsif not exists (
      select 1 from public.links_ocorrencia_avulsa_cifrado where link_id = link.id
    ) then
      motivo := 'sem_cifrado';
    end if;
  end if;

  select coalesce(jsonb_agg(item.linha order by item.registrado_em), '[]'::jsonb)
    into historico
  from (
    select jsonb_build_object(
      'id', comunicacao.id,
      'classe', comunicacao.classe,
      'registrado_em', comunicacao.registrado_em,
      'responsavel', usuario.nome,
      'correcao_em', (
        select correcao.registrado_em
        from public.comunicacoes_ocorrencia_avulsa correcao
        where correcao.referencia_id = comunicacao.id
          and correcao.classe = 'correcao'
      )
    ) as linha,
    comunicacao.registrado_em
    from public.comunicacoes_ocorrencia_avulsa comunicacao
    join public.documentos_ocorrencia_avulsa doc on doc.id = comunicacao.documento_id
    join public.usuarios usuario on usuario.id = comunicacao.registrado_por
    where doc.ocorrencia_avulsa_id = p_ocorrencia
  ) item;

  return jsonb_build_object(
    'pode_preparar', motivo is null,
    'motivo', motivo,
    'historico', historico
  );
end;
$$;

create function public.ler_cifrado_ocorrencia_avulsa(p_ocorrencia uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  documento public.documentos_ocorrencia_avulsa%rowtype;
  link public.links_ocorrencia_avulsa%rowtype;
  bloco text;
  condominio_nome text;
  bruto text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM envia o comprovante';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = p_ocorrencia
  order by ordem desc
  limit 1;
  if documento.id is null or documento.caminho is null then
    return jsonb_build_object('erro', 'sem_link');
  end if;
  if exists (
    select 1 from public.confirmacoes_ocorrencia_avulsa where documento_id = documento.id
  ) then
    return jsonb_build_object('erro', 'confirmada');
  end if;

  select * into link
  from public.links_ocorrencia_avulsa
  where documento_id = documento.id
    and revogado_em is null;
  if link.id is null then
    return jsonb_build_object('erro', 'sem_link');
  end if;

  select cifrado into bloco
  from public.links_ocorrencia_avulsa_cifrado
  where link_id = link.id
    and token_hash = link.token_hash;
  if bloco is null then
    return jsonb_build_object('erro', 'sem_cifrado');
  end if;

  select trim(condominios.nome) into condominio_nome
  from public.ocorrencias_avulsas ocorrencia
  join public.condominios on condominios.id = ocorrencia.condominio_id
  where ocorrencia.id = p_ocorrencia;

  if link.destinatario_papel = 'sindico' then
    select sindico.whatsapp into bruto
    from public.sindicos sindico
    where sindico.id = link.sindico_destinatario_id;
  else
    select indicado.whatsapp into bruto
    from public.destinatarios_comprovante indicado
    where indicado.id = link.destinatario_id;
  end if;
  if public.telefone_whatsapp(bruto) is null then
    return jsonb_build_object('erro', 'sem_whatsapp');
  end if;

  return jsonb_build_object(
    'cifrado', bloco,
    'token_hash', link.token_hash,
    'condominio', condominio_nome,
    'whatsapp', public.telefone_whatsapp(bruto)
  );
end;
$$;

revoke all on function public.ler_link_ocorrencia_avulsa(text) from public, anon, authenticated;
revoke all on function public.resumo_link_ocorrencia_avulsa(uuid) from public, anon;
revoke all on function public.resumo_envio_ocorrencia_avulsa(uuid) from public, anon;
revoke all on function public.ler_cifrado_ocorrencia_avulsa(uuid) from public, anon;

grant execute on function public.resumo_link_ocorrencia_avulsa(uuid) to authenticated;
grant execute on function public.resumo_envio_ocorrencia_avulsa(uuid) to authenticated;
grant execute on function public.ler_cifrado_ocorrencia_avulsa(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ler_link_ocorrencia_avulsa(text) to service_role;
    grant execute on function public.resumo_link_ocorrencia_avulsa(uuid) to service_role;
    grant execute on function public.resumo_envio_ocorrencia_avulsa(uuid) to service_role;
    grant execute on function public.ler_cifrado_ocorrencia_avulsa(uuid) to service_role;
  end if;
end $$;
