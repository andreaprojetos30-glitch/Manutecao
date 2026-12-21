'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { pdfGerado } from '@/lib/comprovante-armazenamento'
import {
  emitirLinkOcorrenciaAvulsa,
  fotosPdfDaOcorrencia,
  guardarPdfOcorrenciaAvulsa,
  lerFichaOcorrenciaAvulsa,
  origemDaRequisicao,
  prepararEnvioOcorrenciaAvulsa,
} from '@/lib/ocorrencia-avulsa-dados'
import { gerarPdfOcorrenciaAvulsa, tipoFotoPdf } from '@/lib/ocorrencia-avulsa-pdf'
import {
  caminhoFotoOcorrenciaAvulsaPermitido,
  caminhoPdfOcorrenciaAvulsa,
  mensagemOcorrenciaAvulsa,
  validarDataOcorrenciaAvulsa,
  validarObservacaoAvulsa,
} from '@/lib/ocorrencia-avulsa'

function caminhoFicha(condominioId: string, ocorrenciaId: string) {
  return `/adm/condominios/${condominioId}/ocorrencias/${ocorrenciaId}`
}

async function gerarEGuardar(
  condominioId: string,
  ocorrenciaId: string,
  substituir: boolean,
  texto?: { data: string; observacoes: string },
) {
  const ficha = await lerFichaOcorrenciaAvulsa(condominioId, ocorrenciaId)
  if (!ficha) return { erro: 'Ocorrência avulsa não encontrada.', caminho: '' }
  if (!ficha.sindicoNome) {
    return { erro: 'Cadastre o síndico vigente deste condomínio para gerar o comunicado.', caminho: '' }
  }
  if (!ficha.contratoNumero) return { erro: 'O comunicado não pôde ser gerado.', caminho: '' }
  const fotos = await fotosPdfDaOcorrencia(ficha.fotos.map((foto) => foto.caminho))
  if (fotos.erro) return { erro: fotos.erro, caminho: '' }
  const imagens = []
  for (const bytes of fotos.fotos) {
    const tipo = tipoFotoPdf(bytes)
    if (!tipo) return { erro: 'Não foi possível incluir a foto no documento. Envie a foto em JPG ou PNG.', caminho: '' }
    imagens.push({ bytes, tipo })
  }
  const gerado = await gerarPdfOcorrenciaAvulsa({
    condominio: ficha.condominioNome,
    contrato: ficha.contratoNumero,
    sindico: ficha.sindicoNome,
    data: texto?.data ?? ficha.data,
    responsavel: ficha.responsavel,
    observacoes: texto?.observacoes ?? ficha.observacoes,
    fotos: imagens,
  })
  if (gerado.erro || !gerado.pdf || !pdfGerado(gerado.pdf)) {
    return { erro: gerado.erro ?? 'O comunicado não pôde ser gerado.', caminho: '' }
  }
  const supabase = await clienteAdm()
  const { data: previsto, error: caminhoErro } = await supabase.rpc('caminho_pdf_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
  })
  const caminho = typeof previsto === 'string' ? previsto : caminhoPdfOcorrenciaAvulsa(ocorrenciaId, Math.max(ficha.documentoOrdem, 1))
  if (caminhoErro || !caminho) return { erro: 'O comunicado não pôde ser gerado.', caminho: '' }
  const falha = await guardarPdfOcorrenciaAvulsa(caminho, gerado.pdf, substituir || Boolean(ficha.caminhoPdf))
  if (falha) return { erro: falha, caminho: '' }
  return { erro: '', caminho, ficha }
}

export async function gerarComunicadoOcorrenciaAvulsa(formData: FormData) {
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const caminho = caminhoFicha(condominioId, ocorrenciaId)
  if (!idValido(condominioId) || !idValido(ocorrenciaId)) redirect('/adm/condominios')
  const gerado = await gerarEGuardar(condominioId, ocorrenciaId, true)
  if (gerado.erro) redirect(`${caminho}?erro=${encodeURIComponent(gerado.erro)}`)
  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('registrar_pdf_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_caminho: gerado.caminho,
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemOcorrenciaAvulsa(error.message))}`)
  revalidatePath(caminho)
  revalidatePath(`/adm/condominios/${condominioId}`)
  redirect(`${caminho}?salvo=comunicado-avulsa`)
}

export async function emitirLinkAvulsa(
  ocorrenciaId: string,
  condominioId: string,
): Promise<{ url: string } | { erro: string }> {
  if (!idValido(ocorrenciaId) || !idValido(condominioId)) return { erro: 'Não foi possível gerar o link.' }
  const resultado = await emitirLinkOcorrenciaAvulsa(ocorrenciaId)
  if ('erro' in resultado) return { erro: mensagemOcorrenciaAvulsa(resultado.erro) }
  revalidatePath(caminhoFicha(condominioId, ocorrenciaId))
  return resultado
}

export async function prepararEnvioAvulsa(
  ocorrenciaId: string,
): Promise<{ modo: 'abrir'; destino: string } | { modo: 'laboratorio'; mensagem: string } | { erro: string }> {
  if (!idValido(ocorrenciaId)) return { erro: 'Sem permissão para esta alteração.' }
  const origem = await origemDaRequisicao()
  const resultado = await prepararEnvioOcorrenciaAvulsa(ocorrenciaId, origem.host)
  if ('erro' in resultado) return { erro: mensagemOcorrenciaAvulsa(resultado.erro) }
  return resultado
}

export async function confirmarEnvioAvulsa(formData: FormData) {
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const caminho = caminhoFicha(condominioId, ocorrenciaId)
  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('registrar_comunicacao_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_acao: 'confirmar',
    p_referencia: null,
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemOcorrenciaAvulsa(error.message))}`)
  revalidatePath(caminho)
  redirect(`${caminho}?salvo=whatsapp-envio`)
}

export async function corrigirEnvioAvulsa(formData: FormData) {
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const referenciaId = String(formData.get('referencia_id') ?? '').trim().toLowerCase()
  const caminho = caminhoFicha(condominioId, ocorrenciaId)
  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('registrar_comunicacao_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_acao: 'correcao',
    p_referencia: referenciaId,
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemOcorrenciaAvulsa(error.message))}`)
  revalidatePath(caminho)
  redirect(`${caminho}?salvo=whatsapp-correcao`)
}

export async function corrigirOcorrenciaAvulsa(formData: FormData) {
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const caminho = caminhoFicha(condominioId, ocorrenciaId)
  const data = validarDataOcorrenciaAvulsa(String(formData.get('data') ?? ''))
  const observacoes = validarObservacaoAvulsa(String(formData.get('observacoes') ?? ''))
  if (data.erro || observacoes.erro) {
    redirect(`${caminho}?erro=${encodeURIComponent(data.erro || observacoes.erro || 'Não foi possível salvar.')}`)
  }
  const ficha = await lerFichaOcorrenciaAvulsa(condominioId, ocorrenciaId)
  if (!ficha) redirect('/adm/condominios')
  const fotos = ficha.fotos.map((foto) => foto.caminho).filter((item) => caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId, item))
  const gerado = await gerarEGuardar(condominioId, ocorrenciaId, false, {
    data: data.data,
    observacoes: observacoes.texto,
  })
  if (gerado.erro) redirect(`${caminho}?erro=${encodeURIComponent(gerado.erro)}`)

  const supabase = await clienteAdm()
  const { error: edicao } = await supabase.rpc('corrigir_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_data: data.data,
    p_observacoes: observacoes.texto,
    p_caminho: gerado.caminho,
    p_fotos: fotos,
  })
  if (edicao) redirect(`${caminho}?erro=${encodeURIComponent(mensagemOcorrenciaAvulsa(edicao.message))}`)
  revalidatePath(caminho)
  revalidatePath(`/adm/condominios/${condominioId}`)
  redirect(`${caminho}?salvo=correcao-avulsa`)
}

export async function editarOcorrenciaAvulsaAberta(formData: FormData) {
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const caminho = caminhoFicha(condominioId, ocorrenciaId)
  const data = validarDataOcorrenciaAvulsa(String(formData.get('data') ?? ''))
  const observacoes = validarObservacaoAvulsa(String(formData.get('observacoes') ?? ''))
  if (data.erro || observacoes.erro) {
    redirect(`${caminho}?erro=${encodeURIComponent(data.erro || observacoes.erro || 'Não foi possível salvar.')}`)
  }
  const ficha = await lerFichaOcorrenciaAvulsa(condominioId, ocorrenciaId)
  if (!ficha) redirect('/adm/condominios')
  const fotos = ficha.fotos.map((foto) => foto.caminho)
  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('editar_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_data: data.data,
    p_observacoes: observacoes.texto,
    p_fotos: fotos,
  })
  if (error) redirect(`${caminho}?erro=${encodeURIComponent(mensagemOcorrenciaAvulsa(error.message))}`)
  revalidatePath(caminho)
  redirect(`${caminho}?salvo=ocorrencia-avulsa`)
}
