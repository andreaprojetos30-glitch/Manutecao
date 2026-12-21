'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { avaliarInfoFoto, BUCKET_FOTOS, ERRO_FOTO_NAO_ENVIADA, infoFotoDe } from '@/lib/fotos'
import {
  bytesFotoOcorrenciaAvulsaCompativel,
  caminhoFotoOcorrenciaAvulsa,
  caminhoFotoOcorrenciaAvulsaPermitido,
  chaveOcorrenciaAvulsaValida,
  ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA,
  mensagemOcorrenciaAvulsa,
  validarCadastroOcorrenciaAvulsa,
  validarFotoOcorrenciaAvulsa,
  type ContratoDaOcorrencia,
} from '@/lib/ocorrencia-avulsa'

export type EstadoOcorrenciaAvulsa = { erro: string }

export type RespostaCadastro = { erro: string; id: string }

export type RespostaFoto = { erro: string; envio: { caminho: string; token: string } | null; caminho: string }

function texto(valor: unknown) {
  return typeof valor === 'string' ? valor.trim() : ''
}

async function fotoNoArquivo(supabase: Awaited<ReturnType<typeof clienteAdm>>, caminho: string) {
  try {
    const { data, error } = await supabase.storage.from(BUCKET_FOTOS).info(caminho)
    if (error || !data) return { ok: false as const, erro: ERRO_FOTO_NAO_ENVIADA, apagar: false }
    return avaliarInfoFoto(infoFotoDe(data))
  } catch {
    return { ok: false as const, erro: ERRO_FOTO_NAO_ENVIADA, apagar: false }
  }
}

export async function prepararOcorrenciaAvulsa(entrada: {
  condominioId: string
  contratoId: string
  data: string
  observacoes: string
  chave: string
  contratos: ContratoDaOcorrencia[]
}): Promise<RespostaCadastro> {
  const contratos = Array.isArray(entrada.contratos)
    ? entrada.contratos.filter((contrato) => contrato && idValido(texto(contrato.id))).map((contrato) => ({
        id: texto(contrato.id),
        rotulo: texto(contrato.rotulo).slice(0, 160),
      }))
    : []
  const validado = validarCadastroOcorrenciaAvulsa({
    condominioId: texto(entrada.condominioId),
    contratoId: texto(entrada.contratoId),
    data: texto(entrada.data),
    observacoes: typeof entrada.observacoes === 'string' ? entrada.observacoes : '',
    contratos,
    fotos: 0,
  })
  const chave = texto(entrada.chave).toLowerCase()
  if (validado.erro || !validado.dados) return { erro: validado.erro ?? 'Não foi possível salvar.', id: '' }
  if (!chaveOcorrenciaAvulsaValida(chave)) return { erro: 'Não foi possível salvar.', id: '' }

  const supabase = await clienteAdm()
  const { data, error } = await supabase.rpc('criar_ocorrencia_avulsa', {
    p_condominio: validado.dados.condominioId,
    p_contrato: validado.dados.contratoId,
    p_data: validado.dados.data,
    p_observacoes: validado.dados.observacoes,
    p_chave: chave,
  })
  if (error || typeof data !== 'string' || !idValido(data)) {
    return { erro: mensagemOcorrenciaAvulsa(error?.message ?? ''), id: '' }
  }
  return { erro: '', id: data }
}

export async function autorizarFotoOcorrenciaAvulsa(entrada: {
  ocorrenciaId: string
  condominioId: string
  fotoId: string
  nome: string
  tipo: string
  tamanho: number
}): Promise<RespostaFoto> {
  const ocorrenciaId = texto(entrada.ocorrenciaId).toLowerCase()
  const condominioId = texto(entrada.condominioId).toLowerCase()
  const fotoId = texto(entrada.fotoId).toLowerCase()
  const nome = texto(entrada.nome).slice(0, 300)
  const tipo = texto(entrada.tipo).slice(0, 120)
  const tamanho = typeof entrada.tamanho === 'number' && Number.isFinite(entrada.tamanho) ? entrada.tamanho : 0
  if (!idValido(ocorrenciaId) || !idValido(condominioId) || !idValido(fotoId)) {
    return { erro: ERRO_FOTO_NAO_ENVIADA, envio: null, caminho: '' }
  }
  if (tamanho <= 0) return { erro: ERRO_FOTO_NAO_ENVIADA, envio: null, caminho: '' }
  const erroFoto = validarFotoOcorrenciaAvulsa({ size: tamanho, type: tipo, name: nome })
  if (erroFoto) return { erro: erroFoto, envio: null, caminho: '' }
  const caminho = caminhoFotoOcorrenciaAvulsa(ocorrenciaId, fotoId, nome)
  if (!caminho || !caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId, caminho)) {
    return { erro: ERRO_FOTO_NAO_ENVIADA, envio: null, caminho: '' }
  }

  const supabase = await clienteAdm()
  const { data: ocorrencia, error: leitura } = await supabase
    .from('ocorrencias_avulsas')
    .select('id, condominio_id')
    .eq('id', ocorrenciaId)
    .maybeSingle()
  if (leitura || !ocorrencia || ocorrencia.condominio_id !== condominioId) {
    return { erro: 'Não foi possível salvar.', envio: null, caminho: '' }
  }

  const existente = await fotoNoArquivo(supabase, caminho)
  if (existente.ok) return { erro: '', envio: null, caminho }
  if (existente.apagar) await supabase.storage.from(BUCKET_FOTOS).remove([caminho])

  const { data, error } = await supabase.storage.from(BUCKET_FOTOS).createSignedUploadUrl(caminho, { upsert: false })
  const caminhoAssinado = (data?.path ?? '').replace(/^\/+/, '')
  if (error || !data?.token || caminhoAssinado !== caminho) return { erro: ERRO_FOTO_NAO_ENVIADA, envio: null, caminho: '' }
  return { erro: '', envio: { caminho, token: data.token }, caminho }
}

export async function concluirOcorrenciaAvulsa(
  _estado: EstadoOcorrenciaAvulsa,
  formData: FormData,
): Promise<EstadoOcorrenciaAvulsa> {
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const data = String(formData.get('data') ?? '').trim().slice(0, 10)
  const observacoes = String(formData.get('observacoes') ?? '')
  const fotos = formData.getAll('foto').map((valor) => String(valor).trim()).filter(Boolean)
  if (!idValido(ocorrenciaId) || !idValido(condominioId)) return { erro: 'Não foi possível salvar.' }
  if (fotos.length > 6) return { erro: 'A ocorrência avulsa aceita até 6 fotos.' }
  if (new Set(fotos).size !== fotos.length) return { erro: ERRO_FOTO_NAO_ENVIADA }
  if (fotos.some((caminho) => !caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId, caminho))) {
    return { erro: 'A foto precisa ficar na pasta da ocorrência avulsa.' }
  }

  const supabase = await clienteAdm()
  const { data: ocorrencia, error: leitura } = await supabase
    .from('ocorrencias_avulsas')
    .select('id, condominio_id')
    .eq('id', ocorrenciaId)
    .maybeSingle()
  if (leitura || !ocorrencia || ocorrencia.condominio_id !== condominioId) return { erro: 'Não foi possível salvar.' }

  for (const caminho of fotos) {
    const confirmada = await fotoNoArquivo(supabase, caminho)
    if (!confirmada.ok) {
      if (confirmada.apagar) await supabase.storage.from(BUCKET_FOTOS).remove([caminho])
      return { erro: confirmada.erro }
    }
    const { data: arquivo, error: leituraFoto } = await supabase.storage.from(BUCKET_FOTOS).download(caminho)
    if (leituraFoto || !arquivo) return { erro: ERRO_FOTO_NAO_ENVIADA }
    const bytes = new Uint8Array(await arquivo.arrayBuffer())
    if (!bytesFotoOcorrenciaAvulsaCompativel(bytes)) {
      await supabase.storage.from(BUCKET_FOTOS).remove([caminho])
      return { erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA }
    }
  }

  const { error } = await supabase.rpc('editar_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_data: data,
    p_observacoes: observacoes,
    p_fotos: fotos,
  })
  if (error) return { erro: mensagemOcorrenciaAvulsa(error.message) }

  revalidatePath(`/adm/condominios/${condominioId}`)
  redirect(`/adm/condominios/${condominioId}/ocorrencias/${ocorrenciaId}?salvo=ocorrencia-avulsa`)
}
