-- ELEVA Manutenção — Ocorrência avulsa, etapa 1, só em laboratório.
-- Acrescenta tabelas, funções, políticas e índices.
-- Não altera manutenção, ocorrência da visita, agenda, saldo,
-- comprovante nem o aplicativo do prestador.
-- Nenhuma linha já existente é reescrita.

-- Área útil do comprovante: 841,89 - 108 - 4 - 36 - 64 = 629,89 pt.
-- Setenta por cento: 440,92 pt. Outfit 13 com entrelinha 18 cabe em
-- 24 linhas (432 pt). Texto corrido em português ocupa 1824 caracteres
-- nessas 24 linhas. 2500 caracteres ocupam 30 linhas e 540 pt.
-- O limite 1800 permanece dentro da área, sem corte e sem reduzir a fonte.
-- As fotos, no máximo 6, ficam para páginas seguintes.

create function public.limite_observacao_ocorrencia_avulsa()
returns integer
language sql
immutable
as $$
  select 1800;
$$;

create function public.texto_observacao_ocorrencia_avulsa(p_texto text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  texto text := btrim(p_texto);
  limite integer := public.limite_observacao_ocorrencia_avulsa();
begin
  if coalesce(texto, '') = '' then
    raise exception 'Informe as observações';
  end if;
  if char_length(texto) > limite then
    raise exception 'As observações passaram do limite de % caracteres', limite;
  end if;
  return texto;
end;
$$;

create table public.ocorrencias_avulsas (
  id uuid primary key default gen_random_uuid(),
  condominio_id uuid not null references public.condominios (id),
  contrato_id uuid not null references public.contratos (id),
  data_ocorrencia date not null,
  observacoes text not null,
  registrado_por uuid not null references public.usuarios (id),
  responsavel_nome text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ocorrencias_avulsas_observacoes_check check (
    char_length(observacoes) between 1 and public.limite_observacao_ocorrencia_avulsa()
    and observacoes = btrim(observacoes)
  ),
  constraint ocorrencias_avulsas_responsavel_check check (char_length(btrim(responsavel_nome)) > 0)
);

comment on table public.ocorrencias_avulsas is
  'Comunicado do ADM ao condomínio. Não é ocorrência de visita, não tem equipamento, orçamento, status nem pendência.';

create table public.documentos_ocorrencia_avulsa (
  id uuid primary key default gen_random_uuid(),
  ocorrencia_avulsa_id uuid not null references public.ocorrencias_avulsas (id),
  classe text not null,
  documento_origem_id uuid references public.documentos_ocorrencia_avulsa (id),
  ordem integer not null,
  data_ocorrencia date not null,
  observacoes text not null,
  caminho text,
  emitido_em timestamptz not null default clock_timestamp(),
  emitido_por uuid not null references public.usuarios (id),
  constraint documentos_ocorrencia_avulsa_ordem_unica unique (ocorrencia_avulsa_id, ordem),
  constraint documentos_ocorrencia_avulsa_classe_check check (classe in ('original', 'correcao')),
  constraint documentos_ocorrencia_avulsa_ordem_check check (ordem > 0),
  constraint documentos_ocorrencia_avulsa_forma_check check (
    (classe = 'original' and ordem = 1 and documento_origem_id is null)
    or (classe = 'correcao' and ordem > 1 and documento_origem_id is not null)
  ),
  constraint documentos_ocorrencia_avulsa_observacoes_check check (
    char_length(observacoes) between 1 and public.limite_observacao_ocorrencia_avulsa()
    and observacoes = btrim(observacoes)
  )
);

comment on table public.documentos_ocorrencia_avulsa is
  'PDF do comunicado. A regeneração antes do envio reaproveita a mesma linha. A correção depois do envio acrescenta outra e preserva a original.';

create table public.fotos_ocorrencia_avulsa (
  id uuid primary key default gen_random_uuid(),
  ocorrencia_avulsa_id uuid not null references public.ocorrencias_avulsas (id),
  documento_id uuid references public.documentos_ocorrencia_avulsa (id),
  ordem smallint not null,
  caminho text not null,
  created_at timestamptz not null default now(),
  constraint fotos_ocorrencia_avulsa_ordem_check check (ordem between 1 and 6),
  constraint fotos_ocorrencia_avulsa_caminho_unico unique (caminho)
);

create unique index fotos_ocorrencia_avulsa_rascunho_ordem
  on public.fotos_ocorrencia_avulsa (ocorrencia_avulsa_id, ordem)
  where documento_id is null;

create unique index fotos_ocorrencia_avulsa_documento_ordem
  on public.fotos_ocorrencia_avulsa (documento_id, ordem)
  where documento_id is not null;

comment on table public.fotos_ocorrencia_avulsa is
  'Até 6 fotos opcionais. O caminho fica em avulsas/, fora da pasta da visita.';

create table public.links_ocorrencia_avulsa (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos_ocorrencia_avulsa (id),
  token_hash text not null,
  emitido_em timestamptz not null default clock_timestamp(),
  emitido_por uuid not null references public.usuarios (id),
  revogado_em timestamptz,
  revogado_por uuid references public.usuarios (id),
  destinatario_id uuid references public.destinatarios_comprovante (id),
  sindico_destinatario_id uuid references public.sindicos (id),
  destinatario_papel text not null,
  destinatario_nome text not null,
  constraint links_ocorrencia_avulsa_token_hash_unico unique (token_hash),
  constraint links_ocorrencia_avulsa_token_hash_check check (token_hash ~ '^sha256[$][A-Za-z0-9_-]{43}$'),
  constraint links_ocorrencia_avulsa_revogacao_check check (
    (revogado_em is null and revogado_por is null)
    or (revogado_em is not null and revogado_por is not null)
  ),
  constraint links_ocorrencia_avulsa_destinatario_check check (
    destinatario_papel in ('sindico', 'gerente', 'conselheiro', 'administradora', 'outro')
    and char_length(btrim(destinatario_nome)) > 0
    and (
      (destinatario_papel = 'sindico' and sindico_destinatario_id is not null and destinatario_id is null)
      or (destinatario_papel <> 'sindico' and destinatario_id is not null and sindico_destinatario_id is null)
    )
  )
);

create unique index links_ocorrencia_avulsa_um_ativo
  on public.links_ocorrencia_avulsa (documento_id)
  where revogado_em is null;

create table public.links_ocorrencia_avulsa_cifrado (
  link_id uuid primary key references public.links_ocorrencia_avulsa (id),
  token_hash text not null,
  cifrado text not null,
  criado_em timestamptz not null default clock_timestamp(),
  constraint links_ocorrencia_avulsa_cifrado_hash_check check (token_hash ~ '^sha256[$][A-Za-z0-9_-]{43}$'),
  constraint links_ocorrencia_avulsa_cifrado_bloco_check check (cifrado ~ '^v1[.][A-Za-z0-9_-]{60,200}$'),
  constraint links_ocorrencia_avulsa_cifrado_sem_url_check check (position('://' in cifrado) = 0)
);

comment on table public.links_ocorrencia_avulsa_cifrado is
  'Bloco cifrado do token. O token original não fica gravado.';

create table public.comunicacoes_ocorrencia_avulsa (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos_ocorrencia_avulsa (id),
  link_id uuid not null references public.links_ocorrencia_avulsa (id),
  tipo text not null default 'whatsapp',
  classe text not null,
  referencia_id uuid references public.comunicacoes_ocorrencia_avulsa (id),
  registrado_em timestamptz not null default clock_timestamp(),
  registrado_por uuid not null references public.usuarios (id),
  destinatario_nome text not null,
  destinatario_papel text not null,
  whatsapp text not null,
  constraint comunicacoes_ocorrencia_avulsa_tipo_check check (tipo = 'whatsapp'),
  constraint comunicacoes_ocorrencia_avulsa_classe_check check (classe in ('envio', 'lembrete', 'correcao')),
  constraint comunicacoes_ocorrencia_avulsa_referencia_check check (
    (classe = 'correcao' and referencia_id is not null)
    or (classe in ('envio', 'lembrete') and referencia_id is null)
  ),
  constraint comunicacoes_ocorrencia_avulsa_nome_check check (char_length(btrim(destinatario_nome)) > 0),
  constraint comunicacoes_ocorrencia_avulsa_papel_check check (
    destinatario_papel in ('sindico', 'gerente', 'conselheiro', 'administradora', 'outro')
  ),
  constraint comunicacoes_ocorrencia_avulsa_whatsapp_check check (whatsapp ~ '^[0-9]{12,13}$')
);

create unique index comunicacoes_ocorrencia_avulsa_uma_correcao
  on public.comunicacoes_ocorrencia_avulsa (referencia_id)
  where classe = 'correcao';

create index comunicacoes_ocorrencia_avulsa_documento_idx
  on public.comunicacoes_ocorrencia_avulsa (documento_id, registrado_em);

create table public.confirmacoes_ocorrencia_avulsa (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid not null references public.documentos_ocorrencia_avulsa (id),
  token_hash text not null,
  destinatario_id uuid references public.destinatarios_comprovante (id),
  sindico_id uuid references public.sindicos (id),
  destinatario_papel text not null,
  destinatario_nome text not null,
  confirmado_em timestamptz not null default clock_timestamp(),
  meio text not null default 'link',
  constraint confirmacoes_ocorrencia_avulsa_documento_unico unique (documento_id),
  constraint confirmacoes_ocorrencia_avulsa_token_hash_unico unique (token_hash),
  constraint confirmacoes_ocorrencia_avulsa_token_hash_check check (token_hash ~ '^sha256[$][A-Za-z0-9_-]{43}$'),
  constraint confirmacoes_ocorrencia_avulsa_meio_check check (meio = 'link'),
  constraint confirmacoes_ocorrencia_avulsa_destinatario_check check (
    destinatario_papel in ('sindico', 'gerente', 'conselheiro', 'administradora', 'outro')
    and char_length(btrim(destinatario_nome)) > 0
    and (
      (destinatario_papel = 'sindico' and sindico_id is not null and destinatario_id is null)
      or (destinatario_papel <> 'sindico' and destinatario_id is not null and sindico_id is null)
    )
  )
);

comment on table public.confirmacoes_ocorrencia_avulsa is
  'Confirmação do recebimento de um documento. Não se apaga e não se reescreve. O token original não fica gravado.';

create index ocorrencias_avulsas_condominio_idx
  on public.ocorrencias_avulsas (condominio_id, data_ocorrencia desc, id);

create index ocorrencias_avulsas_contrato_idx
  on public.ocorrencias_avulsas (contrato_id, data_ocorrencia desc, id);

create index documentos_ocorrencia_avulsa_ocorrencia_idx
  on public.documentos_ocorrencia_avulsa (ocorrencia_avulsa_id, ordem);

create index fotos_ocorrencia_avulsa_ocorrencia_idx
  on public.fotos_ocorrencia_avulsa (ocorrencia_avulsa_id, documento_id, ordem);

create index links_ocorrencia_avulsa_documento_idx
  on public.links_ocorrencia_avulsa (documento_id);

create function public.caminho_comunicado_ocorrencia_avulsa(p_ocorrencia uuid, p_ordem integer)
returns text
language sql
immutable
as $$
  select case
    when p_ordem = 1 then 'avulsas/' || lower(p_ocorrencia::text) || '/comunicado.pdf'
    else 'avulsas/' || lower(p_ocorrencia::text) || '/correcao-' || p_ordem::text || '.pdf'
  end;
$$;

create function public.foto_ocorrencia_avulsa_valida(p_ocorrencia uuid, p_caminho text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  pasta text := 'avulsas/' || lower(p_ocorrencia::text) || '/';
begin
  if p_caminho is null or p_caminho <> btrim(p_caminho) then
    return false;
  end if;
  if position('..' in p_caminho) > 0
     or position('://' in p_caminho) > 0
     or position(chr(92) in p_caminho) > 0 then
    return false;
  end if;
  if left(p_caminho, char_length(pasta)) <> pasta then
    return false;
  end if;
  return p_caminho ~ '^avulsas/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic|heif)$';
end;
$$;

create function public.documento_avulso_fechado(p_documento uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.comunicacoes_ocorrencia_avulsa envio
    where envio.documento_id = p_documento
      and envio.classe = 'envio'
      and not exists (
        select 1
        from public.comunicacoes_ocorrencia_avulsa correcao
        where correcao.referencia_id = envio.id
          and correcao.classe = 'correcao'
      )
  )
  or exists (
    select 1
    from public.confirmacoes_ocorrencia_avulsa confirmacao
    where confirmacao.documento_id = p_documento
  );
$$;

create function public.ocorrencia_avulsa_fechada(p_ocorrencia uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.documento_avulso_fechado((
    select documento.id
    from public.documentos_ocorrencia_avulsa documento
    where documento.ocorrencia_avulsa_id = p_ocorrencia
    order by documento.ordem desc
    limit 1
  ));
$$;

create function public.caminho_pdf_ocorrencia_avulsa(p_ocorrencia uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ordem integer;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;

  select documento.ordem into v_ordem
  from public.documentos_ocorrencia_avulsa documento
  where documento.ocorrencia_avulsa_id = p_ocorrencia
  order by documento.ordem desc
  limit 1;

  if v_ordem is null then
    return public.caminho_comunicado_ocorrencia_avulsa(p_ocorrencia, 1);
  end if;
  if public.ocorrencia_avulsa_fechada(p_ocorrencia) then
    return public.caminho_comunicado_ocorrencia_avulsa(p_ocorrencia, v_ordem + 1);
  end if;
  return public.caminho_comunicado_ocorrencia_avulsa(p_ocorrencia, v_ordem);
end;
$$;

create function public.guardar_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  responsavel text;
begin
  if tg_op = 'DELETE' then
    raise exception 'A ocorrência avulsa não pode ser excluída';
  end if;

  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'A ocorrência avulsa só é registrada pela função';
  end if;

  if tg_op = 'INSERT' then
    select usuarios.nome into responsavel
    from public.usuarios
    where usuarios.id = auth.uid()
      and usuarios.perfil = 'admin'
      and usuarios.ativo;
    if responsavel is null or new.registrado_por is distinct from auth.uid() or new.responsavel_nome is distinct from responsavel then
      raise exception 'Somente o ADM registra a ocorrência avulsa';
    end if;
    if not exists (select 1 from public.condominios where id = new.condominio_id) then
      raise exception 'Selecione o condomínio';
    end if;
    if not exists (
      select 1 from public.contratos
      where id = new.contrato_id
        and condominio_id = new.condominio_id
        and status = 'ativo'
    ) then
      raise exception 'Selecione um contrato ativo deste condomínio';
    end if;
  else
    new.id := old.id;
    new.condominio_id := old.condominio_id;
    new.contrato_id := old.contrato_id;
    new.registrado_por := old.registrado_por;
    new.responsavel_nome := old.responsavel_nome;
    new.created_at := old.created_at;
    if (new.data_ocorrencia is distinct from old.data_ocorrencia or new.observacoes is distinct from old.observacoes)
       and public.ocorrencia_avulsa_fechada(old.id) then
      raise exception 'O comunicado já foi enviado';
    end if;
  end if;

  if new.data_ocorrencia is null then
    raise exception 'Informe a data';
  end if;
  new.observacoes := public.texto_observacao_ocorrencia_avulsa(new.observacoes);
  return new;
end;
$$;

create trigger ocorrencias_avulsas_guardar
  before insert or update or delete on public.ocorrencias_avulsas
  for each row execute function public.guardar_ocorrencia_avulsa();

create trigger ocorrencias_avulsas_updated
  before update on public.ocorrencias_avulsas
  for each row execute function public.set_updated_at();

create function public.guardar_documento_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  previsto text;
begin
  if tg_op = 'DELETE' then
    raise exception 'O comunicado não pode ser excluído';
  end if;
  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'O comunicado só é gravado pela função';
  end if;
  if tg_op = 'UPDATE' and public.documento_avulso_fechado(old.id) then
    raise exception 'O comunicado já foi enviado';
  end if;
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.ocorrencia_avulsa_id := old.ocorrencia_avulsa_id;
    new.classe := old.classe;
    new.documento_origem_id := old.documento_origem_id;
    new.ordem := old.ordem;
  end if;
  new.observacoes := public.texto_observacao_ocorrencia_avulsa(new.observacoes);
  if new.data_ocorrencia is null then
    raise exception 'Informe a data';
  end if;
  previsto := public.caminho_comunicado_ocorrencia_avulsa(new.ocorrencia_avulsa_id, new.ordem);
  if new.caminho is not null and new.caminho is distinct from previsto then
    raise exception 'O comunicado precisa usar o arquivo previsto';
  end if;
  return new;
end;
$$;

create trigger documentos_ocorrencia_avulsa_guardar
  before insert or update or delete on public.documentos_ocorrencia_avulsa
  for each row execute function public.guardar_documento_ocorrencia_avulsa();

create function public.guardar_foto_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  total integer;
begin
  if tg_op = 'DELETE' then
    if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on'
       or (old.documento_id is not null and public.documento_avulso_fechado(old.documento_id)) then
      raise exception 'A foto da ocorrência avulsa não pode ser excluída';
    end if;
    return old;
  end if;

  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'A foto da ocorrência avulsa só é gravada pela função';
  end if;
  if not public.foto_ocorrencia_avulsa_valida(new.ocorrencia_avulsa_id, new.caminho) then
    raise exception 'A foto precisa ficar na pasta da ocorrência avulsa';
  end if;
  if tg_op = 'UPDATE' then
    if old.documento_id is null
       and new.documento_id is not null
       and new.id = old.id
       and new.ocorrencia_avulsa_id = old.ocorrencia_avulsa_id
       and new.ordem = old.ordem
       and new.caminho = old.caminho
       and not public.documento_avulso_fechado(new.documento_id) then
      return new;
    end if;
    raise exception 'A foto da ocorrência avulsa não pode ser alterada';
  end if;

  select count(*) into total
  from public.fotos_ocorrencia_avulsa foto
  where foto.ocorrencia_avulsa_id = new.ocorrencia_avulsa_id
    and foto.documento_id is not distinct from new.documento_id;
  if total >= 6 then
    raise exception 'A ocorrência avulsa aceita até 6 fotos';
  end if;
  return new;
end;
$$;

create trigger fotos_ocorrencia_avulsa_guardar
  before insert or update or delete on public.fotos_ocorrencia_avulsa
  for each row execute function public.guardar_foto_ocorrencia_avulsa();

create function public.guardar_link_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'O link do comunicado não pode ser apagado';
  end if;
  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'O link do comunicado só é gravado pela função';
  end if;
  if tg_op = 'UPDATE' then
    if new.documento_id is distinct from old.documento_id
       or new.token_hash is distinct from old.token_hash
       or new.emitido_em is distinct from old.emitido_em
       or new.emitido_por is distinct from old.emitido_por
       or new.destinatario_id is distinct from old.destinatario_id
       or new.sindico_destinatario_id is distinct from old.sindico_destinatario_id
       or new.destinatario_papel is distinct from old.destinatario_papel
       or new.destinatario_nome is distinct from old.destinatario_nome
       or old.revogado_em is not null
       or new.revogado_em is null
       or new.revogado_por is null then
      raise exception 'O link do comunicado não pode ser alterado';
    end if;
  end if;
  return new;
end;
$$;

create trigger links_ocorrencia_avulsa_guardar
  before insert or update or delete on public.links_ocorrencia_avulsa
  for each row execute function public.guardar_link_ocorrencia_avulsa();

create function public.guardar_cifrado_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'O bloco cifrado não pode ser alterado';
  end if;
  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'O bloco cifrado só é gravado pela função';
  end if;
  if position(new.token_hash in new.cifrado) > 0 then
    raise exception 'O bloco cifrado do link é inválido';
  end if;
  if not exists (
    select 1
    from public.links_ocorrencia_avulsa link
    where link.id = new.link_id
      and link.token_hash = new.token_hash
  ) then
    raise exception 'O bloco cifrado não corresponde ao link';
  end if;
  return new;
end;
$$;

create trigger links_ocorrencia_avulsa_cifrado_guardar
  before insert or update or delete on public.links_ocorrencia_avulsa_cifrado
  for each row execute function public.guardar_cifrado_ocorrencia_avulsa();

create function public.guardar_comunicacao_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'O histórico de envio não pode ser alterado';
  end if;
  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'O histórico de envio só é gravado pela função';
  end if;
  if new.classe = 'correcao' and not exists (
    select 1
    from public.comunicacoes_ocorrencia_avulsa origem
    where origem.id = new.referencia_id
      and origem.documento_id = new.documento_id
      and origem.link_id = new.link_id
      and origem.classe in ('envio', 'lembrete')
  ) then
    raise exception 'Não há envio para corrigir';
  end if;
  return new;
end;
$$;

create trigger comunicacoes_ocorrencia_avulsa_guardar
  before insert or update or delete on public.comunicacoes_ocorrencia_avulsa
  for each row execute function public.guardar_comunicacao_ocorrencia_avulsa();

create function public.guardar_confirmacao_ocorrencia_avulsa()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'A confirmação do comunicado não pode ser alterada';
  end if;
  if current_setting('app.ocorrencia_avulsa', true) is distinct from 'on' then
    raise exception 'A confirmação do comunicado só é gravada pela função';
  end if;
  return new;
end;
$$;

create trigger confirmacoes_ocorrencia_avulsa_guardar
  before insert or update or delete on public.confirmacoes_ocorrencia_avulsa
  for each row execute function public.guardar_confirmacao_ocorrencia_avulsa();

create function public.substituir_fotos_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_documento uuid,
  p_fotos text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  foto text;
  ordem integer := 0;
begin
  if p_fotos is null then
    return;
  end if;
  if coalesce(cardinality(p_fotos), 0) > 6 then
    raise exception 'A ocorrência avulsa aceita até 6 fotos';
  end if;
  if p_fotos is not null and (
    exists (select 1 from unnest(p_fotos) item where item is null)
    or (select count(distinct item) from unnest(p_fotos) item) <> cardinality(p_fotos)
  ) then
    raise exception 'A foto precisa ficar na pasta da ocorrência avulsa';
  end if;

  delete from public.fotos_ocorrencia_avulsa foto
  where foto.ocorrencia_avulsa_id = p_ocorrencia
    and foto.documento_id is not distinct from p_documento;

  foreach foto in array p_fotos loop
    ordem := ordem + 1;
    if not public.foto_ocorrencia_avulsa_valida(p_ocorrencia, foto) then
      raise exception 'A foto precisa ficar na pasta da ocorrência avulsa';
    end if;
    insert into public.fotos_ocorrencia_avulsa (ocorrencia_avulsa_id, documento_id, ordem, caminho)
    values (p_ocorrencia, p_documento, ordem, foto);
  end loop;
end;
$$;

create function public.criar_ocorrencia_avulsa(
  p_condominio uuid,
  p_contrato uuid,
  p_data date,
  p_observacoes text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  novo_id uuid;
  responsavel text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;
  if p_data is null then
    raise exception 'Informe a data';
  end if;

  perform 1 from public.condominios where id = p_condominio for share;
  if not found then
    raise exception 'Selecione o condomínio';
  end if;

  perform 1 from public.contratos
  where id = p_contrato
    and condominio_id = p_condominio
    and status = 'ativo'
  for share;
  if not found then
    raise exception 'Selecione um contrato ativo deste condomínio';
  end if;

  select nome into responsavel
  from public.usuarios
  where id = auth.uid()
    and perfil = 'admin'
    and ativo;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  insert into public.ocorrencias_avulsas (
    condominio_id, contrato_id, data_ocorrencia, observacoes, registrado_por, responsavel_nome
  ) values (
    p_condominio, p_contrato, p_data, public.texto_observacao_ocorrencia_avulsa(p_observacoes), auth.uid(), responsavel
  )
  returning id into novo_id;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo_id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.editar_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_data date,
  p_observacoes text,
  p_fotos text[] default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  atual public.ocorrencias_avulsas%rowtype;
  documento public.documentos_ocorrencia_avulsa%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;
  if p_data is null then
    raise exception 'Informe a data';
  end if;
  if public.ocorrencia_avulsa_fechada(p_ocorrencia) then
    raise exception 'O comunicado já foi enviado';
  end if;

  select * into atual from public.ocorrencias_avulsas where id = p_ocorrencia for update;
  if not found then
    raise exception 'Ocorrência avulsa não encontrada';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = atual.id
  order by ordem desc
  limit 1
  for update;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  update public.ocorrencias_avulsas
    set data_ocorrencia = p_data,
        observacoes = public.texto_observacao_ocorrencia_avulsa(p_observacoes)
    where id = atual.id;

  if found then
    update public.documentos_ocorrencia_avulsa
      set data_ocorrencia = p_data,
          observacoes = public.texto_observacao_ocorrencia_avulsa(p_observacoes),
          caminho = null,
          emitido_em = clock_timestamp(),
          emitido_por = auth.uid()
      where id = documento.id;

    update public.links_ocorrencia_avulsa
      set revogado_em = clock_timestamp(),
          revogado_por = auth.uid()
      where documento_id = documento.id
        and revogado_em is null;
  end if;

  if p_fotos is not null then
    perform public.substituir_fotos_ocorrencia_avulsa(
      atual.id,
      case when documento.id is null then null else documento.id end,
      p_fotos
    );
  end if;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.registrar_pdf_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_caminho text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual public.ocorrencias_avulsas%rowtype;
  documento public.documentos_ocorrencia_avulsa%rowtype;
  previsto text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;
  if public.ocorrencia_avulsa_fechada(p_ocorrencia) then
    raise exception 'O comunicado já foi enviado';
  end if;

  select * into atual from public.ocorrencias_avulsas where id = p_ocorrencia for update;
  if not found then
    raise exception 'Ocorrência avulsa não encontrada';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = atual.id
  order by ordem desc
  limit 1
  for update;

  previsto := public.caminho_pdf_ocorrencia_avulsa(atual.id);
  if p_caminho is distinct from previsto then
    raise exception 'O comunicado precisa usar o arquivo previsto';
  end if;

  if documento.id is not null
     and documento.caminho is not distinct from previsto
     and documento.observacoes = atual.observacoes
     and documento.data_ocorrencia = atual.data_ocorrencia then
    return documento.id;
  end if;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  if documento.id is null then
    insert into public.documentos_ocorrencia_avulsa (
      ocorrencia_avulsa_id, classe, ordem, data_ocorrencia, observacoes, caminho, emitido_por
    ) values (
      atual.id, 'original', 1, atual.data_ocorrencia, atual.observacoes, previsto, auth.uid()
    )
    returning * into documento;

    update public.fotos_ocorrencia_avulsa
      set documento_id = documento.id
      where ocorrencia_avulsa_id = atual.id
        and documento_id is null;
  else
    update public.documentos_ocorrencia_avulsa
      set data_ocorrencia = atual.data_ocorrencia,
          observacoes = atual.observacoes,
          caminho = previsto,
          emitido_em = clock_timestamp(),
          emitido_por = auth.uid()
      where id = documento.id
      returning * into documento;
  end if;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return documento.id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.corrigir_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_data date,
  p_observacoes text,
  p_caminho text,
  p_fotos text[] default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual public.ocorrencias_avulsas%rowtype;
  origem public.documentos_ocorrencia_avulsa%rowtype;
  novo public.documentos_ocorrencia_avulsa%rowtype;
  texto text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM registra a ocorrência avulsa';
  end if;
  if p_data is null then
    raise exception 'Informe a data';
  end if;
  if not public.ocorrencia_avulsa_fechada(p_ocorrencia) then
    raise exception 'A correção fica disponível depois do envio';
  end if;

  select * into atual from public.ocorrencias_avulsas where id = p_ocorrencia for update;
  if not found then
    raise exception 'Ocorrência avulsa não encontrada';
  end if;

  select * into origem
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = atual.id
  order by ordem desc
  limit 1
  for update;

  if p_caminho is distinct from public.caminho_pdf_ocorrencia_avulsa(atual.id) then
    raise exception 'O comunicado precisa usar o arquivo previsto';
  end if;

  texto := public.texto_observacao_ocorrencia_avulsa(p_observacoes);
  perform set_config('app.ocorrencia_avulsa', 'on', true);
  insert into public.documentos_ocorrencia_avulsa (
    ocorrencia_avulsa_id, classe, documento_origem_id, ordem, data_ocorrencia, observacoes, caminho, emitido_por
  ) values (
    atual.id, 'correcao', origem.id, origem.ordem + 1, p_data, texto, p_caminho, auth.uid()
  )
  returning * into novo;

  update public.ocorrencias_avulsas
    set data_ocorrencia = p_data,
        observacoes = texto
    where id = atual.id;

  if p_fotos is not null then
    perform public.substituir_fotos_ocorrencia_avulsa(atual.id, novo.id, p_fotos);
  end if;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo.id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.emitir_link_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_token_hash text,
  p_cifrado text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  atual public.ocorrencias_avulsas%rowtype;
  documento public.documentos_ocorrencia_avulsa%rowtype;
  destinatario jsonb;
  novo_id uuid;
  bruto text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM emite o link';
  end if;
  if p_token_hash is null or p_token_hash !~ '^sha256[$][A-Za-z0-9_-]{43}$' then
    raise exception 'A confirmação guarda somente o hash do token';
  end if;
  if p_cifrado is null or p_cifrado !~ '^v1[.][A-Za-z0-9_-]{60,200}$' or position('://' in p_cifrado) > 0 then
    raise exception 'O bloco cifrado do link é inválido';
  end if;
  if position(p_token_hash in p_cifrado) > 0 then
    raise exception 'O bloco cifrado do link é inválido';
  end if;

  select * into atual from public.ocorrencias_avulsas where id = p_ocorrencia for update;
  if not found then
    raise exception 'Ocorrência avulsa não encontrada';
  end if;

  select * into documento
  from public.documentos_ocorrencia_avulsa
  where ocorrencia_avulsa_id = atual.id
  order by ordem desc
  limit 1
  for update;
  if documento.id is null or documento.caminho is null then
    raise exception 'O comunicado ainda não tem PDF';
  end if;
  if documento.observacoes is distinct from atual.observacoes
     or documento.data_ocorrencia is distinct from atual.data_ocorrencia then
    raise exception 'Gere o comunicado de novo antes de enviar';
  end if;
  if exists (
    select 1 from public.confirmacoes_ocorrencia_avulsa
    where documento_id = documento.id
  ) then
    raise exception 'Este comunicado já foi confirmado';
  end if;

  destinatario := public.resolver_destinatario_confirmacao(atual.condominio_id);
  if destinatario is null then
    raise exception 'Não há responsável autorizado para receber o comprovante';
  end if;

  if destinatario->>'papel' = 'sindico' then
    select sindico.whatsapp into bruto
    from public.sindicos sindico
    where sindico.id = (destinatario->>'sindico_id')::uuid
      and sindico.condominio_id = atual.condominio_id
      and sindico.ativo;
  else
    select indicado.whatsapp into bruto
    from public.destinatarios_comprovante indicado
    where indicado.id = (destinatario->>'destinatario_id')::uuid
      and indicado.condominio_id = atual.condominio_id
      and indicado.ativo;
  end if;
  if public.telefone_whatsapp(bruto) is null then
    raise exception 'Informe o WhatsApp de quem recebe os comprovantes';
  end if;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  update public.links_ocorrencia_avulsa
    set revogado_em = clock_timestamp(),
        revogado_por = auth.uid()
    where documento_id = documento.id
      and revogado_em is null;

  insert into public.links_ocorrencia_avulsa (
    documento_id, token_hash, emitido_por,
    destinatario_id, sindico_destinatario_id, destinatario_papel, destinatario_nome
  ) values (
    documento.id,
    p_token_hash,
    auth.uid(),
    case when destinatario->>'papel' = 'sindico' then null else (destinatario->>'destinatario_id')::uuid end,
    case when destinatario->>'papel' = 'sindico' then (destinatario->>'sindico_id')::uuid else null end,
    destinatario->>'papel',
    destinatario->>'nome'
  )
  returning id into novo_id;

  insert into public.links_ocorrencia_avulsa_cifrado (link_id, token_hash, cifrado)
  values (novo_id, p_token_hash, p_cifrado);
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo_id;
exception
  when unique_violation then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise exception 'Este link já foi emitido';
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.registrar_comunicacao_ocorrencia_avulsa(
  p_ocorrencia uuid,
  p_acao text,
  p_referencia uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_documento uuid;
  link public.links_ocorrencia_avulsa%rowtype;
  origem public.comunicacoes_ocorrencia_avulsa%rowtype;
  novo_id uuid;
  v_classe text;
  v_whatsapp text;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM envia o comprovante';
  end if;

  select documento.id into v_documento
  from public.documentos_ocorrencia_avulsa documento
  where documento.ocorrencia_avulsa_id = p_ocorrencia
  order by documento.ordem desc
  limit 1;

  if p_acao = 'correcao' then
    select * into origem
    from public.comunicacoes_ocorrencia_avulsa
    where id = p_referencia
      and documento_id = v_documento
      and classe in ('envio', 'lembrete');
    if not found then
      raise exception 'Não há envio para corrigir';
    end if;

    perform set_config('app.ocorrencia_avulsa', 'on', true);
    insert into public.comunicacoes_ocorrencia_avulsa (
      documento_id, link_id, classe, referencia_id, registrado_por,
      destinatario_nome, destinatario_papel, whatsapp
    ) values (
      origem.documento_id, origem.link_id, 'correcao', origem.id, auth.uid(),
      origem.destinatario_nome, origem.destinatario_papel, origem.whatsapp
    )
    returning id into novo_id;
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    return novo_id;
  end if;

  if p_acao is distinct from 'confirmar' then
    raise exception 'Não foi possível registrar o envio';
  end if;

  select * into link
  from public.links_ocorrencia_avulsa
  where documento_id = v_documento
    and revogado_em is null;
  if not found then
    raise exception 'Não há link vigente para este comprovante';
  end if;
  if exists (
    select 1 from public.confirmacoes_ocorrencia_avulsa
    where documento_id = link.documento_id
  ) then
    raise exception 'Este comunicado já foi confirmado';
  end if;

  if link.destinatario_papel = 'sindico' then
    select public.telefone_whatsapp(sindico.whatsapp) into v_whatsapp
    from public.sindicos sindico
    where sindico.id = link.sindico_destinatario_id;
  else
    select public.telefone_whatsapp(indicado.whatsapp) into v_whatsapp
    from public.destinatarios_comprovante indicado
    where indicado.id = link.destinatario_id;
  end if;
  if v_whatsapp is null then
    raise exception 'Informe o WhatsApp de quem recebe os comprovantes';
  end if;

  if exists (
    select 1
    from public.comunicacoes_ocorrencia_avulsa envio
    where envio.link_id = link.id
      and envio.classe = 'envio'
      and not exists (
        select 1
        from public.comunicacoes_ocorrencia_avulsa correcao
        where correcao.referencia_id = envio.id
          and correcao.classe = 'correcao'
      )
  ) then
    v_classe := 'lembrete';
  else
    v_classe := 'envio';
  end if;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  insert into public.comunicacoes_ocorrencia_avulsa (
    documento_id, link_id, classe, registrado_por, destinatario_nome, destinatario_papel, whatsapp
  ) values (
    link.documento_id, link.id, v_classe, auth.uid(), link.destinatario_nome, link.destinatario_papel, v_whatsapp
  )
  returning id into novo_id;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo_id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.registrar_confirmacao_ocorrencia_avulsa(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  link public.links_ocorrencia_avulsa%rowtype;
  novo_id uuid;
  hash text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Informe o token do link';
  end if;

  hash := public.hash_token_confirmacao(p_token);
  if position(p_token in hash) > 0 or hash = p_token then
    raise exception 'A confirmação guarda somente o hash do token';
  end if;

  select * into link
  from public.links_ocorrencia_avulsa
  where token_hash = hash
    and revogado_em is null
  for update;
  if not found then
    raise exception 'Este link não está mais válido';
  end if;
  if exists (
    select 1 from public.confirmacoes_ocorrencia_avulsa
    where documento_id = link.documento_id
  ) then
    raise exception 'Este comunicado já tem confirmação';
  end if;

  perform set_config('app.ocorrencia_avulsa', 'on', true);
  insert into public.confirmacoes_ocorrencia_avulsa (
    documento_id, token_hash, destinatario_id, sindico_id, destinatario_papel, destinatario_nome
  ) values (
    link.documento_id, hash, link.destinatario_id, link.sindico_destinatario_id,
    link.destinatario_papel, link.destinatario_nome
  )
  returning id into novo_id;
  perform set_config('app.ocorrencia_avulsa', 'off', true);
  return novo_id;
exception
  when others then
    perform set_config('app.ocorrencia_avulsa', 'off', true);
    raise;
end;
$$;

create function public.historico_ocorrencia_avulsa(p_ocorrencia uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  documentos jsonb;
  fotos jsonb;
  envios jsonb;
  confirmacoes jsonb;
begin
  if not public.is_admin() then
    raise exception 'Somente o ADM consulta a ocorrência avulsa';
  end if;
  if not exists (select 1 from public.ocorrencias_avulsas where id = p_ocorrencia) then
    return null;
  end if;

  select coalesce(jsonb_agg(item.linha order by item.ordem), '[]'::jsonb)
    into documentos
  from (
    select documento.ordem,
           jsonb_build_object(
             'id', documento.id,
             'classe', documento.classe,
             'ordem', documento.ordem,
             'data', documento.data_ocorrencia,
             'observacoes', documento.observacoes,
             'caminho', documento.caminho,
             'emitido_em', documento.emitido_em
           ) as linha
    from public.documentos_ocorrencia_avulsa documento
    where documento.ocorrencia_avulsa_id = p_ocorrencia
  ) item;

  select coalesce(jsonb_agg(item.linha order by item.ordem), '[]'::jsonb)
    into fotos
  from (
    select foto.ordem,
           jsonb_build_object(
             'documento_id', foto.documento_id,
             'ordem', foto.ordem,
             'caminho', foto.caminho
           ) as linha
    from public.fotos_ocorrencia_avulsa foto
    where foto.ocorrencia_avulsa_id = p_ocorrencia
  ) item;

  select coalesce(jsonb_agg(item.linha order by item.registrado_em), '[]'::jsonb)
    into envios
  from (
    select comunicacao.registrado_em,
           jsonb_build_object(
             'id', comunicacao.id,
             'documento_id', comunicacao.documento_id,
             'classe', comunicacao.classe,
             'registrado_em', comunicacao.registrado_em,
             'responsavel', usuario.nome,
             'destinatario_nome', comunicacao.destinatario_nome,
             'destinatario_papel', comunicacao.destinatario_papel
           ) as linha
    from public.comunicacoes_ocorrencia_avulsa comunicacao
    join public.documentos_ocorrencia_avulsa documento on documento.id = comunicacao.documento_id
    join public.usuarios usuario on usuario.id = comunicacao.registrado_por
    where documento.ocorrencia_avulsa_id = p_ocorrencia
  ) item;

  select coalesce(jsonb_agg(item.linha order by item.confirmado_em), '[]'::jsonb)
    into confirmacoes
  from (
    select confirmacao.confirmado_em,
           jsonb_build_object(
             'documento_id', confirmacao.documento_id,
             'confirmado_em', confirmacao.confirmado_em,
             'destinatario_nome', confirmacao.destinatario_nome,
             'destinatario_papel', confirmacao.destinatario_papel,
             'meio', confirmacao.meio
           ) as linha
    from public.confirmacoes_ocorrencia_avulsa confirmacao
    join public.documentos_ocorrencia_avulsa documento on documento.id = confirmacao.documento_id
    where documento.ocorrencia_avulsa_id = p_ocorrencia
  ) item;

  return jsonb_build_object(
    'documentos', documentos,
    'fotos', fotos,
    'envios', envios,
    'confirmacoes', confirmacoes
  );
end;
$$;

revoke all on function public.limite_observacao_ocorrencia_avulsa() from public, anon;
revoke all on function public.texto_observacao_ocorrencia_avulsa(text) from public, anon, authenticated;
revoke all on function public.caminho_comunicado_ocorrencia_avulsa(uuid, integer) from public, anon, authenticated;
revoke all on function public.foto_ocorrencia_avulsa_valida(uuid, text) from public, anon, authenticated;
revoke all on function public.documento_avulso_fechado(uuid) from public, anon, authenticated;
revoke all on function public.ocorrencia_avulsa_fechada(uuid) from public, anon, authenticated;
revoke all on function public.caminho_pdf_ocorrencia_avulsa(uuid) from public, anon;
revoke all on function public.guardar_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_documento_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_foto_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_link_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_cifrado_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_comunicacao_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.guardar_confirmacao_ocorrencia_avulsa() from public, anon, authenticated;
revoke all on function public.substituir_fotos_ocorrencia_avulsa(uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text) from public, anon;
revoke all on function public.editar_ocorrencia_avulsa(uuid, date, text, text[]) from public, anon;
revoke all on function public.registrar_pdf_ocorrencia_avulsa(uuid, text) from public, anon;
revoke all on function public.corrigir_ocorrencia_avulsa(uuid, date, text, text, text[]) from public, anon;
revoke all on function public.emitir_link_ocorrencia_avulsa(uuid, text, text) from public, anon;
revoke all on function public.registrar_comunicacao_ocorrencia_avulsa(uuid, text, uuid) from public, anon;
revoke all on function public.registrar_confirmacao_ocorrencia_avulsa(text) from public, anon, authenticated;
revoke all on function public.historico_ocorrencia_avulsa(uuid) from public, anon;

grant execute on function public.limite_observacao_ocorrencia_avulsa() to authenticated;
grant execute on function public.caminho_pdf_ocorrencia_avulsa(uuid) to authenticated;
grant execute on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text) to authenticated;
grant execute on function public.editar_ocorrencia_avulsa(uuid, date, text, text[]) to authenticated;
grant execute on function public.registrar_pdf_ocorrencia_avulsa(uuid, text) to authenticated;
grant execute on function public.corrigir_ocorrencia_avulsa(uuid, date, text, text, text[]) to authenticated;
grant execute on function public.emitir_link_ocorrencia_avulsa(uuid, text, text) to authenticated;
grant execute on function public.registrar_comunicacao_ocorrencia_avulsa(uuid, text, uuid) to authenticated;
grant execute on function public.historico_ocorrencia_avulsa(uuid) to authenticated;

alter table public.ocorrencias_avulsas enable row level security;
alter table public.ocorrencias_avulsas force row level security;
alter table public.documentos_ocorrencia_avulsa enable row level security;
alter table public.documentos_ocorrencia_avulsa force row level security;
alter table public.fotos_ocorrencia_avulsa enable row level security;
alter table public.fotos_ocorrencia_avulsa force row level security;
alter table public.links_ocorrencia_avulsa enable row level security;
alter table public.links_ocorrencia_avulsa force row level security;
alter table public.links_ocorrencia_avulsa_cifrado enable row level security;
alter table public.links_ocorrencia_avulsa_cifrado force row level security;
alter table public.comunicacoes_ocorrencia_avulsa enable row level security;
alter table public.comunicacoes_ocorrencia_avulsa force row level security;
alter table public.confirmacoes_ocorrencia_avulsa enable row level security;
alter table public.confirmacoes_ocorrencia_avulsa force row level security;

revoke all on table public.ocorrencias_avulsas from public, anon, authenticated;
revoke all on table public.documentos_ocorrencia_avulsa from public, anon, authenticated;
revoke all on table public.fotos_ocorrencia_avulsa from public, anon, authenticated;
revoke all on table public.links_ocorrencia_avulsa from public, anon, authenticated;
revoke all on table public.links_ocorrencia_avulsa_cifrado from public, anon, authenticated;
revoke all on table public.comunicacoes_ocorrencia_avulsa from public, anon, authenticated;
revoke all on table public.confirmacoes_ocorrencia_avulsa from public, anon, authenticated;

grant select on table public.ocorrencias_avulsas to authenticated;
grant select on table public.documentos_ocorrencia_avulsa to authenticated;
grant select on table public.fotos_ocorrencia_avulsa to authenticated;

create policy admin_le on public.ocorrencias_avulsas
  for select to authenticated
  using (public.is_admin());

create policy admin_le on public.documentos_ocorrencia_avulsa
  for select to authenticated
  using (public.is_admin());

create policy admin_le on public.fotos_ocorrencia_avulsa
  for select to authenticated
  using (public.is_admin());

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.registrar_confirmacao_ocorrencia_avulsa(text) to service_role;
    grant execute on function public.criar_ocorrencia_avulsa(uuid, uuid, date, text) to service_role;
    grant execute on function public.editar_ocorrencia_avulsa(uuid, date, text, text[]) to service_role;
    grant execute on function public.registrar_pdf_ocorrencia_avulsa(uuid, text) to service_role;
    grant execute on function public.corrigir_ocorrencia_avulsa(uuid, date, text, text, text[]) to service_role;
    grant execute on function public.emitir_link_ocorrencia_avulsa(uuid, text, text) to service_role;
    grant execute on function public.registrar_comunicacao_ocorrencia_avulsa(uuid, text, uuid) to service_role;
    grant execute on function public.historico_ocorrencia_avulsa(uuid) to service_role;
  end if;
end $$;
