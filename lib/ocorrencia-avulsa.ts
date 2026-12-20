import { idValido } from '@/lib/cadastros'

export const LIMITE_OBSERVACAO_OCORRENCIA_AVULSA = 1800
export const LIMITE_FOTOS_OCORRENCIA_AVULSA = 6

const EXTENSOES = ['jpg', 'png', 'webp', 'heic', 'heif'] as const

export type ContratoDaOcorrencia = { id: string; rotulo: string }

export type FotoGuardadaOcorrenciaAvulsa = {
  id: string
  nome: string
  caminho: string
}

export type RascunhoOcorrenciaAvulsa = {
  chave: string
  data: string
  observacoes: string
  contratoId: string
  ocorrenciaId: string
  fotos: FotoGuardadaOcorrenciaAvulsa[]
}

export function textoContadorObservacao(quantidade: number, limite = LIMITE_OBSERVACAO_OCORRENCIA_AVULSA) {
  const usado = Number.isFinite(quantidade) && quantidade > 0 ? Math.floor(quantidade) : 0
  return `${usado.toLocaleString('pt-BR')} de ${limite.toLocaleString('pt-BR')}`
}

export function validarObservacaoAvulsa(valor: string) {
  const texto = valor.trim()
  if (!texto) return { erro: 'Informe as observações.', texto: '' }
  if (texto.length > LIMITE_OBSERVACAO_OCORRENCIA_AVULSA) {
    return { erro: `As observações passaram do limite de ${LIMITE_OBSERVACAO_OCORRENCIA_AVULSA} caracteres.`, texto: '' }
  }
  return { erro: null, texto }
}

export function validarDataOcorrenciaAvulsa(valor: string) {
  const data = valor.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Informe a data.', data: '' }
  const [ano, mes, dia] = data.split('-').map(Number)
  const conferida = new Date(Date.UTC(ano, mes - 1, dia))
  if (conferida.getUTCFullYear() !== ano || conferida.getUTCMonth() !== mes - 1 || conferida.getUTCDate() !== dia) {
    return { erro: 'Informe a data.', data: '' }
  }
  return { erro: null, data }
}

export function escolhaContratoAvulso(contratos: ContratoDaOcorrencia[]) {
  if (contratos.length === 0) return { modo: 'nenhum' as const, contratoId: '' }
  if (contratos.length === 1) return { modo: 'unico' as const, contratoId: contratos[0].id }
  return { modo: 'varios' as const, contratoId: '' }
}

export function contratoDoRascunho(contratoId: string, contratos: ContratoDaOcorrencia[]) {
  const escolha = escolhaContratoAvulso(contratos)
  if (escolha.modo === 'unico') return escolha.contratoId
  if (escolha.modo === 'varios' && contratos.some((contrato) => contrato.id === contratoId)) return contratoId
  return ''
}

export function validarCadastroOcorrenciaAvulsa(entrada: {
  condominioId: string
  contratoId: string
  data: string
  observacoes: string
  contratos: ContratoDaOcorrencia[]
  fotos: number
}) {
  if (!idValido(entrada.condominioId)) return { erro: 'Selecione o condomínio.', dados: null }
  if (entrada.contratos.length === 0) return { erro: 'Este condomínio não tem contrato ativo.', dados: null }
  const contratoId = entrada.contratoId.trim()
  if (!entrada.contratos.some((contrato) => contrato.id === contratoId)) {
    return { erro: 'Selecione o contrato.', dados: null }
  }
  const data = validarDataOcorrenciaAvulsa(entrada.data)
  if (data.erro) return { erro: data.erro, dados: null }
  const observacoes = validarObservacaoAvulsa(entrada.observacoes)
  if (observacoes.erro) return { erro: observacoes.erro, dados: null }
  if (!Number.isInteger(entrada.fotos) || entrada.fotos < 0 || entrada.fotos > LIMITE_FOTOS_OCORRENCIA_AVULSA) {
    return { erro: 'A ocorrência avulsa aceita até 6 fotos.', dados: null }
  }
  return {
    erro: null,
    dados: {
      condominioId: entrada.condominioId.trim().toLowerCase(),
      contratoId,
      data: data.data,
      observacoes: observacoes.texto,
    },
  }
}

export function caminhoFotoOcorrenciaAvulsa(ocorrenciaId: string, fotoId: string, nome: string) {
  const ocorrencia = ocorrenciaId.trim().toLowerCase()
  const foto = fotoId.trim().toLowerCase()
  if (!idValido(ocorrencia) || !idValido(foto)) return null
  const bruto = nome.toLowerCase().split('.').pop() ?? ''
  const extensao = bruto === 'jpeg' ? 'jpg' : bruto
  if (!EXTENSOES.includes(extensao as (typeof EXTENSOES)[number])) return null
  return `avulsas/${ocorrencia}/${foto}.${extensao}`
}

export function caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId: string, caminho: string) {
  const ocorrencia = ocorrenciaId.trim().toLowerCase()
  if (!idValido(ocorrencia) || !caminho || caminho !== caminho.trim()) return false
  if (caminho.includes('..') || caminho.includes('\\') || caminho.includes('://')) return false
  return new RegExp(
    `^avulsas/${ocorrencia}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp|heic|heif)$`,
  ).test(caminho)
}

export function chaveOcorrenciaAvulsaValida(valor: string) {
  return idValido(valor.trim())
}

function fotosGuardadas(valor: unknown, ocorrenciaId: string) {
  if (!idValido(ocorrenciaId) || !Array.isArray(valor)) return []
  const fotos: FotoGuardadaOcorrenciaAvulsa[] = []
  const caminhos = new Set<string>()
  for (const item of valor) {
    if (!item || typeof item !== 'object') continue
    const bruto = item as Partial<FotoGuardadaOcorrenciaAvulsa>
    const id = typeof bruto.id === 'string' ? bruto.id.trim().toLowerCase() : ''
    const nome = typeof bruto.nome === 'string' ? bruto.nome.trim().slice(0, 120) : ''
    const caminho = typeof bruto.caminho === 'string' ? bruto.caminho : ''
    if (!idValido(id) || !nome || !caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId, caminho)) continue
    if (caminhos.has(caminho) || fotos.length >= LIMITE_FOTOS_OCORRENCIA_AVULSA) continue
    caminhos.add(caminho)
    fotos.push({ id, nome, caminho })
  }
  return fotos
}

export function lerRascunhoOcorrenciaAvulsa(bruto: string | null): RascunhoOcorrenciaAvulsa | null {
  if (!bruto) return null
  try {
    const valor = JSON.parse(bruto) as Partial<RascunhoOcorrenciaAvulsa>
    if (!valor || typeof valor.chave !== 'string' || !chaveOcorrenciaAvulsaValida(valor.chave)) return null
    const data = typeof valor.data === 'string' ? valor.data.slice(0, 10) : ''
    const observacoes = typeof valor.observacoes === 'string' ? valor.observacoes.slice(0, LIMITE_OBSERVACAO_OCORRENCIA_AVULSA) : ''
    const contratoId = typeof valor.contratoId === 'string' ? valor.contratoId : ''
    const ocorrenciaId = typeof valor.ocorrenciaId === 'string' && idValido(valor.ocorrenciaId.trim())
      ? valor.ocorrenciaId.trim().toLowerCase()
      : ''
    return {
      chave: valor.chave.trim().toLowerCase(),
      data,
      observacoes,
      contratoId,
      ocorrenciaId,
      fotos: fotosGuardadas(valor.fotos, ocorrenciaId),
    }
  } catch {
    return null
  }
}

export function serializarRascunhoOcorrenciaAvulsa(rascunho: RascunhoOcorrenciaAvulsa) {
  const ocorrenciaId = idValido(rascunho.ocorrenciaId.trim()) ? rascunho.ocorrenciaId.trim().toLowerCase() : ''
  return JSON.stringify({
    chave: rascunho.chave,
    data: rascunho.data,
    observacoes: rascunho.observacoes.slice(0, LIMITE_OBSERVACAO_OCORRENCIA_AVULSA),
    contratoId: rascunho.contratoId,
    ocorrenciaId,
    fotos: fotosGuardadas(rascunho.fotos, ocorrenciaId),
  })
}

export function mensagemOcorrenciaAvulsa(message: string) {
  if (/https?:\/\//i.test(message)) return 'Não foi possível salvar. Verifique a conexão e tente de novo.'
  const conhecidas = [
    'Informe as observações',
    'As observações passaram do limite de 1800 caracteres',
    'Informe a data',
    'Selecione o condomínio',
    'Selecione um contrato ativo deste condomínio',
    'Selecione o contrato',
    'Este condomínio não tem contrato ativo',
    'Somente o ADM registra a ocorrência avulsa',
    'Esta ocorrência já foi salva com outro contrato',
    'O comunicado já foi enviado',
    'A foto precisa ficar na pasta da ocorrência avulsa',
    'A ocorrência avulsa aceita até 6 fotos',
    'Não foi possível salvar',
  ]
  const encontrada = conhecidas.find((texto) => message.includes(texto))
  if (encontrada) return encontrada.endsWith('.') ? encontrada : `${encontrada}.`
  if (/row-level security|permission denied/i.test(message)) return 'Sem permissão para esta alteração.'
  return 'Não foi possível salvar. Verifique a conexão e tente de novo.'
}
