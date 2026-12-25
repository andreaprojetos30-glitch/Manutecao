import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { CAMPOS_COMPROVANTE, prepararComprovante, type VisitaParaComprovante } from './comprovante.ts'
import {
  COR_DOURADO,
  COR_FUNDO,
  COR_VERDE,
  carregarRecursosComprovante,
  fecharComprovante,
  gerarPdfComprovante,
  quebrarTexto,
  tituloPdfPermitido,
  type RecursosPdfComprovante,
} from './comprovante-pdf.ts'

const SEGREDOS = [
  'SEGREDO-DESCRICAO',
  'SEGREDO-FOTO',
  'SEGREDO-PROVIDENCIA',
  'SEGREDO-SOLUCAO',
  'SEGREDO-SINDICO',
  'SEGREDO-OBS',
  'SEGREDO-CLASSIFICACAO',
  'SEGREDO-OCORRENCIA',
]

const PNG_MINIMO = Uint8Array.from(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
))

function visita(parcial: Partial<VisitaParaComprovante> = {}): VisitaParaComprovante {
  return {
    tipo: 'preventiva',
    numeroVisita: 2,
    quantidadeVisitas: 12,
    registroAnterior: false,
    status: 'realizada',
    condominio: 'Condomínio Açores de São José',
    dataEfetiva: '2026-03-18',
    prestador: 'Helena Duarte',
    equipamentos: [{ nome: 'Elíptico' }, { nome: 'Bicicleta horizontal' }],
    ...parcial,
  }
}

function junto(valor: string) {
  return valor.normalize('NFC').replace(/\s+/g, '')
}

function corDoOperador(args: unknown) {
  if (!Array.isArray(args) || args.length === 0) return null
  if (typeof args[0] === 'string' && /^#[0-9a-f]{6}$/i.test(args[0])) return args[0].toLowerCase()
  if (args.length >= 3 && args.every((item) => typeof item === 'number')) {
    const [r, g, b] = args as number[]
    const escala = r > 1 || g > 1 || b > 1 ? 1 : 255
    const hex = [r, g, b].map((canal) => Math.round(canal * escala).toString(16).padStart(2, '0')).join('')
    return `#${hex}`
  }
  return null
}

const LINK_INSTAGRAM = 'https://www.instagram.com/elevacondominio/'

type TrechoPdf = { texto: string; x: number; y: number; tamanho: number }
type LinkPdf = { url: string; rect: [number, number, number, number] }

function linkDaAnotacao(anotacao: unknown): LinkPdf | null {
  if (!anotacao || typeof anotacao !== 'object') return null
  const url = 'url' in anotacao ? anotacao.url : 'unsafeUrl' in anotacao ? anotacao.unsafeUrl : null
  const rect = 'rect' in anotacao && Array.isArray(anotacao.rect) ? anotacao.rect : null
  if (typeof url !== 'string' || url.length === 0 || !rect || rect.length < 4) return null
  return {
    url,
    rect: [Number(rect[0]), Number(rect[1]), Number(rect[2]), Number(rect[3])],
  }
}

async function lerPdf(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), isEvalSupported: false, disableWorker: true } as Parameters<typeof getDocument>[0]).promise
  const paginas: string[] = []
  const trechos: TrechoPdf[][] = []
  const links: LinkPdf[][] = []
  const cores = { verde: false, dourado: false, fundo: false }
  let imagem = false
  for (let numero = 1; numero <= pdf.numPages; numero += 1) {
    const pagina = await pdf.getPage(numero)
    const conteudo = await pagina.getTextContent()
    const itens: TrechoPdf[] = []
    for (const item of conteudo.items) {
      if (!('str' in item) || !item.str) continue
      const transform = 'transform' in item && Array.isArray(item.transform) ? item.transform : []
      itens.push({
        texto: item.str,
        x: Number(transform[4] ?? 0),
        y: Number(transform[5] ?? 0),
        tamanho: Math.abs(Number(transform[0] ?? 0)),
      })
    }
    trechos.push(itens)
    paginas.push(itens.map((item) => item.texto).join('\n'))
    const anotacoes = await pagina.getAnnotations()
    links.push(anotacoes.flatMap((anotacao) => {
      const link = linkDaAnotacao(anotacao)
      return link ? [link] : []
    }))
    const operadores = await pagina.getOperatorList()
    for (let indice = 0; indice < operadores.fnArray.length; indice += 1) {
      const operacao = operadores.fnArray[indice]
      if (operacao === OPS.paintImageXObject || operacao === OPS.paintXObject) imagem = true
      if (operacao !== OPS.setFillRGBColor) continue
      const hex = corDoOperador(operadores.argsArray[indice])
      if (hex === COR_VERDE) cores.verde = true
      if (hex === COR_DOURADO) cores.dourado = true
      if (hex === COR_FUNDO) cores.fundo = true
    }
  }
  return { paginas, trechos, links, texto: paginas.join('\n'), cores, imagem }
}

function urlsLiterais(bytes: Uint8Array) {
  return [...Buffer.from(bytes).toString('latin1').matchAll(/https?:\/\/[^()\s<>]+/g)].map((achado) => achado[0])
}

let recursos: RecursosPdfComprovante

test.before(async () => {
  recursos = await carregarRecursosComprovante()
})

test('título do PDF aceita só os quatro textos aprovados', () => {
  assert.equal(tituloPdfPermitido('VISITA 2/12'), true)
  assert.equal(tituloPdfPermitido('VISITA 1/36'), true)
  assert.equal(tituloPdfPermitido('VISITA 36/36'), true)
  assert.equal(tituloPdfPermitido('MANUTENÇÃO AVULSA'), true)
  assert.equal(tituloPdfPermitido('MANUTENÇÃO CORRETIVA'), true)
  assert.equal(tituloPdfPermitido('RETORNO TÉCNICO'), true)
  assert.equal(tituloPdfPermitido('VISITA 01/12'), false)
  assert.equal(tituloPdfPermitido('VISITA 37/36'), false)
  assert.equal(tituloPdfPermitido('MANUTENÇÃO 7 DE 12 — REALIZADA EM 10/10/2026'), false)
  assert.equal(tituloPdfPermitido('Registro administrativo anterior à implantação. Sem checklist, foto ou ocorrência.'), false)
})

test('comprovante fechado descarta campo fora da lista', () => {
  const preparado = prepararComprovante(visita())
  assert.ok(preparado.comprovante)
  const sujo = {
    ...preparado.comprovante,
    descricao: 'SEGREDO-DESCRICAO',
    foto: 'SEGREDO-FOTO',
    providencia: 'SEGREDO-PROVIDENCIA',
    solucao: 'SEGREDO-SOLUCAO',
  }
  const fechado = fecharComprovante(sujo)
  assert.ok(fechado)
  assert.deepEqual(Object.keys(fechado), [...CAMPOS_COMPROVANTE])
  assert.equal(JSON.stringify(fechado).includes('SEGREDO'), false)
})

test('PDF da visita traz a identidade e só os dados permitidos', async () => {
  const preparado = prepararComprovante(visita())
  assert.ok(preparado.comprovante)
  const gerado = await gerarPdfComprovante(preparado.comprovante, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  assert.equal(gerado.pdf[0], 0x25)
  assert.equal(Buffer.from(gerado.pdf.subarray(0, 5)).toString(), '%PDF-')

  const documento = await PDFDocument.load(gerado.pdf)
  const tamanho = documento.getPage(0).getSize()
  assert.ok(Math.abs(tamanho.width - 595.28) < 0.2)
  assert.ok(Math.abs(tamanho.height - 841.89) < 0.2)
  assert.equal(documento.getTitle(), 'VISITA 2/12')
  assert.equal(documento.getAuthor(), 'ELEVA')
  assert.equal(documento.getPageCount(), 1)

  const lido = await lerPdf(gerado.pdf)
  const texto = junto(lido.texto)
  for (const parte of ['ELEVA', '@elevacondominio', 'VISITA 2/12', 'Condomínio Açores de São José', '18/03/2026', 'Helena Duarte', 'Elíptico', 'Bicicleta horizontal']) {
    assert.equal(texto.includes(junto(parte)), true, parte)
  }
  const marca = lido.trechos[0].filter((trecho) => trecho.texto === 'ELEVA')
  const instagram = lido.trechos[0].filter((trecho) => trecho.texto === '@elevacondominio')
  assert.equal(marca.length, 1)
  assert.equal(instagram.length, 1)
  assert.ok(instagram[0].y < marca[0].y)
  assert.ok(instagram[0].tamanho < marca[0].tamanho)
  assert.ok(Math.abs(instagram[0].x - marca[0].x) < 0.5)
  assert.deepEqual(lido.links.map((pagina) => pagina.map((link) => link.url)), [[LINK_INSTAGRAM]])
  const caixa = lido.links[0][0].rect
  assert.ok(Math.abs(caixa[0] - instagram[0].x) < 1)
  assert.ok(caixa[1] < instagram[0].y)
  assert.ok(caixa[3] > instagram[0].y)
  assert.ok(caixa[3] < marca[0].y)
  assert.ok(urlsLiterais(gerado.pdf).every((url) => url === LINK_INSTAGRAM))
  assert.equal(lido.cores.verde, true)
  assert.equal(lido.cores.dourado, true)
  assert.equal(lido.cores.fundo, true)
  assert.equal(lido.imagem, true)
  assert.equal(lido.texto.includes('REALIZADA EM'), false)
  assert.equal(junto(lido.texto).includes(junto('Observações da ELEVA')), false)
  assert.equal(junto(lido.texto).includes(junto('Ocorrências identificadas')), false)
  assert.equal(lido.texto.includes('ocorrência'), false)
  assert.equal(lido.texto.includes('ocorrencia'), false)
})

test('os quatro títulos entram no PDF sem ocorrência', async () => {
  const casos = [
    { tipo: 'preventiva', numeroVisita: 24, quantidadeVisitas: 36, titulo: 'VISITA 24/36' },
    { tipo: 'avulsa', numeroVisita: null, quantidadeVisitas: null, titulo: 'MANUTENÇÃO AVULSA' },
    { tipo: 'corretiva', numeroVisita: null, quantidadeVisitas: null, titulo: 'MANUTENÇÃO CORRETIVA' },
    { tipo: 'corretiva_complementar', numeroVisita: null, quantidadeVisitas: null, titulo: 'RETORNO TÉCNICO' },
  ] as const

  for (const caso of casos) {
    const entrada = {
      ...visita({ tipo: caso.tipo, numeroVisita: caso.numeroVisita, quantidadeVisitas: caso.quantidadeVisitas }),
      descricao: 'SEGREDO-DESCRICAO',
      foto: 'SEGREDO-FOTO',
      providencia: 'SEGREDO-PROVIDENCIA',
      solucao: 'SEGREDO-SOLUCAO',
      observacao: 'SEGREDO-OBS',
      textoParaSindico: 'SEGREDO-SINDICO',
      equipamentos: [
        {
          nome: 'Elíptico',
          resultado: 'ocorrencia',
          resolvidaNoLocal: true,
          descricao: 'SEGREDO-DESCRICAO',
          foto: 'SEGREDO-FOTO',
          providencia: 'SEGREDO-PROVIDENCIA',
          solucao: 'SEGREDO-SOLUCAO',
        },
      ],
    }
    const preparado = prepararComprovante(entrada)
    assert.equal(preparado.comprovante?.titulo, caso.titulo)
    assert.ok(preparado.comprovante)
    const sujo = Object.assign({}, preparado.comprovante, {
      descricao: 'SEGREDO-DESCRICAO',
      foto: 'SEGREDO-FOTO',
      providencia: 'SEGREDO-PROVIDENCIA',
      solucao: 'SEGREDO-SOLUCAO',
      observacao: 'SEGREDO-OBS',
      textoParaSindico: 'SEGREDO-SINDICO',
      classificacao: 'SEGREDO-CLASSIFICACAO',
      ocorrencia: 'SEGREDO-OCORRENCIA',
    })
    const gerado = await gerarPdfComprovante(sujo, recursos)
    assert.equal(gerado.erro, null)
    assert.ok(gerado.pdf)
    const lido = await lerPdf(gerado.pdf)
    const cru = Buffer.from(gerado.pdf)
    assert.equal(junto(lido.texto).includes(junto(caso.titulo)), true)
    for (const segredo of SEGREDOS) {
      assert.equal(lido.texto.includes(segredo), false, segredo)
      assert.equal(cru.includes(Buffer.from(segredo)), false, segredo)
    }
    assert.equal(lido.texto.includes('resolvida'), false)
    assert.equal(lido.texto.includes('providencia'), false)
    assert.equal(lido.texto.includes('solucao'), false)
  }
})

test('nome longo e vários equipamentos quebram a página sem perder texto', async () => {
  const nomeLongo = 'Aparelho de musculação com identificação complementar muito longa para conferir a quebra de linha sem perder acentos: ação, coração e manutenção'
  const nomes = Array.from({ length: 48 }, (_, indice) => `Equipamento de exemplo ${String(indice + 1).padStart(2, '0')}`)
  nomes[10] = nomeLongo
  const preparado = prepararComprovante(visita({
    condominio: 'Residencial Parque das Acácias com nome complementar de exemplo para ocupar mais de uma linha no comprovante',
    prestador: 'João Carlos de Albuquerque e Sá',
    equipamentos: nomes.map((nome) => ({ nome })),
  }))
  assert.ok(preparado.comprovante)
  const gerado = await gerarPdfComprovante(preparado.comprovante, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const lido = await lerPdf(gerado.pdf)
  assert.ok(lido.paginas.length > 1)
  const texto = junto(lido.texto)
  assert.equal(texto.includes(junto(nomeLongo)), true)
  assert.equal(texto.includes(junto('Residencial Parque das Acácias com nome complementar de exemplo para ocupar mais de uma linha no comprovante')), true)
  assert.equal(texto.includes(junto('João Carlos de Albuquerque e Sá')), true)
  assert.equal(junto(lido.paginas[1]).includes('ELEVA'), true)
  assert.equal(junto(lido.paginas[1]).includes('@elevacondominio'), true)
  lido.links.forEach((pagina, indice) => {
    const marca = lido.trechos[indice].find((trecho) => trecho.texto === 'ELEVA')
    assert.ok(marca)
    assert.equal(pagina.length, 1)
    assert.equal(pagina[0].url, LINK_INSTAGRAM)
    assert.ok(pagina[0].rect[3] < marca.y)
  })
  for (const nome of nomes) assert.equal(texto.includes(junto(nome)), true, nome)
  assert.equal(junto(lido.paginas[1]).includes('VISITA2/12'), true)
  assert.equal(lido.texto.includes('SEGREDO'), false)
})

test('palavra sem espaço permanece inteira depois da quebra', async () => {
  const documento = await PDFDocument.create()
  documento.registerFontkit((await import('@pdf-lib/fontkit')).default)
  const fonte = await documento.embedFont(recursos.fonteTexto, {
    subset: true,
    features: { liga: false, clig: false, dlig: false, calt: false },
  })
  const palavra = 'Supercalifragilisticoespialidoso'
  const linhas = quebrarTexto(fonte, palavra, 12, 80)
  assert.ok(linhas.length > 1)
  assert.equal(linhas.join(''), palavra)
  for (const linha of linhas) assert.ok(fonte.widthOfTextAtSize(linha, 12) <= 80)
})

test('PDF só mostra a ressalva escrita pelo ADM', async () => {
  const ressalva = 'A visita foi realizada. Há uma questão em acompanhamento.'
  const preparado = prepararComprovante(visita(), ressalva)
  assert.ok(preparado.comprovante)
  const sujo = Object.assign({}, preparado.comprovante, {
    descricao: 'SEGREDO-DESCRICAO',
    foto: 'SEGREDO-FOTO',
    providencia: 'SEGREDO-PROVIDENCIA',
    solucao: 'SEGREDO-SOLUCAO',
    observacao: 'SEGREDO-OBS',
  })
  const gerado = await gerarPdfComprovante(sujo, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const lido = await lerPdf(gerado.pdf)
  assert.equal(junto(lido.texto).includes(junto('Observações da ELEVA')), true)
  assert.equal(junto(lido.texto).includes(junto(ressalva)), true)
  for (const segredo of SEGREDOS) assert.equal(lido.texto.includes(segredo), false, segredo)
  assert.equal(Buffer.from(gerado.pdf).includes(Buffer.from('SEGREDO')), false)
  assert.equal(lido.paginas.length, 1)
})

test('PDF recusa título antigo, equipamento com ocorrência e logo ausente', async () => {
  const preparado = prepararComprovante(visita())
  assert.ok(preparado.comprovante)
  const fraseAntiga = await gerarPdfComprovante({
    ...preparado.comprovante,
    titulo: 'MANUTENÇÃO 7 DE 12 — REALIZADA EM 10/10/2026',
  }, recursos)
  assert.equal(fraseAntiga.pdf, null)
  assert.equal(fraseAntiga.erro, 'O comprovante não pôde ser gerado.')

  const equipamentoSujo = await gerarPdfComprovante({
    ...preparado.comprovante,
    equipamentos: [{ nome: 'Elíptico', descricao: null, foto: 'SEGREDO-FOTO' } as unknown as { nome: string; descricao: string | null }],
  }, recursos)
  assert.equal(equipamentoSujo.erro, null)
  assert.ok(equipamentoSujo.pdf)
  const sujoLido = await lerPdf(equipamentoSujo.pdf)
  assert.equal(sujoLido.texto.includes('SEGREDO'), false)

  const semLogo = await gerarPdfComprovante(preparado.comprovante, {
    ...recursos,
    logo: new Uint8Array(),
  })
  assert.equal(semLogo.pdf, null)
})

test('PDF mostra só a ocorrência marcada e as Observações da ELEVA', async () => {
  const descricao = 'Correia frouxa no lado direito, com ruído na partida.'
  const observacao = 'A visita foi realizada. A correia segue em acompanhamento.'
  const preparado = prepararComprovante(visita({
    equipamentos: [{ nome: 'Elíptico' }, { nome: 'Bicicleta horizontal' }],
  }), observacao, [
    { equipamento: 'Elíptico', descricao },
  ])
  assert.ok(preparado.comprovante)
  const gerado = await gerarPdfComprovante(preparado.comprovante, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const lido = await lerPdf(gerado.pdf)
  const texto = junto(lido.texto)
  assert.equal(texto.includes(junto('Ocorrências identificadas')), false)
  assert.equal(texto.includes(junto('Elíptico')), true)
  assert.equal(texto.includes(junto(descricao)), true)
  assert.equal(texto.includes(junto('Bicicleta horizontal')), true)
  assert.equal(texto.includes(junto('Observações da ELEVA')), true)
  assert.equal(texto.includes(junto(observacao)), true)
  assert.equal(lido.texto.includes('SEGREDO'), false)
  const nome = lido.trechos[0].find((trecho) => trecho.texto === 'Elíptico')
  const detalhe = lido.trechos[0].find((trecho) => junto(trecho.texto).includes(junto('Correia frouxa')))
  assert.ok(nome)
  assert.ok(detalhe)
  assert.ok(detalhe.tamanho < nome.tamanho)
  assert.ok(Math.abs(detalhe.x - nome.x) < 0.5)
  assert.ok(detalhe.y < nome.y)
  assert.equal(lido.trechos[0].filter((trecho) => trecho.texto === 'Elíptico').length, 1)
})

test('descrição longa da ocorrência quebra a página sem perder texto', async () => {
  const descricao = `${'Texto longo da ocorrência para conferir a quebra de linha e a paginação. '.repeat(40)}Fim da descrição.`
  const preparado = prepararComprovante(visita(), null, [{ equipamento: 'Elíptico', descricao }])
  assert.ok(preparado.comprovante)
  const gerado = await gerarPdfComprovante(preparado.comprovante, recursos)
  assert.ok(gerado.pdf)
  const lido = await lerPdf(gerado.pdf)
  assert.ok(lido.paginas.length > 1)
  assert.equal(junto(lido.texto).includes(junto('Texto longo da ocorrência')), true)
  assert.equal(junto(lido.paginas[0]).includes(junto('Fim')), true)
  assert.equal(junto(lido.paginas[1]).includes(junto('da descrição.')), true)
  assert.equal(junto(lido.paginas[1]).includes(junto('Bicicleta horizontal')), true)
})

test('o logo oficial entra no arquivo', async () => {
  assert.equal(recursos.logo[0], 0x89)
  assert.equal(Buffer.from(recursos.logo.subarray(1, 4)).toString(), 'PNG')
  const preparado = prepararComprovante(visita())
  assert.ok(preparado.comprovante)
  const oficial = await gerarPdfComprovante(preparado.comprovante, recursos)
  const outro = await gerarPdfComprovante(preparado.comprovante, { ...recursos, logo: PNG_MINIMO })
  assert.ok(oficial.pdf)
  assert.ok(outro.pdf)
  assert.equal(Buffer.from(oficial.pdf).equals(Buffer.from(outro.pdf)), false)
})
