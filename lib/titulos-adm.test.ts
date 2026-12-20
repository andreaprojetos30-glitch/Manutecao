import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

test('os títulos da área ADM ganham destaque verde e marca dourada', () => {
  const css = fs.readFileSync('app/globals.css', 'utf8')
  const ficha = fs.readFileSync('app/adm/condominios/[id]/page.tsx', 'utf8')
  const prestador = fs.readFileSync('app/prestador/page.tsx', 'utf8')
  assert.match(css, /\.painel h2 \{/)
  assert.match(css, /\.painel h2::before \{/)
  assert.match(css, /background: var\(--dourado\);/)
  assert.match(css, /font-weight: 600;/)
  assert.match(css, /\.painel \.bloco \{/)
  assert.match(ficha, /Recebimento dos comprovantes/)
  assert.match(ficha, /Síndicos/)
  assert.match(ficha, /Registrar novo síndico/)
  assert.equal(prestador.includes('className="painel"'), false)
})
