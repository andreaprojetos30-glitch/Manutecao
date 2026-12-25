import { idValido } from '@/lib/cadastros'

export const BUCKET_PDFS = 'pdfs'

export function caminhoLiberado(pdfUrl: string | null | undefined, manutencaoId: string) {
  if (!pdfUrl || !caminhoComprovanteValido(manutencaoId, pdfUrl)) return null
  return pdfUrl
}

export function caminhoComprovante(manutencaoId: string) {
  return caminhoComprovanteVersao(manutencaoId, 1)
}

export function caminhoComprovanteVersao(manutencaoId: string, ordem: number) {
  if (!idValido(manutencaoId) || !Number.isInteger(ordem) || ordem < 1) return null
  const id = manutencaoId.toLowerCase()
  const caminho = ordem === 1 ? `${id}/comprovante.pdf` : `${id}/comprovante-${ordem}.pdf`
  if (caminho.includes('..') || caminho.includes('\\') || caminho.startsWith('/') || caminho.includes('://')) return null
  return caminho
}

export function caminhoComprovanteValido(manutencaoId: string, caminho: string) {
  if (!idValido(manutencaoId) || !caminho) return false
  const id = manutencaoId.toLowerCase()
  if (caminho.includes('..') || caminho.includes('\\') || caminho.includes('://')) return false
  return caminho === `${id}/comprovante.pdf` || new RegExp(`^${id}/comprovante-([2-9]|[1-9][0-9]+)\\.pdf$`).test(caminho)
}

function armazenamentoExistente(message: string) {
  return /already exists|duplicate|já existe|ja existe/i.test(message) && !/https?:\/\//i.test(message)
}

export function pdfGerado(bytes: Uint8Array) {
  return bytes.byteLength >= 5
    && bytes[0] === 0x25
    && bytes[1] === 0x50
    && bytes[2] === 0x44
    && bytes[3] === 0x46
}

export type BucketPrivado = {
  from(bucket: typeof BUCKET_PDFS): {
    upload(
      caminho: string,
      conteudo: Uint8Array,
      opcoes: { contentType: 'application/pdf'; upsert: false },
    ): Promise<{ error: { message: string } | null }>
  }
}

export function envioBucketPrivado(cliente: BucketPrivado) {
  return {
    async upload(caminho: string, conteudo: Uint8Array) {
      try {
        const { error } = await cliente.from(BUCKET_PDFS).upload(caminho, conteudo, {
          contentType: 'application/pdf',
          upsert: false,
        })
        if (error) {
          if (armazenamentoExistente(error.message)) return { erro: null }
          return { erro: 'O comprovante não foi armazenado.' }
        }
        return { erro: null }
      } catch {
        return { erro: 'O comprovante não foi armazenado.' }
      }
    },
  }
}

export async function armazenarComprovante(
  cliente: BucketPrivado,
  manutencaoId: string,
  pdf: Uint8Array,
  ordem = 1,
) {
  const caminho = caminhoComprovanteVersao(manutencaoId, ordem)
  if (!caminho) return { erro: 'Manutenção não encontrada.', caminho: null }
  if (!pdfGerado(pdf)) return { erro: 'O comprovante não pôde ser gerado.', caminho: null }

  const envio = await envioBucketPrivado(cliente).upload(caminho, pdf)
  if (envio.erro) return { erro: envio.erro, caminho: null }
  return { erro: null, caminho }
}
