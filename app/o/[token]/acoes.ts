'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { tokenConfirmacaoValido } from '@/lib/confirmacao-sindico'
import { confirmarAvulsaPeloToken, gravarConcessaoAvulsa } from '@/lib/ocorrencia-avulsa-dados'

export async function confirmarOcorrenciaAvulsa(formData: FormData) {
  const token = String(formData.get('token') ?? '')
  if (!tokenConfirmacaoValido(token)) redirect('/o')
  const resultado = await confirmarAvulsaPeloToken(token)
  if (resultado.estado === 'confirmada') {
    const cabecalho = await headers()
    const seguro = cabecalho.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https'
    const gravou = await gravarConcessaoAvulsa(token, resultado.ocorrenciaId, seguro)
    if (gravou) redirect(`/o/${token}/pronto`)
    redirect(`/o/${token}`)
  }
  if (resultado.estado === 'encerrada') redirect(`/o/${token}`)
  redirect('/o')
}
