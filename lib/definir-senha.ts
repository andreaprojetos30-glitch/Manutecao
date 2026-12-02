const TAMANHO_MINIMO = 8

export type ErroDefinicaoSenha = 'link' | 'curta' | 'confirma'

export type PedidoDefinicaoSenha = {
  tipo: string | null
  tokenHash: string | null
  senha: string
  confirmacao: string
}

export type SessaoRecuperacao = {
  accessToken: string
}

export type EfeitoDefinicaoSenha = {
  verifyRecovery: (tokenHash: string) => Promise<SessaoRecuperacao | null>
  atualizarSenha: (password: string) => Promise<boolean>
  encerrar: () => Promise<void>
}

export function pedidoDoLink(tipo: string | null, tokenHash: string | null) {
  if (tipo !== 'recovery') return null
  const token = tokenHash?.trim() ?? ''
  if (token.length < 20 || token.length > 2000) return null
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  return token
}

export function validarNovaSenha(senha: string, confirmacao: string): { ok: true; password: string } | { ok: false; erro: ErroDefinicaoSenha } {
  if (senha.length < TAMANHO_MINIMO) return { ok: false, erro: 'curta' }
  if (senha !== confirmacao) return { ok: false, erro: 'confirma' }
  return { ok: true, password: senha }
}

export function sessaoDeRecuperacao(accessToken: string) {
  const parte = accessToken.split('.')[1]
  if (!parte) return false
  try {
    const json = JSON.parse(Buffer.from(parte, 'base64url').toString('utf8')) as { amr?: unknown }
    if (!Array.isArray(json.amr)) return false
    return json.amr.some((item) => {
      if (typeof item === 'string') return item === 'recovery'
      if (!item || typeof item !== 'object') return false
      return (item as { method?: unknown }).method === 'recovery'
    })
  } catch {
    return false
  }
}

export function alterarSomenteSenha(password: string) {
  return { password }
}

export async function concluirDefinicaoSenha(
  pedido: PedidoDefinicaoSenha,
  efeito: EfeitoDefinicaoSenha,
): Promise<{ ok: true } | { ok: false; erro: ErroDefinicaoSenha }> {
  const token = pedidoDoLink(pedido.tipo, pedido.tokenHash)
  if (!token) return { ok: false, erro: 'link' }

  const senha = validarNovaSenha(pedido.senha, pedido.confirmacao)
  if (!senha.ok) return senha

  const sessao = await efeito.verifyRecovery(token)
  if (!sessao || !sessaoDeRecuperacao(sessao.accessToken)) {
    if (sessao) await efeito.encerrar()
    return { ok: false, erro: 'link' }
  }

  const gravou = await efeito.atualizarSenha(alterarSomenteSenha(senha.password).password)
  await efeito.encerrar()
  if (!gravou) return { ok: false, erro: 'link' }
  return { ok: true }
}
