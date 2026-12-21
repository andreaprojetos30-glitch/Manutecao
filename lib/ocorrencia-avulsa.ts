import { idValido } from '@/lib/cadastros'
import { TAMANHO_MAXIMO_FOTO } from '@/lib/execucao'

export const LIMITE_OBSERVACAO_OCORRENCIA_AVULSA = 1800
export const LIMITE_FOTOS_OCORRENCIA_AVULSA = 6
export const ACCEPT_FOTO_OCORRENCIA_AVULSA = '.jpg,.jpeg,.png,image/jpeg,image/png'
export const TEXTO_FORMATOS_FOTO_OCORRENCIA_AVULSA = 'Formatos aceitos: JPG, JPEG e PNG.'
export const ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA = 'A foto precisa ser JPG, JPEG ou PNG.'

const EXTENSOES = ['jpg', 'png'] as const
const TIPOS_FOTO = ['image/jpeg', 'image/jpg', 'image/png'] as const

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

export function validarFotoOcorrenciaAvulsa(arquivo: { size: number; type: string; name: string } | null) {
  if (!arquivo || arquivo.size <= 0) return null
  if (arquivo.size > TAMANHO_MAXIMO_FOTO) return 'A foto passou do tamanho permitido.'
  const tipo = arquivo.type.toLowerCase().split(';')[0].trim()
  const nome = arquivo.name.toLowerCase().trim()
  const extensao = nome.includes('.') ? (nome.split('.').pop() ?? '') : ''
  const extensaoOk = extensao === 'jpg' || extensao === 'jpeg' || extensao === 'png'
  const tipoOk = !tipo || TIPOS_FOTO.includes(tipo as (typeof TIPOS_FOTO)[number])
  if (!extensaoOk || !tipoOk) return ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA
  return null
}

export function tipoConteudoFotoOcorrenciaAvulsa(nome: string, tipo: string) {
  if (validarFotoOcorrenciaAvulsa({ size: 1, type: tipo, name: nome })) return ''
  const informado = tipo.toLowerCase().split(';')[0].trim()
  if (informado === 'image/png') return 'image/png'
  if (informado === 'image/jpeg' || informado === 'image/jpg') return 'image/jpeg'
  const extensao = nome.toLowerCase().split('.').pop() ?? ''
  if (extensao === 'png') return 'image/png'
  if (extensao === 'jpg' || extensao === 'jpeg') return 'image/jpeg'
  return ''
}

export function bytesFotoOcorrenciaAvulsaCompativel(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true
  return bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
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
    `^avulsas/${ocorrencia}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png)$`,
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

export function caminhoPdfOcorrenciaAvulsa(ocorrenciaId: string, ordem: number) {
  const ocorrencia = ocorrenciaId.trim().toLowerCase()
  if (!idValido(ocorrencia) || !Number.isInteger(ordem) || ordem < 1) return null
  return ordem === 1
    ? `avulsas/${ocorrencia}/comunicado.pdf`
    : `avulsas/${ocorrencia}/correcao-${ordem}.pdf`
}

export function caminhoPdfOcorrenciaAvulsaPermitido(ocorrenciaId: string, caminho: string) {
  const ocorrencia = ocorrenciaId.trim().toLowerCase()
  if (!idValido(ocorrencia) || !caminho || caminho !== caminho.trim()) return false
  if (caminho.includes('..') || caminho.includes('\\') || caminho.includes('://')) return false
  return caminho === `avulsas/${ocorrencia}/comunicado.pdf`
    || new RegExp(`^avulsas/${ocorrencia}/correcao-[2-9]\\d*\\.pdf$`).test(caminho)
}

export function linkOcorrenciaAvulsa(origem: string, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const base = origem.replace(/\/$/, '')
  if (!base) return `/o/${token}`
  return `${base}/o/${token}`
}

export function mensagemWhatsappOcorrenciaAvulsa(condominio: string, url: string, lembrete = false) {
  const nome = condominio.trim()
  if (!nome || !url.startsWith('https://') || /localhost|127\.0\.0\.1|\[::1\]/i.test(url)) return null
  if (!url.includes('/o/')) return null
  const corpo = lembrete
    ? [
        `Olá. A ocorrência avulsa no ${nome} continua aguardando confirmação.`,
        'Este é um lembrete do envio já realizado. O link segue o mesmo.',
        url,
      ]
    : [
        `Olá. Segue a ocorrência avulsa no ${nome}.`,
        url,
        '',
        'Pedimos a confirmação do recebimento neste link.',
      ]
  return ['ELEVA', '', ...corpo].join('\n')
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
    'A foto precisa ser JPG, JPEG ou PNG',
    'Não foi possível salvar',
    'O comunicado ainda não tem PDF',
    'Gere o comunicado de novo antes de enviar',
    'Este comunicado já foi confirmado',
    'A correção fica disponível depois do envio',
    'Não há responsável autorizado para receber o comprovante',
    'Informe o WhatsApp de quem recebe os comprovantes',
    'Não há link vigente para este comprovante',
    'O comunicado não pôde ser gerado',
    'Não foi possível incluir a foto no documento',
  ]
  const encontrada = conhecidas.find((texto) => message.includes(texto))
  if (encontrada) return encontrada.endsWith('.') ? encontrada : `${encontrada}.`
  if (/row-level security|permission denied/i.test(message)) return 'Sem permissão para esta alteração.'
  return 'Não foi possível salvar. Verifique a conexão e tente de novo.'
}
