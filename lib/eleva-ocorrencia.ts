import { TAMANHO_MAXIMO_FOTO } from '@/lib/execucao'
import { validarFotoOcorrenciaAvulsa } from '@/lib/ocorrencia-avulsa'

export const ENDERECO_ELEVA_OCORRENCIA = '/ocorrencia'
export const NOME_ELEVA_OCORRENCIA = 'ELEVA Ocorrência'
export const CHAVE_ATALHO_ELEVA_OCORRENCIA = 'eleva-ocorrencia-atalho-visto'
export const ACCEPT_FOTO_ELEVA_OCORRENCIA = 'image/*'
export const TEXTO_FOTO_ELEVA_OCORRENCIA =
  'Opcional, até 6. No iPhone, a foto é convertida para JPG quando necessário.'

export function fotoJaCompativelOcorrencia(arquivo: { size: number; type: string; name: string }) {
  return validarFotoOcorrenciaAvulsa(arquivo) === null
}

export function fotoPrecisaConversaoMovel(arquivo: { size: number; type: string; name: string }) {
  if (!arquivo || arquivo.size <= 0) return false
  if (arquivo.size > TAMANHO_MAXIMO_FOTO) return false
  if (fotoJaCompativelOcorrencia(arquivo)) return false
  const tipo = arquivo.type.toLowerCase().split(';')[0].trim()
  const nome = arquivo.name.toLowerCase().trim()
  if (tipo.startsWith('image/')) return true
  return /\.(heic|heif|webp|jpg|jpeg|png)$/i.test(nome) || !nome.includes('.')
}

export function nomeFotoJpegMovel(nome: string) {
  const base = nome.trim().replace(/\.[^.]+$/, '') || 'foto'
  return `${base.slice(0, 110)}.jpg`
}

export function destinoLoginOcorrencia(erro?: string) {
  const busca = new URLSearchParams()
  if (erro) busca.set('erro', erro)
  busca.set('proximo', ENDERECO_ELEVA_OCORRENCIA)
  return `/login?${busca.toString()}`
}

type FonteIdentificador = {
  randomUUID?: () => string
  getRandomValues?: (bytes: Uint8Array) => Uint8Array
}

export function identificadorElevaOcorrencia(fonte: FonteIdentificador = crypto) {
  if (typeof fonte.randomUUID === 'function') {
    return fonte.randomUUID()
  }
  if (typeof fonte.getRandomValues !== 'function') {
    throw new Error('Não foi possível gerar o identificador.')
  }
  const bytes = new Uint8Array(16)
  fonte.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
