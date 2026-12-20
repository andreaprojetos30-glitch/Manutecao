export type Destino = '/adm' | '/prestador' | '/sem-acesso'

export function destinoOperacional(
  perfil: string | null | undefined,
  ativo: boolean,
): Destino {
  if (!ativo) return '/sem-acesso'
  if (perfil === 'admin') return '/adm'
  if (perfil === 'prestador') return '/prestador'
  return '/sem-acesso'
}

function caminhoAtivacao(pathname: string) {
  return pathname === '/ativar' || pathname.startsWith('/ativar/')
}

function caminhoConfirmacao(pathname: string) {
  return pathname === '/c' || pathname.startsWith('/c/') || pathname === '/o' || pathname.startsWith('/o/')
}

function caminhoDefinirSenha(pathname: string) {
  return pathname === '/definir-senha'
}

export function redirecionar(opts: {
  autenticado: boolean
  perfil: string | null | undefined
  ativo: boolean
  pathname: string
}): string | null {
  const { autenticado, pathname } = opts
  const destino = destinoOperacional(opts.perfil, opts.ativo)

  if (caminhoAtivacao(pathname) || caminhoConfirmacao(pathname) || caminhoDefinirSenha(pathname)) return null

  if (!autenticado) {
    if (pathname === '/login' || pathname === '/prestador/sem-sessao') return null
    if (pathname === '/prestador' || pathname.startsWith('/prestador/')) return '/prestador/sem-sessao'
    return '/login'
  }

  if (pathname === '/login' || pathname === '/') return destino

  if (pathname === '/sem-acesso' || pathname.startsWith('/sem-acesso/')) {
    return destino === '/sem-acesso' ? null : destino
  }

  if (pathname === '/adm' || pathname.startsWith('/adm/')) {
    return destino === '/adm' ? null : destino
  }

  if (pathname === '/prestador' || pathname.startsWith('/prestador/')) {
    return destino === '/prestador' ? null : destino
  }

  return destino
}
