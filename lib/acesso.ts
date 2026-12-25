export type Destino = '/adm' | '/prestador' | '/sem-acesso'

export const ENDERECO_ELEVA_OCORRENCIA = '/ocorrencia'

export function proximoAposLogin(valor: string | null | undefined) {
  return valor === ENDERECO_ELEVA_OCORRENCIA ? ENDERECO_ELEVA_OCORRENCIA : null
}

function caminhoElevaOcorrencia(pathname: string) {
  return pathname === ENDERECO_ELEVA_OCORRENCIA || pathname.startsWith(`${ENDERECO_ELEVA_OCORRENCIA}/`)
}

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
  proximo?: string | null
}): string | null {
  const { autenticado, pathname } = opts
  const destino = destinoOperacional(opts.perfil, opts.ativo)
  const proximo = destino === '/adm' ? proximoAposLogin(opts.proximo) : null

  if (caminhoAtivacao(pathname) || caminhoConfirmacao(pathname) || caminhoDefinirSenha(pathname)) return null

  if (!autenticado) {
    if (pathname === '/login' || pathname === '/prestador/sem-sessao') return null
    if (pathname === '/prestador' || pathname.startsWith('/prestador/')) return '/prestador/sem-sessao'
    return '/login'
  }

  if (pathname === '/login' || pathname === '/') return proximo ?? destino

  if (caminhoElevaOcorrencia(pathname)) {
    return destino === '/adm' ? null : destino
  }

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
