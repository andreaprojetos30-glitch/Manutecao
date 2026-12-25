import { dataHumana, idValido } from '@/lib/cadastros'
import { dataValida, rotuloVisita } from '@/lib/contratos'

export const STATUS_VISITA = ['programada', 'em_execucao', 'aguardando_administracao', 'realizada', 'cancelada'] as const

export type StatusVisita = (typeof STATUS_VISITA)[number]

export type FiltroStatusVisita = StatusVisita | 'todos'

export type FiltroPrestador = 'todos' | 'sem' | string

export function filtroStatusVisita(valor: string | undefined): FiltroStatusVisita {
  if (valor && STATUS_VISITA.includes(valor as StatusVisita)) return valor as StatusVisita
  return 'todos'
}

export function filtroPrestadorVisita(valor: string | undefined): FiltroPrestador {
  if (valor === 'sem') return 'sem'
  if (valor && idValido(valor)) return valor
  return 'todos'
}

export function periodoVisitas(de: string | undefined, ate: string | undefined) {
  const inicio = (de ?? '').trim()
  const fim = (ate ?? '').trim()
  if (inicio && !dataValida(inicio)) return { erro: 'Informe a data inicial.', inicio: '', fim: '' }
  if (fim && !dataValida(fim)) return { erro: 'Informe a data final.', inicio: '', fim: '' }
  if (inicio && fim && inicio > fim) return { erro: 'A data inicial precisa ser anterior ou igual à final.', inicio, fim }
  return { erro: null, inicio, fim }
}

export function visitaAtrasada(status: string, data: string, hoje: string) {
  return status === 'programada' && data.slice(0, 10) < hoje
}

export function textoLiberacaoAgenda(status: string, registroAnterior: boolean, liberada: boolean) {
  if (registroAnterior || status !== 'programada') return null
  return liberada ? 'Liberada ao prestador' : 'Não liberada'
}

export function validarTrocaPrestador(prestadorId: string, atualId: string | null) {
  const id = prestadorId.trim()
  if (!idValido(id)) return { erro: 'Selecione o prestador.', prestadorId: null as string | null }
  if (atualId && id === atualId) return { erro: 'Selecione outro prestador.', prestadorId: null }
  return { erro: null, prestadorId: id }
}

export function textoHistoricoExecucao(acao: string, anterior: string | null, novo: string | null) {
  if (acao === 'liberacao') return 'Liberação da execução'
  if (acao === 'retirada') return 'Retirada da liberação'
  const de = anterior?.trim() || 'Sem prestador'
  const para = novo?.trim() || 'Sem prestador'
  if (acao === 'troca_prestador') return `Prestador: ${de} → ${para}`
  return 'Registro da execução'
}

export type ItemOrdemManutencao = {
  id: string
  status: string
  data_programada_atual: string
  data_realizada?: string | null
  registro_anterior?: boolean
}

function dataExibida(item: ItemOrdemManutencao) {
  if (item.registro_anterior && item.data_realizada) return item.data_realizada.slice(0, 10)
  return item.data_programada_atual.slice(0, 10)
}

function faixaManutencao(status: string) {
  if (status === 'aguardando_administracao') return 0
  if (status === 'programada' || status === 'em_execucao') return 1
  if (status === 'realizada') return 2
  return 3
}

export function ordenarManutencoes<T extends ItemOrdemManutencao>(linhas: readonly T[], hoje: string) {
  return [...linhas].sort((a, b) => {
    const faixa = faixaManutencao(a.status) - faixaManutencao(b.status)
    if (faixa !== 0) return faixa

    const grupo = faixaManutencao(a.status)
    if (grupo === 1) {
      const atraso = Number(pendenteAtrasada(b, hoje)) - Number(pendenteAtrasada(a, hoje))
      if (atraso !== 0) return atraso
    }

    const dataA = dataExibida(a)
    const dataB = dataExibida(b)
    const data = grupo >= 2 ? dataB.localeCompare(dataA) : dataA.localeCompare(dataB)
    if (data !== 0) return data
    return a.id.localeCompare(b.id)
  })
}

function pendenteAtrasada(item: ItemOrdemManutencao, hoje: string) {
  return item.registro_anterior !== true && visitaAtrasada(item.status, item.data_programada_atual, hoje)
}

export type AreaManutencoes = 'programacao' | 'finalizadas'

export function areaManutencoes(status: string): AreaManutencoes {
  return status === 'realizada' || status === 'cancelada' ? 'finalizadas' : 'programacao'
}

export function dataDaAgenda(item: ItemOrdemManutencao) {
  return item.status === 'realizada' ? item.data_realizada ?? dataExibida(item) : dataExibida(item)
}

const mesDaAgenda = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function agruparManutencoesPorMes<T extends ItemOrdemManutencao>(
  linhas: readonly T[],
  ordem: 'crescente' | 'decrescente',
) {
  const meses = new Map<string, T[]>()
  for (const linha of linhas) {
    const mes = dataDaAgenda(linha).slice(0, 7)
    const grupo = meses.get(mes)
    if (grupo) grupo.push(linha)
    else meses.set(mes, [linha])
  }
  return [...meses].sort(([a], [b]) => ordem === 'crescente' ? a.localeCompare(b) : b.localeCompare(a))
    .map(([mes, visitas]) => {
      const titulo = mesDaAgenda.format(new Date(`${mes}-01T00:00:00Z`))
      return {
        mes,
        titulo: titulo[0].toUpperCase() + titulo.slice(1),
        visitas: ordem === 'crescente' ? visitas : visitas.sort((a, b) => dataDaAgenda(b).localeCompare(dataDaAgenda(a))),
      }
    })
}

export function fraseManutencaoPdf(tipo: string, numero: number | null, total: number | null, dataRealizada: string | null) {
  if (tipo !== 'preventiva' || !numero || numero < 1 || !total || total < 1) return null
  const data = dataHumana(dataRealizada)
  if (!data) return null
  return `MANUTENÇÃO ${numero} DE ${total} — REALIZADA EM ${data}`
}

export function textoRegistroAnterior() {
  return 'Registro administrativo anterior à implantação. Sem checklist, foto ou ocorrência.'
}

export function rotuloManutencao(tipo: string, numero: number | null, total: number | null) {
  if (tipo === 'avulsa') return 'Manutenção Avulsa'
  if (tipo === 'preventiva' && numero && total && numero > 0 && total > 0) return rotuloVisita(numero, total)
  if (tipo === 'corretiva') return 'Corretiva'
  if (tipo === 'corretiva_complementar') return 'Corretiva complementar'
  return 'Manutenção'
}

export function textoManutencoes(total: number) {
  if (total === 1) return '1 manutenção'
  return `${total} manutenções`
}

export function dataHoraHumana(iso: string | null | undefined) {
  if (!iso) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(data)
}

export function validarReagendamento(data: string, atual: string) {
  if (!dataValida(data)) return 'Informe a data.'
  if (data === atual.slice(0, 10)) return 'Informe uma data diferente da atual.'
  return null
}

export function validarCancelamento(tipo: string, status: string) {
  if (tipo === 'preventiva') return 'Visita preventiva do contrato não pode ser cancelada.'
  if (tipo !== 'avulsa') return 'Somente manutenção avulsa pode ser cancelada.'
  if (status === 'cancelada') return 'Esta manutenção já está cancelada.'
  if (status === 'realizada' || status === 'aguardando_administracao') {
    return 'Visita já encerrada.'
  }
  if (status !== 'programada' && status !== 'em_execucao') return 'Somente manutenção avulsa pode ser cancelada.'
  return null
}

export const LIMITE_JUSTIFICATIVA_CANCELAMENTO = 400

export function podeCancelarAdministrativamente(tipo: string, status: string, registroAnterior: boolean) {
  if (registroAnterior) return false
  if (tipo !== 'preventiva' && tipo !== 'corretiva') return false
  return status !== 'cancelada'
}

export function validarCancelamentoAdministrativo(
  tipo: string,
  status: string,
  registroAnterior: boolean,
  justificativa: string,
) {
  if (status === 'cancelada') return 'Esta manutenção já está cancelada.'
  if (registroAnterior) return 'Registro anterior não pode ser cancelado.'
  if (tipo === 'avulsa') return 'O cancelamento da manutenção avulsa permanece no fluxo já existente.'
  if (tipo === 'corretiva_complementar') return 'Retorno complementar não pode ser cancelado.'
  if (tipo !== 'preventiva' && tipo !== 'corretiva') {
    return 'Somente manutenção preventiva ou corretiva pode ser cancelada por este fluxo.'
  }
  const texto = justificativa.replace(/\s+/g, ' ').trim()
  if (!texto) return 'Informe a justificativa do cancelamento.'
  if (texto.length > LIMITE_JUSTIFICATIVA_CANCELAMENTO) {
    return 'A justificativa do cancelamento precisa caber em 400 caracteres.'
  }
  return null
}

export function identificacaoCancelamento(
  tipo: string,
  numero: number | null,
  total: number | null,
  condominio: string,
  data: string,
) {
  return `${rotuloManutencao(tipo, numero, total)} · ${condominio} · ${dataHumana(data)}`
}

export function validarAvulsa(input: { condominioId: string; data: string; prestadorId: string; matrizes: string[] }) {
  if (!idValido(input.condominioId)) return { erro: 'Selecione o condomínio.', dados: null }
  if (!dataValida(input.data)) return { erro: 'Informe a data.', dados: null }
  if (!idValido(input.prestadorId)) return { erro: 'Selecione o prestador.', dados: null }
  if (input.matrizes.length === 0) return { erro: 'Selecione ao menos um equipamento.', dados: null }
  const vistos = new Set<string>()
  for (const matrizId of input.matrizes) {
    if (!idValido(matrizId) || vistos.has(matrizId)) return { erro: 'Selecione um equipamento da lista.', dados: null }
    vistos.add(matrizId)
  }
  return {
    erro: null,
    dados: {
      condominioId: input.condominioId,
      data: input.data,
      prestadorId: input.prestadorId,
      matrizes: input.matrizes,
    },
  }
}

export function mensagemManutencao(message: string) {
  if (/https?:\/\//i.test(message)) return 'Não foi possível salvar. Confira os dados e tente de novo.'
  const conhecidas = [
    'Somente o ADM pode reagendar',
    'Somente o ADM cria manutenção avulsa',
    'Somente o ADM cria manutenção corretiva',
    'Selecione um contrato ativo deste condomínio',
    'Selecione os equipamentos ativos do contrato',
    'Só é possível reagendar uma visita programada',
    'Visita não encontrada',
    'Informe uma data diferente da atual',
    'Informe a data',
    'Selecione o condomínio',
    'Selecione o prestador',
    'Selecione ao menos um equipamento',
    'Selecione um equipamento da lista',
    'Somente o ADM pode excluir uma manutenção avulsa',
    'Manutenção preventiva do contrato não pode ser excluída',
    'Manutenção já iniciada não pode ser excluída',
    'Manutenção com execução ou ocorrência não pode ser excluída',
    'Somente manutenção avulsa programada pode ser excluída',
    'Confirme a exclusão desta manutenção avulsa',
    'Confirme o cancelamento desta manutenção avulsa',
    'Visita preventiva do contrato não pode ser cancelada',
    'Somente manutenção avulsa pode ser cancelada',
    'Somente o ADM pode cancelar uma visita',
    'Informe a justificativa do cancelamento',
    'A justificativa do cancelamento precisa caber em 400 caracteres',
    'Esta manutenção já está cancelada',
    'Registro anterior não pode ser cancelado',
    'Retorno complementar não pode ser cancelado',
    'O cancelamento da manutenção avulsa permanece no fluxo já existente',
    'Somente manutenção preventiva ou corretiva pode ser cancelada por este fluxo',
    'O cancelamento só ocorre pelo botão da ficha',
    'Somente o ADM libera a execução',
    'Somente o ADM retira a liberação',
    'Somente o ADM troca o prestador',
    'A execução ainda não foi liberada',
    'Esta visita não está liberada',
    'Só é possível liberar uma visita programada',
    'Só é possível retirar a liberação de uma visita programada',
    'Só é possível trocar o prestador de uma visita programada',
    'Selecione outro prestador',
    'A liberação da execução só ocorre pelo botão da ficha',
    'A troca de prestador só ocorre pelo botão da ficha',
    'O histórico da execução não pode ser apagado',
    'Visita anterior não tem execução',
    'Visita já encerrada',
    'O reagendamento preserva a numeração, o saldo e o histórico da visita',
    'A numeração e o vínculo contratual da visita permanecem',
    'Somente o ADM trata a ocorrência',
    'Informe a observação ou a providência',
    'Informe a solução adotada',
    'Escolha a situação da ocorrência',
    'Já existe um retorno em aberto para esta ocorrência',
    'O histórico da ocorrência não pode ser apagado',
    'Ocorrência não encontrada',
    'Somente o ADM autoriza a liberação do comprovante',
    'O comprovante aguarda autorização',
    'Informe a observação da administração',
    'A observação da administração precisa caber em 400 caracteres',
    'Informe as Observações da ELEVA',
    'As Observações da ELEVA precisam caber em 400 caracteres',
    'O comprovante confirmado exige correção formal',
    'A correção formal fica disponível depois da confirmação',
    'Somente o ADM inclui ocorrência no PDF',
    'Somente o ADM atualiza o comprovante',
    'Manutenção concluída normalmente não recebe observação',
    'O comprovante já foi liberado',
    'O comprovante não pode ter URL pública',
    'O comprovante só é liberado pelo fluxo da manutenção',
    'Esta manutenção não aguarda autorização do comprovante',
    'Manutenção cancelada não gera comprovante',
    'Registro anterior não gera comprovante',
    'Esta manutenção não gera comprovante',
    'Ocorrência resolvida no local não depende de orçamento',
    'Somente o ADM emite o link',
    'Somente o ADM revoga o link',
    'Manutenção cancelada não recebe link',
    'Registro anterior não recebe link',
    'O comprovante ainda não foi liberado',
    'Esta manutenção já tem confirmação',
    'Não há link para revogar',
    'A confirmação já foi registrada',
    'Este link não foi emitido',
    'Este link foi revogado',
    'Este link já foi emitido',
    'Não há síndico ativo neste condomínio',
    'Não há responsável autorizado para receber o comprovante',
    'Este link não pertence mais ao responsável autorizado',
    'Este link precisa ser gerado de novo',
    'Somente o ADM indica quem recebe os comprovantes',
    'Informe o papel de quem recebe os comprovantes',
    'Informe o nome de quem recebe os comprovantes',
    'Informe o WhatsApp de quem recebe os comprovantes',
    'Informe qual é o responsável',
    'Não há destinatário indicado para encerrar',
    'Sem responsável para invalidar os links pendentes',
    'Informe o token do link',
    'Manutenção cancelada não recebe confirmação',
    'Registro anterior não recebe confirmação',
    'O bloco cifrado do link é inválido',
    'O bloco cifrado não corresponde ao link',
    'Este link foi emitido antes do envio por WhatsApp',
    'O link desta manutenção já foi encerrado',
    'Não há link vigente para este comprovante',
    'Este link já tem um envio registrado',
    'O lembrete exige um envio registrado',
    'Não há envio para corrigir',
    'Este envio já foi corrigido',
    'Não foi possível registrar o envio',
    'O endereço público do sistema ainda não está autorizado',
    'O envio pelo WhatsApp ainda não está disponível neste ambiente',
    'Não foi possível preparar a mensagem',
    'O WhatsApp de quem recebe os comprovantes não pôde ser usado',
    'Somente o ADM envia o comprovante',
    'Somente o ADM acompanha os comprovantes',
    'Confirme o início do acompanhamento',
    'O acompanhamento já foi iniciado',
    'O acompanhamento ainda não foi iniciado',
    'Confirme a inclusão deste comprovante',
    'Este comprovante já entra no acompanhamento',
    'Este comprovante já está no acompanhamento',
    'A inclusão no acompanhamento não pode ser alterada',
    'O marco do acompanhamento não pode ser alterado',
    'O marco do acompanhamento não pode ser apagado',
    'Informe a justificativa da confirmação',
    'A justificativa da confirmação precisa caber em 400 caracteres',
    'Somente o ADM registra a confirmação manual',
    'Não há confirmação manual para corrigir',
    'Esta confirmação manual já foi corrigida',
    'A confirmação pelo link não pode ser corrigida por aqui',
    'Não há confirmação pelo link para este documento',
    'Não há confirmação manual para este documento',
    'A declaração precisa permanecer ligada ao código original',
    'O documento de confirmação não pode ser alterado',
    'A confirmação manual não pode ser alterada',
    'O código do documento não confere',
    'O documento de confirmação não pode ocupar o comprovante de execução',
  ]
  const encontrada = conhecidas.find((texto) => message.includes(texto))
  if (encontrada) return `${encontrada}.`.replace(/\.\./g, '.')
  if (/definir_destinatario_comprovante|encerrar_destinatario_comprovante/i.test(message)) {
    return 'O responsável pelo recebimento ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/emitir_link_confirmacao_cifrado|ler_cifrado_para_envio|resumo_envio_whatsapp|registrar_comunicacao_comprovante/i.test(message)) {
    return 'O envio pelo WhatsApp ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/registrar_confirmacao_manual|corrigir_confirmacao_manual|resumo_confirmacao_comprovante|garantir_documento_confirmacao|ler_documento_confirmacao/i.test(message)) {
    return 'A confirmação manual ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/emitir_link_confirmacao_sindico|revogar_link_confirmacao_sindico|registrar_confirmacao_sindico|ler_link_confirmacao_sindico/i.test(message)) {
    return 'A confirmação do síndico ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/registrar_tratamento_ocorrencia|programar_retorno_ocorrencia|registrar_comprovante|situacao_liberacao_comprovante/i.test(message)) {
    return 'O tratamento da ocorrência ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/reagendar_visita|criar_manutencao_(?:avulsa|corretiva)|excluir_manutencao_avulsa|cancelar_manutencao(?:_administrativa)?|could not find the function/i.test(message)) {
    return 'A agenda ainda não está disponível. Aplique a atualização do banco.'
  }
  if (/row-level security|permission denied/i.test(message)) return 'Sem permissão para esta alteração.'
  return 'Não foi possível salvar. Confira os dados e tente de novo.'
}
