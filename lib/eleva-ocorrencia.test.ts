import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { proximoAposLogin, redirecionar } from './acesso.ts'
import { idValido } from './cadastros.ts'
import {
  ACCEPT_FOTO_ELEVA_OCORRENCIA,
  CHAVE_ATALHO_ELEVA_OCORRENCIA,
  ENDERECO_ELEVA_OCORRENCIA,
  fotoJaCompativelOcorrencia,
  fotoPrecisaConversaoMovel,
  identificadorElevaOcorrencia,
  NOME_ELEVA_OCORRENCIA,
  nomeFotoJpegMovel,
} from './eleva-ocorrencia.ts'
import { ACCEPT_FOTO_OCORRENCIA_AVULSA, chaveOcorrenciaAvulsaValida } from './ocorrencia-avulsa.ts'

test('o acesso ELEVA Ocorrência fica em /ocorrencia e volta depois do login do ADM', () => {
  assert.equal(ENDERECO_ELEVA_OCORRENCIA, '/ocorrencia')
  assert.equal(NOME_ELEVA_OCORRENCIA, 'ELEVA Ocorrência')
  assert.equal(proximoAposLogin('/ocorrencia'), '/ocorrencia')
  assert.equal(proximoAposLogin('/adm'), null)
  assert.equal(proximoAposLogin('https://exemplo'), null)
  const admin = { autenticado: true, perfil: 'admin', ativo: true }
  assert.equal(redirecionar({ ...admin, pathname: '/ocorrencia' }), null)
  assert.equal(redirecionar({ ...admin, pathname: '/login', proximo: '/ocorrencia' }), '/ocorrencia')
})

test('a foto do iPhone pode entrar para conversão, e o ADM continua só com JPG e PNG', () => {
  assert.equal(ACCEPT_FOTO_ELEVA_OCORRENCIA, 'image/*')
  assert.equal(ACCEPT_FOTO_OCORRENCIA_AVULSA.includes('heic'), false)
  assert.equal(fotoJaCompativelOcorrencia({ size: 1200, type: 'image/jpeg', name: 'visita.jpg' }), true)
  assert.equal(fotoPrecisaConversaoMovel({ size: 1200, type: 'image/heic', name: 'IMG_1001.HEIC' }), true)
  assert.equal(fotoPrecisaConversaoMovel({ size: 1200, type: 'image/jpeg', name: 'visita.jpg' }), false)
  assert.equal(nomeFotoJpegMovel('IMG_1001.HEIC'), 'IMG_1001.jpg')
})

test('a interface reutiliza o cadastro existente e não abre o menu do ADM', () => {
  const pagina = fs.readFileSync('app/ocorrencia/page.tsx', 'utf8')
  const formulario = fs.readFileSync('app/ocorrencia/FormElevaOcorrencia.tsx', 'utf8')
  const acoes = fs.readFileSync('app/ocorrencia/acoes.ts', 'utf8')
  const layout = fs.readFileSync('app/ocorrencia/layout.tsx', 'utf8')
  const raiz = fs.readFileSync('app/layout.tsx', 'utf8')
  const adm = fs.readFileSync('app/adm/condominios/FormOcorrenciaAvulsa.tsx', 'utf8')
  const prestador = fs.readFileSync('app/prestador/FormOcorrencia.tsx', 'utf8')
  assert.equal(pagina.includes('Painel'), false)
  assert.equal(pagina.includes('NOME_ELEVA_OCORRENCIA'), true)
  assert.equal(formulario.includes('BuscaCondominio'), true)
  assert.equal(formulario.includes('Salvar ocorrência'), true)
  assert.equal(formulario.includes('Registrar nova ocorrência'), true)
  assert.equal(formulario.includes('prepararOcorrenciaAvulsa'), true)
  assert.equal(formulario.includes('autorizarFotoOcorrenciaAvulsa'), true)
  assert.equal(formulario.includes('identificadorElevaOcorrencia'), true)
  assert.equal(formulario.includes('crypto.randomUUID'), false)
  assert.equal(formulario.includes('Math.random'), false)
  assert.equal(formulario.includes('capture="environment"'), true)
  assert.equal(formulario.includes('maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}'), true)
  assert.equal(formulario.includes('bloqueio'), true)
  assert.equal(formulario.includes('carregandoContratos'), true)
  assert.equal(formulario.includes("key={condominioId || 'sem-condominio'}"), true)
  assert.equal(acoes.includes('editar_ocorrencia_avulsa'), true)
  assert.equal(acoes.includes('gerarPdf'), false)
  assert.equal(acoes.includes('whatsapp'), false)
  assert.equal(layout.includes('ELEVA Ocorrência') || layout.includes('NOME_ELEVA_OCORRENCIA'), true)
  assert.equal(/appleWebApp|manifest|serviceWorker/i.test(raiz), false)
  assert.equal(adm.includes('ACCEPT_FOTO_OCORRENCIA_AVULSA'), true)
  assert.equal(adm.includes('accept="image/*"'), false)
  assert.equal(prestador.includes('accept="image/*"'), true)
  assert.equal(CHAVE_ATALHO_ELEVA_OCORRENCIA, 'eleva-ocorrencia-atalho-visto')
  assert.equal(fs.existsSync('public/manifest.json'), false)
})

test('o identificador da tela usa randomUUID quando existe e getRandomValues quando falta', () => {
  const oficial = identificadorElevaOcorrencia()
  assert.equal(idValido(oficial), true)
  assert.equal(chaveOcorrenciaAvulsaValida(oficial), true)

  let usouRandomUuid = false
  const comRandomUuid = identificadorElevaOcorrencia({
    randomUUID: () => {
      usouRandomUuid = true
      return '00000000-0000-4000-8000-0000000000aa'
    },
    getRandomValues: () => {
      throw new Error('getRandomValues não deve ser usado quando randomUUID existe')
    },
  })
  assert.equal(usouRandomUuid, true)
  assert.equal(comRandomUuid, '00000000-0000-4000-8000-0000000000aa')

  const gerados = new Set<string>()
  for (let indice = 0; indice < 20; indice += 1) {
    const fallback = identificadorElevaOcorrencia({
      getRandomValues: (bytes) => crypto.getRandomValues(bytes),
    })
    assert.equal(idValido(fallback), true)
    assert.equal(chaveOcorrenciaAvulsaValida(fallback), true)
    assert.match(fallback, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    gerados.add(fallback)
  }
  assert.equal(gerados.size, 20)

  const fonte = fs.readFileSync('lib/eleva-ocorrencia.ts', 'utf8')
  assert.equal(fonte.includes('Math.random'), false)
  assert.equal(fonte.includes('getRandomValues'), true)
  assert.equal(fonte.includes('randomUUID'), true)
})
