'use client'

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import {
  autorizarFotoOcorrenciaAvulsa,
  concluirOcorrenciaAvulsa,
  prepararOcorrenciaAvulsa,
  type EstadoOcorrenciaAvulsa,
} from '@/app/adm/condominios/acoes-ocorrencia-avulsa'
import { enviarFotoDireta, ERRO_FOTO_NAO_ENVIADA } from '@/lib/fotos'
import {
  ACCEPT_FOTO_OCORRENCIA_AVULSA,
  bytesFotoOcorrenciaAvulsaCompativel,
  caminhoFotoOcorrenciaAvulsaPermitido,
  contratoDoRascunho,
  ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA,
  escolhaContratoAvulso,
  lerRascunhoOcorrenciaAvulsa,
  LIMITE_FOTOS_OCORRENCIA_AVULSA,
  LIMITE_OBSERVACAO_OCORRENCIA_AVULSA,
  serializarRascunhoOcorrenciaAvulsa,
  TEXTO_FORMATOS_FOTO_OCORRENCIA_AVULSA,
  textoContadorObservacao,
  tipoConteudoFotoOcorrenciaAvulsa,
  validarCadastroOcorrenciaAvulsa,
  validarFotoOcorrenciaAvulsa,
  type ContratoDaOcorrencia,
  type FotoGuardadaOcorrenciaAvulsa,
} from '@/lib/ocorrencia-avulsa'
import type { OcorrenciaAvulsaLista } from '@/lib/ocorrencia-avulsa-dados'
import { dataHumana } from '@/lib/cadastros'
import { createClient } from '@/lib/supabase/client'

type FotoLocal = { id: string; arquivo: File; previa: string }

const inicial: EstadoOcorrenciaAvulsa = { erro: '' }

function nomeRascunho(condominioId: string) {
  return `eleva.ocorrencia-avulsa.${condominioId}`
}

export function SecaoOcorrenciaAvulsa({
  condominioId,
  condominioNome,
  responsavelNome,
  dataInicial,
  contratos,
  erroContratos,
  salva,
  abrirNova,
  historico,
}: {
  condominioId: string
  condominioNome: string
  responsavelNome: string
  dataInicial: string
  contratos: ContratoDaOcorrencia[]
  erroContratos: string | null
  salva: boolean
  abrirNova: boolean
  historico: OcorrenciaAvulsaLista[]
}) {
  const [aberto, setAberto] = useState(abrirNova)

  useEffect(() => {
    if (!salva) return
    window.sessionStorage.removeItem(nomeRascunho(condominioId))
  }, [salva, condominioId])

  if (!aberto) {
    return (
      <>
        <div className="acoes">
          <button type="button" onClick={() => setAberto(true)}>
            Nova ocorrência
          </button>
        </div>
        {historico.length === 0 ? <p className="vazio">Nenhuma ocorrência avulsa deste condomínio.</p> : (
          <ul className="historico">
            {historico.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>Ocorrência avulsa {dataHumana(item.data)}</strong>
                  <span className="meta">{item.contrato} · {item.responsavel} · {item.situacao}</span>
                </div>
                <div className="acoes">
                  <a className="botao botao-secundario" href={`/adm/condominios/${condominioId}/ocorrencias/${item.id}`}>
                    Abrir
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    )
  }

  return (
    <FormOcorrenciaAvulsa
      condominioId={condominioId}
      condominioNome={condominioNome}
      responsavelNome={responsavelNome}
      dataInicial={dataInicial}
      contratos={contratos}
      erroContratos={erroContratos}
      vazio={abrirNova}
      onCancelar={() => setAberto(false)}
    />
  )
}

function FormOcorrenciaAvulsa({
  condominioId,
  condominioNome,
  responsavelNome,
  dataInicial,
  contratos,
  erroContratos,
  vazio,
  onCancelar,
}: {
  condominioId: string
  condominioNome: string
  responsavelNome: string
  dataInicial: string
  contratos: ContratoDaOcorrencia[]
  erroContratos: string | null
  vazio: boolean
  onCancelar: () => void
}) {
  const [estado, acao, pendente] = useActionState(concluirOcorrenciaAvulsa, inicial)
  const [observacoes, setObservacoes] = useState('')
  const [data, setData] = useState(dataInicial)
  const [contratoId, setContratoId] = useState(escolhaContratoAvulso(contratos).contratoId)
  const [chave, setChave] = useState('')
  const [ocorrenciaId, setOcorrenciaId] = useState('')
  const [enviadas, setEnviadas] = useState<FotoGuardadaOcorrenciaAvulsa[]>([])
  const [fotos, setFotos] = useState<FotoLocal[]>([])
  const [erroLocal, setErroLocal] = useState('')
  const [enviando, setEnviando] = useState(false)
  const arquivoRef = useRef<HTMLInputElement>(null)
  const fotosRef = useRef<FotoLocal[]>([])
  const bloqueio = useRef(false)
  const pendenteAnterior = useRef(false)
  const escolha = escolhaContratoAvulso(contratos)
  const erro = erroLocal || estado.erro

  useEffect(() => {
    fotosRef.current = fotos
  }, [fotos])

  useEffect(() => {
    return () => {
      fotosRef.current.forEach((foto) => URL.revokeObjectURL(foto.previa))
    }
  }, [])

  useEffect(() => {
    const guardado = vazio ? null : lerRascunhoOcorrenciaAvulsa(window.sessionStorage.getItem(nomeRascunho(condominioId)))
    if (guardado) {
      setChave(guardado.chave)
      setOcorrenciaId(guardado.ocorrenciaId)
      setEnviadas(guardado.fotos)
      if (guardado.data) setData(guardado.data)
      setObservacoes(guardado.observacoes)
      setContratoId(contratoDoRascunho(guardado.contratoId, contratos))
      return
    }
    const nova = crypto.randomUUID()
    const contratoInicial = escolhaContratoAvulso(contratos).contratoId
    setChave(nova)
    setContratoId(contratoInicial)
    window.sessionStorage.setItem(nomeRascunho(condominioId), serializarRascunhoOcorrenciaAvulsa({
      chave: nova,
      data: dataInicial,
      observacoes: '',
      contratoId: contratoInicial,
      ocorrenciaId: '',
      fotos: [],
    }))
    // O rascunho é lido uma vez, quando o formulário abre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [condominioId, vazio])

  useEffect(() => {
    if (!chave) return
    window.sessionStorage.setItem(nomeRascunho(condominioId), serializarRascunhoOcorrenciaAvulsa({
      chave,
      data,
      observacoes,
      contratoId,
      ocorrenciaId,
      fotos: enviadas,
    }))
  }, [chave, condominioId, contratoId, data, enviadas, observacoes, ocorrenciaId])

  useEffect(() => {
    if (pendenteAnterior.current && !pendente) bloqueio.current = false
    pendenteAnterior.current = pendente
  }, [pendente])

  const fotosVisiveis = enviadas.filter((foto) => !fotos.some((item) => item.id === foto.id))
  const quantidadeFotos = new Set([...enviadas.map((foto) => foto.id), ...fotos.map((foto) => foto.id)]).size

  async function incluirFotos(lista: FileList | null) {
    if (!lista) return
    const proximas = [...fotos]
    const ids = new Set([...enviadas.map((foto) => foto.id), ...proximas.map((foto) => foto.id)])
    let aviso = ''
    for (const arquivo of Array.from(lista)) {
      if (ids.size >= LIMITE_FOTOS_OCORRENCIA_AVULSA) {
        aviso = 'A ocorrência avulsa aceita até 6 fotos.'
        break
      }
      const falha = validarFotoOcorrenciaAvulsa({ size: arquivo.size, type: arquivo.type, name: arquivo.name })
      if (falha) {
        aviso = falha
        continue
      }
      const cabecalho = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer())
      if (!bytesFotoOcorrenciaAvulsaCompativel(cabecalho)) {
        aviso = ERRO_FORMATO_FOTO_OCORRENCIA_AVULSA
        continue
      }
      const id = crypto.randomUUID()
      ids.add(id)
      proximas.push({ id, arquivo, previa: URL.createObjectURL(arquivo) })
    }
    setFotos(proximas)
    setErroLocal(aviso)
    if (arquivoRef.current) arquivoRef.current.value = ''
  }

  function removerFoto(id: string) {
    setFotos((atual) => {
      const foto = atual.find((item) => item.id === id)
      if (foto) URL.revokeObjectURL(foto.previa)
      return atual.filter((item) => item.id !== id)
    })
    setEnviadas((atual) => atual.filter((foto) => foto.id !== id))
  }

  async function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (bloqueio.current || pendente || !chave) return
    const validado = validarCadastroOcorrenciaAvulsa({
      condominioId,
      contratoId,
      data,
      observacoes,
      contratos,
      fotos: quantidadeFotos,
    })
    if (validado.erro || !validado.dados) {
      setErroLocal(validado.erro ?? 'Não foi possível salvar.')
      return
    }
    const cadastro = validado.dados

    bloqueio.current = true
    setEnviando(true)
    setErroLocal('')
    let seguiu = false
    try {
      const criado = await prepararOcorrenciaAvulsa({
        condominioId: cadastro.condominioId,
        contratoId: cadastro.contratoId,
        data: cadastro.data,
        observacoes: cadastro.observacoes,
        chave,
        contratos,
      })
      if (criado.erro || !criado.id) {
        setErroLocal(criado.erro || 'Não foi possível salvar. Verifique a conexão e tente de novo.')
        return
      }

      const confirmadas = enviadas.filter((foto) => caminhoFotoOcorrenciaAvulsaPermitido(criado.id, foto.caminho))
      const caminhos = confirmadas.map((foto) => foto.caminho)
      const idsConfirmados = new Set(confirmadas.map((foto) => foto.id))
      const guardarEnvio = (lista: FotoGuardadaOcorrenciaAvulsa[]) => {
        setOcorrenciaId(criado.id)
        setEnviadas([...lista])
        window.sessionStorage.setItem(nomeRascunho(condominioId), serializarRascunhoOcorrenciaAvulsa({
          chave,
          data: cadastro.data,
          observacoes: cadastro.observacoes,
          contratoId: cadastro.contratoId,
          ocorrenciaId: criado.id,
          fotos: lista,
        }))
      }
      guardarEnvio(confirmadas)
      for (const foto of fotos) {
        if (idsConfirmados.has(foto.id)) continue
        const tipo = tipoConteudoFotoOcorrenciaAvulsa(foto.arquivo.name, foto.arquivo.type)
        const autorizacao = await autorizarFotoOcorrenciaAvulsa({
          ocorrenciaId: criado.id,
          condominioId: cadastro.condominioId,
          fotoId: foto.id,
          nome: foto.arquivo.name,
          tipo: foto.arquivo.type,
          tamanho: foto.arquivo.size,
        })
        if (autorizacao.erro || !autorizacao.caminho || !tipo) {
          setErroLocal(autorizacao.erro || ERRO_FOTO_NAO_ENVIADA)
          return
        }
        if (caminhos.includes(autorizacao.caminho)) {
          idsConfirmados.add(foto.id)
          continue
        }
        if (autorizacao.envio) {
          const enviou = await enviarFotoDireta(createClient().storage.from('fotos'), autorizacao.envio, foto.arquivo, tipo)
          if (!enviou) {
            setErroLocal(ERRO_FOTO_NAO_ENVIADA)
            return
          }
        }
        const registro = {
          id: foto.id,
          nome: foto.arquivo.name.trim().slice(0, 120) || 'Foto',
          caminho: autorizacao.caminho,
        }
        confirmadas.push(registro)
        caminhos.push(autorizacao.caminho)
        idsConfirmados.add(foto.id)
        guardarEnvio(confirmadas)
      }

      const dados = new FormData()
      dados.set('ocorrencia_id', criado.id)
      dados.set('condominio_id', cadastro.condominioId)
      dados.set('data', cadastro.data)
      dados.set('observacoes', cadastro.observacoes)
      caminhos.forEach((caminho) => dados.append('foto', caminho))
      seguiu = true
      startTransition(() => {
        acao(dados)
      })
    } catch {
      setErroLocal('Não foi possível salvar. Verifique a conexão e tente de novo.')
    } finally {
      setEnviando(false)
      if (!seguiu) bloqueio.current = false
    }
  }

  if (erroContratos || escolha.modo === 'nenhum') {
    return (
      <>
        <p className="aviso" role="alert">
          {erroContratos || 'Este condomínio não tem contrato ativo.'}
        </p>
        <div className="acoes">
          <button type="button" className="botao-secundario" onClick={onCancelar}>
            Fechar
          </button>
        </div>
      </>
    )
  }

  return (
    <form className="ocorrencia-avulsa" onSubmit={aoEnviar}>
      {erro ? (
        <p className="aviso" role="alert">
          {erro}
        </p>
      ) : null}
      <label className="observacao-avulsa">
        Observações
        <textarea
          name="observacoes"
          required
          rows={12}
          maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}
          value={observacoes}
          aria-describedby="contador-observacao-avulsa"
          onChange={(evento) => setObservacoes(evento.target.value)}
        />
      </label>
      <p className="contador" id="contador-observacao-avulsa">
        {textoContadorObservacao(observacoes.length)}
      </p>
      <div className="grade">
        <label>
          Data
          <input name="data" type="date" required value={data} onChange={(evento) => setData(evento.target.value)} />
        </label>
        {escolha.modo === 'varios' ? (
          <label>
            Contrato
            <select name="contrato_id" required value={contratoId} onChange={(evento) => setContratoId(evento.target.value)}>
              <option value="">Selecione</option>
              {contratos.map((contrato) => (
                <option key={contrato.id} value={contrato.id}>
                  {contrato.rotulo}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className="fotos-avulsas">
        <p className="nota" id="formatos-foto-avulsa">
          {TEXTO_FORMATOS_FOTO_OCORRENCIA_AVULSA} Opcional, até 6. Dá para ver e remover antes de salvar.
        </p>
        <label>
          Fotos
          <input
            ref={arquivoRef}
            type="file"
            accept={ACCEPT_FOTO_OCORRENCIA_AVULSA}
            multiple
            disabled={quantidadeFotos >= LIMITE_FOTOS_OCORRENCIA_AVULSA}
            aria-describedby="formatos-foto-avulsa"
            onChange={(evento) => { void incluirFotos(evento.target.files) }}
          />
        </label>
        {fotosVisiveis.length > 0 || fotos.length > 0 ? (
          <ul className="fotos-escolhidas">
            {fotosVisiveis.map((foto) => (
              <li key={foto.id}>
                <span>{foto.nome}</span>
                <p className="nota">Já enviada nesta tentativa. A nova gravação reutiliza este arquivo.</p>
                <button type="button" className="botao-secundario" onClick={() => removerFoto(foto.id)}>
                  Remover
                </button>
              </li>
            ))}
            {fotos.map((foto, indice) => (
              <li key={foto.id}>
                <img src={foto.previa} alt={`Prévia da foto ${indice + 1}`} />
                <button type="button" className="botao-secundario" onClick={() => removerFoto(foto.id)}>
                  Remover
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <dl className="ficha">
        <div>
          <dt>Condomínio</dt>
          <dd>{condominioNome}</dd>
        </div>
        {escolha.modo === 'unico' ? (
          <div>
            <dt>Contrato</dt>
            <dd>{contratos[0]?.rotulo}</dd>
          </div>
        ) : null}
        <div>
          <dt>Responsável</dt>
          <dd>{responsavelNome}</dd>
        </div>
      </dl>
      <div className="acoes">
        <BotaoSubmit pendenteTexto="Salvando…" ocupado={enviando || pendente} disabled={!chave}>
          Salvar ocorrência
        </BotaoSubmit>
        <button type="button" className="botao-secundario" onClick={onCancelar} disabled={enviando || pendente}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
