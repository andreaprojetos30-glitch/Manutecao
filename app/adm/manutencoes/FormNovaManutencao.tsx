'use client'

import { useActionState, useState } from 'react'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import type { EstadoForm } from '@/app/adm/manutencoes/acoes'

type Opcao = { id: string; nome: string }
type Contrato = Opcao & { condominioId: string; equipamentos: Opcao[] }

function combina(termo: string, nome: string) {
  const alvo = termo.trim().toLocaleLowerCase('pt-BR')
  if (!alvo) return true
  return nome.toLocaleLowerCase('pt-BR').includes(alvo)
}

export function FormNovaManutencao({
  action,
  condominios,
  prestadores,
  matriz,
  contratos,
  erroMatriz,
  erroContratos,
}: {
  action: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>
  condominios: Opcao[]
  prestadores: Opcao[]
  matriz: Opcao[]
  contratos: Contrato[]
  erroMatriz: string | null
  erroContratos: string | null
}) {
  const [estado, acao] = useActionState(action, { erro: '' })
  const [tipo, setTipo] = useState('')
  const [condominio, setCondominio] = useState('')
  const [contrato, setContrato] = useState('')
  const [data, setData] = useState('')
  const [prestador, setPrestador] = useState('')
  const [busca, setBusca] = useState('')
  const [marcados, setMarcados] = useState<string[]>([])
  const corretiva = tipo === 'corretiva'
  const contratosDoCondominio = contratos.filter((item) => item.condominioId === condominio)
  const equipamentos = corretiva ? contratosDoCondominio.find((item) => item.id === contrato)?.equipamentos ?? [] : matriz
  const erroOpcoes = corretiva ? erroContratos : erroMatriz
  const visiveis = new Set(equipamentos.filter((item) => combina(busca, item.nome)).map((item) => item.id))

  function limparEquipamentos() {
    setBusca('')
    setMarcados([])
  }

  function alternar(id: string, marcado: boolean) {
    setMarcados((atual) => (marcado ? [...atual.filter((item) => item !== id), id] : atual.filter((item) => item !== id)))
  }

  return (
    <form action={acao}>
      {estado.erro ? (
        <p className="aviso" role="alert">
          {estado.erro}
        </p>
      ) : null}
      <div className="grade">
        <label className="largo">
          Tipo de manutenção
          <select name="tipo" required value={tipo} onChange={(evento) => {
            setTipo(evento.target.value)
            setContrato('')
            limparEquipamentos()
          }}>
            <option value="">Selecione</option>
            <option value="avulsa">Manutenção avulsa</option>
            <option value="corretiva">Manutenção corretiva</option>
          </select>
        </label>
      </div>
      <fieldset disabled={!tipo} className="nova-manutencao-dados">
        <div className="grade">
          <label>
            Condomínio
            <select name="condominio_id" required value={condominio} onChange={(evento) => {
              setCondominio(evento.target.value)
              setContrato('')
              limparEquipamentos()
            }}>
              <option value="">Selecione</option>
              {condominios.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
          {corretiva ? (
            <label>
              Contrato ativo
              <select name="contrato_id" required value={contrato} onChange={(evento) => {
                setContrato(evento.target.value)
                limparEquipamentos()
              }}>
                <option value="">Selecione</option>
                {contratosDoCondominio.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </label>
          ) : null}
          <label>
            Data
            <input name="data" type="date" required value={data} onChange={(evento) => setData(evento.target.value)} />
          </label>
          <label className="largo">
            Prestador
            <select name="prestador_id" required value={prestador} onChange={(evento) => setPrestador(evento.target.value)}>
              <option value="">Selecione</option>
              {prestadores.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        {erroOpcoes && tipo ? <p className="aviso" role="alert">{erroOpcoes}</p> : null}
        {!erroOpcoes && corretiva && condominio && contratosDoCondominio.length === 0
          ? <p className="vazio">Este condomínio ainda não tem contrato ativo para cadastrar a corretiva.</p> : null}
        {tipo && (!corretiva || contrato) && !erroOpcoes ? (
          <>
            <h2>Equipamentos</h2>
            <p className="nota">{corretiva ? 'Marque os equipamentos do contrato que serão atendidos.' : 'Marque os equipamentos da lista-base que serão atendidos.'}</p>
            <label className="largo">
              Buscar
              <input
                value={busca}
                placeholder="Nome do equipamento"
                autoComplete="off"
                onChange={(evento) => setBusca(evento.target.value)}
                onKeyDown={(evento) => {
                  if (evento.key === 'Enter') evento.preventDefault()
                }}
              />
            </label>
            {visiveis.size === 0 ? <p className="vazio">Nenhum equipamento encontrado.</p> : null}
            <ul className="selecao">
              {equipamentos.map((item) => {
                const marcado = marcados.includes(item.id)
                const visivel = visiveis.has(item.id)
                if (!visivel) {
                  if (!marcado) return null
                  return (
                    <li key={item.id} hidden>
                      <input type="hidden" name="equipamento_id" value={item.id} />
                    </li>
                  )
                }
                return (
                  <li key={item.id} className={marcado ? 'marcado' : undefined}>
                    <label className="escolha">
                      <input
                        type="checkbox"
                        name="equipamento_id"
                        value={item.id}
                        checked={marcado}
                        onChange={(evento) => alternar(item.id, evento.target.checked)}
                      />
                      <strong>{item.nome}</strong>
                    </label>
                  </li>
                )
              })}
            </ul>
            {tipo === 'avulsa' && matriz.length === 0 ? (
              <a href="/adm/equipamentos/novo">Cadastrar equipamento na lista-base</a>
            ) : null}
          </>
        ) : null}
      </fieldset>
      <div className="acoes">
        <BotaoSubmit pendenteTexto="Criando…" disabled={!tipo || Boolean(erroOpcoes) || equipamentos.length === 0}>Criar manutenção</BotaoSubmit>
        <a className="botao botao-secundario" href="/adm/manutencoes">
          Cancelar
        </a>
      </div>
    </form>
  )
}
