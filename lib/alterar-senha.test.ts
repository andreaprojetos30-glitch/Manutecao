import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { mensagemAlteracaoSenha, textoSenhaAlterada, validarAlteracaoSenha } from './alterar-senha.ts'

test('a alteração exige senha atual, nova senha válida e confirmação', () => {
  assert.deepEqual(validarAlteracaoSenha({ atual: '', nova: 'senha-nova', confirmacao: 'senha-nova' }), {
    ok: false,
    erro: 'atual',
  })
  assert.deepEqual(validarAlteracaoSenha({ atual: 'senha-atual', nova: 'curta', confirmacao: 'curta' }), {
    ok: false,
    erro: 'curta',
  })
  assert.deepEqual(validarAlteracaoSenha({ atual: 'senha-atual', nova: 'senha-nova', confirmacao: 'outra-senha' }), {
    ok: false,
    erro: 'confirma',
  })
  assert.deepEqual(validarAlteracaoSenha({ atual: 'senha-atual', nova: 'senha-atual', confirmacao: 'senha-atual' }), {
    ok: false,
    erro: 'igual',
  })
  assert.deepEqual(validarAlteracaoSenha({ atual: 'senha-atual', nova: 'senha-nova', confirmacao: 'senha-nova' }), {
    ok: true,
    atual: 'senha-atual',
    password: 'senha-nova',
  })
  assert.equal(mensagemAlteracaoSenha('atual'), 'A senha atual está incorreta.')
  assert.equal(textoSenhaAlterada('senha'), 'Senha alterada.')
})

test('a área administrativa oferece Minha conta e a troca usa o acesso oficial', () => {
  const painel = fs.readFileSync('app/adm/componentes/Painel.tsx', 'utf8')
  const menu = fs.readFileSync('app/adm/componentes/MinhaConta.tsx', 'utf8')
  const pagina = fs.readFileSync('app/adm/conta/page.tsx', 'utf8')
  const acao = fs.readFileSync('app/adm/conta/acoes.ts', 'utf8')
  const texto = `${painel}\n${menu}\n${pagina}\n${acao}`
  assert.match(painel, /MinhaConta/)
  assert.match(menu, /Minha conta/)
  assert.match(menu, /Alterar senha/)
  assert.match(menu, /Sair/)
  assert.match(pagina, /Senha atual/)
  assert.match(pagina, /Nova senha/)
  assert.match(pagina, /Confirmação/)
  assert.match(acao, /exigirDestino\('\/adm'\)/)
  assert.match(acao, /signInWithPassword/)
  assert.match(acao, /updateUser\(\{ password/)
  assert.equal(/console\.(log|info|debug|error)\(/.test(acao), false)
  assert.equal(acao.includes("from('usuarios')"), false)
  assert.equal(/insert\(|\.update\(/.test(acao), false)
  assert.equal(texto.includes('laboratorio-local'), false)
})
