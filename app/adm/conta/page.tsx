import { alterarSenhaAdm } from '@/app/adm/conta/acoes'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { Painel } from '@/app/adm/componentes/Painel'
import { mensagemAlteracaoSenha, textoSenhaAlterada } from '@/lib/alterar-senha'
import { exigirDestino } from '@/lib/sessao'

export const metadata = { title: 'Minha conta · ELEVA Manutenção' }

export default async function ContaAdmPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; salvo?: string }>
}) {
  await exigirDestino('/adm')
  const params = await searchParams
  const erro = mensagemAlteracaoSenha(params.erro)
  const salvo = textoSenhaAlterada(params.salvo)

  return (
    <Painel atual="inicio">
      <h1>Minha conta</h1>
      <p className="subtitulo">Altere a senha do seu acesso administrativo.</p>
      {salvo ? (
        <p className="ok" role="status">
          {salvo}
        </p>
      ) : null}
      {erro ? (
        <p className="aviso" role="alert">
          {erro}
        </p>
      ) : null}
      <form action={alterarSenhaAdm}>
        <label>
          Senha atual
          <input name="atual" type="password" autoComplete="current-password" required />
        </label>
        <label>
          Nova senha
          <input name="nova" type="password" autoComplete="new-password" required minLength={8} />
        </label>
        <label>
          Confirmação
          <input name="confirmacao" type="password" autoComplete="new-password" required minLength={8} />
        </label>
        <div className="acoes">
          <BotaoSubmit pendenteTexto="Alterando…">Alterar senha</BotaoSubmit>
          <a className="botao botao-secundario" href="/adm">
            Voltar
          </a>
        </div>
      </form>
    </Painel>
  )
}
