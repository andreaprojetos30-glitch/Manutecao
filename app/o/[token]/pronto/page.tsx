import { redirect } from 'next/navigation'
import { CartaoEncerrado, CartaoIndisponivel } from '@/app/c/CartaoLink'
import { Moldura } from '@/app/componentes/Moldura'
import { tokenConfirmacaoValido } from '@/lib/confirmacao-sindico'
import { concessaoDoPedido, lerLinkPublicoAvulsa } from '@/lib/ocorrencia-avulsa-dados'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Confirmação · ELEVA Manutenção',
  robots: { index: false, follow: false },
}

export default async function ConfirmacaoOcorrenciaProntaPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  if (!tokenConfirmacaoValido(token)) return <CartaoIndisponivel />
  const leitura = await lerLinkPublicoAvulsa(token)
  if (!leitura) return <CartaoIndisponivel />
  if (leitura.estado === 'aberta') redirect(`/o/${token}`)
  const concessao = await concessaoDoPedido()
  if (!concessao || concessao.manutencaoId !== leitura.ocorrenciaId.toLowerCase()) {
    return <CartaoEncerrado />
  }
  return (
    <Moldura>
      <section className="cartao confirmacao">
        <p className="marca">ELEVA</p>
        <h1>Confirmação registrada</h1>
        <p className="ok" role="status">
          Confirmação recebida pelo link. Este registro não autentica a identidade de quem clicou.
        </p>
        <a className="baixar" href={`/o/${token}/pdf`}>
          Baixar o comunicado
        </a>
      </section>
    </Moldura>
  )
}
