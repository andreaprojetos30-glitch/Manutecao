'use client'

import { useRef, useState } from 'react'

export function SelecaoOcorrenciasPdf({
  visitaId,
  ocorrenciaId,
  marcada,
}: {
  visitaId: string
  ocorrenciaId: string
  marcada: boolean
}) {
  const [marcadaLocal, setMarcadaLocal] = useState(marcada)
  const [erro, setErro] = useState<string | null>(null)
  const sequencia = useRef(0)
  const salvo = useRef(marcada)

  async function alterar(proximo: boolean) {
    const atual = ++sequencia.current
    setMarcadaLocal(proximo)
    setErro(null)
    try {
      const resposta = await fetch('/adm/manutencoes/selecao-pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ visitaId, ocorrenciaId, incluir: proximo }),
      })
      const dados = await resposta.json().catch(() => ({ erro: 'Não foi possível salvar. Confira os dados e tente de novo.' }))
      if (atual !== sequencia.current) return
      if (!resposta.ok || dados?.erro) {
        setMarcadaLocal(salvo.current)
        setErro(typeof dados?.erro === 'string' && dados.erro.trim() ? dados.erro : 'Não foi possível salvar. Confira os dados e tente de novo.')
        return
      }
      salvo.current = proximo
    } catch {
      if (atual !== sequencia.current) return
      setMarcadaLocal(salvo.current)
      setErro('Não foi possível salvar. Confira os dados e tente de novo.')
    }
  }

  return (
    <div className="selecao-pdf">
      <label className="confirma">
        <input
          type="checkbox"
          name="incluir_no_pdf"
          value="sim"
          checked={marcadaLocal}
          onChange={(evento) => {
            void alterar(evento.target.checked)
          }}
        />
        Incluir ocorrência no PDF
      </label>
      {erro ? (
        <p className="aviso-selecao" role="status">
          {erro}
        </p>
      ) : null}
    </div>
  )
}
