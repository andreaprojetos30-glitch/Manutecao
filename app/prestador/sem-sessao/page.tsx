import { Moldura } from '@/app/componentes/Moldura'
import { lerSessao } from '@/lib/sessao'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Acesso do celular · ELEVA Manutenção' }

export default async function SemSessaoPage() {
  const sessao = await lerSessao()
  if (sessao) redirect(sessao.destino)

  return (
    <Moldura>
      <section className="cartao">
        <h1>Este celular não está conectado</h1>
        <p className="subtitulo">O atalho abriu o navegador, mas o acesso deste aparelho não está mais aqui.</p>
        <p>
          Peça à ELEVA um novo link de ativação. Abra esse link no Chrome ou no Safari, fora do WhatsApp. O link
          funciona uma vez e pede o PIN de novo.
        </p>
        <p className="nota">A ELEVA envia o link. Este celular não usa e-mail e senha para voltar.</p>
      </section>
    </Moldura>
  )
}
