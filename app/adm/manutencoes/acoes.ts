'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { emitirLinkDoAdm, origemDaRequisicao, revogarLinkDoAdm } from '@/lib/confirmacao-sindico-dados'
import { emitirLinkCifrado } from '@/lib/whatsapp-comprovante-dados'
import { normalizarObservacaoAdministracao } from '@/lib/comprovante'
import { adaptarBucket, integrarComprovante, integrarVersaoComprovante, type LeitorComprovante } from '@/lib/comprovante-liberacao'
import { mensagemManutencao, validarAvulsa, validarCancelamento, validarCancelamentoAdministrativo, validarReagendamento, validarTrocaPrestador } from '@/lib/manutencoes'
import { validarDependeOrcamento, validarRetorno, validarTratamento } from '@/lib/ocorrencias'

export type EstadoForm = { erro: string }

function texto(formData: FormData, campo: string) {
  return String(formData.get(campo) ?? '')
}

async function liberarComprovanteDaVisita(visitaId: string, autorizar: boolean, observacao: string | null) {
  const supabase = await clienteAdm()
  const liberacao = await integrarComprovante(
    supabase as unknown as LeitorComprovante,
    adaptarBucket(supabase),
    visitaId,
    autorizar,
    observacao,
  )
  if (liberacao.erro) return { erro: mensagemManutencao(liberacao.erro), situacao: liberacao.situacao }
  return { erro: null as string | null, situacao: liberacao.situacao }
}

function atualizar(id?: string) {
  revalidatePath('/adm/manutencoes')
  revalidatePath('/prestador')
  if (id) revalidatePath(`/adm/manutencoes/${id}`)
}

export async function liberarExecucao(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('liberar_execucao', { p_id: id })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=execucao`)
}

export async function retirarLiberacaoExecucao(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('retirar_liberacao_execucao', { p_id: id })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=execucao-retirada`)
}

export async function trocarPrestadorVisita(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const atual = texto(formData, 'prestador_atual').trim()
  const validado = validarTrocaPrestador(texto(formData, 'prestador_id'), idValido(atual) ? atual : null)
  if (validado.erro || !validado.prestadorId) redirect(`${caminho}?erro=${encodeURIComponent(validado.erro ?? 'Selecione o prestador.')}`)

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('trocar_prestador_visita', { p_id: id, p_prestador: validado.prestadorId })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=prestador`)
}

export async function reagendarVisita(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const atual = texto(formData, 'data_atual').slice(0, 10)
  const data = texto(formData, 'data').slice(0, 10)
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const erro = validarReagendamento(data, atual)
  if (erro) redirect(`${caminho}?erro=${encodeURIComponent(erro)}`)

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('reagendar_visita', { p_id: id, p_data: data })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=reagendada`)
}

export async function criarManutencaoManual(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const tipo = texto(formData, 'tipo')
  if (tipo !== 'avulsa' && tipo !== 'corretiva') return { erro: 'Selecione o tipo de manutenção.' }
  const contratoId = texto(formData, 'contrato_id').trim()
  const matrizes = formData.getAll('equipamento_id').map((valor) => String(valor).trim()).filter(Boolean)
  const validado = validarAvulsa({
    condominioId: texto(formData, 'condominio_id').trim(),
    data: texto(formData, 'data').slice(0, 10),
    prestadorId: texto(formData, 'prestador_id').trim(),
    matrizes,
  })
  if (validado.erro || !validado.dados) return { erro: validado.erro ?? 'Não foi possível salvar.' }

  if (tipo === 'corretiva' && !idValido(contratoId)) return { erro: 'Selecione o contrato.' }

  const supabase = await clienteAdm()
  const dados = {
    p_condominio_id: validado.dados.condominioId,
    p_data: validado.dados.data,
    p_prestador_id: validado.dados.prestadorId,
  }
  const { data, error } = tipo === 'corretiva'
    ? await supabase.rpc('criar_manutencao_corretiva', {
        ...dados,
        p_contrato_id: contratoId,
        p_equipamentos: validado.dados.matrizes,
      })
    : await supabase.rpc('criar_manutencao_avulsa', {
        ...dados,
        p_matrizes: validado.dados.matrizes,
      })
  if (error || typeof data !== 'string' || !idValido(data)) return { erro: mensagemManutencao(error?.message ?? '') }
  atualizar(data)
  redirect(`/adm/manutencoes/${data}?salvo=${tipo}`)
}

export async function registrarTratamentoOcorrencia(formData: FormData) {
  const visitaId = texto(formData, 'visita_id').trim()
  const ocorrenciaId = texto(formData, 'ocorrencia_id').trim()
  const caminho = idValido(visitaId) ? `/adm/manutencoes/${visitaId}` : '/adm/manutencoes'
  const validado = validarTratamento(texto(formData, 'situacao'), texto(formData, 'observacao'))
  const orcamento = validarDependeOrcamento(texto(formData, 'depende_orcamento'), texto(formData, 'exige_orcamento') === 'sim')
  if (!idValido(ocorrenciaId) || validado.erro || !validado.dados || orcamento.erro) {
    redirect(`${caminho}?erro=${encodeURIComponent(orcamento.erro ?? validado.erro ?? 'Ocorrência não encontrada.')}`)
  }

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('registrar_tratamento_ocorrencia', {
    p_ocorrencia: ocorrenciaId,
    p_situacao: validado.dados.situacao,
    p_observacao: validado.dados.observacao,
    p_depende_orcamento: orcamento.depende,
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  const liberacao = await liberarComprovanteDaVisita(visitaId, false, null)
  atualizar(visitaId)
  if (liberacao.erro) redirect(`${caminho}?erro=${encodeURIComponent(liberacao.erro)}`)
  if (liberacao.situacao === 'liberada') redirect(`${caminho}?salvo=comprovante`)
  if (liberacao.situacao === 'autorizar') redirect(`${caminho}?salvo=pendencia`)
  redirect(`${caminho}?salvo=tratamento`)
}

async function concluirLiberacao(formData: FormData, autorizar: boolean) {
  const visitaId = texto(formData, 'visita_id').trim()
  const caminho = idValido(visitaId) ? `/adm/manutencoes/${visitaId}` : '/adm/manutencoes'
  if (!idValido(visitaId)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const observacao = normalizarObservacaoAdministracao(texto(formData, 'observacao_administracao'), autorizar)
  if (observacao.erro) redirect(`${caminho}?erro=${encodeURIComponent(observacao.erro)}`)
  const liberacao = await liberarComprovanteDaVisita(visitaId, autorizar, observacao.observacao)
  atualizar(visitaId)
  if (liberacao.erro) redirect(`${caminho}?erro=${encodeURIComponent(liberacao.erro)}`)
  if (liberacao.situacao !== 'liberada') {
    redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(
      autorizar ? 'Esta manutenção não aguarda autorização do comprovante' : 'Esta manutenção não gera comprovante',
    ))}`)
  }
  redirect(`${caminho}?salvo=comprovante`)
}

export async function autorizarLiberacaoComprovante(formData: FormData) {
  await concluirLiberacao(formData, true)
}

export async function armazenarLiberacaoComprovante(formData: FormData) {
  await concluirLiberacao(formData, false)
}


async function gravarVersaoComprovante(formData: FormData, classe: 'atualizacao' | 'correcao') {
  const visitaId = texto(formData, 'visita_id').trim()
  const caminho = idValido(visitaId) ? `/adm/manutencoes/${visitaId}` : '/adm/manutencoes'
  if (!idValido(visitaId)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const supabase = await clienteAdm()
  const versao = await integrarVersaoComprovante(
    supabase as unknown as LeitorComprovante,
    adaptarBucket(supabase),
    visitaId,
    texto(formData, 'observacao_administracao'),
    classe,
  )
  atualizar(visitaId)
  if (versao.erro) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(versao.erro))}`)
  redirect(`${caminho}?salvo=${classe === 'correcao' ? 'correcao-comprovante' : 'atualizacao-comprovante'}`)
}

export async function atualizarComprovanteVisita(formData: FormData) {
  await gravarVersaoComprovante(formData, 'atualizacao')
}

export async function corrigirComprovanteVisita(formData: FormData) {
  await gravarVersaoComprovante(formData, 'correcao')
}

export async function programarRetornoOcorrencia(formData: FormData) {
  const visitaId = texto(formData, 'visita_id').trim()
  const ocorrenciaId = texto(formData, 'ocorrencia_id').trim()
  const caminho = idValido(visitaId) ? `/adm/manutencoes/${visitaId}` : '/adm/manutencoes'
  const validado = validarRetorno(texto(formData, 'data').slice(0, 10), texto(formData, 'prestador_id').trim())
  if (!idValido(ocorrenciaId) || validado.erro || !validado.dados) {
    redirect(`${caminho}?erro=${encodeURIComponent(validado.erro ?? 'Ocorrência não encontrada.')}`)
  }

  const supabase = await clienteAdm()
  const { data, error } = await supabase.rpc('programar_retorno_ocorrencia', {
    p_ocorrencia: ocorrenciaId,
    p_data: validado.dados.data,
    p_prestador: validado.dados.prestadorId,
  })
  if (error || typeof data !== 'string' || !idValido(data)) {
    redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error?.message ?? ''))}`)
  }
  atualizar(visitaId)
  atualizar(data)
  redirect(`${caminho}?salvo=retorno`)
}

function erroDoLink(mensagem: string) {
  if (
    mensagem === 'Não foi possível gerar o link.'
    || mensagem === 'A confirmação do síndico ainda não está disponível neste ambiente.'
    || mensagem === 'Sem permissão para esta alteração.'
  ) {
    return mensagem
  }
  return mensagemManutencao(mensagem)
}

export async function emitirLinkSindico(visitaId: string) {
  const supabase = await clienteAdm()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { erro: 'Sem permissão para esta alteração.' }
  const origem = await origemDaRequisicao()
  const resultado = await emitirLinkDoAdm({
    manutencaoId: visitaId,
    adminId: user.id,
    host: origem.host,
    proto: origem.proto,
    prepararCifrado: emitirLinkCifrado,
  })
  if ('erro' in resultado) return { erro: erroDoLink(resultado.erro) }
  return resultado
}

export async function revogarLinkSindico(formData: FormData) {
  const id = texto(formData, 'visita_id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  const supabase = await clienteAdm()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Sem permissão para esta alteração.')}`)
  const resultado = await revogarLinkDoAdm(id, user.id)
  if (resultado.erro) redirect(`${caminho}?erro=${encodeURIComponent(erroDoLink(resultado.erro))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=link-revogado`)
}

export async function excluirManutencaoAvulsa(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  if (texto(formData, 'confirmar') !== 'sim') {
    redirect(`${caminho}?erro=${encodeURIComponent('Confirme a exclusão desta manutenção avulsa.')}`)
  }

  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('excluir_manutencao_avulsa', { p_id: id })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect('/adm/manutencoes?salvo=excluida')
}

export async function cancelarManutencaoAvulsa(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  if (texto(formData, 'confirmar') !== 'sim') {
    redirect(`${caminho}?erro=${encodeURIComponent('Confirme o cancelamento desta manutenção avulsa.')}`)
  }

  const supabase = await clienteAdm()
  const { data: visita, error: leitura } = await supabase
    .from('manutencoes')
    .select('tipo, status')
    .eq('id', id)
    .maybeSingle()
  if (leitura || !visita) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const recusa = validarCancelamento(String(visita.tipo ?? ''), String(visita.status ?? ''))
  if (recusa) redirect(`${caminho}?erro=${encodeURIComponent(recusa)}`)

  const { error } = await supabase.rpc('cancelar_manutencao', { p_id: id })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  redirect(`${caminho}?salvo=cancelada`)
}

export async function cancelarManutencaoAdministrativa(formData: FormData) {
  const id = texto(formData, 'id').trim()
  const caminho = idValido(id) ? `/adm/manutencoes/${id}` : '/adm/manutencoes'
  if (!idValido(id)) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)

  const supabase = await clienteAdm()
  const { data: visita, error: leitura } = await supabase
    .from('manutencoes')
    .select('tipo, status, registro_anterior')
    .eq('id', id)
    .maybeSingle()
  if (leitura || !visita) redirect(`${caminho}?erro=${encodeURIComponent('Visita não encontrada.')}`)
  const recusa = validarCancelamentoAdministrativo(
    String(visita.tipo ?? ''),
    String(visita.status ?? ''),
    visita.registro_anterior === true,
    texto(formData, 'justificativa'),
  )
  if (recusa) redirect(`${caminho}?erro=${encodeURIComponent(recusa)}`)

  const { error } = await supabase.rpc('cancelar_manutencao_administrativa', {
    p_id: id,
    p_justificativa: texto(formData, 'justificativa'),
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemManutencao(error.message))}`)
  atualizar(id)
  revalidatePath('/adm/contratos')
  if (visita) revalidatePath('/adm')
  redirect(`${caminho}?salvo=cancelada`)
}
