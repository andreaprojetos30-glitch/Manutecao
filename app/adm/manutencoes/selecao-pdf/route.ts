import { NextResponse } from 'next/server'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { mensagemManutencao } from '@/lib/manutencoes'

export const dynamic = 'force-dynamic'

export async function POST(pedido: Request) {
  const supabase = await clienteAdm()
  let corpo: unknown
  try {
    corpo = await pedido.json()
  } catch {
    return NextResponse.json({ erro: 'Ocorrência não encontrada.' }, { status: 400 })
  }

  const visitaId = typeof corpo === 'object' && corpo && 'visitaId' in corpo ? String(corpo.visitaId ?? '').trim() : ''
  const ocorrenciaId = typeof corpo === 'object' && corpo && 'ocorrenciaId' in corpo ? String(corpo.ocorrenciaId ?? '').trim() : ''
  const incluir = typeof corpo === 'object' && corpo && 'incluir' in corpo ? corpo.incluir === true : null

  if (!idValido(visitaId) || !idValido(ocorrenciaId) || incluir === null) {
    return NextResponse.json({ erro: 'Ocorrência não encontrada.' }, { status: 400 })
  }

  const { error } = await supabase.rpc('definir_inclusao_ocorrencia_pdf', {
    p_ocorrencia: ocorrenciaId,
    p_incluir: incluir,
  })
  if (error) {
    return NextResponse.json({ erro: mensagemManutencao(error.message) }, { status: 400 })
  }

  return NextResponse.json({ erro: null })
}
