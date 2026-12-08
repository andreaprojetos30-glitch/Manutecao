begin;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  condominio uuid := '00000000-0000-4000-8000-000000000010';
  contrato uuid := '00000000-0000-4000-8000-000000000020';
  prestador uuid := '00000000-0000-4000-8000-000000000030';
  equipamento uuid := '00000000-0000-4000-8000-000000000050';
  alheio uuid := '00000000-0000-4000-8000-000000000053';
  data_visita date := '2027-01-12';
  nova uuid;
  total_preventivas integer;
begin
  select count(*) into total_preventivas
  from public.manutencoes where contrato_id = contrato and tipo = 'preventiva';

  perform public._teste_recusa(format(
    'select public.criar_manutencao_corretiva(%L,%L,%L,%L,%L)',
    condominio, contrato, data_visita, prestador, array[equipamento, alheio]
  ), 'Selecione os equipamentos ativos do contrato');
  perform public._exige(
    not exists (select 1 from public.manutencoes where contrato_id = contrato and data_programada_atual = data_visita),
    'equipamento de outro contrato impede gravacao parcial'
  );

  nova := public.criar_manutencao_corretiva(condominio, contrato, data_visita, prestador, array[equipamento]);
  perform public._exige(
    exists (select 1 from public.manutencoes
            where id = nova and tipo = 'corretiva' and origem = 'manual' and status = 'programada'
              and contrato_id = contrato and numero_visita is null and execucao_liberada_em is null),
    'corretiva nasce programada, sem numero de preventiva nem liberacao'
  );
  perform public._exige(
    exists (select 1 from public.itens_manutencao
            where manutencao_id = nova and equipamento_contrato_id = equipamento and resultado = 'pendente'),
    'corretiva cria checklist do equipamento contratado'
  );
  perform public._exige(
    (select count(*) from public.manutencoes where contrato_id = contrato and tipo = 'preventiva') = total_preventivas,
    'corretiva preserva a programacao das preventivas'
  );

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  perform public._teste_recusa(format(
    'select public.criar_manutencao_corretiva(%L,%L,%L,%L,%L)',
    condominio, contrato, data_visita, prestador, array[equipamento]
  ), 'Somente o ADM cria manutenção corretiva');
end;
$$;

rollback;
