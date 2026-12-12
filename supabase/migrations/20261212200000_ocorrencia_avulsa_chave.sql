-- Repetir o salvamento da ocorrência avulsa usa a mesma chave.
-- Não altera manutenção, ocorrência da visita, agenda, saldo,
-- comprovante nem o aplicativo do prestador.

alter table public.ocorrencias_avulsas
  add column chave_idempotencia uuid;

create unique index ocorrencias_avulsas_chave_idx
  on public.ocorrencias_avulsas (chave_idempotencia);

comment on column public.ocorrencias_avulsas.chave_idempotencia is
  'Chave desta tentativa de cadastro. Uma nova tentativa com a mesma chave continua a mesma ocorrência.';

create function public.fixar_chave_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.chave_idempotencia := old.chave_idempotencia;
  end if;
  return new;
end;
$$;

create trigger ocorrencias_avulsas_chave
  before update on public.ocorrencias_avulsas
  for each row execute function public.fixar_chave_ocorrencia_avulsa();

create function public.criar_ocorrencia_avulsa(
  p_condominio uuid,
  p_contrato uuid,
  p_data date,
  p_observacoes text,
  p_chave uuid
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual public.ocorrencias_avulsas%rowtype;
  novo_id uuid;
  responsavel text;
  texto text;
  encontrada boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;
  if p_chave is null then
    raise exception 'Não foi possível salvar';
  end if;
  if p_data is null then
    raise exception 'Informe a data';
  end if;
  texto := public.texto_observacao_ocorrencia_avulsa(p_observacoes);

  perform 1 from public.condominios where id = p_condominio for share;
  if not found then
    raise exception 'Selecione o condomínio';
  end if;

  select * into atual
  from public.ocorrencias_avulsas
  where chave_idempotencia = p_chave
  for update;
  encontrada := found;

  if encontrada then
    if atual.condominio_id is distinct from p_condominio or atual.contrato_id is distinct from p_contrato then
      raise exception 'Esta ocorrência já foi salva com outro contrato';
    end if;
    if public.ocorrencia_avulsa_fechada(atual.id)
       and (atual.data_ocorrencia is distinct from p_data or atual.observacoes is distinct from texto) then
      raise exception 'O comunicado já foi enviado';
    end if;
  else
    perform 1 from public.contratos
    where id = p_contrato
      and condominio_id = p_condominio
      and status = 'ativo'
    for share;
    if not found then
      raise exception 'Selecione um contrato ativo deste condomínio';
    end if;
  end if;

  select nome into responsavel
  from public.usuarios
  where id = auth.uid()
    and perfil = 'admin'
    and ativo;
  if responsavel is null then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  if not encontrada then
    begin
      insert into public.ocorrencias_avulsas (
        condominio_id, contrato_id, data_ocorrencia, observacoes,
        registrado_por, responsavel_nome, chave_idempotencia
      ) values (
        p_condominio, p_contrato, p_data, texto, auth.uid(), responsavel, p_chave
      )
      returning id into novo_id;
    exception
      when unique_violation then
        select * into atual
        from public.ocorrencias_avulsas
        where chave_idempotencia = p_chave
        for update;
        encontrada := found;
        if not encontrada then
          raise exception 'Não foi possível salvar';
        end if;
        if atual.condominio_id is distinct from p_condominio or atual.contrato_id is distinct from p_contrato then
          raise exception 'Esta ocorrência já foi salva com outro contrato';
        end if;
    end;
  end if;

  if encontrada then
    novo_id := atual.id;
    if not public.ocorrencia_avulsa_fechada(atual.id)
       and (atual.data_ocorrencia is distinct from p_data or atual.observacoes is distinct from texto) then
      update public.ocorrencias_avulsas
        set data_ocorrencia = p_data,
            observacoes = texto
        where id = atual.id;
    end if;
  end if;

  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo_id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

revoke all on function public.fixar_chave_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text, uuid) from public, anon;
grant execute on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text, uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text, uuid) to service_role;
  end if;
end $$;
