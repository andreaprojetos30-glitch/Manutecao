'use server'

import { redirect } from 'next/navigation'
import { validarAlteracaoSenha } from '@/lib/alterar-senha'
import { exigirDestino } from '@/lib/sessao'
import { supabaseConfigurado } from '@/lib/supabase/ambiente'
import { createClient } from '@/lib/supabase/server'

function destinoErro(erro: string): never {
  redirect(`/adm/conta?erro=${erro}`)
}

export async function alterarSenhaAdm(formData: FormData) {
  await exigirDestino('/adm')
  if (!supabaseConfigurado()) destinoErro('falha')

  const pedido = validarAlteracaoSenha({
    atual: String(formData.get('atual') ?? ''),
    nova: String(formData.get('nova') ?? ''),
    confirmacao: String(formData.get('confirmacao') ?? ''),
  })
  if (!pedido.ok) destinoErro(pedido.erro)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const email = user?.email?.trim() ?? ''
  if (!email) destinoErro('falha')

  const conferida = await supabase.auth.signInWithPassword({
    email,
    password: pedido.atual,
  })
  if (conferida.error) destinoErro('atual')

  const atualizada = await supabase.auth.updateUser({ password: pedido.password })
  if (atualizada.error) destinoErro('falha')

  redirect('/adm/conta?salvo=senha')
}
