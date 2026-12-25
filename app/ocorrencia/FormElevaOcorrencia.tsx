'use client'

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { BuscaCondominio } from '@/app/adm/componentes/BuscaCondominio'
import {
  autorizarFotoOcorrenciaAvulsa,
  prepararOcorrenciaAvulsa,
} from '@/app/adm/condominios/acoes-ocorrencia-avulsa'
import {
  concluirOcorrenciaEleva,
  contratosDoCondominioOcorrencia,
  type EstadoElevaOcorrencia,
} from '@/app/ocorrencia/acoes'
import { enviarFotoDireta, ERRO_FOTO_NAO_ENVIADA } from '@/lib/fotos'
import {
  ACCEPT_FOTO_ELEVA_OCORRENCIA,
  identificadorElevaOcorrencia,
  TEXTO_FOTO_ELEVA_OCORRENCIA,
} from '@/lib/eleva-ocorrencia'
import { prepararFotoElevaOcorrencia } from '@/lib/eleva-ocorrencia-foto'
import {
  caminhoFotoOcorrenciaAvulsaPermitido,
  escolhaContratoAvulso,
  lerRascunhoOcorrenciaAvulsa,
  LIMITE_FOTOS_OCORRENCIA_AVULSA,
  LIMITE_OBSERVACAO_OCORRENCIA_AVULSA,
  serializarRascunhoOcorrenciaAvulsa,
  textoContadorObservacao,
  tipoConteudoFotoOcorrenciaAvulsa,
  validarCadastroOcorrenciaAvulsa,
  type ContratoDaOcorrencia,
  type FotoGuardadaOcorrenciaAvulsa,
} from '@/lib/ocorrencia-avulsa'
import type { OpcaoCondominio } from '@/lib/busca-condominio'
import { createClient } from '@/lib/supabase/client'

type FotoLocal = { id: string; arquivo: File; previa: string }

const inicial: EstadoElevaOcorrencia = { erro: '', salvo: false }
const RASCUNHO = 'eleva.ocorrencia.campo'

export function FormElevaOcorrencia({
  condominios,
  responsavelNome,
  dataInicial,
}: {
  condominios: OpcaoCondominio[]
  responsavelNome: string
  dataInicial: string
}) {
  const [estado, acao, pendente] = useActionState(concluirOcorrenciaEleva, inicial)
  const [salvo, setSalvo] = useState(false)
  const [condominioId, setCondominioId] = useState('')
  const [contratos, setContratos] = useState<ContratoDaOcorrencia[]>([])
  const [erroContratos, setErroContratos] = useState('')
  const [carregandoContratos, setCarregandoContratos] = useState(false)
  const [observacoes, setObservacoes] = useState('')
  const [data, setData] = useState(dataInicial)
  const [contratoId, setContratoId] = useState('')
  const [chave, setChave] = useState('')
  const [ocorrenciaId, setOcorrenciaId] = useState('')
  const [enviadas, setEnviadas] = useState<FotoGuardadaOcorrenciaAvulsa[]>([])
  const [fotos, setFotos] = useState<FotoLocal[]>([])
  const [erroLocal, setErroLocal] = useState('')
  const [enviando, setEnviando] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galeriaRef = useRef<HTMLInputElement>(null)
  const fotosRef = useRef<FotoLocal[]>([])
  const bloqueio = useRef(false)
  const pendenteAnterior = useRef(false)
  const escolha = escolhaContratoAvulso(contratos)
  const erro = erroLocal || estado.erro
  const condominioNome = condominios.find((item) => item.id === condominioId)?.nome ?? ''

  useEffect(() => {
    fotosRef.current = fotos
  }, [fotos])

  useEffect(() => {
    return () => {
      fotosRef.current.forEach((foto) => URL.revokeObjectURL(foto.previa))
    }
  }, [])

  function guardarRascunho(proximo: {
    chave: string
    data: string
    observacoes: string
    contratoId: string
    ocorrenciaId: string
    fotos: FotoGuardadaOcorrenciaAvulsa[]
    condominioId: string
  }) {
    window.sessionStorage.setItem(RASCUNHO, JSON.stringify({
      condominioId: proximo.condominioId,
      rascunho: JSON.parse(serializarRascunhoOcorrenciaAvulsa(proximo)),
    }))
  }

  useEffect(() => {
    const bruto = window.sessionStorage.getItem(RASCUNHO)
    if (bruto) {
      try {
        const lido = JSON.parse(bruto) as { condominioId?: string; rascunho?: unknown }
        const guardado = lerRascunhoOcorrenciaAvulsa(JSON.stringify(lido.rascunho ?? null))
        if (guardado) {
          setChave(guardado.chave)
          if (guardado.data) setData(guardado.data)
          setObservacoes(guardado.observacoes)
          setOcorrenciaId(guardado.ocorrenciaId)
          setEnviadas(guardado.fotos)
          if (lido.condominioId) void escolherCondominio(lido.condominioId).then(() => {
            if (guardado.contratoId) setContratoId(guardado.contratoId)
          })
          return
        }
      } catch {
        window.sessionStorage.removeItem(RASCUNHO)
      }
    }
    const nova = identificadorElevaOcorrencia()
    setChave(nova)
    guardarRascunho({
      chave: nova,
      data: dataInicial,
      observacoes: '',
      contratoId: '',
      ocorrenciaId: '',
      fotos: [],
      condominioId: '',
    })
    // O rascunho é lido uma vez, quando a tela abre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataInicial])

  useEffect(() => {
    if (!chave) return
    guardarRascunho({
      chave,
      data,
      observacoes,
      contratoId,
      ocorrenciaId,
      fotos: enviadas,
      condominioId,
    })
  }, [chave, condominioId, contratoId, data, enviadas, observacoes, ocorrenciaId])

  useEffect(() => {
    if (estado.salvo) {
      setSalvo(true)
      window.sessionStorage.removeItem(RASCUNHO)
    }
  }, [estado.salvo])

  useEffect(() => {
    if (pendenteAnterior.current && !pendente) bloqueio.current = false
    pendenteAnterior.current = pendente
  }, [pendente])

  const fotosVisiveis = enviadas.filter((foto) => !fotos.some((item) => item.id === foto.id))
  const quantidadeFotos = new Set([...enviadas.map((foto) => foto.id), ...fotos.map((foto) => foto.id)]).size

  async function escolherCondominio(id: string) {
    setCondominioId(id)
    setContratos([])
    setContratoId('')
    setErroContratos('')
    setErroLocal('')
    if (!id) {
      setCarregandoContratos(false)
      return
    }
    setCarregandoContratos(true)
    try {
      const resposta = await contratosDoCondominioOcorrencia(id)
      if (resposta.erro) {
        setErroContratos(resposta.erro)
        return
      }
      setContratos(resposta.contratos)
      setContratoId(escolhaContratoAvulso(resposta.contratos).contratoId)
    } finally {
      setCarregandoContratos(false)
    }
  }

  async function incluirFotos(lista: FileList | null) {
    if (!lista) return
    const proximas = [...fotos]
    const ids = new Set([...enviadas.map((foto) => foto.id), ...proximas.map((foto) => foto.id)])
    let aviso = ''
    for (const original of Array.from(lista)) {
      if (ids.size >= LIMITE_FOTOS_OCORRENCIA_AVULSA) {
        aviso = 'A ocorrência avulsa aceita até 6 fotos.'
        break
      }
      const preparada = await prepararFotoElevaOcorrencia(original)
      if (preparada.erro || !preparada.arquivo) {
        aviso = preparada.erro || 'A foto precisa ser JPG, JPEG ou PNG.'
        continue
      }
      const id = identificadorElevaOcorrencia()
      ids.add(id)
      proximas.push({ id, arquivo: preparada.arquivo, previa: URL.createObjectURL(preparada.arquivo) })
    }
    setFotos(proximas)
    setErroLocal(aviso)
    if (cameraRef.current) cameraRef.current.value = ''
    if (galeriaRef.current) galeriaRef.current.value = ''
  }

  function removerFoto(id: string) {
    setFotos((atual) => {
      const foto = atual.find((item) => item.id === id)
      if (foto) URL.revokeObjectURL(foto.previa)
      return atual.filter((item) => item.id !== id)
    })
    setEnviadas((atual) => atual.filter((foto) => foto.id !== id))
  }

  function novaOcorrencia() {
    fotos.forEach((foto) => URL.revokeObjectURL(foto.previa))
    const nova = identificadorElevaOcorrencia()
    setSalvo(false)
    setCondominioId('')
    setContratos([])
    setErroContratos('')
    setCarregandoContratos(false)
    setObservacoes('')
    setData(dataInicial)
    setContratoId('')
    setChave(nova)
    setOcorrenciaId('')
    setEnviadas([])
    setFotos([])
    setErroLocal('')
    bloqueio.current = false
    guardarRascunho({
      chave: nova,
      data: dataInicial,
      observacoes: '',
      contratoId: '',
      ocorrenciaId: '',
      fotos: [],
      condominioId: '',
    })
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
        guardarRascunho({
          chave,
          data: cadastro.data,
          observacoes: cadastro.observacoes,
          contratoId: cadastro.contratoId,
          ocorrenciaId: criado.id,
          fotos: lista,
          condominioId: cadastro.condominioId,
        })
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

  if (salvo) {
    return (
      <section className="cartao eleva-ocorrencia-sucesso">
        <h1>Ocorrência salva</h1>
        <p className="subtitulo">O registro já está no painel ADM para revisão.</p>
        <div className="acoes">
          <button type="button" onClick={novaOcorrencia}>
            Registrar nova ocorrência
          </button>
        </div>
      </section>
    )
  }

  return (
    <form className="ocorrencia-avulsa eleva-ocorrencia" onSubmit={aoEnviar}>
      {erro ? (
        <p className="aviso" role="alert">
          {erro}
        </p>
      ) : null}
      <BuscaCondominio
        key={condominioId || 'sem-condominio'}
        rotulo="Condomínio"
        nome="condominio_id"
        opcoes={condominios}
        valorInicial={condominioId}
        modo="id"
        obrigatorio
        placeholder="Buscar condomínio"
        aoMudar={(valor) => { void escolherCondominio(valor) }}
      />
      {condominioId && carregandoContratos ? (
        <p className="nota">Carregando o contrato.</p>
      ) : null}
      {condominioId && !carregandoContratos && (erroContratos || escolha.modo === 'nenhum') ? (
        <p className="aviso" role="alert">
          {erroContratos || 'Este condomínio não tem contrato ativo.'}
        </p>
      ) : null}
      {escolha.modo === 'unico' ? (
        <p className="nota">Contrato {contratos[0]?.rotulo}</p>
      ) : null}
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
      <label>
        Data
        <input name="data" type="date" required value={data} onChange={(evento) => setData(evento.target.value)} />
      </label>
      <label className="observacao-avulsa">
        Observações
        <textarea
          name="observacoes"
          required
          rows={8}
          maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}
          value={observacoes}
          aria-describedby="contador-eleva-ocorrencia"
          onChange={(evento) => setObservacoes(evento.target.value)}
        />
      </label>
      <p className="contador" id="contador-eleva-ocorrencia">
        {textoContadorObservacao(observacoes.length)}
      </p>
      <div className="fotos-avulsas">
        <p className="nota" id="formatos-foto-eleva-ocorrencia">
          {TEXTO_FOTO_ELEVA_OCORRENCIA}
        </p>
        <div className="eleva-ocorrencia-fotos">
          <label className="eleva-ocorrencia-arquivo">
            Tirar foto
            <input
              ref={cameraRef}
              type="file"
              accept={ACCEPT_FOTO_ELEVA_OCORRENCIA}
              capture="environment"
              disabled={quantidadeFotos >= LIMITE_FOTOS_OCORRENCIA_AVULSA}
              aria-describedby="formatos-foto-eleva-ocorrencia"
              onChange={(evento) => { void incluirFotos(evento.target.files) }}
            />
          </label>
          <label className="eleva-ocorrencia-arquivo">
            Galeria
            <input
              ref={galeriaRef}
              type="file"
              accept={ACCEPT_FOTO_ELEVA_OCORRENCIA}
              multiple
              disabled={quantidadeFotos >= LIMITE_FOTOS_OCORRENCIA_AVULSA}
              aria-describedby="formatos-foto-eleva-ocorrencia"
              onChange={(evento) => { void incluirFotos(evento.target.files) }}
            />
          </label>
        </div>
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
        {condominioNome ? (
          <div>
            <dt>Condomínio</dt>
            <dd>{condominioNome}</dd>
          </div>
        ) : null}
        <div>
          <dt>Responsável</dt>
          <dd>{responsavelNome}</dd>
        </div>
      </dl>
      <div className="acoes eleva-ocorrencia-salvar">
        <BotaoSubmit
          pendenteTexto="Salvando…"
          ocupado={enviando || pendente}
          disabled={!chave || !condominioId || carregandoContratos || escolha.modo === 'nenhum'}
        >
          Salvar ocorrência
        </BotaoSubmit>
      </div>
    </form>
  )
}
