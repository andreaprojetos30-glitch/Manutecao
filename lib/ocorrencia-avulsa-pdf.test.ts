import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { carregarRecursosComprovante } from './comprovante-pdf.ts'
import { fecharComunicadoOcorrenciaAvulsa, gerarPdfOcorrenciaAvulsa } from './ocorrencia-avulsa-pdf.ts'

const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00])

test('o PDF da ocorrência avulsa traz a identidade, o texto inteiro e não usa numeração de visita', async () => {
  const recursos = await carregarRecursosComprovante()
  const gerado = await gerarPdfOcorrenciaAvulsa({
    condominio: 'Condomínio Laboratório ELEVA',
    contrato: 'LAB-PUB-130 Condomínio Publicação Laboratório',
    data: '2026-12-20',
    responsavel: 'ADM Laboratório',
    observacoes: 'Piso da piscina molhado e sinalizado.',
    fotos: [],
  }, recursos)
  assert.equal(gerado.erro, null)
  assert.ok(gerado.pdf)
  const texto = await textoPdf(gerado.pdf!.slice())
  assert.equal(texto.includes('OCORRÊNCIA AVULSA'), true)
  assert.equal(texto.includes('Condomínio Laboratório ELEVA'), true)
  assert.equal(texto.includes('Piso da piscina molhado e sinalizado.'), true)
  assert.equal(texto.includes('VISITA'), false)
  assert.equal(texto.includes('00000000-0000-4000-8000'), false)
  const doc = await PDFDocument.load(gerado.pdf!.slice())
  assert.equal(doc.getPageCount() >= 1, true)
})

test('o comunicado recusa observação acima do limite e foto que não seja JPG ou PNG', () => {
  assert.equal(fecharComunicadoOcorrenciaAvulsa({
    condominio: 'Condomínio',
    contrato: '2026-001 Condomínio',
    data: '2026-12-20',
    responsavel: 'ADM',
    observacoes: 'a'.repeat(1801),
    fotos: [],
  }), null)
  assert.equal(fecharComunicadoOcorrenciaAvulsa({
    condominio: 'Condomínio',
    contrato: '2026-001 Condomínio',
    data: '2026-12-20',
    responsavel: 'ADM',
    observacoes: 'Texto válido.',
    fotos: [{ bytes: WEBP, tipo: 'jpg' }],
  }), null)
})

async function textoPdf(bytes: Uint8Array) {
  const documento = await getDocument({ data: bytes.slice(), isEvalSupported: false, disableWorker: true } as Parameters<typeof getDocument>[0]).promise
  const partes: string[] = []
  for (let pagina = 1; pagina <= documento.numPages; pagina += 1) {
    const atual = await documento.getPage(pagina)
    const conteudo = await atual.getTextContent()
    partes.push(conteudo.items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }
  return partes.join('\n')
}
