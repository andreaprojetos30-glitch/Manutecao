import { validarNovaSenha } from './definir-senha'

export type ErroAlteracaoSenha = 'atual' | 'curta' | 'confirma' | 'igual' | 'falha'

export type PedidoAlteracaoSenha = {
  atual: string
  nova: string
  confirmacao: string
}

export function validarAlteracaoSenha(pedido: PedidoAlteracaoSenha):
  | { ok: true; atual: string; password: string }
  | { ok: false; erro: ErroAlteracaoSenha } {
  if (!pedido.atual) return { ok: false, erro: 'atual' }
  const nova = validarNovaSenha(pedido.nova, pedido.confirmacao)
  if (!nova.ok) return { ok: false, erro: nova.erro === 'link' ? 'falha' : nova.erro }
  if (pedido.atual === nova.password) return { ok: false, erro: 'igual' }
  return { ok: true, atual: pedido.atual, password: nova.password }
}

export function mensagemAlteracaoSenha(erro: string | undefined) {
  if (erro === 'atual') return 'A senha atual está incorreta.'
  if (erro === 'curta') return 'A nova senha precisa ter pelo menos 8 caracteres.'
  if (erro === 'confirma') return 'A confirmação não confere com a nova senha.'
  if (erro === 'igual') return 'A nova senha precisa ser diferente da senha atual.'
  if (erro === 'falha') return 'Não foi possível alterar a senha. Tente de novo.'
  return null
}

export function textoSenhaAlterada(salvo: string | undefined) {
  return salvo === 'senha' ? 'Senha alterada.' : null
}
