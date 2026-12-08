create function public.criar_manutencao_corretiva(
  p_condominio_id uuid,
  p_contrato_id uuid,
  p_data date,
  p_prestador_id uuid,
  p_equipamentos uuid[]
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  visita_id uuid;
  total_itens integer;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM cria manutenção corretiva';
  end if;

  perform 1 from public.condominios
  where id = p_condominio_id and ativo
  for share;
  if not found then
    raise exception 'Selecione o condomínio';
  end if;

  perform 1 from public.contratos
  where id = p_contrato_id and condominio_id = p_condominio_id and status = 'ativo'
  for share;
  if not found then
    raise exception 'Selecione um contrato ativo deste condomínio';
  end if;

  if p_data is null then
    raise exception 'Informe a data';
  end if;

  perform 1 from public.prestadores
  where id = p_prestador_id and ativo
  for share;
  if not found then
    raise exception 'Selecione o prestador';
  end if;

  if coalesce(cardinality(p_equipamentos), 0) = 0 then
    raise exception 'Selecione ao menos um equipamento';
  end if;

  insert into public.manutencoes (
    condominio_id, contrato_id, data_programada_original, data_programada_atual,
    prestador_id, tipo, origem, status
  ) values (
    p_condominio_id, p_contrato_id, p_data, p_data,
    p_prestador_id, 'corretiva', 'manual', 'programada'
  ) returning id into visita_id;

  insert into public.itens_manutencao (
    manutencao_id, equipamento_contrato_id, nome_identificacao, resultado
  )
  select visita_id, id, nome_identificacao, 'pendente'
  from public.equipamentos_contrato
  where contrato_id = p_contrato_id and ativo and id = any (p_equipamentos)
  for share;

  get diagnostics total_itens = row_count;
  if total_itens <> cardinality(p_equipamentos) then
    raise exception 'Selecione os equipamentos ativos do contrato';
  end if;

  return visita_id;
end;
$$;

revoke all on function public.criar_manutencao_corretiva(uuid, uuid, date, uuid, uuid[]) from public, anon;
grant execute on function public.criar_manutencao_corretiva(uuid, uuid, date, uuid, uuid[]) to authenticated;
