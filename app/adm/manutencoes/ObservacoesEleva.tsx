'use client'

import { useEffect, useState } from 'react'
import { LIMITE_OBSERVACAO_ADMINISTRACAO, textoContadorObservacaoEleva } from '@/lib/comprovante'

function chaveRascunho(visitaId: string) {
  return `eleva-observacoes-${visitaId}`
}

export function ObservacoesEleva({
  visitaId,
  nome = 'observacao_administracao',
  valorInicial = '',
  obrigatoria = false,
}: {
  visitaId: string
  nome?: string
  valorInicial?: string
  obrigatoria?: boolean
}) {
  const [texto, setTexto] = useState(valorInicial)

  useEffect(() => {
    try {
      const rascunho = sessionStorage.getItem(chaveRascunho(visitaId))
      if (rascunho !== null) setTexto(rascunho)
    } catch {
      // O rascunho local só preserva o texto ainda não salvo.
    }
  }, [visitaId])

  function atualizar(valor: string) {
    setTexto(valor)
    try {
      sessionStorage.setItem(chaveRascunho(visitaId), valor)
    } catch {
      // Sem armazenamento local, o campo continua editável nesta tela.
    }
  }

  return (
    <label className="observacoes-eleva">
      Observações da ELEVA
      <textarea
        name={nome}
        rows={4}
        required={obrigatoria}
        maxLength={LIMITE_OBSERVACAO_ADMINISTRACAO}
        value={texto}
        onChange={(evento) => atualizar(evento.target.value)}
        placeholder="Complemento opcional para o síndico."
      />
      <span className="contador">{textoContadorObservacaoEleva(texto.length)}</span>
    </label>
  )
}
