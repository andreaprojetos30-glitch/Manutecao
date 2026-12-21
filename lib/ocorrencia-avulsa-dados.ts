import { createClient } from '@supabase/supabase-js'
import { cookies, headers } from 'next/headers'
import { clienteAdm } from '@/lib/adm'
import { idValido } from '@/lib/cadastros'
import { BUCKET_PDFS, pdfGerado } from '@/lib/comprovante-armazenamento'
import { bytesDeDownload } from '@/lib/confirmacao-sindico'
import { tokenConfirmacaoValido } from '@/lib/confirmacao-sindico'
import {
  abrirConcessao,
  emitirConcessao,
  NOME_COOKIE_CONCESSAO,
  opcoesCookieConcessao,
} from '@/lib/concessao-download'
import { BUCKET_FOTOS } from '@/lib/fotos'
import {
  caminhoPdfOcorrenciaAvulsaPermitido,
  linkOcorrenciaAvulsa,
  mensagemWhatsappOcorrenciaAvulsa,
} from '@/lib/ocorrencia-avulsa'
import { sindicosDoCondominio } from '@/lib/consultas-cadastro'
import { rotuloContrato } from '@/lib/contratos'
import {
  avaliarOrigemPublica,
  chaveTokenLink,
  cifrarTokenLink,
  decifrarTokenLink,
  destinoWhatsapp,
  hashTokenConfirmacao,
} from '@/lib/whatsapp-comprovante'
import { mensagemDoMotivo, resumoEnvio, type ResumoEnvio } from '@/lib/whatsapp-comprovante-resumo'
import { novoTokenConfirmacao } from '@/lib/confirmacao-sindico'

function clienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) return null
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

function objeto(valor: unknown) {
  return valor && typeof valor === 'object' ? valor as Record<string, unknown> : null
}

function texto(valor: unknown) {
  return typeof valor === 'string' ? valor.trim() : ''
}

export type OcorrenciaAvulsaLista = {
  id: string
  data: string
  observacoes: string
  responsavel: string
  contrato: string
  situacao: string
}

export type FichaOcorrenciaAvulsa = {
  id: string
  condominioId: string
  condominioNome: string
  contratoNumero: string
  contratoRotulo: string
  sindicoNome: string
  data: string
  observacoes: string
  responsavel: string
  fechada: boolean
  documentoOrdem: number
  caminhoPdf: string | null
  fotos: Array<{ ordem: number; caminho: string; url: string | null }>
  documentos: Array<{ ordem: number; classe: string; data: string; caminho: string | null; emitidoEm: string }>
  envios: Array<{ id: string; classe: string; registradoEm: string; responsavel: string }>
  confirmacoes: Array<{ documentoOrdem: number; confirmadoEm: string; destinatarioNome: string }>
}

export async function listarOcorrenciasAvulsas(condominioId: string, condominioNome: string) {
  if (!idValido(condominioId)) return [] as OcorrenciaAvulsaLista[]
  const supabase = await clienteAdm()
  const { data, error } = await supabase
    .from('ocorrencias_avulsas')
    .select('id, data_ocorrencia, observacoes, responsavel_nome, contrato_id, contratos(numero_contrato)')
    .eq('condominio_id', condominioId)
    .order('data_ocorrencia', { ascending: false })
  if (error || !data) return [] as OcorrenciaAvulsaLista[]

  const lista: OcorrenciaAvulsaLista[] = []
  for (const linha of data) {
    const contrato = linha.contratos as { numero_contrato?: string } | { numero_contrato?: string }[] | null
    const numero = Array.isArray(contrato) ? contrato[0]?.numero_contrato : contrato?.numero_contrato
    const { data: documentos } = await supabase
      .from('documentos_ocorrencia_avulsa')
      .select('ordem, caminho')
      .eq('ocorrencia_avulsa_id', linha.id)
      .order('ordem', { ascending: false })
      .limit(1)
    const atual = documentos?.[0]
    const { data: resumo } = await supabase.rpc('resumo_link_ocorrencia_avulsa', { p_ocorrencia: linha.id })
    const confirmado = texto(objeto(resumo)?.confirmado_em)
    let situacao = 'Aguardando comunicado'
    if (atual?.caminho && confirmado) situacao = 'Confirmada'
    else if (atual?.caminho) {
      const envio = await supabase.rpc('resumo_envio_ocorrencia_avulsa', { p_ocorrencia: linha.id })
      const resumoEnvio = objeto(envio.data)
      if (texto(resumoEnvio?.motivo) === 'confirmada') situacao = 'Confirmada'
      else if (resumoEnvio?.pode_preparar === true) situacao = 'Aguardando confirmação'
      else situacao = 'Aguardando envio'
    }
    lista.push({
      id: linha.id,
      data: linha.data_ocorrencia,
      observacoes: linha.observacoes,
      responsavel: linha.responsavel_nome,
      contrato: rotuloContrato(numero ?? '', condominioNome),
      situacao,
    })
  }
  return lista
}

export async function lerFichaOcorrenciaAvulsa(condominioId: string, ocorrenciaId: string): Promise<FichaOcorrenciaAvulsa | null> {
  if (!idValido(condominioId) || !idValido(ocorrenciaId)) return null
  const supabase = await clienteAdm()
  const { data: ocorrencia } = await supabase
    .from('ocorrencias_avulsas')
    .select('id, condominio_id, contrato_id, data_ocorrencia, observacoes, responsavel_nome, condominios(nome), contratos(numero_contrato)')
    .eq('id', ocorrenciaId)
    .maybeSingle()
  if (!ocorrencia || ocorrencia.condominio_id !== condominioId) return null

  const condominio = ocorrencia.condominios as { nome?: string } | { nome?: string }[] | null
  const contrato = ocorrencia.contratos as { numero_contrato?: string } | { numero_contrato?: string }[] | null
  const condominioNome = (Array.isArray(condominio) ? condominio[0]?.nome : condominio?.nome) ?? ''
  const numero = (Array.isArray(contrato) ? contrato[0]?.numero_contrato : contrato?.numero_contrato) ?? ''
  const sindicos = await sindicosDoCondominio(condominioId)
  const sindicoNome = sindicos.find((sindico) => sindico.ativo)?.nome.trim() ?? ''

  const { data: historico } = await supabase.rpc('historico_ocorrencia_avulsa', { p_ocorrencia: ocorrenciaId })
  const bruto = objeto(historico)
  const documentos = Array.isArray(bruto?.documentos) ? bruto.documentos as Array<Record<string, unknown>> : []
  const fotosBrutas = Array.isArray(bruto?.fotos) ? bruto.fotos as Array<Record<string, unknown>> : []
  const envios = Array.isArray(bruto?.envios) ? bruto.envios as Array<Record<string, unknown>> : []
  const confirmacoes = Array.isArray(bruto?.confirmacoes) ? bruto.confirmacoes as Array<Record<string, unknown>> : []
  const atual = documentos[documentos.length - 1]
  const ordemAtual = typeof atual?.ordem === 'number' ? atual.ordem : 0
  const fotosDoAtual = fotosBrutas.filter((foto) => {
    if (!atual) return foto.documento_id == null
    return foto.documento_id === atual.id || (foto.documento_id == null && documentos.length === 0)
  })

  const fotos = []
  for (const foto of fotosDoAtual) {
    const caminho = texto(foto.caminho)
    const { data } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrl(caminho, 60 * 30)
    fotos.push({
      ordem: typeof foto.ordem === 'number' ? foto.ordem : fotos.length + 1,
      caminho,
      url: data?.signedUrl ?? null,
    })
  }

  const envioAberto = envios.some((envio) => envio.documento_id === atual?.id && envio.classe === 'envio')
  const confirmada = confirmacoes.some((item) => item.documento_id === atual?.id)

  return {
    id: ocorrencia.id,
    condominioId,
    condominioNome,
    contratoNumero: numero.trim(),
    contratoRotulo: rotuloContrato(numero, condominioNome),
    sindicoNome,
    data: ocorrencia.data_ocorrencia,
    observacoes: ocorrencia.observacoes,
    responsavel: ocorrencia.responsavel_nome,
    fechada: Boolean(envioAberto || confirmada),
    documentoOrdem: ordemAtual,
    caminhoPdf: texto(atual?.caminho) || null,
    fotos,
    documentos: documentos.map((documento) => ({
      ordem: typeof documento.ordem === 'number' ? documento.ordem : 0,
      classe: texto(documento.classe),
      data: texto(documento.data),
      caminho: texto(documento.caminho) || null,
      emitidoEm: texto(documento.emitido_em),
    })),
    envios: envios.map((envio) => ({
      id: texto(envio.id),
      classe: texto(envio.classe),
      registradoEm: texto(envio.registrado_em),
      responsavel: texto(envio.responsavel),
    })),
    confirmacoes: confirmacoes.map((item) => ({
      documentoOrdem: documentos.find((documento) => documento.id === item.documento_id)?.ordem as number ?? 0,
      confirmadoEm: texto(item.confirmado_em),
      destinatarioNome: texto(item.destinatario_nome),
    })),
  }
}

export async function fotosPdfDaOcorrencia(caminhos: string[]) {
  const supabase = await clienteAdm()
  const fotos = []
  for (const caminho of caminhos) {
    const { data, error } = await supabase.storage.from(BUCKET_FOTOS).download(caminho)
    if (error || !data) return { erro: 'Não foi possível incluir a foto no documento.', fotos: [] }
    const bytes = await bytesDeDownload(data)
    if (!bytes) return { erro: 'Não foi possível incluir a foto no documento.', fotos: [] }
    fotos.push(bytes)
  }
  return { erro: null, fotos }
}

export async function guardarPdfOcorrenciaAvulsa(caminho: string, pdf: Uint8Array, substituir: boolean) {
  const supabase = await clienteAdm()
  if (substituir) await supabase.storage.from(BUCKET_PDFS).remove([caminho])
  const { error } = await supabase.storage.from(BUCKET_PDFS).upload(caminho, pdf, {
    contentType: 'application/pdf',
    upsert: substituir,
  })
  if (error && !/already exists|duplicate/i.test(error.message)) {
    return 'O comunicado não foi armazenado.'
  }
  return null
}

export async function pdfAdmOcorrenciaAvulsa(ocorrenciaId: string, caminho: string) {
  if (!caminhoPdfOcorrenciaAvulsaPermitido(ocorrenciaId, caminho)) return null
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) return null
  const servico = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await servico.storage.from(BUCKET_PDFS).download(caminho)
  if (error || !data) return null
  const bytes = await bytesDeDownload(data)
  if (!bytes || !pdfGerado(bytes)) return null
  return bytes
}

export async function lerResumoEnvioAvulsa(ocorrenciaId: string): Promise<ResumoEnvio | null> {
  const supabase = await clienteAdm()
  const { data, error } = await supabase.rpc('resumo_envio_ocorrencia_avulsa', { p_ocorrencia: ocorrenciaId })
  if (error) return null
  return resumoEnvio(data)
}

export async function lerResumoLinkAvulsa(ocorrenciaId: string) {
  const supabase = await clienteAdm()
  const { data, error } = await supabase.rpc('resumo_link_ocorrencia_avulsa', { p_ocorrencia: ocorrenciaId })
  if (error) return null
  const lido = objeto(data)
  if (!lido || typeof lido.link_ativo !== 'boolean') return null
  return {
    linkAtivo: lido.link_ativo,
    emitidoEm: texto(lido.emitido_em) || null,
    confirmadoEm: texto(lido.confirmado_em) || null,
    destinatarioNome: texto(lido.destinatario_nome) || null,
    destinatarioPapel: texto(lido.destinatario_papel) || null,
  }
}

export async function emitirLinkOcorrenciaAvulsa(
  ocorrenciaId: string,
): Promise<{ url: string } | { erro: string }> {
  const chave = chaveTokenLink(process.env.TOKEN_LINK_CHAVE)
  if (!chave) return { erro: 'O link ainda não está disponível neste ambiente.' }
  const token = novoTokenConfirmacao()
  const hash = hashTokenConfirmacao(token)
  const cifrado = hash ? cifrarTokenLink(token, chave, hash) : null
  if (!hash || !cifrado) return { erro: 'Não foi possível gerar o link.' }
  const supabase = await clienteAdm()
  const { error } = await supabase.rpc('emitir_link_ocorrencia_avulsa', {
    p_ocorrencia: ocorrenciaId,
    p_token_hash: hash,
    p_cifrado: cifrado,
  })
  if (error) return { erro: error.message }
  const origem = await origemDaRequisicao()
  const url = linkOcorrenciaAvulsa(origemConfirmacao(origem.host, origem.proto), token)
  if (!url || url.includes(ocorrenciaId)) return { erro: 'Não foi possível gerar o link.' }
  return { url }
}

export async function prepararEnvioOcorrenciaAvulsa(
  ocorrenciaId: string,
  hostPedido: string,
): Promise<{ modo: 'abrir'; destino: string } | { modo: 'laboratorio'; mensagem: string } | { erro: string }> {
  const origem = avaliarOrigemPublica(process.env.APP_PUBLIC_ORIGIN, hostPedido)
  if (!origem) return { erro: 'O endereço público do sistema ainda não está autorizado.' }
  const chave = chaveTokenLink(process.env.TOKEN_LINK_CHAVE)
  if (!chave) return { erro: 'O envio pelo WhatsApp ainda não está disponível neste ambiente.' }
  const supabase = await clienteAdm()
  const { data, error } = await supabase.rpc('ler_cifrado_ocorrencia_avulsa', { p_ocorrencia: ocorrenciaId })
  if (error) return { erro: error.message }
  const lido = objeto(data)
  const codigo = texto(lido?.erro)
  if (codigo === 'sem_link' || codigo === 'confirmada' || codigo === 'sem_cifrado' || codigo === 'sem_whatsapp') {
    return { erro: mensagemDoMotivo(codigo) }
  }
  const token = decifrarTokenLink(texto(lido?.cifrado), chave, texto(lido?.token_hash))
  const url = token ? linkOcorrenciaAvulsa(origem.origem, token) : null
  const resumo = await lerResumoEnvioAvulsa(ocorrenciaId)
  const lembrete = Boolean(resumo?.historico.some((linha) => linha.classe === 'envio' && !linha.correcaoEm))
  const mensagem = url ? mensagemWhatsappOcorrenciaAvulsa(texto(lido?.condominio), url, lembrete) : null
  if (!mensagem || !url?.startsWith(`${origem.origem}/o/`)) return { erro: 'Não foi possível preparar a mensagem.' }
  if (!origem.abrirWhatsapp) return { modo: 'laboratorio', mensagem }
  const destino = destinoWhatsapp(texto(lido?.whatsapp), mensagem)
  if (!destino) return { erro: 'O WhatsApp de quem recebe os comprovantes não pôde ser usado.' }
  return { modo: 'abrir', destino }
}

export async function lerLinkPublicoAvulsa(token: string) {
  if (!tokenConfirmacaoValido(token)) return null
  const cliente = clienteServico()
  if (!cliente) return null
  const { data, error } = await cliente.rpc('ler_link_ocorrencia_avulsa', { p_token: token })
  if (error) return null
  const lido = objeto(data)
  if (!lido) return null
  if (lido.situacao === 'encerrada' && idValido(texto(lido.ocorrencia_id))) {
    return {
      estado: 'encerrada' as const,
      ocorrenciaId: texto(lido.ocorrencia_id),
      caminhoPdf: texto(lido.caminho_pdf),
    }
  }
  const ocorrenciaId = texto(lido.ocorrencia_id)
  const caminho = texto(lido.caminho_pdf)
  if (lido.situacao !== 'aberta' || !idValido(ocorrenciaId) || !caminhoPdfOcorrenciaAvulsaPermitido(ocorrenciaId, caminho)) {
    return null
  }
  return {
    estado: 'aberta' as const,
    ocorrenciaId,
    condominio: texto(lido.condominio),
    data: texto(lido.data).slice(0, 10),
    caminhoPdf: caminho,
  }
}

export async function pdfDoLinkAvulsa(token: string, concessao: { manutencaoId: string } | null) {
  const leitura = await lerLinkPublicoAvulsa(token)
  if (!leitura) return null
  const cliente = clienteServico()
  if (!cliente) return null
  if (leitura.estado === 'aberta') {
    const { data, error } = await cliente.storage.from(BUCKET_PDFS).download(leitura.caminhoPdf)
    if (error || !data) return null
    const bytes = await bytesDeDownload(data)
    if (!bytes || !pdfGerado(bytes)) return null
    return { bytes, disposicao: 'inline' as const }
  }
  if (!concessao || concessao.manutencaoId !== leitura.ocorrenciaId) return null
  const atual = leitura.caminhoPdf
  if (!caminhoPdfOcorrenciaAvulsaPermitido(leitura.ocorrenciaId, atual)) return null
  const { data, error } = await cliente.storage.from(BUCKET_PDFS).download(atual)
  if (error || !data) return null
  const bytes = await bytesDeDownload(data)
  if (!bytes || !pdfGerado(bytes)) return null
  return { bytes, disposicao: 'attachment' as const }
}

export async function confirmarAvulsaPeloToken(token: string) {
  const cliente = clienteServico()
  if (!cliente) return { estado: 'indisponivel' as const }
  const leitura = await lerLinkPublicoAvulsa(token)
  if (!leitura) return { estado: 'invalida' as const }
  if (leitura.estado === 'encerrada') return { estado: 'encerrada' as const }
  const { error } = await cliente.rpc('registrar_confirmacao_ocorrencia_avulsa', { p_token: token })
  if (error) return { estado: 'invalida' as const }
  return { estado: 'confirmada' as const, ocorrenciaId: leitura.ocorrenciaId }
}

export async function gravarConcessaoAvulsa(token: string, ocorrenciaId: string, seguro: boolean) {
  if (!tokenConfirmacaoValido(token)) return false
  const valor = emitirConcessao(ocorrenciaId, Math.floor(Date.now() / 1000), process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
  if (!valor) return false
  ;(await cookies()).set(NOME_COOKIE_CONCESSAO, valor, opcoesCookieConcessao(token, seguro, 'o'))
  return true
}

export async function concessaoDoPedido() {
  const valor = (await cookies()).get(NOME_COOKIE_CONCESSAO)?.value ?? ''
  return abrirConcessao(valor, Math.floor(Date.now() / 1000), process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
}

export async function origemDaRequisicao() {
  const cabecalho = await headers()
  const host = cabecalho.get('x-forwarded-host') ?? cabecalho.get('host') ?? ''
  const proto = cabecalho.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
  return { host, proto }
}

function origemConfirmacao(host: string, proto: string) {
  const limpo = host.split(',')[0]?.trim() ?? ''
  if (!limpo || /[\s/\\]/.test(limpo)) return ''
  const esquema = proto.split(',')[0]?.trim() === 'http' ? 'http' : 'https'
  return `${esquema}://${limpo}`
}
