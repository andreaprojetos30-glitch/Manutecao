import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { textoSalvo } from './cadastros.ts'
import {
  agruparManutencoesPorMes,
  areaManutencoes,
  dataHoraHumana,
  filtroPrestadorVisita,
  filtroStatusVisita,
  mensagemManutencao,
  periodoVisitas,
  fraseManutencaoPdf,
  ordenarManutencoes,
  rotuloManutencao,
  textoHistoricoExecucao,
  textoLiberacaoAgenda,
  textoRegistroAnterior,
  textoManutencoes,
  validarAvulsa,
  identificacaoCancelamento,
  podeCancelarAdministrativamente,
  validarCancelamento,
  validarCancelamentoAdministrativo,
  validarReagendamento,
  validarTrocaPrestador,
  visitaAtrasada,
} from './manutencoes.ts'

const matriz = '00000000-0000-4000-8000-000000000040'
const condo = '00000000-0000-4000-8000-000000000010'
const prestador = '00000000-0000-4000-8000-000000000030'

test('rótulos da agenda separam preventiva e avulsa', () => {
  assert.equal(rotuloManutencao('preventiva', 2, 5), 'Visita 2/5')
  assert.equal(fraseManutencaoPdf('preventiva', 7, 12, '2026-10-10'), 'MANUTENÇÃO 7 DE 12 — REALIZADA EM 10/10/2026')
  assert.equal(fraseManutencaoPdf('avulsa', null, null, '2026-10-10'), null)
  assert.equal(fraseManutencaoPdf('corretiva', null, 12, '2026-10-10'), null)
  assert.match(textoRegistroAnterior(), /anterior à implantação/)
  assert.equal(rotuloManutencao('avulsa', null, null), 'Manutenção Avulsa')
  assert.equal(rotuloManutencao('avulsa', 1, 5), 'Manutenção Avulsa')
  assert.equal(/[0-9a-f]{8}-[0-9a-f]{4}/i.test(rotuloManutencao('preventiva', 1, 5)), false)
  assert.equal(textoManutencoes(1), '1 manutenção')
  assert.equal(textoManutencoes(5), '5 manutenções')
  assert.equal(visitaAtrasada('programada', '2026-10-01', '2026-10-09'), true)
  assert.equal(visitaAtrasada('programada', '2026-10-09', '2026-10-09'), false)
  assert.equal(visitaAtrasada('realizada', '2026-10-01', '2026-10-09'), false)
})

test('filtros e reagendamento não aceitam data inválida nem a mesma data', () => {
  assert.equal(filtroStatusVisita(undefined), 'todos')
  assert.equal(filtroStatusVisita('programada'), 'programada')
  assert.equal(filtroStatusVisita('avulsa'), 'todos')
  assert.equal(filtroPrestadorVisita(undefined), 'todos')
  assert.equal(filtroPrestadorVisita('sem'), 'sem')
  assert.equal(filtroPrestadorVisita(prestador), prestador)
  assert.equal(periodoVisitas('2026-10-01', '2026-10-09').erro, null)
  assert.match(periodoVisitas('2026-10-09', '2026-10-01').erro ?? '', /anterior ou igual/)
  assert.equal(validarReagendamento('2026-11-02', '2026-10-14'), null)
  assert.match(validarReagendamento('2026-10-14', '2026-10-14') ?? '', /diferente/)
  assert.match(validarReagendamento('', '2026-10-14') ?? '', /Informe a data/)
  assert.match(mensagemManutencao('Somente o ADM pode reagendar'), /ADM pode reagendar/)
  assert.match(mensagemManutencao('Somente o ADM pode excluir uma manutenção avulsa'), /ADM pode excluir/)
  assert.match(mensagemManutencao('Manutenção preventiva do contrato não pode ser excluída'), /preventiva/)
  assert.match(mensagemManutencao('Visita preventiva do contrato não pode ser cancelada'), /não pode ser cancelada/)
  assert.match(mensagemManutencao('Somente manutenção avulsa pode ser cancelada'), /avulsa pode ser cancelada/)
  assert.match(mensagemManutencao('A execução ainda não foi liberada'), /ainda não foi liberada/)
  assert.match(mensagemManutencao('Somente o ADM libera a execução'), /ADM libera a execução/)
  assert.match(mensagemManutencao('Somente o ADM retira a liberação'), /ADM retira a liberação/)
  assert.match(mensagemManutencao('Somente o ADM troca o prestador'), /ADM troca o prestador/)
  assert.match(mensagemManutencao('Só é possível retirar a liberação de uma visita programada'), /visita programada/)
  assert.match(mensagemManutencao('A troca de prestador só ocorre pelo botão da ficha'), /botão da ficha/)
  assert.match(textoSalvo('execucao') ?? '', /Execução liberada/)
  assert.match(textoSalvo('execucao-retirada') ?? '', /Liberação retirada/)
  assert.match(textoSalvo('prestador') ?? '', /Prestador desta manutenção alterado/)
  assert.equal(textoLiberacaoAgenda('programada', false, true), 'Liberada ao prestador')
  assert.equal(textoLiberacaoAgenda('programada', false, false), 'Não liberada')
  assert.equal(textoLiberacaoAgenda('em_execucao', false, true), null)
  assert.equal(textoLiberacaoAgenda('programada', true, false), null)
  assert.equal(textoHistoricoExecucao('liberacao', null, 'Paulo'), 'Liberação da execução')
  assert.equal(textoHistoricoExecucao('retirada', 'Paulo', null), 'Retirada da liberação')
  assert.equal(textoHistoricoExecucao('troca_prestador', 'Paulo', 'Outro'), 'Prestador: Paulo → Outro')
  assert.equal(validarTrocaPrestador('', prestador).erro, 'Selecione o prestador.')
  assert.equal(validarTrocaPrestador(prestador, prestador).erro, 'Selecione outro prestador.')
  assert.equal(validarTrocaPrestador('00000000-0000-4000-8000-000000000031', prestador).prestadorId, '00000000-0000-4000-8000-000000000031')
  assert.equal(validarCancelamento('preventiva', 'programada'), 'Visita preventiva do contrato não pode ser cancelada.')
  assert.equal(validarCancelamento('corretiva', 'programada'), 'Somente manutenção avulsa pode ser cancelada.')
  assert.equal(validarCancelamento('corretiva_complementar', 'programada'), 'Somente manutenção avulsa pode ser cancelada.')
  assert.equal(validarCancelamento('avulsa', 'programada'), null)
  assert.equal(validarCancelamento('avulsa', 'em_execucao'), null)
  assert.equal(validarCancelamento('avulsa', 'realizada'), 'Visita já encerrada.')
  assert.equal(validarCancelamento('avulsa', 'cancelada'), 'Esta manutenção já está cancelada.')
  assert.equal(podeCancelarAdministrativamente('preventiva', 'realizada', false), true)
  assert.equal(podeCancelarAdministrativamente('corretiva', 'programada', false), true)
  assert.equal(podeCancelarAdministrativamente('avulsa', 'programada', false), false)
  assert.equal(podeCancelarAdministrativamente('preventiva', 'cancelada', false), false)
  assert.equal(podeCancelarAdministrativamente('preventiva', 'programada', true), false)
  assert.equal(validarCancelamentoAdministrativo('preventiva', 'realizada', false, ''), 'Informe a justificativa do cancelamento.')
  assert.equal(validarCancelamentoAdministrativo('corretiva', 'realizada', false, 'Lançada por engano.'), null)
  assert.equal(validarCancelamentoAdministrativo('avulsa', 'programada', false, 'Motivo'), 'O cancelamento da manutenção avulsa permanece no fluxo já existente.')
  assert.match(identificacaoCancelamento('preventiva', 12, 36, 'Residencial Teste', '2026-12-14'), /Visita 12\/36/)
  assert.match(textoSalvo('cancelada') ?? '', /histórico foi preservado/)
  assert.match(mensagemManutencao('Manutenção já iniciada não pode ser excluída'), /já iniciada/)
  assert.match(dataHoraHumana('2026-10-09T15:30:00.000Z'), /09\/10\/2026/)
})

test('a agenda do ADM ordena por prioridade operacional', () => {
  const hoje = '2026-11-22'
  const item = (
    id: string,
    status: string,
    data: string,
    realizada: string | null = null,
    registro = false,
  ) => ({
    id,
    status,
    data_programada_atual: data,
    data_realizada: realizada,
    registro_anterior: registro,
  })
  const linhas = [
    item('realizada-antiga', 'realizada', '2026-10-01', '2026-10-02'),
    item('realizada-nova', 'realizada', '2026-11-20', '2026-11-20'),
    item('cancelada', 'cancelada', '2026-11-21'),
    item('futura', 'programada', '2026-11-30'),
    item('hoje', 'programada', '2026-11-22'),
    item('atrasada-recente', 'programada', '2026-11-10'),
    item('atrasada-antiga', 'programada', '2026-11-01'),
    item('andamento', 'em_execucao', '2026-11-18'),
    item('andamento-antigo', 'em_execucao', '2026-10-20'),
    item('registro-programado', 'programada', '2026-10-01', '2026-10-01', true),
    item('admin-nova', 'aguardando_administracao', '2026-11-15', '2026-11-21'),
    item('admin-antiga', 'aguardando_administracao', '2026-11-05', '2026-11-12'),
    item('registro', 'realizada', '2026-01-01', '2026-11-18', true),
  ]
  const ordem = ordenarManutencoes(linhas, hoje).map((linha) => linha.id)

  assert.deepEqual(ordem, [
    'admin-antiga',
    'admin-nova',
    'atrasada-antiga',
    'atrasada-recente',
    'registro-programado',
    'andamento-antigo',
    'andamento',
    'hoje',
    'futura',
    'realizada-nova',
    'registro',
    'realizada-antiga',
    'cancelada',
  ])
  assert.deepEqual(linhas.map((linha) => linha.id)[0], 'realizada-antiga')
  assert.equal(linhas.length, 13)
})

test('avulsa exige condomínio, data, prestador e equipamentos da lista', () => {
  const valido = validarAvulsa({ condominioId: condo, data: '2026-11-02', prestadorId: prestador, matrizes: [matriz] })
  assert.equal(valido.erro, null)
  assert.equal(validarAvulsa({ condominioId: '', data: '2026-11-02', prestadorId: prestador, matrizes: [matriz] }).erro, 'Selecione o condomínio.')
  assert.equal(validarAvulsa({ condominioId: condo, data: '', prestadorId: prestador, matrizes: [matriz] }).erro, 'Informe a data.')
  assert.equal(validarAvulsa({ condominioId: condo, data: '2026-11-02', prestadorId: '', matrizes: [matriz] }).erro, 'Selecione o prestador.')
  assert.equal(validarAvulsa({ condominioId: condo, data: '2026-11-02', prestadorId: prestador, matrizes: [] }).erro, 'Selecione ao menos um equipamento.')
  const tela = fs.readFileSync('app/adm/manutencoes/page.tsx', 'utf8')
  const avulsa = fs.readFileSync('app/adm/manutencoes/FormNovaManutencao.tsx', 'utf8')
  const detalhe = fs.readFileSync('app/adm/manutencoes/[id]/page.tsx', 'utf8')
  const inicio = fs.readFileSync('app/adm/page.tsx', 'utf8')
  assert.equal(tela.includes('Nova manutenção'), true)
  assert.equal(tela.includes('Atrasada'), true)
  assert.ok(avulsa.indexOf('name="tipo"') < avulsa.indexOf('name="condominio_id"'))
  assert.ok(avulsa.includes('<option value="avulsa">Manutenção avulsa</option>'))
  assert.ok(avulsa.includes('<option value="corretiva">Manutenção corretiva</option>'))
  assert.equal(avulsa.includes('Visita '), false)
  assert.equal(avulsa.includes('type="checkbox"'), true)
  assert.equal(detalhe.includes('As demais datas permanecem'), true)
  assert.equal(detalhe.includes('Histórico de reagendamentos'), true)
  assert.equal(detalhe.includes('Retirar liberação'), true)
  assert.equal(detalhe.includes('Trocar prestador'), true)
  assert.equal(detalhe.includes('Histórico da execução'), true)
  assert.equal(detalhe.includes('O prestador padrão do contrato e as demais visitas permanecem.'), true)
  assert.equal(tela.includes('textoLiberacaoAgenda'), true)
  assert.equal(tela.includes('marca-liberacao'), true)
  assert.equal(tela.includes('rotuloStatusVisita'), true)
  assert.equal(detalhe.includes('Cancelar manutenção'), true)
  assert.equal(detalhe.includes('Excluir manutenção'), true)
  assert.equal(detalhe.includes('Confirmo a exclusão desta manutenção avulsa'), true)
  assert.equal(detalhe.includes('Confirmo o cancelamento desta manutenção avulsa'), true)
  assert.equal(detalhe.includes("visita.tipo === 'avulsa' && visita.status === 'programada'"), true)
  assert.equal(detalhe.includes("visita.tipo === 'avulsa' && (visita.status === 'programada' || visita.status === 'em_execucao')"), true)
  assert.equal(detalhe.includes('cancelarManutencaoAvulsa'), true)
  assert.equal(detalhe.includes('podeCancelarAdministrativamente'), true)
  const janela = fs.readFileSync('app/adm/manutencoes/CancelarManutencaoAdm.tsx', 'utf8')
  assert.equal(janela.includes('Confirmar cancelamento'), true)
  assert.equal(janela.includes('Voltar'), true)
  assert.equal(janela.includes('justificativa'), true)
  assert.equal(janela.includes('O registro será cancelado, mas o histórico será preservado.'), true)
  assert.equal(inicio.includes('/adm/manutencoes'), true)
})


test('programação agrupa pela data atual e finalizadas pela realização', () => {
  const programada = { id: 'p', status: 'programada', data_programada_atual: '2027-01-03', data_programada_original: '2026-12-30' }
  const aguardando = { id: 'a', status: 'aguardando_administracao', data_programada_atual: '2026-12-01', data_realizada: '2027-01-01' }
  const realizada = { id: 'r', status: 'realizada', data_programada_atual: '2026-12-28', data_realizada: '2027-01-02' }
  const anterior = { id: 'h', status: 'realizada', registro_anterior: true, data_programada_atual: '2026-12-20', data_realizada: '2026-11-06' }
  const cancelada = { id: 'c', status: 'cancelada', data_programada_atual: '2026-12-20' }
  const visitas = [programada, aguardando, realizada, anterior, cancelada]
  const grupos = (area: 'programacao' | 'finalizadas', ordem: 'crescente' | 'decrescente') =>
    agruparManutencoesPorMes(visitas.filter((visita) => areaManutencoes(visita.status) === area), ordem)
      .map(({ titulo, visitas }) => [titulo, visitas.map((visita) => visita.id)])
  assert.deepEqual(grupos('programacao', 'crescente'), [['Dezembro de 2026', ['a']], ['Janeiro de 2027', ['p']]])
  assert.deepEqual(grupos('finalizadas', 'decrescente'), [['Janeiro de 2027', ['r']], ['Dezembro de 2026', ['c']], ['Novembro de 2026', ['h']]])
})
