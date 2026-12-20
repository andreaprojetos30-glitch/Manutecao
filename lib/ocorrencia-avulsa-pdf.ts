import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFString, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import { IDENTIFICACAO_ELEVA } from '@/lib/comprovante'
import {
  COR_DOURADO,
  COR_FUNDO,
  COR_VERDE,
  carregarRecursosComprovante,
  quebrarTexto,
  type RecursosPdfComprovante,
} from '@/lib/comprovante-pdf'
import { dataHumana } from '@/lib/cadastros'
import { LIMITE_FOTOS_OCORRENCIA_AVULSA, LIMITE_OBSERVACAO_OCORRENCIA_AVULSA } from '@/lib/ocorrencia-avulsa'

const COR_TINTA = '#1c1c1c'
const LARGURA = 595.28
const ALTURA = 841.89
const MARGEM = 48
const BASE = 64
const ESPACO_CAMPO = 4
const CONTEUDO = LARGURA - MARGEM * 2
const HEADER = 108
const FAIXA = 4
const ROTULO_FAIXA = 'OCORRÊNCIA'
const MARCA_INSTAGRAM = '@elevacondominio'
const LINK_INSTAGRAM = 'https://www.instagram.com/elevacondominio/'
const TAMANHO_INSTAGRAM = 8
const Y_INSTAGRAM = 12
const TITULO = 'OCORRÊNCIA AVULSA'

const FONTE = {
  subset: true,
  features: { liga: false, clig: false, dlig: false, calt: false },
} as const

function cor(hex: string) {
  const valor = Number.parseInt(hex.slice(1), 16)
  return rgb(((valor >> 16) & 255) / 255, ((valor >> 8) & 255) / 255, (valor & 255) / 255)
}

const VERDE = cor(COR_VERDE)
const DOURADO = cor(COR_DOURADO)
const FUNDO = cor(COR_FUNDO)
const TINTA = cor(COR_TINTA)

export type FotoPdfOcorrenciaAvulsa = {
  bytes: Uint8Array
  tipo: 'jpg' | 'png'
}

export type ComunicadoOcorrenciaAvulsa = {
  condominio: string
  contrato: string
  sindico: string
  data: string
  responsavel: string
  observacoes: string
  fotos: FotoPdfOcorrenciaAvulsa[]
}

function textoAceito(valor: unknown, limite: number): valor is string {
  return typeof valor === 'string'
    && valor.length > 0
    && valor.length <= limite
    && valor === valor.trim()
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(valor)
}

export function tipoFotoPdf(bytes: Uint8Array): 'jpg' | 'png' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
  ) return 'png'
  return null
}

export function fecharComunicadoOcorrenciaAvulsa(
  entrada: ComunicadoOcorrenciaAvulsa | null | undefined,
): ComunicadoOcorrenciaAvulsa | null {
  if (!entrada || typeof entrada !== 'object') return null
  if (!textoAceito(entrada.condominio, 160) || !textoAceito(entrada.contrato, 80)) return null
  if (!textoAceito(entrada.sindico, 160)) return null
  if (!textoAceito(entrada.responsavel, 120) || !textoAceito(entrada.observacoes, LIMITE_OBSERVACAO_OCORRENCIA_AVULSA)) {
    return null
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entrada.data) || !dataHumana(entrada.data)) return null
  if (!Array.isArray(entrada.fotos) || entrada.fotos.length > LIMITE_FOTOS_OCORRENCIA_AVULSA) return null
  const fotos: FotoPdfOcorrenciaAvulsa[] = []
  for (const foto of entrada.fotos) {
    if (!foto?.bytes?.byteLength) return null
    const tipo = tipoFotoPdf(foto.bytes)
    if (!tipo) return null
    fotos.push({ bytes: foto.bytes, tipo })
  }
  return {
    condominio: entrada.condominio,
    contrato: entrada.contrato,
    sindico: entrada.sindico,
    data: entrada.data,
    responsavel: entrada.responsavel,
    observacoes: entrada.observacoes,
    fotos,
  }
}

export async function gerarPdfOcorrenciaAvulsa(
  entrada: ComunicadoOcorrenciaAvulsa,
  recursos?: RecursosPdfComprovante,
): Promise<{ erro: string; pdf: null } | { erro: null; pdf: Uint8Array }> {
  const comunicado = fecharComunicadoOcorrenciaAvulsa(entrada)
  const usados = recursos ?? await carregarRecursosComprovante()
  if (!comunicado || !usados.logo.byteLength) {
    return { erro: 'O comunicado não pôde ser gerado.', pdf: null }
  }

  try {
    const doc = await PDFDocument.create()
    doc.registerFontkit(fontkit)
    const fonteTitulo = await doc.embedFont(usados.fonteTitulo, FONTE)
    const fonteTexto = await doc.embedFont(usados.fonteTexto, FONTE)
    const fonteRotulo = await doc.embedFont(usados.fonteRotulo, FONTE)
    const logo = await doc.embedPng(usados.logo)
    const pdf = await desenhar(doc, comunicado, { fonteTitulo, fonteTexto, fonteRotulo, logo })
    return { erro: null, pdf }
  } catch {
    return { erro: 'O comunicado não pôde ser gerado.', pdf: null }
  }
}

async function desenhar(
  doc: PDFDocument,
  comunicado: ComunicadoOcorrenciaAvulsa,
  fontes: { fonteTitulo: PDFFont; fonteTexto: PDFFont; fonteRotulo: PDFFont; logo: PDFImage },
) {
  const { fonteTitulo, fonteTexto, fonteRotulo, logo } = fontes
  const estado: { pagina: PDFPage | null; cursor: number } = { pagina: null, cursor: 0 }

  function desenharRodape(folha: PDFPage) {
    folha.drawText(IDENTIFICACAO_ELEVA, {
      x: MARGEM,
      y: 24,
      size: 13,
      font: fonteTitulo,
      color: VERDE,
    })
    const largura = fonteTexto.widthOfTextAtSize(MARCA_INSTAGRAM, TAMANHO_INSTAGRAM)
    const subida = fonteTexto.heightAtSize(TAMANHO_INSTAGRAM, { descender: false })
    folha.drawText(MARCA_INSTAGRAM, {
      x: MARGEM,
      y: Y_INSTAGRAM,
      size: TAMANHO_INSTAGRAM,
      font: fonteTexto,
      color: DOURADO,
    })
    const anotacao = doc.context.register(doc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [MARGEM, Y_INSTAGRAM - 1.5, MARGEM + largura, Y_INSTAGRAM + subida + 1],
      Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of(LINK_INSTAGRAM) },
    }))
    folha.node.addAnnot(anotacao)
  }

  function novaPagina() {
    const folha = doc.addPage([LARGURA, ALTURA])
    estado.pagina = folha
    folha.drawRectangle({ x: 0, y: 0, width: LARGURA, height: ALTURA, color: FUNDO })
    folha.drawRectangle({ x: 0, y: ALTURA - HEADER, width: LARGURA, height: HEADER, color: VERDE })
    folha.drawRectangle({ x: 0, y: ALTURA - HEADER - FAIXA, width: LARGURA, height: FAIXA, color: DOURADO })
    const logoAltura = 54
    const logoLargura = (logo.width / logo.height) * logoAltura
    const logoY = ALTURA - HEADER + (HEADER - FAIXA - logoAltura) / 2
    folha.drawImage(logo, { x: MARGEM, y: logoY, width: logoLargura, height: logoAltura })
    const faixaLargura = fonteRotulo.widthOfTextAtSize(ROTULO_FAIXA, 11)
    folha.drawText(ROTULO_FAIXA, {
      x: LARGURA - MARGEM - faixaLargura,
      y: logoY + logoAltura / 2 - 4,
      size: 11,
      font: fonteRotulo,
      color: DOURADO,
    })
    folha.drawRectangle({ x: MARGEM, y: 42, width: CONTEUDO, height: 1.25, color: DOURADO })
    desenharRodape(folha)
    estado.cursor = ALTURA - HEADER - FAIXA - 36
  }

  function garantir(altura: number) {
    if (estado.cursor - altura < BASE) novaPagina()
  }

  function campo(rotulo: string, valor: string) {
    const linhas = quebrarTexto(fonteTexto, valor, 13, CONTEUDO)
    garantir(16 + 18)
    estado.pagina?.drawText(rotulo, { x: MARGEM, y: estado.cursor, size: 9, font: fonteRotulo, color: DOURADO })
    estado.cursor -= 16
    for (const linha of linhas) {
      garantir(18)
      estado.pagina?.drawText(linha, { x: MARGEM, y: estado.cursor, size: 13, font: fonteTexto, color: TINTA })
      estado.cursor -= 18
    }
    estado.cursor -= ESPACO_CAMPO
  }

  novaPagina()
  estado.pagina?.drawText(TITULO, { x: MARGEM, y: estado.cursor, size: 26, font: fonteTitulo, color: VERDE })
  estado.cursor -= 32
  estado.pagina?.drawRectangle({ x: MARGEM, y: estado.cursor, width: 56, height: 2, color: DOURADO })
  estado.cursor -= 28

  campo('Condomínio', comunicado.condominio)
  campo('Contrato', comunicado.contrato)
  campo('Síndico', comunicado.sindico)
  campo('Data', dataHumana(comunicado.data))
  campo('Responsável ELEVA', comunicado.responsavel)
  campo('Observações', comunicado.observacoes)

  for (const [indice, foto] of comunicado.fotos.entries()) {
    const imagem = foto.tipo === 'png' ? await doc.embedPng(foto.bytes) : await doc.embedJpg(foto.bytes)
    novaPagina()
    estado.pagina?.drawText(`Foto ${indice + 1}`, {
      x: MARGEM,
      y: estado.cursor,
      size: 9,
      font: fonteRotulo,
      color: DOURADO,
    })
    estado.cursor -= 18
    const maxAltura = estado.cursor - BASE
    const escala = Math.min(CONTEUDO / imagem.width, maxAltura / imagem.height)
    const largura = imagem.width * escala
    const altura = imagem.height * escala
    estado.pagina?.drawImage(imagem, {
      x: MARGEM,
      y: estado.cursor - altura,
      width: largura,
      height: altura,
    })
  }

  const total = doc.getPageCount()
  if (total > 1) {
    doc.getPages().forEach((folha, indice) => {
      const marca = `${indice + 1}/${total}`
      const largura = fonteTexto.widthOfTextAtSize(marca, 9)
      folha.drawText(marca, {
        x: LARGURA - MARGEM - largura,
        y: 26,
        size: 9,
        font: fonteTexto,
        color: DOURADO,
      })
    })
  }

  doc.setTitle(TITULO, { showInWindowTitleBar: true })
  doc.setAuthor(IDENTIFICACAO_ELEVA)
  doc.setCreator('ELEVA Manutenção')
  doc.setProducer('ELEVA Manutenção')
  doc.setLanguage('pt-BR')
  return doc.save()
}
