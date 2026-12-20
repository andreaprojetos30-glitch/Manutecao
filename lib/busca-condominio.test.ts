import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { filtrarCondominios, ordenarCondominios, rotuloCondominio } from './busca-condominio'

const opcoes = [
  { id: '2', nome: 'Residencial Sul' },
  { id: '1', nome: 'Alameda Norte', detalhe: 'Centro · Campinas' },
  { id: '3', nome: 'Bosque Leste', ativo: false },
]

test('a lista de condomínios abre em ordem alfabética e filtra pelo que foi digitado', () => {
  assert.deepEqual(ordenarCondominios(opcoes).map((item) => item.nome), [
    'Alameda Norte',
    'Bosque Leste',
    'Residencial Sul',
  ])
  assert.deepEqual(filtrarCondominios(opcoes, '').map((item) => item.id), ['1', '3', '2'])
  assert.deepEqual(filtrarCondominios(opcoes, 'campinas').map((item) => item.id), ['1'])
  assert.equal(rotuloCondominio(opcoes[2]), 'Bosque Leste (inativo)')
})

test('os campos equivalentes da área ADM usam a busca com seta e limpeza', () => {
  const busca = fs.readFileSync('app/adm/componentes/BuscaCondominio.tsx', 'utf8')
  const nova = fs.readFileSync('app/adm/manutencoes/FormNovaManutencao.tsx', 'utf8')
  const contrato = fs.readFileSync('app/adm/contratos/FormContrato.tsx', 'utf8')
  const condominios = fs.readFileSync('app/adm/condominios/page.tsx', 'utf8')
  const manutencoes = fs.readFileSync('app/adm/manutencoes/BuscaManutencao.tsx', 'utf8')
  const acompanhamento = fs.readFileSync('app/adm/manutencoes/ListaAcompanhamento.tsx', 'utf8')
  const contratos = fs.readFileSync('app/adm/contratos/BuscaContrato.tsx', 'utf8')
  const paginaContratos = fs.readFileSync('app/adm/contratos/page.tsx', 'utf8')
  const paginaManutencoes = fs.readFileSync('app/adm/manutencoes/page.tsx', 'utf8')
  assert.match(busca, /Abrir lista de condomínios/)
  assert.match(busca, /Limpar seleção/)
  assert.match(busca, /filtrarCondominios/)
  for (const arquivo of [nova, contrato, condominios, manutencoes, acompanhamento, contratos]) {
    assert.match(arquivo, /BuscaCondominio/)
  }
  assert.match(contratos, /Abrir lista de contratos/)
  assert.match(paginaContratos, /opcoesContratosAdm/)
  assert.equal(paginaContratos.includes('nomesCondominiosAdm'), false)
  assert.match(condominios, /nomesCondominiosAdm/)
  assert.match(paginaManutencoes, /nomesCondominiosAdm/)
})

test('a lista de contratos encontra o número e o nome do condomínio', () => {
  const contratos = [
    { id: 'c1', nome: '2026-001 Residencial Aurora' },
    { id: 'c2', nome: '2026-002 Bosque Leste' },
  ]
  assert.deepEqual(filtrarCondominios(contratos, '2026-001').map((item) => item.id), ['c1'])
  assert.deepEqual(filtrarCondominios(contratos, 'aurora').map((item) => item.id), ['c1'])
  assert.deepEqual(filtrarCondominios(contratos, '2026-001 residencial').map((item) => item.id), ['c1'])
})
