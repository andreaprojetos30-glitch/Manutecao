import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFString, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import { IDENTIFICACAO_ELEVA, LIMITE_OBSERVACAO_ADMINISTRACAO, type Comprovante, type OcorrenciaIdentificada } from '@/lib/comprovante'

export const COR_VERDE = '#1e3a2b'
export const COR_DOURADO = '#b08d57'
export const COR_FUNDO = '#f3f0ea'

const COR_TINTA = '#1c1c1c'
const LIMITE_TEXTO = 400
const LIMITE_EQUIPAMENTOS = 150
const LARGURA = 595.28
const ALTURA = 841.89
const MARGEM = 48
const BASE = 64
const CONTEUDO = LARGURA - MARGEM * 2
const HEADER = 108
const FAIXA = 4

const ROTULO_CONDOMINIO = 'Condomínio'
const ROTULO_DATA = 'Data efetiva'
const ROTULO_PRESTADOR = 'Prestador'
const ROTULO_EQUIPAMENTOS = 'Equipamentos atendidos'
const ROTULO_OBSERVACAO = 'Observações da ELEVA'
const LIMITE_DESCRICAO_OCORRENCIA = 4000
const TAMANHO_NOME_EQUIPAMENTO = 12
const TAMANHO_DESCRICAO_EQUIPAMENTO = 10
const PASSO_NOME_EQUIPAMENTO = 17
const PASSO_DESCRICAO_EQUIPAMENTO = 14
const RECUO_EQUIPAMENTO = 14
const ROTULO_FAIXA = 'MANUTENÇÃO'
const MARCA_INSTAGRAM = '@elevacondominio'
const LINK_INSTAGRAM = 'https://www.instagram.com/elevacondominio/'
const TAMANHO_INSTAGRAM = 8
const Y_INSTAGRAM = 12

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

export type RecursosPdfComprovante = {
  logo: Uint8Array
  fonteTitulo: Uint8Array
  fonteTexto: Uint8Array
  fonteRotulo: Uint8Array
}

export function tituloPdfPermitido(titulo: string) {
  if (titulo === 'MANUTENÇÃO AVULSA' || titulo === 'MANUTENÇÃO CORRETIVA' || titulo === 'RETORNO TÉCNICO') return true
  const encontrado = /^VISITA ([1-9]\d{0,3})\/([1-9]\d{0,3})$/.exec(titulo)
  if (!encontrado) return false
  return Number(encontrado[1]) <= Number(encontrado[2])
}

function textoAceito(valor: unknown, limite = LIMITE_TEXTO): valor is string {
  return typeof valor === 'string'
    && valor.length > 0
    && valor.length <= limite
    && valor === valor.trim()
    && !/[\u0000-\u001F\u007F]/.test(valor)
}

export function fecharComprovante(entrada: Comprovante | null | undefined): Comprovante | null {
  if (!entrada || typeof entrada !== 'object') return null
  const { identificacao, titulo, condominio, dataEfetiva, prestador, equipamentos, observacaoAdministracao, ocorrenciasIdentificadas } = entrada
  if (identificacao !== IDENTIFICACAO_ELEVA || typeof titulo !== 'string' || !tituloPdfPermitido(titulo)) return null
  if (!textoAceito(condominio) || !textoAceito(prestador) || !textoAceito(dataEfetiva)) return null
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(dataEfetiva)) return null
  if (!Array.isArray(equipamentos) || equipamentos.length === 0 || equipamentos.length > LIMITE_EQUIPAMENTOS) return null
  if (observacaoAdministracao !== null && observacaoAdministracao !== undefined && !textoAceito(observacaoAdministracao)) return null
  if (typeof observacaoAdministracao === 'string' && observacaoAdministracao.length > LIMITE_OBSERVACAO_ADMINISTRACAO) return null

  const nomes: Array<{ nome: string; descricao: string | null }> = []
  for (const item of equipamentos as unknown[]) {
    const nome = typeof item === 'string' ? item : item && typeof item === 'object' ? (item as { nome?: unknown }).nome : null
    const descricaoBruta = item && typeof item === 'object' ? (item as { descricao?: unknown }).descricao : null
    if (!textoAceito(nome)) return null
    if (descricaoBruta !== null && descricaoBruta !== undefined && !textoDescricaoAceito(descricaoBruta)) return null
    nomes.push({
      nome,
      descricao: typeof descricaoBruta === 'string' ? descricaoBruta : null,
    })
  }

  const ocorrencias: OcorrenciaIdentificada[] = []
  if (ocorrenciasIdentificadas !== undefined && ocorrenciasIdentificadas !== null) {
    if (!Array.isArray(ocorrenciasIdentificadas) || ocorrenciasIdentificadas.length > LIMITE_EQUIPAMENTOS) return null
    for (const item of ocorrenciasIdentificadas) {
      if (!item || typeof item !== 'object') return null
      if (!textoAceito(item.equipamento) || !textoDescricaoAceito(item.descricao)) return null
      ocorrencias.push({ equipamento: item.equipamento, descricao: item.descricao })
    }
  }

  for (const item of ocorrencias) {
    const alvo = nomes.find((linha) => linha.nome === item.equipamento && (!linha.descricao || linha.descricao === item.descricao))
    if (!alvo) return null
    alvo.descricao = item.descricao
  }

  return {
    identificacao: IDENTIFICACAO_ELEVA,
    titulo,
    condominio,
    dataEfetiva,
    prestador,
    equipamentos: nomes,
    observacaoAdministracao: observacaoAdministracao ?? null,
    ocorrenciasIdentificadas: nomes.flatMap((item) => (item.descricao ? [{ equipamento: item.nome, descricao: item.descricao }] : [])),
  }
}

function textoDescricaoAceito(valor: unknown): valor is string {
  return typeof valor === 'string'
    && valor.length > 0
    && valor.length <= LIMITE_DESCRICAO_OCORRENCIA
    && valor === valor.trim()
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(valor)
}

export function quebrarTexto(fonte: PDFFont, texto: string, tamanho: number, largura: number) {
  const linhas: string[] = []
  let atual = ''
  const cabe = (valor: string) => valor.length === 0 || fonte.widthOfTextAtSize(valor, tamanho) <= largura

  function partir(palavra: string) {
    if (cabe(palavra)) return palavra
    let pedaco = ''
    for (const caractere of Array.from(palavra)) {
      const proximo = pedaco + caractere
      if (pedaco && !cabe(proximo)) {
        linhas.push(pedaco)
        pedaco = caractere
      } else {
        pedaco = proximo
      }
    }
    return pedaco
  }

  for (const palavra of texto.split(' ')) {
    if (!atual) {
      atual = partir(palavra)
      continue
    }
    const candidata = `${atual} ${palavra}`
    if (cabe(candidata)) {
      atual = candidata
      continue
    }
    linhas.push(atual)
    atual = partir(palavra)
  }
  if (atual) linhas.push(atual)
  return linhas.length > 0 ? linhas : ['']
}

function caminhoDoRecurso(url: URL) {
  if (url.protocol === 'file:') return fileURLToPath(url)
  const nome = path.basename(url.pathname || url.href).replace(/\.[0-9a-f]{8}(?=\.(?:png|ttf)$)/, '')
  if (nome === 'logo-eleva.png') return path.join(process.cwd(), 'public', 'logo-eleva.png')
  if (nome.endsWith('.ttf')) return path.join(process.cwd(), 'lib', 'fontes', nome)
  return fileURLToPath(url)
}

async function lerBytes(url: URL) {
  return new Uint8Array(await readFile(caminhoDoRecurso(url)))
}

export async function carregarRecursosComprovante(): Promise<RecursosPdfComprovante> {
  const [logo, fonteTitulo, fonteTexto, fonteRotulo] = await Promise.all([
    lerBytes(new URL('../public/logo-eleva.png', import.meta.url)),
    lerBytes(new URL('./fontes/CormorantGaramond-SemiBold.ttf', import.meta.url)),
    lerBytes(new URL('./fontes/Outfit-Regular.ttf', import.meta.url)),
    lerBytes(new URL('./fontes/Outfit-Medium.ttf', import.meta.url)),
  ])
  return { logo, fonteTitulo, fonteTexto, fonteRotulo }
}

export async function gerarPdfComprovante(
  entrada: Comprovante,
  recursos: RecursosPdfComprovante,
): Promise<{ erro: string; pdf: null } | { erro: null; pdf: Uint8Array }> {
  const comprovante = fecharComprovante(entrada)
  if (!comprovante || !recursos?.logo?.byteLength || !recursos.fonteTitulo?.byteLength || !recursos.fonteTexto?.byteLength || !recursos.fonteRotulo?.byteLength) {
    return { erro: 'O comprovante não pôde ser gerado.', pdf: null }
  }

  try {
    const doc = await PDFDocument.create()
    doc.registerFontkit(fontkit)
    const fonteTitulo = await doc.embedFont(recursos.fonteTitulo, FONTE)
    const fonteTexto = await doc.embedFont(recursos.fonteTexto, FONTE)
    const fonteRotulo = await doc.embedFont(recursos.fonteRotulo, FONTE)
    const logo = await doc.embedPng(recursos.logo)
    const pdf = await desenhar(doc, comprovante, { fonteTitulo, fonteTexto, fonteRotulo, logo })
    return { erro: null, pdf }
  } catch {
    return { erro: 'O comprovante não pôde ser gerado.', pdf: null }
  }
}

async function desenhar(
  doc: PDFDocument,
  comprovante: Comprovante,
  fontes: { fonteTitulo: PDFFont; fonteTexto: PDFFont; fonteRotulo: PDFFont; logo: PDFImage },
) {
  const { fonteTitulo, fonteTexto, fonteRotulo, logo } = fontes
  const estado: { pagina: PDFPage | null; cursor: number; rotuloAberto: string | null } = {
    pagina: null,
    cursor: 0,
    rotuloAberto: null,
  }

  function desenharRodape(folha: PDFPage) {
    folha.drawText(comprovante.identificacao, {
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
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(LINK_INSTAGRAM),
      },
    }))
    folha.node.addAnnot(anotacao)
  }

  function novaPagina(continuacao: boolean) {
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
    if (!continuacao) return

    for (const linha of quebrarTexto(fonteTitulo, comprovante.titulo, 16, CONTEUDO)) {
      folha.drawText(linha, { x: MARGEM, y: estado.cursor, size: 16, font: fonteTitulo, color: VERDE })
      estado.cursor -= 22
    }
    estado.cursor -= 8
    if (!estado.rotuloAberto) return
    folha.drawText(estado.rotuloAberto, { x: MARGEM, y: estado.cursor, size: 9, font: fonteRotulo, color: DOURADO })
    estado.cursor -= 16
  }

  function garantir(altura: number) {
    if (estado.cursor - altura < BASE) novaPagina(true)
  }

  function escreverValor(linhas: string[], tamanho: number, passo: number, recuo: number) {
    for (const linha of linhas) {
      garantir(passo)
      estado.pagina?.drawText(linha, { x: MARGEM + recuo, y: estado.cursor, size: tamanho, font: fonteTexto, color: TINTA })
      estado.cursor -= passo
    }
  }

  function campo(rotulo: string, valor: string) {
    const linhas = quebrarTexto(fonteTexto, valor, 13, CONTEUDO)
    garantir(16 + 18)
    estado.rotuloAberto = rotulo
    estado.pagina?.drawText(rotulo, { x: MARGEM, y: estado.cursor, size: 9, font: fonteRotulo, color: DOURADO })
    estado.cursor -= 16
    escreverValor(linhas, 13, 18, 0)
    estado.rotuloAberto = null
    estado.cursor -= 12
  }

  novaPagina(false)
  for (const linha of quebrarTexto(fonteTitulo, comprovante.titulo, 26, CONTEUDO)) {
    estado.pagina?.drawText(linha, { x: MARGEM, y: estado.cursor, size: 26, font: fonteTitulo, color: VERDE })
    estado.cursor -= 32
  }
  estado.cursor -= 2
  estado.pagina?.drawRectangle({ x: MARGEM, y: estado.cursor, width: 56, height: 2, color: DOURADO })
  estado.cursor -= 28

  campo(ROTULO_CONDOMINIO, comprovante.condominio)
  campo(ROTULO_DATA, comprovante.dataEfetiva)
  campo(ROTULO_PRESTADOR, comprovante.prestador)

  garantir(16 + PASSO_NOME_EQUIPAMENTO)
  estado.rotuloAberto = ROTULO_EQUIPAMENTOS
  estado.pagina?.drawText(ROTULO_EQUIPAMENTOS, { x: MARGEM, y: estado.cursor, size: 9, font: fonteRotulo, color: DOURADO })
  estado.cursor -= 18
  for (const item of comprovante.equipamentos) {
    const linhasNome = quebrarTexto(fonteTexto, item.nome, TAMANHO_NOME_EQUIPAMENTO, CONTEUDO - 16)
    const linhasDescricao = item.descricao
      ? item.descricao.split('\n').flatMap((paragrafo) => (
        paragrafo
          ? quebrarTexto(fonteTexto, paragrafo, TAMANHO_DESCRICAO_EQUIPAMENTO, CONTEUDO - RECUO_EQUIPAMENTO)
          : []
      ))
      : []
    garantir(PASSO_NOME_EQUIPAMENTO + (linhasDescricao.length > 0 ? 2 + PASSO_DESCRICAO_EQUIPAMENTO : 0))
    linhasNome.forEach((linha, indice) => {
      garantir(PASSO_NOME_EQUIPAMENTO)
      if (indice === 0) {
        estado.pagina?.drawRectangle({ x: MARGEM, y: estado.cursor + 3, width: 4.5, height: 4.5, color: DOURADO })
      }
      estado.pagina?.drawText(linha, {
        x: MARGEM + RECUO_EQUIPAMENTO,
        y: estado.cursor,
        size: TAMANHO_NOME_EQUIPAMENTO,
        font: fonteTexto,
        color: TINTA,
      })
      estado.cursor -= PASSO_NOME_EQUIPAMENTO
    })
    if (linhasDescricao.length > 0) {
      estado.cursor -= 2
      for (const linha of linhasDescricao) {
        garantir(PASSO_DESCRICAO_EQUIPAMENTO)
        estado.pagina?.drawText(linha, {
          x: MARGEM + RECUO_EQUIPAMENTO,
          y: estado.cursor,
          size: TAMANHO_DESCRICAO_EQUIPAMENTO,
          font: fonteTexto,
          color: TINTA,
        })
        estado.cursor -= PASSO_DESCRICAO_EQUIPAMENTO
      }
    }
    estado.cursor -= 3
  }
  estado.rotuloAberto = null

  if (comprovante.observacaoAdministracao) {
    estado.cursor -= 4
    campo(ROTULO_OBSERVACAO, comprovante.observacaoAdministracao)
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

  doc.setTitle(comprovante.titulo, { showInWindowTitleBar: true })
  doc.setAuthor(IDENTIFICACAO_ELEVA)
  doc.setCreator('ELEVA Manutenção')
  doc.setProducer('ELEVA Manutenção')
  doc.setLanguage('pt-BR')
  return doc.save()
}
