import { clienteAdm } from '@/lib/adm'
import { caminhoComprovanteValido } from '@/lib/comprovante-armazenamento'
import { combinaBusca, hojeIso, idValido, termoBusca } from '@/lib/cadastros'
import { areaManutencoes, filtroPrestadorVisita, filtroStatusVisita, ordenarManutencoes, periodoVisitas, type AreaManutencoes, type FiltroPrestador, type FiltroStatusVisita } from '@/lib/manutencoes'

export type VisitaLista = {
  id: string
  tipo: string
  numero_visita: number | null
  quantidade_visitas: number | null
  data_programada_atual: string
  data_realizada: string | null
  registro_anterior: boolean
  status: string
  condominio_nome: string
  prestador_nome: string | null
  execucaoLiberada: boolean
}

export type EquipamentoDaVisita = {
  nome: string
  resultado: string
  resolvida: boolean | null
  descricao: string | null
  foto: string | null
  ocorrenciaId: string | null
  situacao: string | null
  providencia: string | null
  solucao: string | null
  necessitaOrcamento: boolean
  orcamentoInformado: boolean
  incluirNoPdf: boolean
}

export type MovimentoOcorrencia = {
  id: string
  ocorrenciaId: string
  situacaoAnterior: string | null
  situacaoNova: string | null
  observacao: string | null
  autorNome: string | null
  criadoEm: string
}

export type RetornoOcorrencia = {
  id: string
  ocorrenciaId: string
  data: string
  status: string
  prestadorNome: string | null
}

export type VisitaDetalhe = VisitaLista & {
  prestador_id: string | null
  data_programada_original: string
  contrato_id: string | null
  numero_contrato: string | null
  comprovanteLiberado: boolean
  caminhoComprovante: string | null
  execucaoLiberada: boolean
  observacaoAdministracao: string | null
  canceladaEm: string | null
  canceladaPorNome: string | null
  justificativaCancelamento: string | null
  equipamentos: EquipamentoDaVisita[]
}

export type Reagendamento = {
  id: string
  data_anterior: string
  nova_data: string
  criado_em: string
  autor_nome: string | null
}

export type MovimentoExecucao = {
  id: string
  acao: string
  prestadorAnterior: string | null
  prestadorNovo: string | null
  criadoEm: string
  autorNome: string | null
}

type Relacao = { nome: string } | { nome: string }[] | null
type ContratoQuantidade = { quantidade_visitas: number } | { quantidade_visitas: number }[] | null
type ContratoRelacao =
  | { quantidade_visitas: number; numero_contrato: string }
  | { quantidade_visitas: number; numero_contrato: string }[]
  | null

function nomeRelacionado(valor: Relacao) {
  if (!valor) return ''
  if (Array.isArray(valor)) return valor[0]?.nome ?? ''
  return valor.nome ?? ''
}

function primeiroRelacionado<T>(valor: T | T[] | null) {
  if (!valor) return null
  if (Array.isArray(valor)) return valor[0] ?? null
  return valor
}

const TAMANHO_LOTE = 400

export async function listarManutencoes(area: AreaManutencoes, params: {
  q?: string
  status?: string
  prestador?: string
  de?: string
  ate?: string
}) {
  const termo = termoBusca(params.q)
  const solicitado = filtroStatusVisita(params.status)
  const status: FiltroStatusVisita = solicitado !== 'todos' && areaManutencoes(solicitado) === area ? solicitado : 'todos'
  const prestador = filtroPrestadorVisita(params.prestador)
  const periodo = periodoVisitas(params.de, params.ate)
  if (periodo.erro) {
    return {
      erro: periodo.erro,
      linhas: [] as VisitaLista[],
      termo,
      status,
      prestador,
      inicio: periodo.inicio,
      fim: periodo.fim,
    }
  }

  const supabase = await clienteAdm()
  let consulta = supabase
    .from('manutencoes')
    .select('id, tipo, numero_visita, data_programada_atual, data_realizada, registro_anterior, status, execucao_liberada_em, prestador_id, condominios(nome), prestadores(nome), contratos(quantidade_visitas)')
    .order('data_programada_atual', { ascending: true })
    .order('id')

  if (status !== 'todos') consulta = consulta.eq('status', status)
  else consulta = consulta.in('status', area === 'finalizadas'
    ? ['realizada', 'cancelada']
    : ['aguardando_administracao', 'programada', 'em_execucao'])
  if (prestador === 'sem') consulta = consulta.is('prestador_id', null)
  if (prestador !== 'todos' && prestador !== 'sem') consulta = consulta.eq('prestador_id', prestador)
  if (area === 'finalizadas' && (periodo.inicio || periodo.fim)) {
    const limites = (campo: string) => [
      periodo.inicio && `${campo}.gte.${periodo.inicio}`,
      periodo.fim && `${campo}.lte.${periodo.fim}`,
    ].filter(Boolean).join(',')
    consulta = consulta.or(
      `and(status.eq.realizada,data_realizada.not.is.null,${limites('data_realizada')}),`
      + `and(data_realizada.is.null,${limites('data_programada_atual')}),`
      + `and(status.eq.cancelada,${limites('data_programada_atual')})`,
    )
  } else {
    if (periodo.inicio) consulta = consulta.gte('data_programada_atual', periodo.inicio)
    if (periodo.fim) consulta = consulta.lte('data_programada_atual', periodo.fim)
  }

  type LinhaConsulta = {
    id: string
    tipo: string
    numero_visita: number | null
    data_programada_atual: string
    data_realizada: string | null
    registro_anterior: boolean
    status: string
    execucao_liberada_em: string | null
    condominios: Relacao
    prestadores: Relacao
    contratos: ContratoQuantidade
  }
  const dados: LinhaConsulta[] = []
  for (let inicio = 0; ; inicio += TAMANHO_LOTE) {
    const { data, error } = await consulta.range(inicio, inicio + TAMANHO_LOTE - 1)
    if (error) {
      console.error(error)
      return { erro: 'Não foi possível carregar as manutenções.', linhas: [] as VisitaLista[], termo, status, prestador, inicio: periodo.inicio, fim: periodo.fim }
    }
    dados.push(...((data ?? []) as LinhaConsulta[]))
    if ((data ?? []).length < TAMANHO_LOTE) break
  }

  const linhas = dados
    .map((linha) => ({
      id: linha.id,
      tipo: linha.tipo,
      numero_visita: linha.numero_visita,
      quantidade_visitas: primeiroRelacionado(linha.contratos)?.quantidade_visitas ?? null,
      data_programada_atual: String(linha.data_programada_atual).slice(0, 10),
      data_realizada: linha.data_realizada ? String(linha.data_realizada).slice(0, 10) : null,
      registro_anterior: linha.registro_anterior === true,
      status: linha.status,
      condominio_nome: nomeRelacionado(linha.condominios),
      prestador_nome: nomeRelacionado(linha.prestadores) || null,
      execucaoLiberada: linha.execucao_liberada_em != null,
    }))
    .filter((linha) => combinaBusca(termo, [linha.condominio_nome]))

  return {
    erro: null,
    linhas: ordenarManutencoes(linhas, hojeIso()),
    termo,
    status,
    prestador,
    inicio: periodo.inicio,
    fim: periodo.fim,
  }
}

export async function opcoesCorretiva() {
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('contratos')
    .select('id, numero_contrato, condominio_id, equipamentos_contrato(id, nome_identificacao)')
    .eq('status', 'ativo')
    .eq('equipamentos_contrato.ativo', true)
    .order('numero_contrato')
    .order('nome_identificacao', { referencedTable: 'equipamentos_contrato' })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar os contratos para manutenção corretiva.', linhas: [] }
  }
  return {
    erro: null,
    linhas: (data ?? []).map((contrato) => ({
      id: contrato.id as string,
      nome: contrato.numero_contrato as string,
      condominioId: contrato.condominio_id as string,
      equipamentos: contrato.equipamentos_contrato.map((item) => ({
        id: item.id as string,
        nome: item.nome_identificacao as string,
      })),
    })),
  }
}

export async function lerManutencao(id: string) {
  if (!idValido(id)) return null
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('manutencoes')
    .select('id, tipo, numero_visita, data_programada_original, data_programada_atual, data_realizada, registro_anterior, status, execucao_liberada_em, pdf_url, observacao_administracao, cancelada_em, cancelada_por_nome, justificativa_cancelamento, contrato_id, prestador_id, condominios(nome), prestadores(nome), contratos(quantidade_visitas, numero_contrato), itens_manutencao(nome_identificacao, resultado, ocorrencias(id, status_ocorrencia, providencia, solucao, resolvida_no_local, descricao_original, foto_url, necessita_orcamento, orcamento_informado, incluir_no_pdf))')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null

  const linha = data as {
    id: string
    tipo: string
    numero_visita: number | null
    data_programada_original: string
    data_programada_atual: string
    data_realizada: string | null
    registro_anterior: boolean
    status: string
    execucao_liberada_em: string | null
    prestador_id: string | null
    pdf_url: string | null
    observacao_administracao: string | null
    cancelada_em: string | null
    cancelada_por_nome: string | null
    justificativa_cancelamento: string | null
    contrato_id: string | null
    condominios: Relacao
    prestadores: Relacao
    contratos: ContratoRelacao
    itens_manutencao: Array<{
      nome_identificacao: string
      resultado: string
      ocorrencias:
        | {
            id: string
            status_ocorrencia: string
            providencia: string | null
            solucao: string | null
            resolvida_no_local: boolean
            descricao_original: string
            foto_url: string
            necessita_orcamento: boolean
            orcamento_informado: boolean
            incluir_no_pdf: boolean
          }
        | {
            id: string
            status_ocorrencia: string
            providencia: string | null
            solucao: string | null
            resolvida_no_local: boolean
            descricao_original: string
            foto_url: string
            necessita_orcamento: boolean
            orcamento_informado: boolean
            incluir_no_pdf: boolean
          }[]
        | null
    }> | null
  }
  const contrato = primeiroRelacionado(linha.contratos)
  const detalhe: VisitaDetalhe = {
    id: linha.id,
    tipo: linha.tipo,
    numero_visita: linha.numero_visita,
    quantidade_visitas: contrato?.quantidade_visitas ?? null,
    data_programada_original: String(linha.data_programada_original).slice(0, 10),
    data_programada_atual: String(linha.data_programada_atual).slice(0, 10),
    data_realizada: linha.data_realizada ? String(linha.data_realizada).slice(0, 10) : null,
    registro_anterior: linha.registro_anterior === true,
    status: linha.status,
    prestador_id: linha.prestador_id,
    contrato_id: linha.contrato_id,
    numero_contrato: contrato?.numero_contrato ?? null,
    comprovanteLiberado: Boolean(linha.pdf_url && caminhoComprovanteValido(linha.id, linha.pdf_url)),
    caminhoComprovante: linha.pdf_url && caminhoComprovanteValido(linha.id, linha.pdf_url) ? linha.pdf_url : null,
    execucaoLiberada: linha.execucao_liberada_em != null,
    observacaoAdministracao: linha.observacao_administracao?.replace(/\s+/g, ' ').trim() || null,
    canceladaEm: linha.cancelada_em,
    canceladaPorNome: linha.cancelada_por_nome?.replace(/\s+/g, ' ').trim() || null,
    justificativaCancelamento: linha.justificativa_cancelamento?.replace(/\s+/g, ' ').trim() || null,
    condominio_nome: nomeRelacionado(linha.condominios),
    prestador_nome: nomeRelacionado(linha.prestadores) || null,
    equipamentos: (linha.itens_manutencao ?? [])
      .map((item) => {
        const ocorrencia = Array.isArray(item.ocorrencias) ? item.ocorrencias[0] : item.ocorrencias
        return {
          nome: item.nome_identificacao,
          resultado: item.resultado,
          resolvida: ocorrencia ? ocorrencia.resolvida_no_local : null,
          descricao: ocorrencia?.descricao_original ?? null,
          foto: ocorrencia?.foto_url ?? null,
          ocorrenciaId: ocorrencia?.id ?? null,
          situacao: ocorrencia?.status_ocorrencia ?? null,
          providencia: ocorrencia?.providencia ?? null,
          solucao: ocorrencia?.solucao ?? null,
          necessitaOrcamento: ocorrencia?.necessita_orcamento === true,
          orcamentoInformado: ocorrencia?.orcamento_informado === true,
          incluirNoPdf: ocorrencia?.incluir_no_pdf === true,
        }
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  }
  return detalhe
}

export async function historicoReagendamentos(manutencaoId: string) {
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('historico_reagendamentos')
    .select('id, data_anterior, nova_data, created_at, usuarios(nome)')
    .eq('manutencao_id', manutencaoId)
    .order('created_at', { ascending: false })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar o histórico.', linhas: [] as Reagendamento[] }
  }
  const linhas = ((data ?? []) as Array<{
    id: string
    data_anterior: string
    nova_data: string
    created_at: string
    usuarios: Relacao
  }>).map((linha) => ({
    id: linha.id,
    data_anterior: String(linha.data_anterior).slice(0, 10),
    nova_data: String(linha.nova_data).slice(0, 10),
    criado_em: linha.created_at,
    autor_nome: nomeRelacionado(linha.usuarios) || null,
  }))
  return { erro: null, linhas }
}

export async function historicoExecucao(manutencaoId: string) {
  if (!idValido(manutencaoId)) return { erro: null, linhas: [] as MovimentoExecucao[] }
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('historico_execucao')
    .select('id, acao, created_at, prestador_anterior:prestadores!historico_execucao_anterior_fk(nome), prestador_novo:prestadores!historico_execucao_novo_fk(nome), usuarios!historico_execucao_responsavel_fk(nome)')
    .eq('manutencao_id', manutencaoId)
    .order('created_at', { ascending: false })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar o histórico.', linhas: [] as MovimentoExecucao[] }
  }
  const linhas = ((data ?? []) as Array<{
    id: string
    acao: string
    created_at: string
    prestador_anterior: Relacao
    prestador_novo: Relacao
    usuarios: Relacao
  }>).map((linha) => ({
    id: linha.id,
    acao: linha.acao,
    prestadorAnterior: nomeRelacionado(linha.prestador_anterior) || null,
    prestadorNovo: nomeRelacionado(linha.prestador_novo) || null,
    criadoEm: linha.created_at,
    autorNome: nomeRelacionado(linha.usuarios) || null,
  }))
  return { erro: null, linhas }
}

export async function historicoOcorrencias(ids: string[]) {
  const validos = ids.filter((id) => idValido(id))
  if (validos.length === 0) return { erro: null, linhas: [] as MovimentoOcorrencia[] }
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('historico_ocorrencias')
    .select('id, ocorrencia_id, situacao_anterior, situacao_nova, observacao, created_at, usuarios(nome)')
    .in('ocorrencia_id', validos)
    .order('created_at', { ascending: true })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar o histórico da ocorrência.', linhas: [] as MovimentoOcorrencia[] }
  }
  const linhas = ((data ?? []) as Array<{
    id: string
    ocorrencia_id: string
    situacao_anterior: string | null
    situacao_nova: string | null
    observacao: string | null
    created_at: string
    usuarios: Relacao
  }>).map((linha) => ({
    id: linha.id,
    ocorrenciaId: linha.ocorrencia_id,
    situacaoAnterior: linha.situacao_anterior,
    situacaoNova: linha.situacao_nova,
    observacao: linha.observacao,
    autorNome: nomeRelacionado(linha.usuarios) || null,
    criadoEm: linha.created_at,
  }))
  return { erro: null, linhas }
}

export async function retornosOcorrencias(ids: string[]) {
  const validos = ids.filter((id) => idValido(id))
  if (validos.length === 0) return { erro: null, linhas: [] as RetornoOcorrencia[] }
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('manutencoes')
    .select('id, ocorrencia_origem_id, data_programada_atual, status, prestadores(nome)')
    .in('ocorrencia_origem_id', validos)
    .order('data_programada_atual', { ascending: true })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar os retornos.', linhas: [] as RetornoOcorrencia[] }
  }
  const linhas = ((data ?? []) as Array<{
    id: string
    ocorrencia_origem_id: string
    data_programada_atual: string
    status: string
    prestadores: Relacao
  }>).map((linha) => ({
    id: linha.id,
    ocorrenciaId: linha.ocorrencia_origem_id,
    data: String(linha.data_programada_atual).slice(0, 10),
    status: linha.status,
    prestadorNome: nomeRelacionado(linha.prestadores) || null,
  }))
  return { erro: null, linhas }
}

export type VersaoComprovante = {
  id: string
  classe: 'original' | 'atualizacao' | 'correcao'
  ordem: number
  caminho: string
  emitidoEm: string
  emitidoPorNome: string | null
}

export async function historicoVersoesComprovante(manutencaoId: string) {
  if (!idValido(manutencaoId)) return { erro: null, linhas: [] as VersaoComprovante[] }
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('documentos_comprovante')
    .select('id, classe, ordem, caminho, emitido_em, usuarios(nome)')
    .eq('manutencao_id', manutencaoId)
    .order('ordem', { ascending: true })
  if (error) {
    console.error(error)
    return { erro: 'Não foi possível carregar as versões do comprovante.', linhas: [] as VersaoComprovante[] }
  }
  const linhas = ((data ?? []) as Array<{
    id: string
    classe: string
    ordem: number
    caminho: string
    emitido_em: string
    usuarios: Relacao
  }>).flatMap((linha) => {
    if (linha.classe !== 'original' && linha.classe !== 'atualizacao' && linha.classe !== 'correcao') return []
    if (!caminhoComprovanteValido(manutencaoId, linha.caminho) || !Number.isInteger(linha.ordem) || linha.ordem < 1) return []
    return [{
      id: linha.id,
      classe: linha.classe,
      ordem: linha.ordem,
      caminho: linha.caminho,
      emitidoEm: linha.emitido_em,
      emitidoPorNome: nomeRelacionado(linha.usuarios) || null,
    }]
  })
  return { erro: null, linhas }
}

export type { FiltroPrestador, FiltroStatusVisita }
