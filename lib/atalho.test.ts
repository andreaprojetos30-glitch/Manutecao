import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { DEFAULT_COOKIE_OPTIONS } from '@supabase/ssr'
import { DESBLOQUEIO_MS } from './desbloqueio.ts'
import { opcoesCookieSessao } from './sessao-cookie.ts'
import {
  CHAVE_ATALHO_DISPENSADO,
  ENDERECO_PRESTADOR,
  classificarNavegador,
  linkAbrirNoChrome,
  passosAbrirForaDoWhatsapp,
  passosCriarAtalho,
  passosSairDoWhatsapp,
  podeConsumirAtivacao,
} from './atalho.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
const WHATSAPP_IPHONE = `${IPHONE} WhatsApp/24.1.0`
const WHATSAPP_ANDROID = `${ANDROID} WhatsApp/24.1.0`
const CUSTOM_TAB = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

test('o atalho permanente é a página do prestador', () => {
  assert.equal(ENDERECO_PRESTADOR, '/prestador')
  assert.equal(CHAVE_ATALHO_DISPENSADO, 'eleva-atalho-visto')
})

test('identifica o celular e o WhatsApp, e admite a limitação da aba do Chrome', () => {
  assert.deepEqual(classificarNavegador(WHATSAPP_IPHONE), { sistema: 'iphone', whatsapp: true })
  assert.deepEqual(classificarNavegador(WHATSAPP_ANDROID), { sistema: 'android', whatsapp: true })
  assert.deepEqual(classificarNavegador(IPHONE), { sistema: 'iphone', whatsapp: false })
  assert.deepEqual(classificarNavegador(ANDROID), { sistema: 'android', whatsapp: false })
  assert.equal(podeConsumirAtivacao(classificarNavegador(WHATSAPP_IPHONE)), false)
  assert.equal(podeConsumirAtivacao(classificarNavegador(WHATSAPP_ANDROID)), false)
  assert.equal(podeConsumirAtivacao(classificarNavegador(IPHONE)), true)
  assert.equal(podeConsumirAtivacao(classificarNavegador(CUSTOM_TAB)), true)
  assert.equal(classificarNavegador(CUSTOM_TAB).whatsapp, false)
})

test('o Android sai do WhatsApp pelo Chrome e o iPhone pelo Safari', () => {
  const android = passosSairDoWhatsapp('android').map((passo) => passo.texto).join(' ')
  const iphone = passosSairDoWhatsapp('iphone').map((passo) => passo.texto).join(' ')
  assert.match(android, /Abrir no Chrome/)
  assert.match(iphone, /Abrir no Safari/)
  assert.equal(passosCriarAtalho('android').some((passo) => passo.titulo === 'Adicionar à tela inicial'), true)
  assert.equal(passosCriarAtalho('iphone').some((passo) => passo.texto.includes('Tela de Início')), true)
  assert.deepEqual(passosCriarAtalho('outro'), [])
  assert.equal(passosCriarAtalho('android').length, 3)
  assert.equal(passosCriarAtalho('iphone').length, 3)
  assert.match(passosAbrirForaDoWhatsapp('android').map((passo) => passo.texto).join(' '), /Abrir no Chrome/)
  assert.match(passosAbrirForaDoWhatsapp('iphone').map((passo) => passo.texto).join(' '), /Abrir no Safari/)
  assert.deepEqual(passosAbrirForaDoWhatsapp('outro'), [])
  const link = linkAbrirNoChrome('https://manutencao.eleva.example/ativar/abcdefghijklmnopqrstuvwxyzABCDEFGHIJK123456')
  assert.match(link ?? '', /^intent:\/\/manutencao\.eleva\.example\/ativar\//)
  assert.match(link ?? '', /package=com\.android\.chrome/)
  assert.match(linkAbrirNoChrome('http://localhost:3000/ativar/abc') ?? '', /scheme=http/)
  assert.equal(linkAbrirNoChrome('javascript:alert(1)'), null)
})

test('a sessão permanece no navegador e o desbloqueio continua de 12 horas', () => {
  assert.equal(DEFAULT_COOKIE_OPTIONS.maxAge, 400 * 24 * 60 * 60)
  assert.equal(DEFAULT_COOKIE_OPTIONS.sameSite, 'lax')
  assert.equal(DESBLOQUEIO_MS, 12 * 60 * 60 * 1000)
  const anterior = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  assert.equal(opcoesCookieSessao().secure, false)
  process.env.NODE_ENV = 'production'
  assert.equal(opcoesCookieSessao().secure, true)
  process.env.NODE_ENV = anterior
  for (const arquivo of ['lib/supabase/server.ts', 'lib/supabase/middleware.ts', 'lib/supabase/client.ts']) {
    assert.match(fs.readFileSync(arquivo, 'utf8'), /cookieOptions: opcoesCookieSessao\(\)/)
  }
  assert.match(fs.readFileSync('lib/supabase/middleware.ts', 'utf8'), /cookies\.set\(name, value, options\)/)
  const desbloqueio = fs.readFileSync('lib/prestador-login.ts', 'utf8')
  assert.match(desbloqueio, /httpOnly: true/)
  assert.match(desbloqueio, /DESBLOQUEIO_MS/)
})

test('o atalho não vira aplicativo instalado e não troca o PIN', () => {
  assert.equal(fs.existsSync('public/manifest.json'), false)
  assert.equal(fs.existsSync('public/manifest.webmanifest'), false)
  assert.equal(fs.existsSync('public/sw.js'), false)
  const layout = fs.readFileSync('app/layout.tsx', 'utf8')
  assert.match(layout, /icone-atalho\.png/)
  assert.equal(/appleWebApp|manifest|serviceWorker/i.test(layout), false)
  const pin = fs.readFileSync('app/prestador/acesso.ts', 'utf8')
  assert.match(pin, /pinAceito\(pin\)/)
  assert.match(pin, /redirect\('\/prestador\?atalho=novo'\)/)
  assert.match(pin, /signOut\(\{ scope: 'global' \}\)/)
  const semSessao = fs.readFileSync('app/prestador/sem-sessao/page.tsx', 'utf8')
  assert.equal(/type="password"|name="email"|name="senha"/.test(semSessao), false)
  assert.match(semSessao, /novo link de ativação/)
  const ativar = fs.readFileSync('app/ativar/[token]/page.tsx', 'utf8')
  assert.match(ativar, /podeConsumirAtivacao/)
  assert.match(ativar, /Chrome ou no Safari/)
  const guia = fs.readFileSync('app/prestador/GuiaAtalho.tsx', 'utf8')
  const passos = fs.readFileSync('app/prestador/PassosAtalho.tsx', 'utf8')
  assert.match(guia, /CHAVE_ATALHO_DISPENSADO/)
  assert.match(guia, /replaceState\(null, '', '\/prestador'\)/)
  assert.match(guia, /Deixar para depois/)
  assert.match(guia, /Colocar na tela inicial/)
  assert.equal(guia.includes('>Pronto<'), false)
  assert.match(guia, /passosAbrirForaDoWhatsapp/)
  assert.match(passos, /atalho-numero/)
  assert.equal(/manifest|serviceWorker|beforeinstallprompt/i.test(guia), false)
})
