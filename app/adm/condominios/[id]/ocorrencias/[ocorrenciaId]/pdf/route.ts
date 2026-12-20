import { pdfAdmOcorrenciaAvulsa, lerFichaOcorrenciaAvulsa } from '@/lib/ocorrencia-avulsa-dados'
import { exigirDestino } from '@/lib/sessao'

export const dynamic = 'force-dynamic'

export async function GET(pedido: Request, contexto: { params: Promise<{ id: string; ocorrenciaId: string }> }) {
  await exigirDestino('/adm')
  const { id, ocorrenciaId } = await contexto.params
  const ficha = await lerFichaOcorrenciaAvulsa(id, ocorrenciaId)
  const ordemPedida = Number(new URL(pedido.url).searchParams.get('ordem') ?? '')
  const documento = Number.isInteger(ordemPedida) && ordemPedida > 0
    ? ficha?.documentos.find((item) => item.ordem === ordemPedida)
    : ficha?.documentos[ficha.documentos.length - 1]
  const caminho = documento?.caminho ?? ficha?.caminhoPdf
  const pdf = caminho ? await pdfAdmOcorrenciaAvulsa(ocorrenciaId, caminho) : null
  if (!pdf) {
    return new Response('Comunicado indisponível.', {
      status: 404,
      headers: { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="ocorrencia-avulsa.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
