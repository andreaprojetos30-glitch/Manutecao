import { ativarComLink } from '@/app/ativar/acoes'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { Moldura } from '@/app/componentes/Moldura'
import { PassosAtalho } from '@/app/prestador/PassosAtalho'
import {
  classificarNavegador,
  linkAbrirNoChrome,
  passosSairDoWhatsapp,
  podeConsumirAtivacao,
} from '@/lib/atalho'
import { tokenAtivacaoValido } from '@/lib/desbloqueio'
import { supabaseConfigurado } from '@/lib/supabase/ambiente'
import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ativar acesso · ELEVA Manutenção' }

export default async function AtivarTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ erro?: string }>
}) {
  const { token } = await params
  const query = await searchParams
  const valido = tokenAtivacaoValido(token)
  const configurado = supabaseConfigurado()
  const cabecalho = await headers()
  const navegador = classificarNavegador(cabecalho.get('user-agent') ?? '')
  const host = cabecalho.get('x-forwarded-host') ?? cabecalho.get('host') ?? ''
  const proto = cabecalho.get('x-forwarded-proto') ?? 'https'
  const absoluto = valido && host ? `${proto}://${host}/ativar/${token}` : ''
  const chrome = navegador.sistema === 'android' ? linkAbrirNoChrome(absoluto) : null
  const seguir = valido && configurado && query.erro !== 'ativacao' && query.erro !== 'celular'
  const ativarAqui = seguir && podeConsumirAtivacao(navegador)

  return (
    <Moldura>
      <section className="cartao">
        <h1>{navegador.whatsapp ? 'Abra no navegador do celular' : 'Ativar acesso'}</h1>
        {navegador.whatsapp ? (
          <p className="subtitulo">Este link está dentro do WhatsApp. Ativar aqui não deixa o atalho funcionar.</p>
        ) : (
          <p className="subtitulo">Este celular fica conectado. Em seguida você escolhe um PIN de 3 números.</p>
        )}
        {!valido || query.erro === 'ativacao' ? (
          <p className="aviso">Este link de ativação não vale mais. Peça um novo à ELEVA.</p>
        ) : null}
        {!configurado ? <p className="aviso">O Supabase ainda não está configurado neste ambiente.</p> : null}
        {query.erro === 'celular' ? (
          <p className="aviso">Abra este link no celular do prestador. No computador da ELEVA o acesso de administrador continua o mesmo.</p>
        ) : null}
        {seguir && navegador.whatsapp ? (
          <>
            {chrome ? (
              <p className="atalho-entrada">
                <a className="botao" href={chrome}>
                  Abrir no Chrome
                </a>
              </p>
            ) : null}
            <PassosAtalho passos={passosSairDoWhatsapp(navegador.sistema)} />
            <p className="nota">O link continua valendo. A ativação só acontece no Chrome ou no Safari.</p>
          </>
        ) : null}
        {ativarAqui ? (
          <form action={ativarComLink}>
            <input type="hidden" name="token" value={token} />
            <p className="nota">
              Ative somente no Chrome ou no Safari. Se esta página estiver dentro do WhatsApp, abra o link no
              navegador antes de continuar. A ELEVA não vê o PIN. O link funciona uma vez.
            </p>
            <BotaoSubmit pendenteTexto="Ativando…">Ativar meu acesso</BotaoSubmit>
          </form>
        ) : null}
      </section>
    </Moldura>
  )
}
