'use server'

import { redirect } from 'next/navigation'
import { concluirDefinicaoSenha, type ErroDefinicaoSenha } from '@/lib/definir-senha'
import { supabaseConfigurado } from '@/lib/supabase/ambiente'
import { createClient } from '@/lib/supabase/server'

function destinoErro(erro: ErroDefinicaoSenha) {
  redirect(`/definir-senha?erro=${erro}`)
}

export async function definirSenha(formData: FormData) {
  if (!supabaseConfigurado()) destinoErro('link')

  const tipo = String(formData.get('tipo') ?? '')
  const tokenHash = String(formData.get('token_hash') ?? '')
  const senha = String(formData.get('senha') ?? '')
  const confirmacao = String(formData.get('confirmacao') ?? '')
  const supabase = await createClient()
  let sessaoAberta = false

  const resultado = await concluirDefinicaoSenha(
    { tipo, tokenHash, senha, confirmacao },
    {
      async verifyRecovery(token) {
        const verificado = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: token })
        if (verificado.error || !verificado.data.session) return null
        sessaoAberta = true
        return { accessToken: verificado.data.session.access_token }
      },
      async atualizarSenha(password) {
        const atualizado = await supabase.auth.updateUser({ password })
        return !atualizado.error
      },
      async encerrar() {
        if (!sessaoAberta) return
        await supabase.auth.signOut({ scope: 'global' })
        sessaoAberta = false
      },
    },
  )

  if (!resultado.ok) destinoErro(resultado.erro)
  redirect('/login?aviso=senha')
}
