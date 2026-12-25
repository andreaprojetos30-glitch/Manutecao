'use server'

import { revalidatePath } from 'next/cache'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { rotuloContrato } from '@/lib/contratos'
import { lerCondominio } from '@/lib/consultas-cadastro'
import { contratosDoCondominio } from '@/lib/consultas-contrato'
import { avaliarInfoFoto, BUCKET_FOTOS, ERRO_FOTO_NAO_ENVIADA, infoFotoDe } from '@/lib/fotos'
import {
  bytesFotoOcorrenciaAvulsaCompativel,
  caminhoFotoOcorrenciaAvulsaPermitido,
  ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA,
  mensagemOcorrenciaAvulsa,
  type ContratoDaOcorrencia,
} from '@/lib/ocorrencia-avulsa'
import { exigirAdmOcorrencia } from '@/lib/sessao'

export type ContratosElevaOcorrencia = {
  erro: string
  contratos: ContratoDaOcorrencia[]
}

export type EstadoElevaOcorrencia = { erro: string; salvo: boolean }

async function fotoNoArquivo(supabase: Awaited<ReturnType<typeof clienteAdm>>, caminho: string) {
  try {
    const { data, error } = await supabase.storage.from(BUCKET_FOTOS).info(caminho)
    if (error || !data) return { ok: false as const, erro: ERRO_FOTO_NAO_ENVIADA, apagar: false }
    return avaliarInfoFoto(infoFotoDe(data))
  } catch {
    return { ok: false as const, erro: ERRO_FOTO_NAO_ENVIADA, apagar: false }
  }
}

export async function contratosDoCondominioOcorrencia(condominioId: string): Promise<ContratosElevaOcorrencia> {
  await exigirAdmOcorrencia()
  const id = condominioId.trim().toLowerCase()
  if (!idValido(id)) return { erro: 'Selecione o condomínio.', contratos: [] }

  const condominio = await lerCondominio(id)
  if (!condominio || !condominio.ativo) {
    return { erro: 'Selecione o condomínio.', contratos: [] }
  }

  const lista = await contratosDoCondominio(id)
  if (lista.erro) return { erro: lista.erro, contratos: [] }

  return {
    erro: '',
    contratos: lista.linhas
      .filter((contrato) => contrato.status === 'ativo')
      .map((contrato) => ({
        id: contrato.id,
        rotulo: rotuloContrato(contrato.numero_contrato, condominio.nome),
      })),
  }
}

export async function concluirOcorrenciaEleva(
  _estado: EstadoElevaOcorrencia,
  formData: FormData,
): Promise<EstadoElevaOcorrencia> {
  await exigirAdmOcorrencia()
  const ocorrenciaId = String(formData.get('ocorrencia_id') ?? '').trim().toLowerCase()
  const condominioId = String(formData.get('condominio_id') ?? '').trim().toLowerCase()
  const data = String(formData.get('data') ?? '').trim().slice(0, 10)
  const observacoes = String(formData.get('observacoes') ?? '')
  const fotos = formData.getAll('foto').map((valor) => String(valor).trim()).filter(Boolean)
  if (!idValido(ocorrenciaId) || !idValido(condominioId)) return { erro: 'Não foi possível salvar.', salvo: false }
  if (fotos.length > 6) return { erro: 'A ocorrência avulsa aceita até 6 fotos.', salvo: false }
  if (new Set(fotos).size !== fotos.length) return { erro: ERRO_FOTO_NAO_ENVIADA, salvo: false }
  if (fotos.some((caminho) => !caminhoFotoOcorrenciaAvulsaPermitido(ocorrenciaId, caminho))) {
    return { erro: 'A foto precisa ficar na pasta da ocorrência avulsa.', salvo: false }
  }

  const supabase = await clienteAdm()
  const { data: ocorrencia, error: leitura } = await supabase
    .from('ocorrencias_avulsas')
    .select('id, condominio_id')
    .eq('id', ocorrenciaId)
    .maybeSingle()
  if (leitura || !ocorrencia || ocorrencia.condominio_id !== condominioId) {
    return { erro: 'Não foi possível salvar.', salvo: false }
  }

  for (const caminho of fotos) {
    const confirmada = await fotoNoArquivo(supabase, caminho)
    if (!confirmada.ok) {
      if (confirmada.apagar) await supabase.storage.from(BUCKET_FOTOS).remove([caminho])
      return { erro: confirmada.erro, salvo: false }
    }
    const { data: arquivo, error: leituraFoto } = await supabase.storage.from(BUCKET_FOTOS).download(caminho)
    if (leituraFoto || !arquivo) return { erro: ERRO_FOTO_NAO_ENVIADA, salvo: false }
    const bytes = new Uint8Array(await arquivo.arrayBuffer())
    if (!bytesFotoOcorrenciaAvulsaCompativel(bytes)) {
      await supabase.storage.from(BUCKET_FOTOS).remove([caminho])
      return { erro: ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA, salvo: false }
    }
  }

  const { error } = await supabase.rpc('editar_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_data: data,
    p_observacoes: observacoes,
    p_fotos: fotos,
  })
  if (error) return { erro: mensagemOcorrenciaAvulsa(error.message), salvo: false }

  revalidatePath(`/adm/condominios/${condominioId}`)
  revalidatePath('/ocorrencia')
  return { erro: '', salvo: true }
}
