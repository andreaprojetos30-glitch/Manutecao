'use server'

import { redirect } from 'next/navigation'
import { destinoOperacional, proximoAposLogin } from '@/lib/acesso'
import { supabaseConfigurado } from '@/lib/supabase/ambiente'
import { createClient } from '@/lib/supabase/server'

export async function entrar(formData: FormData) {
  if (!supabaseConfigurado()) {
    redirect('/login?erro=config')
  }

  const email = String(formData.get('email') ?? '').trim()
  const senha = String(formData.get('senha') ?? '')
  const proximo = proximoAposLogin(String(formData.get('proximo') ?? ''))
  const loginErro = proximo ? `/login?erro=credenciais&proximo=${proximo}` : '/login?erro=credenciais'
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: senha,
  })

  if (error) {
    redirect(loginErro)
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect(loginErro)
  }

  const { data: usuario } = await supabase
    .from('usuarios')
    .select('perfil, ativo')
    .eq('id', user.id)
    .maybeSingle()

  const destino = destinoOperacional(usuario?.perfil, usuario?.ativo ?? false)
  redirect(destino === '/adm' && proximo ? proximo : destino)
}

export async function sair() {
  if (supabaseConfigurado()) {
    const supabase = await createClient()
    await supabase.auth.signOut({ scope: 'local' })
  }
  redirect('/login')
}
