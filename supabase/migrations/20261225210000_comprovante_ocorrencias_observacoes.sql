-- ELEVA Manutenção — correção do comprovante PDF, laboratório.
-- Seleção de ocorrências, Observações da ELEVA e versões do comprovante.
-- Não altera status técnico, numeração nem o PDF da ocorrência avulsa.
-- Esta migration não publica em produção.

alter table public.ocorrencias
  add column if not exists incluir_no_pdf boolean not null default false;

comment on column public.ocorrencias.incluir_no_pdf is
  'O ADM escolhe se a descrição original entra no comprovante. A seleção não muda a situação da ocorrência.';

create table if not exists public.documentos_comprovante (
  id uuid primary key default gen_random_uuid(),
  manutencao_id uuid not null references public.manutencoes (id) on delete restrict,
  classe text not null,
  documento_origem_id uuid references public.documentos_comprovante (id) on delete restrict,
  ordem integer not null,
  caminho text not null,
  observacao_administracao text,
  ocorrencias_incluidas jsonb not null default '[]'::jsonb,
  emitido_em timestamptz not null default clock_timestamp(),
  emitido_por uuid references public.usuarios (id) on delete restrict,
  constraint documentos_comprovante_ordem_unica unique (manutencao_id, ordem),
  constraint documentos_comprovante_caminho_unico unique (caminho),
  constraint documentos_comprovante_classe_check check (classe in ('original', 'atualizacao', 'correcao')),
  constraint documentos_comprovante_ordem_check check (ordem > 0),
  constraint documentos_comprovante_forma_check check (
    (classe = 'original' and ordem = 1 and documento_origem_id is null)
    or (classe in ('atualizacao', 'correcao') and ordem > 1 and documento_origem_id is not null)
  ),
  constraint documentos_comprovante_observacao_check check (
    observacao_administracao is null
    or (
      char_length(observacao_administracao) between 1 and 400
      and observacao_administracao = btrim(observacao_administracao)
    )
  )
);

comment on table public.documentos_comprovante is
  'Versões do comprovante da manutenção. O original permanece. A atualização e a correção acrescentam outra versão.';

alter table public.confirmacoes_sindico
  add column if not exists documento_id uuid references public.documentos_comprovante (id) on delete restrict;

alter table public.confirmacoes_manuais
  add column if not exists documento_id uuid references public.documentos_comprovante (id) on delete restrict;

create or replace function public.caminho_comprovante_versao(p_id uuid, p_ordem integer)
returns text
language sql
immutable
strict
set search_path = public
as $$
  select case
    when p_ordem = 1 then lower(p_id::text) || '/comprovante.pdf'
    else lower(p_id::text) || '/comprovante-' || p_ordem::text || '.pdf'
  end;
$$;

create or replace function public.caminho_comprovante_valido(p_id uuid, p_caminho text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_id is not null
    and p_caminho is not null
    and position('://' in p_caminho) = 0
    and position('..' in p_caminho) = 0
    and (
      p_caminho = lower(p_id::text) || '/comprovante.pdf'
      or p_caminho ~ ('^' || lower(p_id::text) || '/comprovante-([2-9]|[1-9][0-9]+)\.pdf$')
    );
$$;

insert into public.documentos_comprovante (
  manutencao_id, classe, ordem, caminho, observacao_administracao, emitido_em, emitido_por
)
select
  m.id,
  'original',
  1,
  m.pdf_url,
  m.observacao_administracao,
  coalesce(m.comprovante_liberado_em, clock_timestamp()),
  m.comprovante_autorizado_por
from public.manutencoes m
where m.pdf_url = lower(m.id::text) || '/comprovante.pdf'
  and m.comprovante_liberado_em is not null
  and not exists (
    select 1 from public.documentos_comprovante d where d.manutencao_id = m.id
  );

alter table public.confirmacoes_sindico disable trigger confirmacoes_sindico_imutavel;
alter table public.confirmacoes_manuais disable trigger confirmacoes_manuais_imutavel;

update public.confirmacoes_sindico confirmacao
set documento_id = documento.id
from public.documentos_comprovante documento
where documento.manutencao_id = confirmacao.manutencao_id
  and documento.ordem = 1
  and confirmacao.documento_id is null;

update public.confirmacoes_manuais manual
set documento_id = documento.id
from public.documentos_comprovante documento
where documento.manutencao_id = manual.manutencao_id
  and documento.ordem = 1
  and manual.documento_id is null;

alter table public.confirmacoes_sindico enable trigger confirmacoes_sindico_imutavel;
alter table public.confirmacoes_manuais enable trigger confirmacoes_manuais_imutavel;

alter table public.confirmacoes_sindico
  drop constraint if exists confirmacoes_sindico_manutencao_unica;

create unique index if not exists confirmacoes_sindico_documento_unico
  on public.confirmacoes_sindico (documento_id)
  where documento_id is not null;

alter table public.manutencoes
  drop constraint if exists manutencoes_comprovante_privado_check;

alter table public.manutencoes
  add constraint manutencoes_comprovante_privado_check
  check (
    (
      pdf_url is null
      and comprovante_liberado_em is null
      and comprovante_autorizado_por is null
      and observacao_administracao is null
    )
    or (
      public.caminho_comprovante_valido(id, pdf_url)
      and comprovante_liberado_em is not null
      and (
        observacao_administracao is null
        or (
          char_length(observacao_administracao) between 1 and 400
          and observacao_administracao = btrim(observacao_administracao)
        )
      )
    )
  ) not valid;

comment on column public.manutencoes.pdf_url is
  'Caminho privado do comprovante vigente. A primeira versão fica em {id}/comprovante.pdf. As seguintes usam {id}/comprovante-N.pdf.';

comment on column public.manutencoes.observacao_administracao is
  'Observações da ELEVA no comprovante. Obrigatórias para liberar visita com ocorrência não resolvida. Opcionais nos demais casos.';

create or replace function public.comprovante_privado_liberado(p_visita public.manutencoes)
returns boolean
language sql
stable
set search_path = public
as $$
  select public.caminho_comprovante_valido(p_visita.id, p_visita.pdf_url)
    and p_visita.comprovante_liberado_em is not null
    and p_visita.data_realizada is not null;
$$;

create or replace function public.documento_comprovante_atual(p_manutencao_id uuid)
returns public.documentos_comprovante
language sql
stable
set search_path = public
as $$
  select documento.*
  from public.documentos_comprovante documento
  where documento.manutencao_id = p_manutencao_id
  order by documento.ordem desc
  limit 1;
$$;

create or replace function public.confirmacao_manual_vigente(p_manutencao_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select registro.registrado_em
  from public.confirmacoes_manuais registro
  where registro.manutencao_id = p_manutencao_id
    and registro.classe = 'registro'
    and registro.documento_id is not distinct from (public.documento_comprovante_atual(p_manutencao_id)).id
    and not exists (
      select 1
      from public.confirmacoes_manuais correcao
      where correcao.referencia_id = registro.id
        and correcao.classe = 'correcao'
    )
  order by registro.registrado_em, registro.id
  limit 1;
$$;

create or replace function public.confirmacao_destinatario_valida(p_manutencao_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select confirmacao.confirmado_em
      from public.confirmacoes_sindico confirmacao
      where confirmacao.manutencao_id = p_manutencao_id
        and confirmacao.meio = 'link'
        and confirmacao.documento_id is not distinct from (public.documento_comprovante_atual(p_manutencao_id)).id
      limit 1
    ),
    public.confirmacao_manual_vigente(p_manutencao_id)
  );
$$;

create or replace function public.comprovante_confirmado_vigente(p_manutencao_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select public.confirmacao_destinatario_valida(p_manutencao_id) is not null;
$$;

create or replace function public.ocorrencias_incluidas_comprovante(p_manutencao_id uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'equipamento', item.nome_identificacao,
    'descricao', ocorrencia.descricao_original
  ) order by item.nome_identificacao, ocorrencia.id), '[]'::jsonb)
  from public.itens_manutencao item
  join public.ocorrencias ocorrencia on ocorrencia.item_manutencao_id = item.id
  where item.manutencao_id = p_manutencao_id
    and ocorrencia.incluir_no_pdf;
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
    and public.caminho_comprovante_valido(new.id, new.pdf_url)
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

  caminho := public.caminho_comprovante_versao(visita.id, 1);
  if p_caminho is distinct from caminho
     or not public.caminho_comprovante_valido(visita.id, p_caminho) then
    raise exception 'O comprovante não pode ter URL pública';
  end if;

  texto_observacao := nullif(regexp_replace(trim(coalesce(p_observacao, '')), '\s+', ' ', 'g'), '');
  if texto_observacao is not null and char_length(texto_observacao) > 400 then
    raise exception 'As Observações da ELEVA precisam caber em 400 caracteres';
  end if;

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
      raise exception 'Informe as Observações da ELEVA';
    end if;
  elsif situacao = 'liberar' then
    if p_autorizar then
      raise exception 'Esta manutenção não aguarda autorização do comprovante';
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

  insert into public.documentos_comprovante (
    manutencao_id, classe, ordem, caminho, observacao_administracao, ocorrencias_incluidas, emitido_por
  ) values (
    visita.id, 'original', 1, caminho, texto_observacao,
    public.ocorrencias_incluidas_comprovante(visita.id), auth.uid()
  );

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

create or replace function public.definir_inclusao_ocorrencia_pdf(
  p_ocorrencia uuid,
  p_incluir boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ocorrencia public.ocorrencias%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM inclui ocorrência no PDF';
  end if;

  select * into ocorrencia from public.ocorrencias where id = p_ocorrencia for update;
  if not found then
    raise exception 'Ocorrência não encontrada';
  end if;

  update public.ocorrencias
    set incluir_no_pdf = coalesce(p_incluir, false)
    where id = ocorrencia.id;
end;
$$;

create or replace function public.definir_inclusoes_ocorrencia_pdf(
  p_manutencao uuid,
  p_ocorrencias uuid[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM inclui ocorrência no PDF';
  end if;

  if not exists (select 1 from public.manutencoes where id = p_manutencao) then
    raise exception 'Visita não encontrada';
  end if;

  update public.ocorrencias ocorrencia
    set incluir_no_pdf = ocorrencia.id = any (coalesce(p_ocorrencias, array[]::uuid[]))
    from public.itens_manutencao item
    where item.id = ocorrencia.item_manutencao_id
      and item.manutencao_id = p_manutencao;
end;
$$;

create or replace function public.revogar_links_comprovante(p_manutencao uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.links_confirmacao_sindico
    set revogado_em = clock_timestamp(),
        revogado_por = auth.uid()
    where manutencao_id = p_manutencao
      and revogado_em is null;
end;
$$;

create or replace function public.gravar_versao_comprovante(
  p_id uuid,
  p_caminho text,
  p_observacao text,
  p_classe text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  atual public.documentos_comprovante%rowtype;
  texto_observacao text;
  proxima integer;
  caminho text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM atualiza o comprovante';
  end if;

  if p_classe not in ('atualizacao', 'correcao') then
    raise exception 'A versão do comprovante não foi reconhecida';
  end if;

  select * into visita from public.manutencoes where id = p_id for update;
  if not found then
    raise exception 'Visita não encontrada';
  end if;

  if visita.status = 'cancelada' or visita.registro_anterior then
    raise exception 'Esta manutenção não gera comprovante';
  end if;

  if not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;

  if p_classe = 'atualizacao' and public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'O comprovante confirmado exige correção formal';
  end if;

  if p_classe = 'correcao' and not public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'A correção formal fica disponível depois da confirmação';
  end if;

  texto_observacao := nullif(regexp_replace(trim(coalesce(p_observacao, '')), '\s+', ' ', 'g'), '');
  if texto_observacao is not null and char_length(texto_observacao) > 400 then
    raise exception 'As Observações da ELEVA precisam caber em 400 caracteres';
  end if;

  if exists (
    select 1
    from public.ocorrencias ocorrencia
    join public.itens_manutencao item on item.id = ocorrencia.item_manutencao_id
    where item.manutencao_id = visita.id
      and ocorrencia.resolvida_no_local is not true
  ) and texto_observacao is null then
    raise exception 'Informe as Observações da ELEVA';
  end if;

  select * into atual
  from public.documentos_comprovante
  where manutencao_id = visita.id
  order by ordem desc
  limit 1
  for update;

  if not found then
    raise exception 'O comprovante original não foi encontrado';
  end if;

  proxima := atual.ordem + 1;
  caminho := public.caminho_comprovante_versao(visita.id, proxima);
  if p_caminho is distinct from caminho
     or not public.caminho_comprovante_valido(visita.id, p_caminho) then
    raise exception 'O comprovante não pode ter URL pública';
  end if;

  perform public.revogar_links_comprovante(visita.id);
  perform set_config('app.comprovante', 'on', true);

  update public.manutencoes
    set pdf_url = caminho,
        observacao_administracao = texto_observacao
    where id = visita.id;

  insert into public.documentos_comprovante (
    manutencao_id, classe, documento_origem_id, ordem, caminho,
    observacao_administracao, ocorrencias_incluidas, emitido_por
  ) values (
    visita.id, p_classe, atual.id, proxima, caminho,
    texto_observacao, public.ocorrencias_incluidas_comprovante(visita.id), auth.uid()
  );

  perform set_config('app.comprovante', 'off', true);

  insert into public.auditoria (tabela, registro_id, acao, ator_id, detalhe)
  values (
    'manutencoes',
    visita.id,
    'comprovante',
    auth.uid(),
    jsonb_build_object(
      'classe', p_classe,
      'caminho', caminho,
      'ordem', proxima,
      'observacao_administracao', texto_observacao
    )
  );

  return caminho;
end;
$$;

create or replace function public.emitir_link_confirmacao_sindico(
  p_manutencao_id uuid,
  p_token text,
  p_emitido_por uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  hash text;
  novo_id uuid;
  atual jsonb;
begin
  perform public.exigir_adm_do_link(p_emitido_por, 'Somente o ADM emite o link');

  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Informe o token do link';
  end if;

  hash := public.hash_token_confirmacao(p_token);
  if position(p_token in hash) > 0 or hash = p_token then
    raise exception 'A confirmação guarda somente o hash do token';
  end if;

  select * into visita
  from public.manutencoes
  where id = p_manutencao_id
  for update;

  if not found then
    raise exception 'Manutenção não encontrada';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não recebe link';
  end if;

  if visita.registro_anterior then
    raise exception 'Registro anterior não recebe link';
  end if;

  if visita.status not in ('realizada', 'aguardando_administracao')
     or not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;

  if public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'Esta manutenção já tem confirmação';
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if atual is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  update public.links_confirmacao_sindico
    set revogado_em = clock_timestamp(),
        revogado_por = p_emitido_por
    where manutencao_id = visita.id
      and revogado_em is null;

  insert into public.links_confirmacao_sindico (
    manutencao_id,
    token_hash,
    emitido_por,
    destinatario_id,
    sindico_destinatario_id,
    destinatario_papel,
    destinatario_nome
  ) values (
    visita.id,
    hash,
    p_emitido_por,
    case when atual->>'papel' = 'sindico' then null else (atual->>'destinatario_id')::uuid end,
    case when atual->>'papel' = 'sindico' then (atual->>'sindico_id')::uuid else null end,
    atual->>'papel',
    atual->>'nome'
  )
  returning id into novo_id;

  return novo_id;
exception
  when unique_violation then
    raise exception 'Este link já foi emitido';
end;
$$;

create or replace function public.emitir_link_confirmacao_cifrado(
  p_manutencao_id uuid,
  p_token_hash text,
  p_cifrado text,
  p_emitido_por uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  novo_id uuid;
  atual jsonb;
begin
  perform public.exigir_adm_do_link(p_emitido_por, 'Somente o ADM emite o link');

  if p_token_hash is null or p_token_hash !~ '^sha256[$][A-Za-z0-9_-]{43}$' then
    raise exception 'A confirmação guarda somente o hash do token';
  end if;
  if p_cifrado is null or p_cifrado !~ '^v1[.][A-Za-z0-9_-]{60,200}$' or position('://' in p_cifrado) > 0 then
    raise exception 'O bloco cifrado do link é inválido';
  end if;
  if position(p_token_hash in p_cifrado) > 0 then
    raise exception 'O bloco cifrado do link é inválido';
  end if;

  select * into visita
  from public.manutencoes
  where id = p_manutencao_id
  for update;

  if not found then
    raise exception 'Manutenção não encontrada';
  end if;
  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não recebe link';
  end if;
  if visita.registro_anterior then
    raise exception 'Registro anterior não recebe link';
  end if;
  if visita.status not in ('realizada', 'aguardando_administracao')
     or not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;
  if public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'Esta manutenção já tem confirmação';
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if atual is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  update public.links_confirmacao_sindico
    set revogado_em = clock_timestamp(),
        revogado_por = p_emitido_por
    where manutencao_id = visita.id
      and revogado_em is null;

  insert into public.links_confirmacao_sindico (
    manutencao_id,
    token_hash,
    emitido_por,
    destinatario_id,
    sindico_destinatario_id,
    destinatario_papel,
    destinatario_nome
  ) values (
    visita.id,
    p_token_hash,
    p_emitido_por,
    case when atual->>'papel' = 'sindico' then null else (atual->>'destinatario_id')::uuid end,
    case when atual->>'papel' = 'sindico' then (atual->>'sindico_id')::uuid else null end,
    atual->>'papel',
    atual->>'nome'
  )
  returning id into novo_id;

  insert into public.links_confirmacao_cifrado (link_id, token_hash, cifrado)
  values (novo_id, p_token_hash, p_cifrado);

  return novo_id;
exception
  when unique_violation then
    raise exception 'Este link já foi emitido';
end;
$$;

create or replace function public.situacao_envio_whatsapp(p_manutencao_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  link public.links_confirmacao_sindico%rowtype;
  atual jsonb;
  bruto text;
  numero text;
  nome_condominio text;
begin
  select * into visita
  from public.manutencoes
  where id = p_manutencao_id;

  if not found
     or visita.status = 'cancelada'
     or visita.registro_anterior
     or visita.status not in ('realizada', 'aguardando_administracao')
     or not public.comprovante_privado_liberado(visita) then
    return jsonb_build_object('erro', 'sem_link');
  end if;

  if exists (
    select 1
    from public.confirmacoes_sindico confirmacao
    where confirmacao.manutencao_id = visita.id
      and confirmacao.documento_id is not distinct from (public.documento_comprovante_atual(visita.id)).id
  ) then
    return jsonb_build_object('erro', 'encerrado');
  end if;

  if public.confirmacao_manual_vigente(visita.id) is not null then
    return jsonb_build_object('erro', 'confirmada');
  end if;

  select * into link
  from public.links_confirmacao_sindico
  where manutencao_id = visita.id
    and revogado_em is null;

  if not found then
    return jsonb_build_object('erro', 'sem_link');
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if not public.vinculo_confirma_destinatario(
    link.destinatario_papel,
    link.destinatario_id,
    link.sindico_destinatario_id,
    atual
  ) then
    return jsonb_build_object('erro', 'destinatario');
  end if;

  if link.destinatario_papel = 'sindico' then
    select sindico.whatsapp into bruto
    from public.sindicos sindico
    where sindico.id = link.sindico_destinatario_id
      and sindico.condominio_id = visita.condominio_id
      and sindico.ativo;
  else
    select indicado.whatsapp into bruto
    from public.destinatarios_comprovante indicado
    where indicado.id = link.destinatario_id
      and indicado.condominio_id = visita.condominio_id
      and indicado.ativo;
  end if;

  numero := public.telefone_whatsapp(bruto);
  if numero is null then
    return jsonb_build_object('erro', 'sem_whatsapp');
  end if;

  if not exists (
    select 1
    from public.links_confirmacao_cifrado cifrado
    where cifrado.link_id = link.id
      and cifrado.token_hash = link.token_hash
  ) then
    return jsonb_build_object('erro', 'sem_cifrado');
  end if;

  select nome into nome_condominio
  from public.condominios
  where id = visita.condominio_id;

  if nullif(trim(coalesce(nome_condominio, '')), '') is null then
    return jsonb_build_object('erro', 'sem_link');
  end if;

  return jsonb_build_object(
    'link_id', link.id,
    'token_hash', link.token_hash,
    'condominio', trim(nome_condominio),
    'whatsapp', numero,
    'destinatario_nome', link.destinatario_nome,
    'destinatario_papel', link.destinatario_papel
  );
end;
$$;

create or replace function public.validar_confirmacao_manual()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  atual jsonb;
  nome text;
begin
  if tg_op <> 'INSERT' then
    raise exception 'A confirmação manual não pode ser alterada';
  end if;

  select usuarios.nome into nome
  from public.usuarios usuarios
  where usuarios.id = new.registrado_por
    and usuarios.perfil = 'admin'
    and usuarios.ativo;

  if nullif(btrim(coalesce(nome, '')), '') is null then
    raise exception 'Somente o ADM registra a confirmação manual';
  end if;

  select * into visita
  from public.manutencoes
  where id = new.manutencao_id;

  if not found then
    raise exception 'Manutenção não encontrada';
  end if;

  new.registrado_em := clock_timestamp();
  new.responsavel_nome := btrim(nome);
  new.justificativa := public.normalizar_justificativa_confirmacao(new.justificativa);
  new.documento_id := (public.documento_comprovante_atual(visita.id)).id;

  if new.classe = 'correcao' then
    new.destinatario_papel := null;
    new.destinatario_id := null;
    new.sindico_id := null;
    new.destinatario_nome := null;
    if new.referencia_id is null or not exists (
      select 1
      from public.confirmacoes_manuais origem
      where origem.id = new.referencia_id
        and origem.manutencao_id = new.manutencao_id
        and origem.classe = 'registro'
    ) then
      raise exception 'Não há confirmação manual para corrigir';
    end if;
    if exists (
      select 1
      from public.confirmacoes_manuais correcao
      where correcao.referencia_id = new.referencia_id
        and correcao.classe = 'correcao'
    ) then
      raise exception 'Esta confirmação manual já foi corrigida';
    end if;
    return new;
  end if;

  if new.classe is distinct from 'registro' or new.referencia_id is not null then
    raise exception 'Não foi possível registrar a confirmação';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não recebe confirmação';
  end if;
  if visita.registro_anterior then
    raise exception 'Registro anterior não recebe confirmação';
  end if;
  if visita.status not in ('realizada', 'aguardando_administracao')
     or not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;
  if public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'Esta manutenção já tem confirmação';
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if atual is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  new.destinatario_papel := atual->>'papel';
  new.destinatario_nome := atual->>'nome';
  if atual->>'papel' = 'sindico' then
    new.sindico_id := (atual->>'sindico_id')::uuid;
    new.destinatario_id := null;
  else
    new.sindico_id := null;
    new.destinatario_id := (atual->>'destinatario_id')::uuid;
  end if;
  return new;
end;
$$;

create or replace function public.validar_confirmacao_sindico()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  link public.links_confirmacao_sindico%rowtype;
  atual jsonb;
begin
  select * into visita
  from public.manutencoes
  where id = new.manutencao_id;

  if not found then
    raise exception 'Manutenção não encontrada';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não recebe confirmação';
  end if;

  if visita.registro_anterior then
    raise exception 'Registro anterior não recebe confirmação';
  end if;

  if not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;

  if public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'Esta manutenção já tem confirmação';
  end if;

  select * into link
  from public.links_confirmacao_sindico
  where manutencao_id = new.manutencao_id
    and token_hash = new.token_hash
    and revogado_em is null;

  if not found then
    if exists (
      select 1
      from public.links_confirmacao_sindico
      where manutencao_id = new.manutencao_id
        and token_hash = new.token_hash
        and revogado_em is not null
    ) then
      raise exception 'Este link foi revogado';
    end if;
    raise exception 'Este link não foi emitido';
  end if;

  if link.destinatario_papel is null then
    raise exception 'Este link precisa ser gerado de novo';
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if atual is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  if not public.vinculo_confirma_destinatario(
    link.destinatario_papel,
    link.destinatario_id,
    link.sindico_destinatario_id,
    atual
  ) then
    raise exception 'Este link não pertence mais ao responsável autorizado';
  end if;

  new.meio := 'link';
  new.confirmado_em := clock_timestamp();
  new.documento_id := (public.documento_comprovante_atual(visita.id)).id;
  new.destinatario_papel := atual->>'papel';
  new.destinatario_nome := atual->>'nome';
  if atual->>'papel' = 'sindico' then
    new.sindico_id := (atual->>'sindico_id')::uuid;
    new.destinatario_id := null;
    new.sindico_nome := atual->>'nome';
  else
    new.sindico_id := null;
    new.destinatario_id := (atual->>'destinatario_id')::uuid;
    new.sindico_nome := atual->>'nome';
  end if;
  return new;
end;
$$;

create or replace function public.registrar_confirmacao_sindico(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hash text;
  link public.links_confirmacao_sindico%rowtype;
  visita public.manutencoes%rowtype;
  atual jsonb;
  novo_id uuid;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Informe o token do link';
  end if;

  hash := public.hash_token_confirmacao(p_token);
  if position(p_token in hash) > 0 or hash = p_token then
    raise exception 'A confirmação guarda somente o hash do token';
  end if;

  select * into link
  from public.links_confirmacao_sindico
  where token_hash = hash;

  if not found then
    raise exception 'Este link não foi emitido';
  end if;

  if link.revogado_em is not null then
    raise exception 'Este link foi revogado';
  end if;

  select * into visita
  from public.manutencoes
  where id = link.manutencao_id
  for update;

  if not found then
    raise exception 'Manutenção não encontrada';
  end if;

  if visita.status = 'cancelada' then
    raise exception 'Manutenção cancelada não recebe confirmação';
  end if;

  if visita.registro_anterior then
    raise exception 'Registro anterior não recebe confirmação';
  end if;

  if not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;

  if public.comprovante_confirmado_vigente(visita.id) then
    raise exception 'Esta manutenção já tem confirmação';
  end if;

  if link.destinatario_papel is null then
    raise exception 'Este link precisa ser gerado de novo';
  end if;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);
  if atual is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  if not public.vinculo_confirma_destinatario(
    link.destinatario_papel,
    link.destinatario_id,
    link.sindico_destinatario_id,
    atual
  ) then
    raise exception 'Este link não pertence mais ao responsável autorizado';
  end if;

  begin
    insert into public.confirmacoes_sindico (
      manutencao_id,
      token_hash,
      sindico_id,
      sindico_nome,
      destinatario_id,
      destinatario_papel,
      destinatario_nome,
      documento_id
    ) values (
      visita.id,
      hash,
      case when atual->>'papel' = 'sindico' then (atual->>'sindico_id')::uuid else null end,
      atual->>'nome',
      case when atual->>'papel' = 'sindico' then null else (atual->>'destinatario_id')::uuid end,
      atual->>'papel',
      atual->>'nome',
      (public.documento_comprovante_atual(visita.id)).id
    )
    returning id into novo_id;
  exception
    when unique_violation then
      raise exception 'Esta manutenção já tem confirmação';
  end;

  return novo_id;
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
      'manutencao_id', link.manutencao_id,
      'caminho_pdf', visita.pdf_url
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
  where manutencao_id = visita.id
    and documento_id is not distinct from (public.documento_comprovante_atual(visita.id)).id;

  if found then
    if confirmacao.token_hash is distinct from link.token_hash then
      return null;
    end if;
    return jsonb_build_object(
      'situacao', 'encerrada',
      'manutencao_id', link.manutencao_id,
      'caminho_pdf', visita.pdf_url
    );
  end if;

  if public.confirmacao_manual_vigente(visita.id) is not null then
    return jsonb_build_object(
      'situacao', 'encerrada',
      'manutencao_id', link.manutencao_id,
      'caminho_pdf', visita.pdf_url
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

create or replace function public.resumo_confirmacao_comprovante(p_admin uuid, p_manutencao_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  link public.confirmacoes_sindico%rowtype;
  manual public.confirmacoes_manuais%rowtype;
  historico jsonb;
  codigo_link text;
  origem text;
  documento_atual uuid;
begin
  perform public.exigir_adm_do_link(p_admin, 'Somente o ADM registra a confirmação manual');

  select * into visita from public.manutencoes where id = p_manutencao_id;
  if not found then
    return null;
  end if;

  documento_atual := (public.documento_comprovante_atual(visita.id)).id;

  select * into link
  from public.confirmacoes_sindico
  where manutencao_id = visita.id
    and meio = 'link'
    and documento_id is not distinct from documento_atual;

  select * into manual
  from public.confirmacoes_manuais registro
  where registro.manutencao_id = visita.id
    and registro.classe = 'registro'
    and registro.documento_id is not distinct from documento_atual
    and not exists (
      select 1
      from public.confirmacoes_manuais correcao
      where correcao.referencia_id = registro.id
        and correcao.classe = 'correcao'
    )
  order by registro.registrado_em, registro.id
  limit 1;

  if link.id is not null then
    origem := 'link';
  elsif manual.id is not null then
    origem := 'manual';
  else
    origem := null;
  end if;

  select documento.codigo into codigo_link
  from public.documentos_confirmacao documento
  where documento.confirmacao_link_id = link.id
    and documento.classe = 'confirmacao';

  select coalesce(jsonb_agg(item.linha order by item.registrado_em), '[]'::jsonb)
    into historico
  from (
    select jsonb_build_object(
      'registro_id', registro.id,
      'registrado_em', registro.registrado_em,
      'responsavel', registro.responsavel_nome,
      'justificativa', registro.justificativa,
      'destinatario_nome', registro.destinatario_nome,
      'destinatario_papel', registro.destinatario_papel,
      'codigo', documento.codigo,
      'correcao_em', correcao.registrado_em,
      'correcao_responsavel', correcao.responsavel_nome,
      'correcao_justificativa', correcao.justificativa,
      'declaracao_codigo', declaracao.codigo
    ) as linha,
    registro.registrado_em
    from public.confirmacoes_manuais registro
    left join public.confirmacoes_manuais correcao
      on correcao.referencia_id = registro.id
     and correcao.classe = 'correcao'
    left join public.documentos_confirmacao documento
      on documento.confirmacao_manual_id = registro.id
     and documento.classe = 'confirmacao'
    left join public.documentos_confirmacao declaracao
      on declaracao.confirmacao_manual_id = correcao.id
     and declaracao.classe = 'declaracao'
    where registro.manutencao_id = visita.id
      and registro.classe = 'registro'
  ) item;

  return jsonb_build_object(
    'pode_registrar', origem is null
      and visita.status in ('realizada', 'aguardando_administracao')
      and not visita.registro_anterior
      and public.comprovante_privado_liberado(visita)
      and public.resolver_destinatario_confirmacao(visita.condominio_id) is not null,
    'origem_vigente', origem,
    'vigente_em', case when origem = 'link' then link.confirmado_em else manual.registrado_em end,
    'vigente_responsavel', case
      when origem = 'link' then coalesce(link.destinatario_nome, link.sindico_nome)
      when origem = 'manual' then manual.responsavel_nome
      else null
    end,
    'vigente_papel', case
      when origem = 'link' then coalesce(link.destinatario_papel, 'sindico')
      else null
    end,
    'vigente_justificativa', case when origem = 'manual' then manual.justificativa else null end,
    'vigente_registro_id', case when origem = 'manual' then manual.id else null end,
    'vigente_destinatario', case when origem = 'manual' then manual.destinatario_nome else null end,
    'vigente_codigo', case when origem = 'link' then codigo_link when origem = 'manual' then (
      select documento.codigo
      from public.documentos_confirmacao documento
      where documento.confirmacao_manual_id = manual.id
        and documento.classe = 'confirmacao'
    ) else null end,
    'historico', historico
  );
end;
$$;

create or replace function public.biblioteca_documentos_condominio(
  p_admin uuid,
  p_condominio_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  visitas jsonb;
  documentos jsonb;
begin
  perform public.exigir_adm_do_link(p_admin, 'Somente o ADM consulta os documentos do condomínio');

  if not exists (select 1 from public.condominios where id = p_condominio_id) then
    return null;
  end if;

  select coalesce(jsonb_agg(item.linha order by item.data_programada desc, item.id), '[]'::jsonb)
    into visitas
  from (
    select
      m.data_programada_atual as data_programada,
      m.id,
      jsonb_build_object(
        'id', m.id,
        'tipo', m.tipo,
        'numero_visita', m.numero_visita,
        'quantidade_visitas', contrato.quantidade_visitas,
        'data_programada', m.data_programada_atual,
        'data_efetiva', m.data_realizada,
        'status', m.status,
        'registro_anterior', m.registro_anterior
      ) as linha
    from public.manutencoes m
    left join public.contratos contrato on contrato.id = m.contrato_id
    where m.condominio_id = p_condominio_id
  ) item;

  select coalesce(jsonb_agg(item.linha order by item.data_efetiva desc, item.ordem, item.codigo), '[]'::jsonb)
    into documentos
  from (
    select
      m.data_realizada as data_efetiva,
      documento.ordem,
      '' as codigo,
      jsonb_build_object(
        'manutencao_id', m.id,
        'classe', 'comprovante',
        'codigo', null,
        'caminho', documento.caminho
      ) as linha
    from public.documentos_comprovante documento
    join public.manutencoes m on m.id = documento.manutencao_id
    where m.condominio_id = p_condominio_id
      and m.data_realizada is not null
      and public.caminho_comprovante_valido(m.id, documento.caminho)
    union all
    select
      m.data_realizada,
      case when d.classe = 'declaracao' then 2 else 1 end,
      d.codigo,
      jsonb_build_object(
        'manutencao_id', d.manutencao_id,
        'classe', d.classe,
        'codigo', d.codigo,
        'caminho', d.caminho
      )
    from public.documentos_confirmacao d
    join public.manutencoes m on m.id = d.manutencao_id
    where m.condominio_id = p_condominio_id
      and m.data_realizada is not null
      and d.classe in ('confirmacao', 'declaracao')
      and d.caminho = lower(d.manutencao_id::text) || '/confirmacoes/' || d.codigo || '.pdf'
      and position('comprovante.pdf' in d.caminho) = 0
      and position('://' in d.caminho) = 0
  ) item;

  return jsonb_build_object('visitas', visitas, 'documentos', documentos);
end;
$$;

create or replace function public.resumo_link_confirmacao_sindico(p_manutencao_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  emitido timestamptz;
  confirmacao public.confirmacoes_sindico%rowtype;
  atual jsonb;
  documento_atual uuid;
begin
  select * into visita
  from public.manutencoes
  where id = p_manutencao_id;

  if not found then
    return null;
  end if;

  documento_atual := (public.documento_comprovante_atual(visita.id)).id;

  select emitido_em into emitido
  from public.links_confirmacao_sindico
  where manutencao_id = visita.id
    and revogado_em is null;

  select * into confirmacao
  from public.confirmacoes_sindico
  where manutencao_id = visita.id
    and documento_id is not distinct from documento_atual;

  atual := public.resolver_destinatario_confirmacao(visita.condominio_id);

  return jsonb_build_object(
    'link_ativo', emitido is not null,
    'emitido_em', emitido,
    'confirmado_em', confirmacao.confirmado_em,
    'sindico_id', confirmacao.sindico_id,
    'sindico_nome', confirmacao.sindico_nome,
    'meio', confirmacao.meio,
    'destinatario_nome', case
      when confirmacao.id is not null then coalesce(confirmacao.destinatario_nome, confirmacao.sindico_nome)
      else atual->>'nome'
    end,
    'destinatario_papel', case
      when confirmacao.id is not null then coalesce(confirmacao.destinatario_papel, 'sindico')
      else atual->>'papel'
    end,
    'destinatario_complemento', case
      when confirmacao.id is not null then null
      else atual->>'complemento'
    end
  );
end;
$$;

create or replace function public.garantir_documento_confirmacao(
  p_admin uuid,
  p_manutencao_id uuid,
  p_tipo text,
  p_alvo uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  visita public.manutencoes%rowtype;
  link public.confirmacoes_sindico%rowtype;
  registro public.confirmacoes_manuais%rowtype;
  correcao public.confirmacoes_manuais%rowtype;
  documento public.documentos_confirmacao%rowtype;
  declaracao public.documentos_confirmacao%rowtype;
begin
  perform public.exigir_adm_do_link(p_admin, 'Somente o ADM registra a confirmação manual');

  select * into visita
  from public.manutencoes
  where id = p_manutencao_id
  for update;

  if not found or not public.comprovante_privado_liberado(visita) then
    raise exception 'O comprovante ainda não foi liberado';
  end if;

  if p_tipo = 'link' then
    select * into link
    from public.confirmacoes_sindico
    where manutencao_id = visita.id
      and meio = 'link'
      and documento_id is not distinct from (public.documento_comprovante_atual(visita.id)).id;
    if not found then
      raise exception 'Não há confirmação pelo link para este documento';
    end if;
    documento := public.reservar_documento_interno(p_admin, visita.id, link.id, null, null, null, null);
    return jsonb_build_object(
      'codigo', documento.codigo,
      'caminho', documento.caminho,
      'declaracao_codigo', null,
      'declaracao_caminho', null
    );
  end if;

  if p_tipo not in ('registro', 'declaracao') then
    raise exception 'Não há confirmação manual para este documento';
  end if;

  select * into registro
  from public.confirmacoes_manuais
  where id = p_alvo
    and manutencao_id = visita.id
    and classe = 'registro';

  if not found then
    raise exception 'Não há confirmação manual para este documento';
  end if;

  documento := public.reservar_documento_interno(p_admin, visita.id, null, registro.id, null, null, null);

  select * into correcao
  from public.confirmacoes_manuais
  where referencia_id = registro.id
    and classe = 'correcao';

  if found then
    declaracao := public.reservar_documento_interno(
      p_admin,
      visita.id,
      null,
      null,
      correcao.id,
      documento.id,
      documento.codigo || '-D'
    );
  end if;

  return jsonb_build_object(
    'codigo', documento.codigo,
    'caminho', documento.caminho,
    'declaracao_codigo', declaracao.codigo,
    'declaracao_caminho', declaracao.caminho
  );
end;
$$;

alter table public.documentos_comprovante enable row level security;
alter table public.documentos_comprovante force row level security;

drop policy if exists admin_le_documentos_comprovante on public.documentos_comprovante;
create policy admin_le_documentos_comprovante on public.documentos_comprovante
  for select to authenticated
  using (public.is_admin());

revoke all on table public.documentos_comprovante from public, anon, authenticated;
grant select on table public.documentos_comprovante to authenticated;

revoke all on function public.caminho_comprovante_versao(uuid, integer) from public, anon;
revoke all on function public.caminho_comprovante_valido(uuid, text) from public, anon;
revoke all on function public.documento_comprovante_atual(uuid) from public, anon;
revoke all on function public.comprovante_confirmado_vigente(uuid) from public, anon;
revoke all on function public.ocorrencias_incluidas_comprovante(uuid) from public, anon;
revoke all on function public.definir_inclusao_ocorrencia_pdf(uuid, boolean) from public, anon;
revoke all on function public.definir_inclusoes_ocorrencia_pdf(uuid, uuid[]) from public, anon;
revoke all on function public.revogar_links_comprovante(uuid) from public, anon;
revoke all on function public.gravar_versao_comprovante(uuid, text, text, text) from public, anon;

grant execute on function public.definir_inclusao_ocorrencia_pdf(uuid, boolean) to authenticated;
grant execute on function public.definir_inclusoes_ocorrencia_pdf(uuid, uuid[]) to authenticated;
grant execute on function public.gravar_versao_comprovante(uuid, text, text, text) to authenticated;
grant execute on function public.registrar_comprovante(uuid, text, boolean, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on table public.documentos_comprovante from service_role;
    revoke all on function public.definir_inclusoes_ocorrencia_pdf(uuid, uuid[]) from service_role;
    revoke all on function public.gravar_versao_comprovante(uuid, text, text, text) from service_role;
  end if;
end $$;
