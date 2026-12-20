import { concessaoDoPedido, pdfDoLinkAvulsa } from '@/lib/ocorrencia-avulsa-dados'

export const dynamic = 'force-dynamic'

export async function GET(_pedido: Request, contexto: { params: Promise<{ token: string }> }) {
  const { token } = await contexto.params
  const pdf = await pdfDoLinkAvulsa(token, await concessaoDoPedido())
  if (!pdf) {
    return new Response('Comunicado indisponível.', {
      status: 404,
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': 'text/plain; charset=utf-8',
      },
    })
  }
  const disposicao = pdf.disposicao === 'attachment' ? 'attachment' : 'inline'
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposicao}; filename="ocorrencia-avulsa.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
