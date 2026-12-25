import { TAMANHO_MAXIMO_FOTO } from '@/lib/execucao'
import {
  bytesFotoOcorrenciaAvulsaCompativel,
  ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA,
  validarFotoOcorrenciaAvulsa,
} from '@/lib/ocorrencia-avulsa'
import { fotoPrecisaConversaoMovel, nomeFotoJpegMovel } from '@/lib/eleva-ocorrencia'

async function arquivoDeImagem(arquivo: File) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(arquivo)
    } catch {
      // Safari e Chrome nem sempre decodificam HEIC pelo mesmo caminho.
    }
  }
  const url = URL.createObjectURL(arquivo)
  try {
    const imagem = await new Promise<HTMLImageElement>((resolve, reject) => {
      const elemento = new Image()
      elemento.onload = () => resolve(elemento)
      elemento.onerror = () => reject(new Error('foto'))
      elemento.src = url
    })
    return imagem
  } finally {
    URL.revokeObjectURL(url)
  }
}

function desenharJpeg(origem: ImageBitmap | HTMLImageElement) {
  const largura = 'width' in origem ? origem.width : 0
  const altura = 'height' in origem ? origem.height : 0
  if (!largura || !altura) return Promise.resolve(null)
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const contexto = canvas.getContext('2d')
  if (!contexto) return Promise.resolve(null)
  contexto.drawImage(origem, 0, 0)
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9)
  })
}

export async function prepararFotoElevaOcorrencia(arquivo: File): Promise<{ arquivo: File | null; erro: string | null }> {
  if (arquivo.size > TAMANHO_MAXIMO_FOTO) return { arquivo: null, erro: 'A foto passou do tamanho permitido.' }

  const cabecalho = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer())
  if (
    validarFotoOcorrenciaAvulsa({ size: arquivo.size, type: arquivo.type, name: arquivo.name }) === null
    && bytesFotoOcorrenciaAvulsaCompativel(cabecalho)
  ) {
    return { arquivo, erro: null }
  }

  if (!fotoPrecisaConversaoMovel({ size: arquivo.size, type: arquivo.type, name: arquivo.name })) {
    return { arquivo: null, erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA }
  }

  try {
    const origem = await arquivoDeImagem(arquivo)
    const blob = await desenharJpeg(origem)
    if ('close' in origem && typeof origem.close === 'function') origem.close()
    if (!blob || blob.size <= 0) return { arquivo: null, erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA }
    const convertido = new File([blob], nomeFotoJpegMovel(arquivo.name), { type: 'image/jpeg' })
    if (convertido.size > TAMANHO_MAXIMO_FOTO) return { arquivo: null, erro: 'A foto passou do tamanho permitido.' }
    const bytes = new Uint8Array(await convertido.slice(0, 8).arrayBuffer())
    if (!bytesFotoOcorrenciaAvulsaCompativel(bytes)) {
      return { arquivo: null, erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA }
    }
    return { arquivo: convertido, erro: null }
  } catch {
    return { arquivo: null, erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA }
  }
}
