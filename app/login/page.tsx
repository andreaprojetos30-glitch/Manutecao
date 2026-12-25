import { entrar } from '@/app/acoes'
import { Moldura } from '@/app/componentes/Moldura'
import { proximoAposLogin } from '@/lib/acesso'
import { supabaseConfigurado } from '@/lib/supabase/ambiente'

const mensagens: Record<string, string> = {
  credenciais: 'E-mail ou senha incorretos.',
  config: 'O Supabase ainda não está configurado neste ambiente.',
  pin: 'O acesso deste celular foi bloqueado depois de várias tentativas. Peça um novo link de ativação à ELEVA.',
  encerrado: 'Acesso encerrado neste celular. Peça um novo link de ativação à ELEVA.',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; aviso?: string; proximo?: string }>
}) {
  const params = await searchParams
  const configurado = supabaseConfigurado()
  const erro = params.erro ? mensagens[params.erro] : null
  const senhaDefinida = params.aviso === 'senha'
  const proximo = proximoAposLogin(params.proximo)
  const ocorrencia = proximo === '/ocorrencia'

  return (
    <Moldura rotulo={ocorrencia ? 'Ocorrência' : 'Manutenção'}>
      <section className="cartao">
        <h1>{ocorrencia ? 'ELEVA Ocorrência' : 'Manutenção'}</h1>
        <p className="subtitulo">Entre com o acesso liberado pela ELEVA.</p>
        {!configurado ? (
          <p className="aviso">{mensagens.config}</p>
        ) : null}
        {erro && configurado ? <p className="aviso">{erro}</p> : null}
        {senhaDefinida ? <p className="nota">Senha definida. Entre com seu e-mail e a nova senha.</p> : null}
        <form action={entrar}>
          {proximo ? <input type="hidden" name="proximo" value={proximo} /> : null}
          <label>
            E-mail
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              disabled={!configurado}
            />
          </label>
          <label>
            Senha
            <input
              id="senha"
              name="senha"
              type="password"
              autoComplete="current-password"
              required
              disabled={!configurado}
            />
          </label>
          <button type="submit" disabled={!configurado}>
            Entrar
          </button>
        </form>
        <p className="nota">Prestador: no primeiro acesso, abra o link enviado pela ELEVA. O celular permanece conectado e o PIN só desbloqueia esse acesso.</p>
      </section>
    </Moldura>
  )
}
