import { definirSenha } from '@/app/definir-senha/acoes'
import { Moldura } from '@/app/componentes/Moldura'
import { pedidoDoLink, type ErroDefinicaoSenha } from '@/lib/definir-senha'

export const metadata = { title: 'Definir senha · ELEVA Manutenção' }

const mensagens: Record<ErroDefinicaoSenha, string> = {
  link: 'Este link não pode definir a senha. Peça um novo link à ELEVA.',
  curta: 'A senha precisa ter pelo menos 8 caracteres.',
  confirma: 'A confirmação da senha não confere.',
}

export default async function DefinirSenhaPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string; erro?: string }>
}) {
  const params = await searchParams
  const token = pedidoDoLink(params.type ?? null, params.token_hash ?? null)
  const erro = params.erro === 'link' || params.erro === 'curta' || params.erro === 'confirma' ? mensagens[params.erro] : null

  return (
    <Moldura>
      <section className="cartao">
        <h1>Definir senha</h1>
        <p className="subtitulo">Use o link enviado ao seu e-mail para escolher a sua senha.</p>
        {erro ? <p className="aviso">{erro}</p> : null}
        {token ? (
          <form action={definirSenha}>
            <input type="hidden" name="tipo" value="recovery" />
            <input type="hidden" name="token_hash" value={token} />
            <label>
              Nova senha
              <input name="senha" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <label>
              Confirme a senha
              <input name="confirmacao" type="password" autoComplete="new-password" required minLength={8} />
            </label>
            <button type="submit">Definir senha</button>
          </form>
        ) : (
          <p className="aviso">Este link não pode definir a senha. Peça um novo link à ELEVA.</p>
        )}
      </section>
    </Moldura>
  )
}
