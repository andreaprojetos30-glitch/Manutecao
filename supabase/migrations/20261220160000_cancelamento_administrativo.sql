-- ELEVA Manutenção — cancelamento administrativo de preventiva e corretiva.
-- A manutenção avulsa continua no fluxo já existente.
-- O registro, o histórico, o comprovante e as ocorrências permanecem.
-- Esta migration não reescreve manutenções já gravadas e não publica em produção.

alter table public.manutencoes
  add column if not exists cancelada_em timestamptz,
  add column if not exists cancelada_por uuid references public.usuarios (id),
  add column if not exists cancelada_por_nome text,
  add column if not exists justificativa_cancelamento text;

alter table public.manutencoes
  drop constraint if exists manutencoes_cancelamento_check;

alter table public.manutencoes
  add constraint manutencoes_cancelamento_check check (
    (
      status is distinct from 'cancelada'
      and cancelada_em is null
      and cancelada_por is null
      and cancelada_por_nome is null
      and justificativa_cancelamento is null
    )
    or (
      status = 'cancelada'
      and (
        (
          cancelada_em is null
          and cancelada_por is null
          and cancelada_por_nome is null
          and justificativa_cancelamento is null
        )
        or (
          cancelada_em is not null
          and cancelada_por is not null
          and nullif(btrim(coalesce(cancelada_por_nome, '')), '') is not null
          and (
            justificativa_cancelamento is null
            or (
              char_length(justificativa_cancelamento) between 1 and 400
              and justificativa_cancelamento = btrim(justificativa_cancelamento)
            )
          )
        )
      )
    )
  );

create or replace function public.normalizar_justificativa_cancelamento(p_texto text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  texto text;
begin
  texto := btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g'));
  if texto = '' then
    raise exception 'Informe a justificativa do cancelamento';
  end if;
  if char_length(texto) > 400 then
    raise exception 'A justificativa do cancelamento precisa caber em 400 caracteres';
  end if;
  return texto;
end;
$$;

create or replace function public.nome_adm_cancelamento()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  nome text;
begin
  select nullif(btrim(usuarios.nome), '') into nome
  from public.usuarios
  where usuarios.id = auth.uid();
  return coalesce(nome, 'ADM');
end;
$$;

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

  if new.cancelada_em is distinct from old.cancelada_em
     or new.cancelada_por is distinct from old.cancelada_por
     or new.cancelada_por_nome is distinct from old.cancelada_por_nome
     or new.justificativa_cancelamento is distinct from old.justificativa_cancelamento then
    if current_setting('app.cancelando', true) is distinct from 'on'
       or not public.is_admin() then
      raise exception 'O cancelamento só ocorre pelo botão da ficha';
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

      if current_setting('app.cancelando', true) is distinct from 'on' then
        raise exception 'Somente o ADM pode cancelar uma visita';
      end if;

      if old.registro_anterior or new.registro_anterior then
        raise exception 'Registro anterior não pode ser cancelado';
      end if;

      if old.tipo = 'corretiva_complementar' or new.tipo = 'corretiva_complementar' then
        raise exception 'Retorno complementar não pode ser cancelado';
      end if;

      if old.tipo = 'avulsa' or new.tipo = 'avulsa' then
        if old.tipo is distinct from 'avulsa' or new.tipo is distinct from 'avulsa' then
          raise exception 'Somente manutenção avulsa pode ser cancelada';
        end if;
        if old.status in ('realizada', 'aguardando_administracao', 'cancelada') then
          raise exception 'Visita já encerrada';
        end if;
      elsif old.tipo in ('preventiva', 'corretiva') and new.tipo = old.tipo then
        if new.cancelada_em is null
           or new.cancelada_por is null
           or nullif(btrim(coalesce(new.justificativa_cancelamento, '')), '') is null then
          raise exception 'Informe a justificativa do cancelamento';
        end if;
      else
        raise exception 'Somente manutenção preventiva ou corretiva pode ser cancelada por este fluxo';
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

create or replace function public.cancelar_manutencao(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM pode cancelar uma visita';
  end if;

  select * into visita
  from public.manutencoes
  where id = p_id
  for update;

  if not found then
    raise exception 'Visita não encontrada';
  end if;

  if visita.tipo = 'preventiva' then
    raise exception 'Visita preventiva do contrato não pode ser cancelada';
  end if;

  if visita.tipo is distinct from 'avulsa'
     or visita.contrato_id is not null
     or visita.numero_visita is not null then
    raise exception 'Somente manutenção avulsa pode ser cancelada';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Esta manutenção já está cancelada';
  end if;

  if visita.status in ('realizada', 'aguardando_administracao') then
    raise exception 'Visita já encerrada';
  end if;

  perform set_config('app.cancelando', 'on', true);

  update public.manutencoes
    set status = 'cancelada',
        cancelada_em = clock_timestamp(),
        cancelada_por = auth.uid(),
        cancelada_por_nome = public.nome_adm_cancelamento()
    where id = p_id;

  perform set_config('app.cancelando', 'off', true);
end;
$$;

create or replace function public.cancelar_manutencao_administrativa(
  p_id uuid,
  p_justificativa text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  justificativa text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM pode cancelar uma visita';
  end if;

  justificativa := public.normalizar_justificativa_cancelamento(p_justificativa);

  select * into visita
  from public.manutencoes
  where id = p_id
  for update;

  if not found then
    raise exception 'Visita não encontrada';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Esta manutenção já está cancelada';
  end if;

  if visita.registro_anterior then
    raise exception 'Registro anterior não pode ser cancelado';
  end if;

  if visita.tipo = 'avulsa' then
    raise exception 'O cancelamento da manutenção avulsa permanece no fluxo já existente';
  end if;

  if visita.tipo = 'corretiva_complementar' then
    raise exception 'Retorno complementar não pode ser cancelado';
  end if;

  if visita.tipo not in ('preventiva', 'corretiva') then
    raise exception 'Somente manutenção preventiva ou corretiva pode ser cancelada por este fluxo';
  end if;

  perform set_config('app.cancelando', 'on', true);

  update public.manutencoes
    set status = 'cancelada',
        cancelada_em = clock_timestamp(),
        cancelada_por = auth.uid(),
        cancelada_por_nome = public.nome_adm_cancelamento(),
        justificativa_cancelamento = justificativa
    where id = p_id
      and status is distinct from 'cancelada';

  if not found then
    raise exception 'Esta manutenção já está cancelada';
  end if;

  perform set_config('app.cancelando', 'off', true);
end;
$$;

create or replace function public.fato_acompanhamento_comprovante(p_visita public.manutencoes)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  marco public.marco_acompanhamento%rowtype;
  nome text;
  envio_em timestamptz;
  envio_link uuid;
  lembrete timestamptz;
begin
  if p_visita.status = 'cancelada' then
    return null;
  end if;

  select * into marco from public.marco_acompanhamento where chave = 'unico';
  if marco.ativado_em is null or not public.comprovante_privado_liberado(p_visita) then
    return null;
  end if;

  if p_visita.comprovante_liberado_em < marco.ativado_em
     and not exists (
       select 1
       from public.acompanhamento_inclusoes inclusao
       where inclusao.manutencao_id = p_visita.id
     ) then
    return null;
  end if;

  select trim(condominio.nome) into nome
  from public.condominios condominio
  where condominio.id = p_visita.condominio_id;

  if nullif(nome, '') is null then
    return null;
  end if;

  select comunicacao.registrado_em, comunicacao.link_id
    into envio_em, envio_link
  from public.comunicacoes_comprovante comunicacao
  join public.links_confirmacao_sindico link on link.id = comunicacao.link_id
  where comunicacao.manutencao_id = p_visita.id
    and comunicacao.classe = 'envio'
    and link.revogado_em is null
    and not exists (
      select 1
      from public.comunicacoes_comprovante correcao
      where correcao.referencia_id = comunicacao.id
        and correcao.classe = 'correcao'
    )
    and public.vinculo_confirma_destinatario(
      link.destinatario_papel,
      link.destinatario_id,
      link.sindico_destinatario_id,
      public.resolver_destinatario_confirmacao(p_visita.condominio_id)
    )
  order by comunicacao.registrado_em, comunicacao.id
  limit 1;

  if envio_link is not null then
    select max(comunicacao.registrado_em) into lembrete
    from public.comunicacoes_comprovante comunicacao
    where comunicacao.link_id = envio_link
      and comunicacao.classe = 'lembrete'
      and not exists (
        select 1
        from public.comunicacoes_comprovante correcao
        where correcao.referencia_id = comunicacao.id
          and correcao.classe = 'correcao'
      );
  end if;

  return jsonb_build_object(
    'manutencao_id', p_visita.id,
    'condominio_id', p_visita.condominio_id,
    'condominio_nome', nome,
    'data_manutencao', p_visita.data_realizada,
    'liberado_em', p_visita.comprovante_liberado_em,
    'confirmado_em', public.confirmacao_destinatario_valida(p_visita.id),
    'primeiro_envio_em', envio_em,
    'ultimo_lembrete_em', lembrete,
    'alerta_whatsapp', public.alerta_whatsapp_acompanhamento(p_visita.condominio_id)
  );
end;
$$;

create or replace function public.ler_link_confirmacao_sindico(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  hash text;
  link public.links_confirmacao_sindico%rowtype;
  visita public.manutencoes%rowtype;
  condominio_nome text;
  quantidade integer;
  confirmacao public.confirmacoes_sindico%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;

  hash := public.hash_token_confirmacao(p_token);

  select * into link
  from public.links_confirmacao_sindico
  where token_hash = hash
    and revogado_em is null;

  if not found then
    return null;
  end if;

  select * into visita
  from public.manutencoes
  where id = link.manutencao_id;

  if not found then
    return null;
  end if;

  if visita.status = 'cancelada' then
    return jsonb_build_object(
      'situacao', 'invalidada',
      'manutencao_id', link.manutencao_id
    );
  end if;

  if visita.registro_anterior
     or visita.status not in ('realizada', 'aguardando_administracao')
     or not public.comprovante_privado_liberado(visita) then
    return null;
  end if;

  select nome into condominio_nome
  from public.condominios
  where id = visita.condominio_id;

  if nullif(trim(coalesce(condominio_nome, '')), '') is null then
    return null;
  end if;

  select quantidade_visitas into quantidade
  from public.contratos
  where id = visita.contrato_id;

  select * into confirmacao
  from public.confirmacoes_sindico
  where manutencao_id = visita.id;

  if found then
    if confirmacao.token_hash is distinct from link.token_hash then
      return null;
    end if;
    return jsonb_build_object(
      'situacao', 'encerrada',
      'manutencao_id', link.manutencao_id
    );
  end if;

  if public.confirmacao_manual_vigente(visita.id) is not null then
    return jsonb_build_object(
      'situacao', 'encerrada',
      'manutencao_id', link.manutencao_id
    );
  end if;

  if not public.vinculo_confirma_destinatario(
    link.destinatario_papel,
    link.destinatario_id,
    link.sindico_destinatario_id,
    public.resolver_destinatario_confirmacao(visita.condominio_id)
  ) then
    return null;
  end if;

  return jsonb_build_object(
    'manutencao_id', visita.id,
    'condominio', trim(condominio_nome),
    'tipo', visita.tipo,
    'numero_visita', visita.numero_visita,
    'quantidade_visitas', quantidade,
    'data_efetiva', visita.data_realizada,
    'caminho_pdf', visita.pdf_url,
    'confirmado_em', confirmacao.confirmado_em,
    'sindico_id', confirmacao.sindico_id,
    'sindico_nome', confirmacao.sindico_nome,
    'meio', confirmacao.meio
  );
end;
$$;

revoke all on function public.normalizar_justificativa_cancelamento(text) from public, anon, authenticated;
revoke all on function public.nome_adm_cancelamento() from public, anon, authenticated;
revoke all on function public.cancelar_manutencao(uuid) from public, anon;
revoke all on function public.cancelar_manutencao_administrativa(uuid, text) from public, anon;
grant execute on function public.cancelar_manutencao(uuid) to authenticated;
grant execute on function public.cancelar_manutencao_administrativa(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on function public.ler_link_confirmacao_sindico(text) from public, anon, authenticated;
    grant execute on function public.ler_link_confirmacao_sindico(text) to service_role;
  end if;
end;
$$;
