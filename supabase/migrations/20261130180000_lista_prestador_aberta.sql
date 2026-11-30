-- ELEVA Manutenção — o celular só lê a manutenção que o prestador ainda pode executar.
-- Programada, inclusive atrasada, e em execução permanecem. Realizada, cancelada
-- e aguardando administração saem da leitura do prestador, da ficha direta e das
-- consultas que dependem dessa leitura: itens, ocorrências, condomínio e foto.
-- A finalização e o comprovante continuam nas funções de segurança, que leem a
-- visita pelo dono do banco e não por esta política.
-- O ADM permanece com a política integral. Esta migration não altera dados.

drop policy if exists prestador_le_visita on public.manutencoes;
create policy prestador_le_visita on public.manutencoes
  for select to authenticated
  using (
    public.is_prestador()
    and prestador_id = public.prestador_id_atual()
    and registro_anterior is not true
    and execucao_liberada_em is not null
    and status in ('programada', 'em_execucao')
  );
