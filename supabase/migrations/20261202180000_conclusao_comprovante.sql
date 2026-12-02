-- ELEVA Manutenção — versão 1.26, laboratório.
-- A liberação do comprovante passa a visita de aguardando administração
-- para realizada. A ocorrência não muda. Sem a ressalva, a visita continua
-- aguardando. Visitas que já tinham comprovante liberado recebem só essa
-- passagem de status. Esta migration não publica em produção.

create or replace function public.antes_de_atualizar_visita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conclusao_comprovante boolean;
begin
  conclusao_comprovante := coalesce(
    old.status = 'aguardando_administracao'
    and new.status = 'realizada'
    and new.registro_anterior is not true
    and current_setting('app.comprovante', true) = 'on'
    and new.pdf_url = lower(new.id::text) || '/comprovante.pdf'
    and position('://' in new.pdf_url) = 0
    and new.comprovante_liberado_em is not null
    and new.numero_visita is not distinct from old.numero_visita
    and new.tipo is not distinct from old.tipo
    and new.contrato_id is not distinct from old.contrato_id
    and new.prestador_id is not distinct from old.prestador_id
    and new.condominio_id is not distinct from old.condominio_id
    and new.data_programada_original is not distinct from old.data_programada_original
    and new.data_programada_atual is not distinct from old.data_programada_atual
    and new.data_realizada is not distinct from old.data_realizada
    and new.registro_anterior is not distinct from old.registro_anterior,
    false
  );

  if new.registro_anterior is distinct from old.registro_anterior
     and current_setting('app.registro_anterior', true) is distinct from 'on' then
    raise exception 'Visita anterior exige confirmação do ADM';
  end if;

  if new.numero_visita is distinct from old.numero_visita
     or new.tipo is distinct from old.tipo
     or new.contrato_id is distinct from old.contrato_id then
    raise exception 'A numeração e o vínculo contratual da visita permanecem';
  end if;

  if new.execucao_liberada_em is distinct from old.execucao_liberada_em
     or new.execucao_liberada_por is distinct from old.execucao_liberada_por then
    if current_setting('app.liberando_execucao', true) is distinct from 'on'
       or not public.is_admin() then
      raise exception 'A liberação da execução só ocorre pelo botão da ficha';
    end if;
  end if;

  if new.prestador_id is distinct from old.prestador_id then
    if current_setting('app.trocando_prestador', true) is distinct from 'on'
       or not public.is_admin() then
      raise exception 'A troca de prestador só ocorre pelo botão da ficha';
    end if;
  end if;

  if new.registro_anterior is not true
     and new.execucao_liberada_em is null
     and old.status is distinct from new.status
     and new.status in ('em_execucao', 'realizada', 'aguardando_administracao')
     and not conclusao_comprovante then
    raise exception 'A execução ainda não foi liberada';
  end if;

  if new.data_programada_atual is distinct from old.data_programada_atual then
    if new.status is distinct from old.status
       or new.registro_anterior is distinct from old.registro_anterior
       or new.data_programada_original is distinct from old.data_programada_original
       or new.condominio_id is distinct from old.condominio_id then
      raise exception 'O reagendamento preserva a numeração, o saldo e o histórico da visita';
    end if;

    if not public.is_admin() then
      raise exception 'Somente o ADM pode reagendar';
    end if;

    if old.status <> 'programada' then
      raise exception 'Só é possível reagendar uma visita programada';
    end if;

    insert into public.historico_reagendamentos (
      manutencao_id, data_anterior, nova_data, alterado_por
    ) values (
      old.id, old.data_programada_atual, new.data_programada_atual, auth.uid()
    );
  end if;

  if new.status is distinct from old.status then
    if new.status = 'cancelada' and old.status is distinct from 'cancelada' then
      if not public.is_admin() then
        raise exception 'Somente o ADM pode cancelar uma visita';
      end if;

      if old.tipo = 'preventiva' or new.tipo = 'preventiva' then
        raise exception 'Visita preventiva do contrato não pode ser cancelada';
      end if;

      if old.tipo is distinct from 'avulsa' or new.tipo is distinct from 'avulsa' then
        raise exception 'Somente manutenção avulsa pode ser cancelada';
      end if;

      if current_setting('app.cancelando', true) is distinct from 'on' then
        raise exception 'Somente o ADM pode cancelar uma visita';
      end if;
    end if;

    if new.status in ('realizada', 'aguardando_administracao')
       and current_setting('app.finalizando', true) is distinct from 'on'
       and not (
         new.registro_anterior
         and current_setting('app.registro_anterior', true) = 'on'
       )
       and not conclusao_comprovante then
      raise exception 'Finalização inválida';
    end if;

    if new.registro_anterior and old.registro_anterior is not true then
      if old.status is distinct from 'programada' then
        raise exception 'Não é possível alterar visita já iniciada';
      end if;

      if new.status is distinct from 'realizada'
         or new.numero_visita is distinct from old.numero_visita
         or new.data_programada_original is distinct from old.data_programada_original
         or new.data_programada_atual is distinct from old.data_programada_atual
         or new.contrato_id is distinct from old.contrato_id
         or new.tipo is distinct from 'preventiva'
         or new.data_realizada is null then
        raise exception 'A numeração e as datas programadas permanecem';
      end if;

      if exists (
        select 1
        from public.itens_manutencao
        where manutencao_id = old.id
          and resultado <> 'pendente'
      ) or exists (
        select 1
        from public.itens_manutencao i
        join public.ocorrencias o on o.item_manutencao_id = i.id
        where i.manutencao_id = old.id
      ) then
        raise exception 'Não é possível alterar visita já iniciada';
      end if;
    end if;

    if new.status = 'em_execucao' then
      if old.status is distinct from 'programada'
         or current_setting('app.executando', true) is distinct from 'on' then
        raise exception 'A execução começa no primeiro registro de equipamento';
      end if;
    end if;

    if old.status in ('realizada', 'aguardando_administracao', 'cancelada')
       and not public.is_admin()
       and not conclusao_comprovante then
      raise exception 'Visita encerrada para edição do prestador';
    end if;

    insert into public.auditoria (tabela, registro_id, acao, ator_id, detalhe)
    values (
      'manutencoes',
      new.id,
      'status',
      auth.uid(),
      jsonb_build_object('de', old.status, 'para', new.status)
    );
  end if;

  if new.pdf_url is distinct from old.pdf_url
     or new.comprovante_liberado_em is distinct from old.comprovante_liberado_em
     or new.comprovante_autorizado_por is distinct from old.comprovante_autorizado_por
     or new.observacao_administracao is distinct from old.observacao_administracao then
    if current_setting('app.comprovante', true) is distinct from 'on' then
      raise exception 'O comprovante só é liberado pelo fluxo da manutenção';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.registrar_comprovante(
  p_id uuid,
  p_caminho text,
  p_autorizar boolean,
  p_observacao text default null
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  situacao text;
  caminho text;
  condominio_nome text;
  prestador_nome text;
  texto_observacao text;
begin
  if auth.uid() is null or not (public.is_admin() or public.is_prestador()) then
    raise exception 'Sem acesso operacional';
  end if;

  if p_autorizar is not true and p_autorizar is not false then
    raise exception 'Esta manutenção não gera comprovante';
  end if;

  select * into visita from public.manutencoes where id = p_id for update;
  if not found then
    raise exception 'Visita não encontrada';
  end if;

  if public.is_prestador() and not public.is_admin() then
    if p_autorizar then
      raise exception 'Somente o ADM autoriza a liberação do comprovante';
    end if;
    if visita.prestador_id is distinct from public.prestador_id_atual() then
      raise exception 'Visita não atribuída';
    end if;
  end if;

  if p_autorizar and not public.is_admin() then
    raise exception 'Somente o ADM autoriza a liberação do comprovante';
  end if;

  if visita.registro_anterior then
    raise exception 'Registro anterior não gera comprovante';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não gera comprovante';
  end if;

  caminho := lower(visita.id::text) || '/comprovante.pdf';
  if p_caminho is distinct from caminho
     or position('://' in coalesce(p_caminho, '')) > 0
     or position('public' in lower(coalesce(p_caminho, ''))) > 0
     or position('..' in coalesce(p_caminho, '')) > 0 then
    raise exception 'O comprovante não pode ter URL pública';
  end if;

  texto_observacao := nullif(regexp_replace(trim(coalesce(p_observacao, '')), '\s+', ' ', 'g'), '');

  situacao := public.situacao_liberacao_comprovante(visita.id);
  if situacao = 'liberada' then
    raise exception 'O comprovante já foi liberado';
  end if;
  if situacao = 'recusada' then
    raise exception 'Esta manutenção não gera comprovante';
  end if;
  if situacao = 'autorizar' then
    if not p_autorizar then
      raise exception 'O comprovante aguarda autorização';
    end if;
    if texto_observacao is null then
      raise exception 'Informe a observação da administração';
    end if;
    if char_length(texto_observacao) > 400 then
      raise exception 'A observação da administração precisa caber em 400 caracteres';
    end if;
  elsif situacao = 'liberar' then
    if p_autorizar then
      raise exception 'Esta manutenção não aguarda autorização do comprovante';
    end if;
    if texto_observacao is not null then
      raise exception 'Manutenção concluída normalmente não recebe observação';
    end if;
  else
    raise exception 'Esta manutenção não gera comprovante';
  end if;

  if visita.data_realizada is null then
    raise exception 'Informe a data efetiva';
  end if;

  select nome into condominio_nome
  from public.condominios
  where id = visita.condominio_id;

  if nullif(trim(coalesce(condominio_nome, '')), '') is null then
    raise exception 'Informe o condomínio';
  end if;

  select nome into prestador_nome
  from public.prestadores
  where id = visita.prestador_id;

  if nullif(trim(coalesce(prestador_nome, '')), '') is null then
    raise exception 'Informe o prestador';
  end if;

  if not exists (
    select 1
    from public.itens_manutencao
    where manutencao_id = visita.id
      and length(trim(nome_identificacao)) > 0
  ) then
    raise exception 'Informe os equipamentos atendidos';
  end if;

  perform set_config('app.comprovante', 'on', true);

  update public.manutencoes
    set status = case
          when status = 'aguardando_administracao' then 'realizada'
          else status
        end,
        pdf_url = caminho,
        comprovante_liberado_em = clock_timestamp(),
        comprovante_autorizado_por = case when p_autorizar then auth.uid() else null end,
        observacao_administracao = texto_observacao
    where id = visita.id;

  perform set_config('app.comprovante', 'off', true);

  insert into public.auditoria (tabela, registro_id, acao, ator_id, detalhe)
  values (
    'manutencoes',
    visita.id,
    'comprovante',
    auth.uid(),
    jsonb_build_object(
      'autorizado', p_autorizar,
      'caminho', caminho,
      'observacao_administracao', texto_observacao
    )
  );

  return caminho;
end;
$$;

create or replace function public.concluir_visitas_com_comprovante_liberado()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  quantidade integer;
begin
  perform set_config('app.comprovante', 'on', true);

  update public.manutencoes
    set status = 'realizada'
    where status = 'aguardando_administracao'
      and registro_anterior is not true
      and comprovante_liberado_em is not null
      and pdf_url = lower(id::text) || '/comprovante.pdf'
      and position('://' in pdf_url) = 0;

  get diagnostics quantidade = row_count;

  perform set_config('app.comprovante', 'off', true);
  return quantidade;
end;
$$;

comment on column public.manutencoes.comprovante_liberado_em is
  'Momento em que o comprovante foi liberado. Nessa liberação, a visita em aguardando administração passa a realizada. A ocorrência não muda.';

comment on function public.concluir_visitas_com_comprovante_liberado() is
  'Passa para realizada a visita que já tem comprovante liberado e ainda está aguardando administração. Não reescreve comprovante, ocorrência, numeração nem confirmação.';

revoke all on function public.concluir_visitas_com_comprovante_liberado() from public, anon;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on function public.concluir_visitas_com_comprovante_liberado() from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on function public.concluir_visitas_com_comprovante_liberado() from service_role;
  end if;
end $$;

select public.concluir_visitas_com_comprovante_liberado();
