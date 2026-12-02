import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {
  alterarSomenteSenha,
  concluirDefinicaoSenha,
  pedidoDoLink,
  sessaoDeRecuperacao,
  type EfeitoDefinicaoSenha,
} from './definir-senha.ts'

const TOKEN = 'a'.repeat(32)
const SENHA = 'senha-da-priscila'

function jwt(payload: object) {
  return `aaa.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.bbb`
}

function efeito(opcoes?: { amr?: string; repetir?: boolean }) {
  const usados = new Set<string>()
  const chamadas: string[] = []
  const payloads: object[] = []
  const auth: EfeitoDefinicaoSenha = {
    async verifyRecovery(tokenHash: string) {
      chamadas.push('verify')
      if (usados.has(tokenHash)) return null
      usados.add(tokenHash)
      if (opcoes?.repetir) return null
      return { accessToken: jwt({ amr: [{ method: opcoes?.amr ?? 'recovery' }], sub: 'conta' }) }
    },
    async atualizarSenha(password: string) {
      chamadas.push('senha')
      payloads.push(alterarSomenteSenha(password))
      return true
    },
    async encerrar() {
      chamadas.push('encerrar')
    },
  }
  return { auth, chamadas, payloads }
}

test('só o link de recuperação individual segue para a definição de senha', () => {
  assert.equal(pedidoDoLink('recovery', TOKEN), TOKEN)
  assert.equal(pedidoDoLink('signup', TOKEN), null)
  assert.equal(pedidoDoLink('invite', TOKEN), null)
  assert.equal(pedidoDoLink('magiclink', TOKEN), null)
  assert.equal(pedidoDoLink('recovery', 'curto'), null)
  assert.equal(pedidoDoLink('recovery', `${TOKEN}&email=andrea`), null)
  assert.equal(pedidoDoLink(null, TOKEN), null)
})

test('a sessão normal não autoriza a troca de senha', () => {
  assert.equal(sessaoDeRecuperacao(jwt({ amr: [{ method: 'recovery' }] })), true)
  assert.equal(sessaoDeRecuperacao(jwt({ amr: [{ method: 'password' }] })), false)
  assert.equal(sessaoDeRecuperacao(jwt({ amr: ['recovery'] })), true)
  assert.equal(sessaoDeRecuperacao(jwt({})), false)
  assert.equal(sessaoDeRecuperacao('token-sem-jwt'), false)
})

test('o link de recuperação vale uma vez e grava somente a senha', async () => {
  const primeiro = efeito()
  const pedido = { tipo: 'recovery', tokenHash: TOKEN, senha: SENHA, confirmacao: SENHA }
  const ok = await concluirDefinicaoSenha(pedido, primeiro.auth)
  assert.equal(ok.ok, true)
  assert.deepEqual(primeiro.chamadas, ['verify', 'senha', 'encerrar'])
  assert.deepEqual(primeiro.payloads, [{ password: SENHA }])

  const repetido = await concluirDefinicaoSenha(pedido, primeiro.auth)
  assert.deepEqual(repetido, { ok: false, erro: 'link' })
  assert.equal(primeiro.chamadas.filter((chamada) => chamada === 'senha').length, 1)
})

test('cadastro, convite e sessão comum não alteram a senha da Andrea', async () => {
  const cadastro = efeito()
  const convite = await concluirDefinicaoSenha(
    { tipo: 'signup', tokenHash: TOKEN, senha: SENHA, confirmacao: SENHA },
    cadastro.auth,
  )
  assert.deepEqual(convite, { ok: false, erro: 'link' })
  assert.deepEqual(cadastro.chamadas, [])

  const andrea = efeito({ amr: 'password' })
  const preservada = await concluirDefinicaoSenha(
    { tipo: 'recovery', tokenHash: TOKEN, senha: 'outra-senha-8', confirmacao: 'outra-senha-8' },
    andrea.auth,
  )
  assert.deepEqual(preservada, { ok: false, erro: 'link' })
  assert.equal(andrea.chamadas.includes('senha'), false)
  assert.equal(andrea.chamadas.includes('encerrar'), true)
})

test('a senha nova precisa coincidir e ter ao menos 8 caracteres', async () => {
  const curto = efeito()
  const curta = await concluirDefinicaoSenha(
    { tipo: 'recovery', tokenHash: TOKEN, senha: 'curta', confirmacao: 'curta' },
    curto.auth,
  )
  assert.deepEqual(curta, { ok: false, erro: 'curta' })
  assert.deepEqual(curto.chamadas, [])

  const diferente = efeito()
  const diverge = await concluirDefinicaoSenha(
    { tipo: 'recovery', tokenHash: TOKEN, senha: SENHA, confirmacao: 'senha-diferente' },
    diferente.auth,
  )
  assert.deepEqual(diverge, { ok: false, erro: 'confirma' })
  assert.deepEqual(diferente.chamadas, [])
})

test('a página não cria usuário, não muda perfil e não lê dados operacionais', () => {
  const pagina = fs.readFileSync('app/definir-senha/page.tsx', 'utf8')
  const acao = fs.readFileSync('app/definir-senha/acoes.ts', 'utf8')
  const texto = `${pagina}\n${acao}`
  assert.equal(/signUp|inviteUser|createUser|app_metadata|user_metadata|perfil|from\(|select\(/.test(texto), false)
  assert.match(acao, /type: 'recovery'/)
  assert.match(acao, /updateUser\(\{ password/)
  assert.match(acao, /scope: 'global'/)
  assert.equal(texto.includes('administracao@eleva-fit.com.br'), false)
  assert.equal(texto.includes('contato.elevafitness1@gmail.com'), false)
})

test('o cadastro público permanece desabilitado e a saída encerra só o dispositivo atual', () => {
  const config = fs.readFileSync('supabase/config.toml', 'utf8')
  assert.equal(config.includes('enable_signup = true'), false)
  const login = fs.readFileSync('app/login/page.tsx', 'utf8')
  const entrada = fs.readFileSync('app/acoes.ts', 'utf8')
  const inicio = fs.readFileSync('app/adm/page.tsx', 'utf8')
  const ficha = fs.readFileSync('app/adm/manutencoes/[id]/page.tsx', 'utf8')
  assert.equal(/signUp|cadastr/i.test(`${login}\n${entrada}`), false)
  assert.match(entrada, /signOut\(\{ scope: 'local' \}\)/)
  assert.match(inicio, /Olá, \{sessao\.nome\}/)
  assert.match(ficha, /autorNome/)
  assert.match(ficha, /autor_nome/)
})
