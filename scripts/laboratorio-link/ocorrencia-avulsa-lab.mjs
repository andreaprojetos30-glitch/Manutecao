import { mkdir, readFile, writeFile, stat, unlink } from 'node:fs/promises'
import path from 'node:path'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const FOTO = /^avulsas\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|heic|heif)$/
const PDF = /^avulsas\/[0-9a-f-]{36}\/(comunicado|correcao-[2-9]\d*)\.pdf$/
const HASH = /^sha256\$[A-Za-z0-9_-]{43}$/
const CIFRADO = /^v1\.[A-Za-z0-9_-]{60,200}$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const ADMIN = '1ab00000-0000-4000-8000-000000000001'
const FUNCOES_ADM = new Set([
  'criar_ocorrencia_avulsa',
  'editar_ocorrencia_avulsa',
  'registrar_pdf_ocorrencia_avulsa',
  'caminho_pdf_ocorrencia_avulsa',
  'emitir_link_ocorrencia_avulsa',
  'registrar_comunicacao_ocorrencia_avulsa',
  'historico_ocorrencia_avulsa',
  'resumo_link_ocorrencia_avulsa',
  'resumo_envio_ocorrencia_avulsa',
  'ler_cifrado_ocorrencia_avulsa',
  'corrigir_ocorrencia_avulsa',
])
const FUNCOES_PUBLICAS = new Set([
  'ler_link_ocorrencia_avulsa',
  'registrar_confirmacao_ocorrencia_avulsa',
])

function idEq(params, chave) {
  const valor = params.get(chave) ?? ''
  return valor.startsWith('eq.') && UUID.test(valor.slice(3)) ? valor.slice(3).toLowerCase() : ''
}

function sqlTexto(valor) {
  if (typeof valor !== 'string' || valor.includes('\0') || valor.includes('$obs$')) return null
  return `$obs$${valor}$obs$`
}

function sqlFotos(fotos) {
  if (!Array.isArray(fotos) || fotos.some((foto) => typeof foto !== 'string' || !FOTO.test(foto))) return null
  return fotos.length ? `array[${fotos.map((foto) => `'${foto}'`).join(',')}]::text[]` : `'{}'::text[]`
}

function arquivoDoCorpo(corpo) {
  if (!corpo?.length) return null
  if (corpo[0] === 0xff && corpo[1] === 0xd8) return corpo
  if (corpo[0] === 0x89 && corpo[1] === 0x50 && corpo[2] === 0x4e && corpo[3] === 0x47) return corpo
  if (corpo.subarray(0, 4).toString('ascii') === '%PDF') return corpo
  const marcas = [
    corpo.indexOf(Buffer.from([0xff, 0xd8, 0xff])),
    corpo.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    corpo.indexOf(Buffer.from('%PDF')),
  ].filter((indice) => indice >= 0)
  if (!marcas.length) return null
  const inicio = Math.min(...marcas)
  const fim = corpo.lastIndexOf(Buffer.from('\r\n--'))
  return corpo.subarray(inicio, fim > inicio ? fim : corpo.length)
}

function tipoArquivo(caminho, bytes) {
  if (caminho.endsWith('.pdf') || bytes?.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf'
  if (caminho.endsWith('.png') || (bytes?.[0] === 0x89 && bytes?.[1] === 0x50)) return 'image/png'
  return 'image/jpeg'
}

export function criarLaboratorioAvulsa({ consultar, guarda, pasta }) {
  async function sqlAdmin(sql) {
    return consultar('', '', '', `${guarda}
select set_config('request.jwt.claim.sub', '${ADMIN}', false);
${sql}
`)
  }

  async function sqlPublico(sql) {
    return consultar('', '', '', `${guarda}
${sql}
`)
  }

  function arquivo(caminho) {
    return path.join(pasta, caminho.replaceAll('/', '__'))
  }

  async function rest(tabela, params, objeto) {
    if (tabela === 'ocorrencias_avulsas') {
      const condominio = idEq(params, 'condominio_id')
      const id = idEq(params, 'id')
      const select = params.get('select') ?? ''
      if (id && select.includes('condominios(nome)')) {
        const linha = await sqlAdmin(`
select coalesce((
  select json_build_object(
    'id', o.id,
    'condominio_id', o.condominio_id,
    'contrato_id', o.contrato_id,
    'data_ocorrencia', o.data_ocorrencia,
    'observacoes', o.observacoes,
    'responsavel_nome', o.responsavel_nome,
    'condominios', json_build_object('nome', c.nome),
    'contratos', json_build_object('numero_contrato', ct.numero_contrato)
  )
  from public.ocorrencias_avulsas o
  join public.condominios c on c.id = o.condominio_id
  join public.contratos ct on ct.id = o.contrato_id
  where o.id = '${id}'::uuid
)::text, 'null');`)
        return { status: linha && linha !== 'null' ? 200 : 406, corpo: objeto ? (linha || 'null') : `[${linha || ''}]` }
      }
      if (id) {
        const linha = await sqlAdmin(`
select coalesce((
  select json_build_object('id', o.id, 'condominio_id', o.condominio_id)
  from public.ocorrencias_avulsas o
  where o.id = '${id}'::uuid
)::text, 'null');`)
        return { status: linha && linha !== 'null' ? 200 : 406, corpo: objeto ? (linha || 'null') : `[${linha || ''}]` }
      }
      if (condominio) {
        const lista = await sqlAdmin(`
select coalesce((
  select json_agg(item.linha order by item.data_ocorrencia desc)
  from (
    select o.data_ocorrencia, json_build_object(
      'id', o.id,
      'data_ocorrencia', o.data_ocorrencia,
      'observacoes', o.observacoes,
      'responsavel_nome', o.responsavel_nome,
      'contrato_id', o.contrato_id,
      'contratos', json_build_object('numero_contrato', ct.numero_contrato)
    ) as linha
    from public.ocorrencias_avulsas o
    join public.contratos ct on ct.id = o.contrato_id
    where o.condominio_id = '${condominio}'::uuid
  ) item
)::text, '[]');`)
        return { status: 200, corpo: lista || '[]' }
      }
    }
    if (tabela === 'documentos_ocorrencia_avulsa') {
      const ocorrencia = idEq(params, 'ocorrencia_avulsa_id')
      if (!ocorrencia) return null
      const lista = await sqlAdmin(`
select coalesce((
  select json_agg(json_build_object('ordem', d.ordem, 'caminho', d.caminho) order by d.ordem desc)
  from public.documentos_ocorrencia_avulsa d
  where d.ocorrencia_avulsa_id = '${ocorrencia}'::uuid
)::text, '[]');`)
      return { status: 200, corpo: lista || '[]' }
    }
    return null
  }

  async function rpcAdm(funcao, bruto) {
    if (!FUNCOES_ADM.has(funcao)) return null
    const ocorrencia = typeof bruto?.p_ocorrencia === 'string' ? bruto.p_ocorrencia.toLowerCase() : ''
    if (funcao === 'criar_ocorrencia_avulsa') {
      const condominio = String(bruto?.p_condominio ?? '').toLowerCase()
      const contrato = String(bruto?.p_contrato ?? '').toLowerCase()
      const data = String(bruto?.p_data ?? '')
      const observacoes = sqlTexto(bruto?.p_observacoes)
      const chave = String(bruto?.p_chave ?? '').toLowerCase()
      if (![condominio, contrato, chave].every((item) => UUID.test(item)) || !DATA.test(data) || !observacoes) {
        return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
      }
      const id = await sqlAdmin(`select public.criar_ocorrencia_avulsa('${condominio}'::uuid, '${contrato}'::uuid, date '${data}', ${observacoes}, '${chave}'::uuid)::text;`)
      return { status: 200, corpo: JSON.stringify(id) }
    }
    if (!UUID.test(ocorrencia)) {
      return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
    }
    if (funcao === 'editar_ocorrencia_avulsa') {
      const data = String(bruto?.p_data ?? '')
      const observacoes = sqlTexto(bruto?.p_observacoes)
      const fotos = sqlFotos(bruto?.p_fotos ?? [])
      if (!DATA.test(data) || !observacoes || !fotos) {
        return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
      }
      await sqlAdmin(`select public.editar_ocorrencia_avulsa('${ocorrencia}'::uuid, date '${data}', ${observacoes}, ${fotos}); select 'ok';`)
      return { status: 200, corpo: 'null' }
    }
    if (funcao === 'caminho_pdf_ocorrencia_avulsa') {
      const caminho = await sqlAdmin(`select public.caminho_pdf_ocorrencia_avulsa('${ocorrencia}'::uuid);`)
      return { status: 200, corpo: JSON.stringify(caminho) }
    }
    if (funcao === 'registrar_pdf_ocorrencia_avulsa' && PDF.test(String(bruto?.p_caminho ?? ''))) {
      const id = await sqlAdmin(`select public.registrar_pdf_ocorrencia_avulsa('${ocorrencia}'::uuid, '${bruto.p_caminho}')::text;`)
      return { status: 200, corpo: JSON.stringify(id) }
    }
    if (funcao === 'emitir_link_ocorrencia_avulsa') {
      const hash = String(bruto?.p_token_hash ?? '')
      const cifrado = String(bruto?.p_cifrado ?? '')
      if (!HASH.test(hash) || !CIFRADO.test(cifrado)) {
        return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
      }
      const id = await sqlAdmin(`select public.emitir_link_ocorrencia_avulsa('${ocorrencia}'::uuid, '${hash}', '${cifrado}')::text;`)
      return { status: 200, corpo: JSON.stringify(id) }
    }
    if (funcao === 'registrar_comunicacao_ocorrencia_avulsa') {
      const acao = bruto?.p_acao === 'correcao' ? 'correcao' : bruto?.p_acao === 'confirmar' ? 'confirmar' : ''
      const referencia = typeof bruto?.p_referencia === 'string' && UUID.test(bruto.p_referencia) ? `'${bruto.p_referencia.toLowerCase()}'::uuid` : 'null'
      if (!acao || (acao === 'correcao' && referencia === 'null')) {
        return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
      }
      const id = await sqlAdmin(`select public.registrar_comunicacao_ocorrencia_avulsa('${ocorrencia}'::uuid, '${acao}', ${referencia})::text;`)
      return { status: 200, corpo: JSON.stringify(id) }
    }
    if (funcao === 'historico_ocorrencia_avulsa') {
      const historico = await sqlAdmin(`select coalesce(public.historico_ocorrencia_avulsa('${ocorrencia}'::uuid)::text, 'null');`)
      return { status: 200, corpo: historico || 'null' }
    }
    if (funcao === 'resumo_link_ocorrencia_avulsa') {
      const resumo = await sqlAdmin(`select public.resumo_link_ocorrencia_avulsa('${ocorrencia}'::uuid)::text;`)
      return { status: 200, corpo: resumo || 'null' }
    }
    if (funcao === 'resumo_envio_ocorrencia_avulsa') {
      const resumo = await sqlAdmin(`select public.resumo_envio_ocorrencia_avulsa('${ocorrencia}'::uuid)::text;`)
      return { status: 200, corpo: resumo || 'null' }
    }
    if (funcao === 'ler_cifrado_ocorrencia_avulsa') {
      const lido = await sqlAdmin(`select public.ler_cifrado_ocorrencia_avulsa('${ocorrencia}'::uuid)::text;`)
      return { status: 200, corpo: lido || 'null' }
    }
    if (funcao === 'corrigir_ocorrencia_avulsa' && PDF.test(String(bruto?.p_caminho ?? ''))) {
      const data = String(bruto?.p_data ?? '')
      const observacoes = sqlTexto(bruto?.p_observacoes)
      const fotos = sqlFotos(bruto?.p_fotos ?? [])
      if (!DATA.test(data) || !observacoes || !fotos) {
        return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
      }
      const id = await sqlAdmin(`select public.corrigir_ocorrencia_avulsa('${ocorrencia}'::uuid, date '${data}', ${observacoes}, '${bruto.p_caminho}', ${fotos})::text;`)
      return { status: 200, corpo: JSON.stringify(id) }
    }
    return { status: 400, corpo: JSON.stringify({ message: 'pedido recusado', code: 'P0001' }) }
  }

  async function rpcPublica(funcao, bruto) {
    if (!FUNCOES_PUBLICAS.has(funcao)) return null
    const token = typeof bruto?.p_token === 'string' ? bruto.p_token : ''
    if (!TOKEN.test(token) || Object.keys(bruto).some((chave) => chave !== 'p_token')) {
      return { status: 400, corpo: JSON.stringify({ message: 'token recusado', code: 'P0001' }) }
    }
    if (funcao === 'ler_link_ocorrencia_avulsa') {
      const lido = await sqlPublico(`select coalesce(public.ler_link_ocorrencia_avulsa('${token}')::text, 'null');`)
      return { status: 200, corpo: lido || 'null' }
    }
    const registro = await sqlPublico(`select public.registrar_confirmacao_ocorrencia_avulsa('${token}')::text;`)
    return { status: 200, corpo: JSON.stringify(registro) }
  }

  async function storage(pedido, caminho, corpo) {
    await mkdir(pasta, { recursive: true })
    const info = /^\/storage\/v1\/object\/info\/(fotos|pdfs)\/(.+)$/.exec(caminho.pathname)
    if (pedido.method === 'GET' && info) {
      const logico = decodeURIComponent(info[2])
      if (!(FOTO.test(logico) || PDF.test(logico))) return { status: 404, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      try {
        const dados = await stat(arquivo(logico))
        const bytes = await readFile(arquivo(logico))
        const tipo = tipoArquivo(logico, bytes)
        return { status: 200, corpo: JSON.stringify({ size: dados.size, contentType: tipo, content_type: tipo }), tipo: 'application/json; charset=utf-8' }
      } catch {
        return { status: 404, corpo: JSON.stringify({ message: 'not found' }), tipo: 'application/json; charset=utf-8' }
      }
    }
    const assinarUpload = /^\/storage\/v1\/object\/upload\/sign\/fotos\/(.+)$/.exec(caminho.pathname)
    if (pedido.method === 'POST' && assinarUpload) {
      const logico = decodeURIComponent(assinarUpload[1])
      if (!FOTO.test(logico)) return { status: 400, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      return { status: 200, corpo: JSON.stringify({ url: `/object/upload/sign/fotos/${logico}?token=lab`, token: 'lab', path: logico }), tipo: 'application/json; charset=utf-8' }
    }
    if ((pedido.method === 'PUT' || pedido.method === 'POST') && assinarUpload) {
      const logico = decodeURIComponent(assinarUpload[1])
      const arquivoBytes = arquivoDoCorpo(corpo)
      if (!FOTO.test(logico) || caminho.searchParams.get('token') !== 'lab' || !arquivoBytes?.length) {
        return { status: 400, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      }
      await writeFile(arquivo(logico), arquivoBytes)
      return { status: 200, corpo: JSON.stringify({ Key: `fotos/${logico}` }), tipo: 'application/json; charset=utf-8' }
    }
    const enviar = /^\/storage\/v1\/object\/(fotos|pdfs)\/(.+)$/.exec(caminho.pathname)
    if ((pedido.method === 'POST' || pedido.method === 'PUT') && enviar) {
      const logico = decodeURIComponent(enviar[2])
      const arquivoBytes = arquivoDoCorpo(corpo)
      if (enviar[1] === 'pdfs' && (!PDF.test(logico) || arquivoBytes?.subarray(0, 4).toString('ascii') !== '%PDF')) {
        return { status: 400, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      }
      if (enviar[1] === 'fotos' && (!FOTO.test(logico) || !arquivoBytes?.length)) {
        return { status: 400, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      }
      if (enviar[1] === 'pdfs' || enviar[1] === 'fotos') {
        await writeFile(arquivo(logico), arquivoBytes)
        return { status: 200, corpo: JSON.stringify({ Id: 'laboratorio', Key: `${enviar[1]}/${logico}` }), tipo: 'application/json; charset=utf-8' }
      }
    }
    const baixar = /^\/storage\/v1\/object\/(?:authenticated\/)?(fotos|pdfs)\/(.+)$/.exec(caminho.pathname)
    if (pedido.method === 'GET' && baixar) {
      const logico = decodeURIComponent(baixar[2])
      if (!(FOTO.test(logico) || PDF.test(logico))) return null
      try {
        const dados = await readFile(arquivo(logico))
        return { status: 200, corpo: dados, tipo: tipoArquivo(logico, dados) }
      } catch {
        return { status: 404, corpo: 'arquivo indisponivel', tipo: 'text/plain; charset=utf-8' }
      }
    }
    const assinar = /^\/storage\/v1\/object\/sign\/(fotos|pdfs)\/(.+)$/.exec(caminho.pathname)
    if (pedido.method === 'POST' && assinar) {
      const logico = decodeURIComponent(assinar[2])
      if (!(FOTO.test(logico) || PDF.test(logico))) return { status: 400, corpo: JSON.stringify({ message: 'arquivo recusado' }), tipo: 'application/json; charset=utf-8' }
      return { status: 200, corpo: JSON.stringify({ signedURL: `/object/sign/${assinar[1]}/${logico}?token=lab` }), tipo: 'application/json; charset=utf-8' }
    }
    if (pedido.method === 'GET' && assinar) {
      const logico = decodeURIComponent(assinar[2])
      if (caminho.searchParams.get('token') !== 'lab' || !(FOTO.test(logico) || PDF.test(logico))) {
        return { status: 404, corpo: 'arquivo indisponivel', tipo: 'text/plain; charset=utf-8' }
      }
      try {
        const dados = await readFile(arquivo(logico))
        return { status: 200, corpo: dados, tipo: tipoArquivo(logico, dados) }
      } catch {
        return { status: 404, corpo: 'arquivo indisponivel', tipo: 'text/plain; charset=utf-8' }
      }
    }
    if (pedido.method === 'DELETE' && (caminho.pathname === '/storage/v1/object/pdfs' || caminho.pathname === '/storage/v1/object/fotos')) {
      try {
        const bruto = JSON.parse(corpo?.toString('utf8') || '{}')
        const prefixos = Array.isArray(bruto?.prefixes) ? bruto.prefixes : []
        for (const prefixo of prefixos) {
          if (typeof prefixo === 'string' && (FOTO.test(prefixo) || PDF.test(prefixo))) {
            await unlink(arquivo(prefixo)).catch(() => {})
          }
        }
      } catch {
        // A remoção do laboratório só apaga o arquivo local da tentativa.
      }
      return { status: 200, corpo: JSON.stringify([]), tipo: 'application/json; charset=utf-8' }
    }
    return null
  }

  return { rest, rpcAdm, rpcPublica, storage, funcoesAdm: FUNCOES_ADM, funcoesPublicas: FUNCOES_PUBLICAS }
}
