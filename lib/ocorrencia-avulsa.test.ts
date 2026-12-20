import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { textoSalvo } from './cadastros'
import {
  caminhoFotoOcorrenciaAvulsa,
  caminhoFotoOcorrenciaAvulsaPermitido,
  caminhoPdfOcorrenciaAvulsa,
  linkOcorrenciaAvulsa,
  mensagemWhatsappOcorrenciaAvulsa,
  contratoDoRascunho,
  escolhaContratoAvulso,
  lerRascunhoOcorrenciaAvulsa,
  LIMITE_OBSERVACAO_OCORRENCIA_AVULSA,
  mensagemOcorrenciaAvulsa,
  serializarRascunhoOcorrenciaAvulsa,
  textoContadorObservacao,
  validarCadastroOcorrenciaAvulsa,
  validarObservacaoAvulsa,
} from './ocorrencia-avulsa'

const condominio = '00000000-0000-4000-8000-000000000010'
const contrato = '00000000-0000-4000-8000-000000000020'
const outro = '00000000-0000-4000-8000-000000000021'
const chave = '00000000-0000-4000-8000-0000000000aa'
const foto = '11111111-1111-4111-8111-111111111111'

test('o cadastro exige observações dentro de 1800 e escolhe o contrato ativo', () => {
  assert.equal(LIMITE_OBSERVACAO_OCORRENCIA_AVULSA, 1800)
  assert.equal(textoContadorObservacao(12), '12 de 1.800')
  assert.equal(validarObservacaoAvulsa('  ').erro, 'Informe as observações.')
  assert.equal(validarObservacaoAvulsa('a'.repeat(1800)).erro, null)
  assert.match(validarObservacaoAvulsa('a'.repeat(1801)).erro ?? '', /1800/)
  assert.equal(escolhaContratoAvulso([]).modo, 'nenhum')
  assert.equal(escolhaContratoAvulso([{ id: contrato, rotulo: '2026-001 Porta do Sol' }]).contratoId, contrato)
  assert.equal(escolhaContratoAvulso([
    { id: contrato, rotulo: '2026-001' },
    { id: outro, rotulo: '2026-002' },
  ]).modo, 'varios')
  assert.equal(contratoDoRascunho(outro, [{ id: contrato, rotulo: 'Único' }]), contrato)
  assert.equal(contratoDoRascunho(outro, [
    { id: contrato, rotulo: '2026-001' },
    { id: outro, rotulo: '2026-002' },
  ]), outro)

  const salvo = validarCadastroOcorrenciaAvulsa({
    condominioId: condominio,
    contratoId: contrato,
    data: '2026-12-12',
    observacoes: '  Piso molhado.  ',
    contratos: [{ id: contrato, rotulo: '2026-001 Porta do Sol' }],
    fotos: 6,
  })
  assert.equal(salvo.erro, null)
  assert.equal(salvo.dados?.observacoes, 'Piso molhado.')
  assert.equal(validarCadastroOcorrenciaAvulsa({
    condominioId: condominio,
    contratoId: '',
    data: '2026-12-12',
    observacoes: 'Piso molhado.',
    contratos: [],
    fotos: 0,
  }).erro, 'Este condomínio não tem contrato ativo.')
  assert.equal(validarCadastroOcorrenciaAvulsa({
    condominioId: condominio,
    contratoId: contrato,
    data: '2026-02-31',
    observacoes: 'Piso molhado.',
    contratos: [{ id: contrato, rotulo: '2026-001' }],
    fotos: 0,
  }).erro, 'Informe a data.')
  assert.equal(validarCadastroOcorrenciaAvulsa({
    condominioId: condominio,
    contratoId: contrato,
    data: '2026-12-12',
    observacoes: 'Piso molhado.',
    contratos: [{ id: contrato, rotulo: '2026-001' }],
    fotos: 7,
  }).erro, 'A ocorrência avulsa aceita até 6 fotos.')
})

test('a foto da ocorrência avulsa fica na pasta própria e o rascunho sobrevive à nova tentativa', () => {
  const caminho = caminhoFotoOcorrenciaAvulsa(condominio, foto, 'piscina.JPEG')
  assert.equal(caminho, `avulsas/${condominio}/${foto}.jpg`)
  assert.equal(caminhoFotoOcorrenciaAvulsaPermitido(condominio, caminho ?? ''), true)
  assert.equal(caminhoFotoOcorrenciaAvulsaPermitido(condominio, `fotos/${foto}.jpg`), false)
  assert.equal(caminhoFotoOcorrenciaAvulsa(condominio, foto, 'arquivo.svg'), null)
  const ocorrencia = '00000000-0000-4000-8000-0000000000ab'
  const caminhoInterrompido = caminhoFotoOcorrenciaAvulsa(ocorrencia, foto, 'piscina.jpg')
  const bruto = serializarRascunhoOcorrenciaAvulsa({
    chave,
    data: '2026-12-12',
    observacoes: 'Piso molhado.',
    contratoId: contrato,
    ocorrenciaId: ocorrencia,
    fotos: [{ id: foto, nome: 'piscina.jpg', caminho: caminhoInterrompido ?? '' }],
  })
  assert.deepEqual(lerRascunhoOcorrenciaAvulsa(bruto), {
    chave,
    data: '2026-12-12',
    observacoes: 'Piso molhado.',
    contratoId: contrato,
    ocorrenciaId: ocorrencia,
    fotos: [{ id: foto, nome: 'piscina.jpg', caminho: caminhoInterrompido }],
  })
  const repetido = serializarRascunhoOcorrenciaAvulsa({
    chave,
    data: '2026-12-12',
    observacoes: 'Piso molhado.',
    contratoId: contrato,
    ocorrenciaId: ocorrencia,
    fotos: [
      { id: foto, nome: 'piscina.jpg', caminho: caminhoInterrompido ?? '' },
      { id: foto, nome: 'piscina.jpg', caminho: caminhoInterrompido ?? '' },
      { id: outro, nome: 'fora.jpg', caminho: `fotos/${foto}.jpg` },
    ],
  })
  assert.equal(lerRascunhoOcorrenciaAvulsa(repetido)?.fotos.length, 1)
  assert.equal(lerRascunhoOcorrenciaAvulsa('{}'), null)
  assert.equal(mensagemOcorrenciaAvulsa('As observações passaram do limite de 1800 caracteres'), 'As observações passaram do limite de 1800 caracteres.')
  assert.equal(textoSalvo('ocorrencia-avulsa'), 'Ocorrência avulsa salva.')
})

test('o cadastro entra só na seção de ocorrências da ficha', () => {
  const acessos = fs.readFileSync('app/adm/condominios/AcessosCondominio.tsx', 'utf8')
  const formulario = fs.readFileSync('app/adm/condominios/FormOcorrenciaAvulsa.tsx', 'utf8')
  const painel = fs.readFileSync('app/adm/componentes/Painel.tsx', 'utf8')
  const ficha = fs.readFileSync('app/adm/condominios/[id]/page.tsx', 'utf8')
  const acoes = fs.readFileSync('app/adm/condominios/acoes-ocorrencia-avulsa.ts', 'utf8')
  const documentos = acessos.slice(acessos.indexOf('id="documentos"'), acessos.indexOf('id="ocorrencias"'))
  const secao = acessos.slice(acessos.indexOf('id="ocorrencias"'))
  assert.equal(documentos.includes('SecaoOcorrenciaAvulsa'), false)
  assert.equal(documentos.includes('PreparacaoOcorrencias'), true)
  assert.equal(secao.includes('SecaoOcorrenciaAvulsa'), true)
  assert.equal(formulario.includes('Nova ocorrência'), true)
  assert.equal(formulario.includes('+ Nova ocorrência avulsa'), false)
  assert.equal(formulario.includes('abrirNova'), true)
  assert.equal(ficha.includes("query.nova === 'ocorrencia'"), true)
  assert.equal(formulario.includes('Salvar ocorrência'), true)
  assert.equal(formulario.includes('maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}'), true)
  assert.equal(formulario.includes('textoContadorObservacao'), true)
  assert.equal(formulario.includes('bloqueio'), true)
  assert.equal(formulario.includes('Já enviada nesta tentativa'), true)
  assert.equal(formulario.includes('equipamento'), false)
  assert.equal(formulario.includes('orçamento'), false)
  assert.equal(painel.includes('Nova ocorrência avulsa'), false)
  assert.equal(acoes.includes('criar_manutencao'), false)
  assert.equal(acoes.includes('registrar_ocorrencia'), false)
  assert.equal(acoes.includes("revalidatePath('/prestador')"), false)
  assert.equal(acoes.includes('criar_ocorrencia_avulsa'), true)
})

test('o comunicado, o link e a mensagem da ocorrência avulsa ficam isolados da manutenção', () => {
  const ocorrencia = '00000000-0000-4000-8000-0000000000ab'
  const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJK123456'
  assert.equal(caminhoPdfOcorrenciaAvulsa(ocorrencia, 1), `avulsas/${ocorrencia}/comunicado.pdf`)
  assert.equal(caminhoPdfOcorrenciaAvulsa(ocorrencia, 2), `avulsas/${ocorrencia}/correcao-2.pdf`)
  assert.equal(linkOcorrenciaAvulsa('https://manutencao.eleva.example', token), `https://manutencao.eleva.example/o/${token}`)
  const mensagem = mensagemWhatsappOcorrenciaAvulsa('Condomínio Laboratório', `https://manutencao.eleva.example/o/${token}`)
  assert.equal(mensagem?.includes('/c/'), false)
  assert.equal(mensagem?.includes('ocorrência avulsa'), true)
  assert.equal(mensagemWhatsappOcorrenciaAvulsa('Condomínio Laboratório', `https://manutencao.eleva.example/c/${token}`), null)
})
