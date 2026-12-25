import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CAMPOS_COMPROVANTE,
  IDENTIFICACAO_ELEVA,
  comprovanteExigeAutorizacao,
  normalizarObservacaoAdministracao,
  prepararComprovante,
  textoComprovante,
  tituloComprovante,
  type VisitaParaComprovante,
} from './comprovante.ts'

const SEGREDOS = [
  'SEGREDO-DESCRICAO',
  'SEGREDO-FOTO',
  'SEGREDO-PROVIDENCIA',
  'SEGREDO-SOLUCAO',
  'SEGREDO-SINDICO',
  'SEGREDO-OBS',
  'SEGREDO-CLASSIFICACAO',
]

function visita(parcial: Partial<VisitaParaComprovante> = {}): VisitaParaComprovante {
  return {
    tipo: 'preventiva',
    numeroVisita: 24,
    quantidadeVisitas: 36,
    registroAnterior: false,
    status: 'realizada',
    condominio: 'Manoá Residencie',
    dataEfetiva: '2026-11-01',
    prestador: 'Geovane',
    equipamentos: [{ nome: 'Esteira' }, { nome: 'Bike' }],
    ...parcial,
  }
}

test('títulos identificam visita, avulsa, corretiva e retorno', () => {
  assert.equal(tituloComprovante('preventiva', 24, 36), 'VISITA 24/36')
  assert.equal(tituloComprovante('preventiva', 1, 36), 'VISITA 1/36')
  assert.equal(tituloComprovante('preventiva', 36, 36), 'VISITA 36/36')
  assert.equal(tituloComprovante('avulsa', null, null), 'MANUTENÇÃO AVULSA')
  assert.equal(tituloComprovante('avulsa', 1, 36), 'MANUTENÇÃO AVULSA')
  assert.equal(tituloComprovante('corretiva', null, null), 'MANUTENÇÃO CORRETIVA')
  assert.equal(tituloComprovante('corretiva', 2, 36), 'MANUTENÇÃO CORRETIVA')
  assert.equal(tituloComprovante('corretiva_complementar', null, null), 'RETORNO TÉCNICO')
  assert.equal(tituloComprovante('corretiva_complementar', 2, 36), 'RETORNO TÉCNICO')
  assert.equal(tituloComprovante('preventiva', null, 36), null)
  assert.equal(tituloComprovante('preventiva', 37, 36), null)
  assert.equal(tituloComprovante('preventiva', 0, 36), null)
  assert.equal(tituloComprovante('inspecao', null, null), null)
})

test('comprovante guarda só a lista fechada', () => {
  const preparado = prepararComprovante(visita())
  assert.equal(preparado.erro, null)
  assert.ok(preparado.comprovante)
  assert.deepEqual(Object.keys(preparado.comprovante), [...CAMPOS_COMPROVANTE])
  assert.equal(preparado.comprovante.identificacao, IDENTIFICACAO_ELEVA)
  assert.equal(preparado.comprovante.titulo, 'VISITA 24/36')
  assert.equal(preparado.comprovante.condominio, 'Manoá Residencie')
  assert.equal(preparado.comprovante.dataEfetiva, '01/11/2026')
  assert.equal(preparado.comprovante.prestador, 'Geovane')
  assert.deepEqual(preparado.comprovante.equipamentos, [
    { nome: 'Esteira', descricao: null },
    { nome: 'Bike', descricao: null },
  ])
  assert.equal(preparado.comprovante.observacaoAdministracao, null)
  assert.equal(preparado.comprovante.equipamentos.every((item) => typeof item.nome === 'string'), true)

  const avulsa = prepararComprovante(visita({
    tipo: 'avulsa',
    numeroVisita: 4,
    quantidadeVisitas: 36,
    status: 'aguardando_administracao',
    dataEfetiva: '2026-10-14T18:30:00.000Z',
    equipamentos: [{ nome: '  Pulley  ' }, { nome: '   ' }],
  }))
  assert.equal(avulsa.erro, null)
  assert.equal(avulsa.comprovante?.titulo, 'MANUTENÇÃO AVULSA')
  assert.deepEqual(avulsa.comprovante?.equipamentos, [{ nome: 'Pulley', descricao: null }])
  assert.equal(avulsa.comprovante?.dataEfetiva, '14/10/2026')
})

test('ocorrência não entra no texto do comprovante, mesmo resolvida no local', () => {
  const entrada = {
    ...visita(),
    equipamentos: [
      {
        nome: 'Esteira',
        resultado: 'ocorrencia',
        resolvidaNoLocal: true,
        descricao: 'SEGREDO-DESCRICAO',
        foto: 'SEGREDO-FOTO',
        providencia: 'SEGREDO-PROVIDENCIA',
        solucao: 'SEGREDO-SOLUCAO',
        observacao: 'SEGREDO-OBS',
        textoParaSindico: 'SEGREDO-SINDICO',
        classificacao: 'SEGREDO-CLASSIFICACAO',
      },
      { nome: 'Bike', resultado: 'ok' },
    ],
    ocorrencias: [
      {
        resolvidaNoLocal: true,
        situacao: 'resolvida',
        descricao: 'SEGREDO-DESCRICAO',
        fotoUrl: 'SEGREDO-FOTO',
        providencia: 'SEGREDO-PROVIDENCIA',
        solucao: 'SEGREDO-SOLUCAO',
      },
    ],
  }
  const preparado = prepararComprovante(entrada)
  assert.equal(preparado.erro, null)
  assert.ok(preparado.comprovante)
  const texto = textoComprovante(preparado.comprovante)
  const serializado = JSON.stringify(preparado.comprovante)
  for (const segredo of SEGREDOS) {
    assert.equal(texto.includes(segredo), false)
    assert.equal(serializado.includes(segredo), false)
  }
  assert.equal(texto.includes('ocorrencia'), false)
  assert.equal(texto.includes('resolvida'), false)
  assert.equal(preparado.comprovante.equipamentos.every((item) => item.descricao === null), true)
  assert.equal(serializado.includes('foto'), false)
  assert.equal(serializado.includes('providencia'), false)
  assert.equal(serializado.includes('solucao'), false)
  assert.deepEqual(preparado.comprovante.equipamentos, [
    { nome: 'Esteira', descricao: null },
    { nome: 'Bike', descricao: null },
  ])
})

test('corretiva e retorno também ficam sem ocorrência', () => {
  const casos = [
    ['corretiva', 'MANUTENÇÃO CORRETIVA'],
    ['corretiva_complementar', 'RETORNO TÉCNICO'],
  ] as const
  for (const [tipo, titulo] of casos) {
    const entrada = {
      ...visita({ tipo, numeroVisita: null, quantidadeVisitas: null }),
      equipamentos: [
        {
          nome: 'Esteira',
          resultado: 'ocorrencia',
          resolvidaNoLocal: true,
          descricao: 'SEGREDO-DESCRICAO',
          foto: 'SEGREDO-FOTO',
          providencia: 'SEGREDO-PROVIDENCIA',
          solucao: 'SEGREDO-SOLUCAO',
        },
      ],
    }
    const preparado = prepararComprovante(entrada)
    assert.equal(preparado.erro, null)
    assert.equal(preparado.comprovante?.titulo, titulo)
    const serializado = JSON.stringify(preparado.comprovante)
    for (const segredo of SEGREDOS) {
      assert.equal(serializado.includes(segredo), false)
    }
    assert.deepEqual(preparado.comprovante?.ocorrenciasIdentificadas, [])
    assert.equal(serializado.includes('resolvida'), false)
    assert.deepEqual(preparado.comprovante?.equipamentos, [{ nome: 'Esteira', descricao: null }])
  }
})

test('pendência encaminhada exige autorização e resolvida no local não exige', () => {
  assert.equal(comprovanteExigeAutorizacao([]), false)
  assert.equal(comprovanteExigeAutorizacao([{ resolvidaNoLocal: true }]), false)
  assert.equal(comprovanteExigeAutorizacao([{ resolvidaNoLocal: false }]), true)
  assert.equal(comprovanteExigeAutorizacao([
    { resolvidaNoLocal: true },
    { resolvidaNoLocal: false },
  ]), true)
})

test('ressalva entra só quando o ADM a escreve', () => {
  const ressalva = 'A visita foi realizada. Há uma questão em acompanhamento.'
  const comRessalva = prepararComprovante(visita(), `  ${ressalva}  `)
  assert.equal(comRessalva.erro, null)
  assert.equal(comRessalva.comprovante?.observacaoAdministracao, ressalva)
  assert.equal(textoComprovante(comRessalva.comprovante!).includes(ressalva), true)
  assert.equal(normalizarObservacaoAdministracao('   ', true).erro, 'Informe as Observações da ELEVA.')
  assert.equal(normalizarObservacaoAdministracao(ressalva, false).erro, null)
  assert.equal(normalizarObservacaoAdministracao(ressalva, false).observacao, ressalva)
  assert.equal(normalizarObservacaoAdministracao('', false).observacao, null)
  const suja = prepararComprovante(Object.assign(visita(), {
    descricao: 'SEGREDO-DESCRICAO',
    observacao: 'SEGREDO-OBS',
    providencia: 'SEGREDO-PROVIDENCIA',
    solucao: 'SEGREDO-SOLUCAO',
  }))
  assert.equal(suja.comprovante?.observacaoAdministracao, null)
  assert.equal(JSON.stringify(suja.comprovante).includes('SEGREDO'), false)
})

test('comprovante recusa registro anterior, cancelada e dados incompletos', () => {
  assert.equal(prepararComprovante(visita({ registroAnterior: true })).erro, 'Registro anterior não gera comprovante.')
  assert.equal(prepararComprovante(visita({ status: 'cancelada' })).erro, 'Manutenção cancelada não gera comprovante.')
  assert.equal(prepararComprovante(visita({ tipo: 'corretiva', numeroVisita: null, quantidadeVisitas: null })).comprovante?.titulo, 'MANUTENÇÃO CORRETIVA')
  assert.equal(prepararComprovante(visita({ tipo: 'corretiva_complementar', numeroVisita: null, quantidadeVisitas: null })).comprovante?.titulo, 'RETORNO TÉCNICO')
  assert.equal(prepararComprovante(visita({ tipo: 'preventiva', numeroVisita: null, quantidadeVisitas: null })).erro, 'Esta manutenção não gera comprovante.')
  assert.equal(prepararComprovante(visita({ tipo: 'inspecao' })).erro, 'Esta manutenção não gera comprovante.')
  assert.equal(prepararComprovante(visita({ condominio: '   ' })).erro, 'Informe o condomínio.')
  assert.equal(prepararComprovante(visita({ dataEfetiva: null })).erro, 'Informe a data efetiva.')
  assert.equal(prepararComprovante(visita({ dataEfetiva: '2026-02-31' })).erro, 'Informe a data efetiva.')
  assert.equal(prepararComprovante(visita({ prestador: '  ' })).erro, 'Informe o prestador.')
  assert.equal(prepararComprovante(visita({ equipamentos: [{ nome: '  ' }] })).erro, 'Informe os equipamentos atendidos.')
})

test('só a ocorrência marcada entra no comprovante', () => {
  const preparado = prepararComprovante(visita(), null, [
    { equipamento: 'Esteira', descricao: 'Correia frouxa no lado direito.' },
  ])
  assert.equal(preparado.erro, null)
  assert.deepEqual(preparado.comprovante?.ocorrenciasIdentificadas, [
    { equipamento: 'Esteira', descricao: 'Correia frouxa no lado direito.' },
  ])
  assert.deepEqual(preparado.comprovante?.equipamentos, [
    { nome: 'Esteira', descricao: 'Correia frouxa no lado direito.' },
    { nome: 'Bike', descricao: null },
  ])
  assert.equal(textoComprovante(preparado.comprovante!).includes('Correia frouxa no lado direito.'), true)
  assert.equal(prepararComprovante(visita(), null, [{ equipamento: 'Esteira', descricao: '   ' }]).erro, 'Informe o equipamento e a descrição da ocorrência.')
})
