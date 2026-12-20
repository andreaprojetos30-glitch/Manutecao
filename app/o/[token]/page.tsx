import { CartaoEncerrado, CartaoIndisponivel } from '@/app/c/CartaoLink'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { Moldura } from '@/app/componentes/Moldura'
import { confirmarOcorrenciaAvulsa } from '@/app/o/[token]/acoes'
import { dataHumana } from '@/lib/cadastros'
import { lerLinkPublicoAvulsa } from '@/lib/ocorrencia-avulsa-dados'

export const dynamic = 'force-dynamic'
export const metadata = {
  title: 'Confirmação · ELEVA Manutenção',
  robots: { index: false, follow: false },
}

export default async function ConfirmacaoOcorrenciaAvulsaPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const leitura = await lerLinkPublicoAvulsa(token)
  if (!leitura) return <CartaoIndisponivel />
  if (leitura.estado === 'encerrada') return <CartaoEncerrado />
  const pdf = `/o/${token}/pdf`

  return (
    <Moldura>
      <section className="cartao confirmacao">
        <p className="marca">ELEVA</p>
        <h1>Ocorrência avulsa</h1>
        <p className="subtitulo">{leitura.condominio}</p>
        <dl className="ficha">
          <div>
            <dt>Data</dt>
            <dd>{dataHumana(leitura.data)}</dd>
          </div>
        </dl>
        <a className="leitura-pdf" href={pdf}>
          <object data={pdf} type="application/pdf" aria-label="Comunicado da ocorrência avulsa">
            Abrir o comunicado
          </object>
        </a>
        <p className="nota">
          A confirmação registra o recebimento pelo link e não autentica a identidade de quem clicou.
        </p>
        <form action={confirmarOcorrenciaAvulsa}>
          <input type="hidden" name="token" value={token} />
          <BotaoSubmit pendenteTexto="Confirmando…">Confirmar recebimento e baixar PDF</BotaoSubmit>
        </form>
      </section>
    </Moldura>
  )
}
