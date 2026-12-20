import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { carregarRecursosComprovante } from './comprovante-pdf.ts'
import { fecharComunicadoOcorrenciaAvulsa, gerarPdfOcorrenciaAvulsa } from './ocorrencia-avulsa-pdf.ts'

const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00])

const BASE = {
  condominio: 'Condomínio Laboratório ELEVA',
  contrato: 'LAB-PUB-130',
  sindico: 'Helena Duarte',
  data: '2026-12-20',
  responsavel: 'ADM Laboratório',
  observacoes: 'Piso da piscina molhado e sinalizado.',
  fotos: [] as [],
}

test('o PDF da ocorrência avulsa traz a identidade, o síndico, o contrato só com o número e o responsável ELEVA', async () => {
  const recursos = await carregarRecursosComprovante()
  const gerado = await gerarPdfOcorrenciaAvulsa(BASE, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const texto = await textoPdf(gerado.pdf!.slice())
  assert.equal(texto.includes('OCORRÊNCIA AVULSA'), true)
  assert.equal(texto.includes('Condomínio Laboratório ELEVA'), true)
  assert.equal(texto.includes('LAB-PUB-130'), true)
  assert.equal(texto.includes('LAB-PUB-130 Condomínio'), false)
  assert.equal(texto.includes('Síndico'), true)
  assert.equal(texto.includes('Helena Duarte'), true)
  assert.equal(texto.includes('Responsável ELEVA'), true)
  assert.equal(texto.includes('Piso da piscina molhado e sinalizado.'), true)
  assert.equal(texto.includes('VISITA'), false)
  assert.equal(texto.includes('00000000-0000-4000-8000'), false)
  const campos = texto.replace(/\s+/g, ' ')
  assert.equal(campos.indexOf('Contrato') < campos.indexOf('Síndico'), true)
  assert.equal(campos.indexOf('Síndico') < campos.indexOf('Data'), true)
  assert.equal(campos.indexOf('Responsável ELEVA') < campos.indexOf('Observações'), true)
  const doc = await PDFDocument.load(gerado.pdf!.slice())
  assert.equal(doc.getPageCount() >= 1, true)
})

test('o PDF emitido conserva o síndico mesmo depois de outro nome ser usado numa nova geração', async () => {
  const recursos = await carregarRecursosComprovante()
  const original = await gerarPdfOcorrenciaAvulsa(BASE, recursos)
  const correcao = await gerarPdfOcorrenciaAvulsa({
    ...BASE,
    sindico: 'Carlos Mendes',
    observacoes: 'Piso da piscina seco e liberado.',
  }, recursos)
  assert.ok(original.pdf)
  assert.ok(correcao.pdf)
  const textoOriginal = await textoPdf(original.pdf!.slice())
  const textoCorrecao = await textoPdf(correcao.pdf!.slice())
  assert.equal(textoOriginal.includes('Helena Duarte'), true)
  assert.equal(textoOriginal.includes('Carlos Mendes'), false)
  assert.equal(textoOriginal.includes('Piso da piscina molhado e sinalizado.'), true)
  assert.equal(textoCorrecao.includes('Carlos Mendes'), true)
  assert.equal(textoCorrecao.includes('Helena Duarte'), false)
  assert.equal(textoCorrecao.includes('Síndico'), true)
  assert.equal(textoCorrecao.includes('Responsável ELEVA'), true)
  assert.equal(textoCorrecao.includes('LAB-PUB-130'), true)
})

test('as observações de 1800 caracteres permanecem inteiras no PDF com o campo Síndico', async () => {
  const recursos = await carregarRecursosComprovante()
  const observacoes = ('Durante a vistoria da academia o piso estava molhado e a equipe sinalizou o trecho. ').repeat(30).slice(0, 1800)
  assert.equal(observacoes.length, 1800)
  const gerado = await gerarPdfOcorrenciaAvulsa({ ...BASE, observacoes }, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const texto = await textoPdf(gerado.pdf!.slice())
  assert.equal(texto.includes('Síndico'), true)
  const doc = await PDFDocument.load(gerado.pdf!.slice())
  const paginas = []
  for (let numero = 1; numero <= doc.getPageCount(); numero += 1) {
    paginas.push(await lerPagina(gerado.pdf!.slice(), numero))
  }
  const rotuloObservacoes = paginas[0].find((item) => item.texto === 'Observações')
  assert.ok(rotuloObservacoes)
  const linhasPagina1 = paginas[0].filter((item) => item.y < rotuloObservacoes.y && item.y >= 64 && item.texto !== 'ELEVA' && item.texto !== '@elevacondominio' && !/^\d+\/\d+$/.test(item.texto))
  const linhasSeguintes = paginas.slice(1).flatMap((pagina) => pagina.filter((item) => item.y < 720 && item.y >= 64 && item.texto !== 'ELEVA' && item.texto !== '@elevacondominio' && item.texto !== 'OCORRÊNCIA' && !/^\d+\/\d+$/.test(item.texto)))
  const junto = [...linhasPagina1, ...linhasSeguintes].map((item) => item.texto).join('').replace(/\s+/g, '')
  assert.equal(junto.includes(observacoes.replace(/\s+/g, '')), true)
  assert.equal(linhasPagina1.length >= 20, true)
})

test('o comunicado recusa observação acima do limite, foto que não seja JPG ou PNG e síndico ausente', () => {
  assert.equal(fecharComunicadoOcorrenciaAvulsa({
    ...BASE,
    observacoes: 'a'.repeat(1801),
  }), null)
  assert.equal(fecharComunicadoOcorrenciaAvulsa({
    ...BASE,
    fotos: [{ bytes: WEBP, tipo: 'jpg' }],
  }), null)
  assert.equal(fecharComunicadoOcorrenciaAvulsa({
    ...BASE,
    sindico: '',
  }), null)
  assert.equal(fecharComunicadoOcorrenciaAvulsa(BASE)?.contrato, 'LAB-PUB-130')
  assert.equal(fecharComunicadoOcorrenciaAvulsa(BASE)?.sindico, 'Helena Duarte')
})

test('a geração do PDF original e da correção usa o número do contrato e o síndico vigente', () => {
  const acoes = fs.readFileSync('app/adm/condominios/acoes-documento-avulsa.ts', 'utf8')
  const dados = fs.readFileSync('lib/ocorrencia-avulsa-dados.ts', 'utf8')
  assert.equal(acoes.includes('contrato: ficha.contratoNumero'), true)
  assert.equal(acoes.includes('sindico: ficha.sindicoNome'), true)
  assert.equal(acoes.includes('contrato: ficha.contratoRotulo'), false)
  assert.equal(acoes.includes('gerarEGuardar(condominioId, ocorrenciaId, true)'), true)
  assert.equal(acoes.includes('gerarEGuardar(condominioId, ocorrenciaId, false'), true)
  assert.equal(dados.includes('sindicosDoCondominio'), true)
  assert.equal(dados.includes('sindico.ativo'), true)
})

async function textoPdf(bytes: Uint8Array) {
  const paginas = []
  const documento = await getDocument({ data: bytes.slice(), isEvalSupported: false, disableWorker: true } as Parameters<typeof getDocument>[0]).promise
  for (let pagina = 1; pagina <= documento.numPages; pagina += 1) {
    const atual = await documento.getPage(pagina)
    const conteudo = await atual.getTextContent()
    paginas.push(conteudo.items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }
  return paginas.join('\n')
}

async function lerPagina(bytes: Uint8Array, numero: number) {
  const documento = await getDocument({ data: bytes.slice(), isEvalSupported: false, disableWorker: true } as Parameters<typeof getDocument>[0]).promise
  const pagina = await documento.getPage(numero)
  const conteudo = await pagina.getTextContent()
  return conteudo.items.flatMap((item) => {
    if (!('str' in item) || !item.str) return []
    const transform = 'transform' in item && Array.isArray(item.transform) ? item.transform : []
    return [{ texto: item.str, y: Number(transform[5] ?? 0) }]
  })
}
