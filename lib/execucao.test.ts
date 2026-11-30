import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {
  acaoVisita,
  mensagemExecucao,
  rotuloResultado,
  TEXTO_LISTA_VAZIA,
  textoFaltam,
  textoProgresso,
  validarFoto,
  validarOcorrencia,
  visitaAberta,
  visitaEditavel,
} from './execucao.ts'

test('progresso, falta e resultado usam texto, não só cor', () => {
  assert.equal(textoProgresso(4, 6), '4 de 6 equipamentos verificados')
  assert.equal(textoProgresso(0, 1), '0 de 1 equipamento verificado')
  assert.equal(textoProgresso(0, 0), 'Nenhum equipamento nesta visita.')
  assert.equal(textoFaltam(2), 'Ainda faltam 2 equipamentos para finalizar.')
  assert.equal(textoFaltam(1), 'Ainda falta 1 equipamento para finalizar.')
  assert.equal(textoFaltam(0), null)
  assert.equal(rotuloResultado('pendente', null), 'Pendente')
  assert.equal(rotuloResultado('ok', null), 'OK')
  assert.equal(rotuloResultado('ocorrencia', true), 'Ocorrência · Resolvida no local')
  assert.equal(rotuloResultado('ocorrencia', false), 'Ocorrência · Não resolvida no local')
  assert.equal(acaoVisita('programada'), 'Iniciar manutenção')
  assert.equal(acaoVisita('em_execucao'), 'Continuar manutenção')
  assert.equal(acaoVisita('realizada'), 'Consultar')
  assert.equal(visitaEditavel('programada'), true)
  assert.equal(visitaEditavel('realizada'), false)
  assert.equal(visitaEditavel('cancelada'), false)
  assert.equal(visitaAberta('programada'), true)
  assert.equal(visitaAberta('em_execucao'), true)
  assert.equal(visitaAberta('realizada'), false)
  assert.equal(visitaAberta('aguardando_administracao'), false)
  assert.equal(visitaAberta('cancelada'), false)
  assert.equal(
    TEXTO_LISTA_VAZIA,
    'Nenhuma manutenção pendente. As próximas manutenções aparecerão aqui após a liberação da administração ELEVA.',
  )
})

test('ocorrência exige descrição e resolução, e a foto é opcional', () => {
  const acoes = fs.readFileSync('app/prestador/acoes.ts', 'utf8')
  const registro = acoes.slice(acoes.indexOf('export async function registrarOcorrencia'))
  assert.equal(validarOcorrencia('  ', 'sim').erro, 'Descreva o problema.')
  assert.equal(validarOcorrencia('Correia solta', '').erro, 'Informe se foi resolvida no local.')
  assert.equal(validarOcorrencia('Correia solta', 'sim').resolvida, true)
  assert.equal(validarOcorrencia('Correia solta', 'nao').resolvida, false)
  assert.equal(validarFoto(null, false), null)
  assert.equal(validarFoto(null, true), null)
  assert.equal(registro.includes('Selecione uma foto.'), false)
  assert.equal(registro.includes("p_foto: foto || null"), true)
  assert.equal(validarFoto({ size: 10, type: 'image/jpeg', name: 'foto.jpg' }, false), null)
  assert.equal(validarFoto({ size: 8 * 1024 * 1024, type: 'image/jpeg', name: 'foto.jpg' }, false), null)
  assert.equal(validarFoto({ size: 10, type: '', name: 'foto.heic' }, false), null)
  assert.equal(validarFoto({ size: 10, type: 'image/svg+xml', name: 'foto.svg' }, false), 'A foto precisa ser uma imagem.')
  assert.equal(validarFoto({ size: 10, type: 'image/svg+xml', name: 'foto.jpg' }, false), 'A foto precisa ser uma imagem.')
  assert.equal(validarFoto({ size: 10, type: 'application/pdf', name: 'foto.jpg' }, false), 'A foto precisa ser uma imagem.')
  assert.match(validarFoto({ size: 9 * 1024 * 1024, type: 'image/jpeg', name: 'foto.jpg' }, false) ?? '', /tamanho/)
  assert.match(mensagemExecucao('Visita não atribuída'), /não atribuída/)
  assert.match(mensagemExecucao('A execução ainda não foi liberada'), /ainda não foi liberada/)
  assert.match(mensagemExecucao('A foto não foi enviada'), /não foi enviada/)
})

test('área do prestador lista as visitas em aberto e não trata ocorrência', () => {
  const consulta = fs.readFileSync('lib/consultas-execucao.ts', 'utf8')
  const ficha = fs.readFileSync('app/adm/manutencoes/[id]/page.tsx', 'utf8')
  const lista = fs.readFileSync('app/prestador/page.tsx', 'utf8')
  const visita = fs.readFileSync('app/prestador/manutencoes/[id]/page.tsx', 'utf8')
  const form = fs.readFileSync('app/prestador/FormOcorrencia.tsx', 'utf8')
  const acoes = fs.readFileSync('app/prestador/acoes.ts', 'utf8')
  const atualizar = fs.readFileSync('app/prestador/AtualizarLista.tsx', 'utf8')
  const politica = fs.readFileSync('supabase/migrations/20261130180000_lista_prestador_aberta.sql', 'utf8')
  const fim = acoes.slice(acoes.indexOf('export async function finalizarManutencao'))
  assert.equal(consulta.includes(".not('execucao_liberada_em', 'is', null)"), true)
  assert.equal(consulta.includes(".in('status', ['programada', 'em_execucao'])"), true)
  assert.match(politica, /status in \('programada', 'em_execucao'\)/)
  assert.equal(politica.includes('delete from'), false)
  assert.equal(politica.includes('update public.manutencoes'), false)
  assert.equal(ficha.includes('Liberar execução'), true)
  assert.equal(ficha.includes('Retirar liberação'), true)
  assert.equal(ficha.includes('O prestador ainda não vê esta manutenção no celular.'), true)
  assert.equal(lista.includes('Minhas Manutenções'), true)
  assert.equal(lista.includes('AtualizarLista'), true)
  assert.equal(lista.includes('slice(0, 3)'), false)
  assert.equal(atualizar.includes('Atualizar'), true)
  assert.equal(atualizar.includes('router.refresh'), true)
  assert.equal(atualizar.includes('visibilitychange'), true)
  assert.equal(atualizar.includes('pageshow'), true)
  assert.equal(atualizar.includes('bloquearCelular'), false)
  assert.equal(atualizar.includes('/login'), false)
  assert.equal(lista.includes('Histórico'), false)
  assert.equal(lista.includes('Nenhuma manutenção para executar.'), false)
  assert.equal(lista.includes('TEXTO_LISTA_VAZIA'), true)
  assert.equal(fim.includes('leitorFinalizacaoPrestador'), true)
  assert.equal(fim.includes("redirect('/prestador?salvo=finalizada')"), true)
  assert.equal(fim.includes('caminho}?salvo=finalizada'), false)
  assert.equal(acoes.includes('SUPABASE_SERVICE_ROLE_KEY'), false)
  assert.equal(visita.includes('Finalizar manutenção'), true)
  assert.equal(visita.includes('Confirmo a finalização desta manutenção'), true)
  assert.equal(visita.includes('>OK<'), true)
  assert.equal(visita.includes('Ocorrência'), true)
  assert.equal(form.includes('Resolvida no local?'), true)
  assert.equal(form.includes('Foto (opcional)'), true)
  assert.equal(form.slice(form.indexOf('Foto (opcional)'), form.indexOf('foto-previa')).includes('required'), false)
  assert.equal(form.includes('capture="environment"'), true)
  assert.equal(form.includes('Cancelar'), true)
  assert.equal(form.includes('classificacao'), false)
  assert.equal(acoes.includes('registrar_ocorrencia'), true)
  assert.equal(acoes.includes('necessita_orcamento'), false)
})
