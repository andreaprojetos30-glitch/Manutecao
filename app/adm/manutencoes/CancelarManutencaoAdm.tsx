'use client'

import { useState } from 'react'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { cancelarManutencaoAdministrativa } from '@/app/adm/manutencoes/acoes'
import { LIMITE_JUSTIFICATIVA_CANCELAMENTO } from '@/lib/manutencoes'

export function CancelarManutencaoAdm({
  id,
  identificacao,
}: {
  id: string
  identificacao: string
}) {
  const [aberto, setAberto] = useState(false)

  return (
    <section className="bloco">
      <h2>Cancelar manutenção</h2>
      <p className="nota">
        Use quando esta manutenção foi cadastrada ou liberada indevidamente. O registro e o histórico permanecem.
      </p>
      <div className="acoes">
        <button className="botao-perigo" type="button" onClick={() => setAberto(true)}>
          Cancelar manutenção
        </button>
      </div>
      {aberto ? (
        <div className="janela-fundo">
          <div className="janela" role="dialog" aria-modal="true" aria-labelledby="titulo-cancelar-manutencao">
            <h2 id="titulo-cancelar-manutencao">Confirmar cancelamento</h2>
            <p>
              <strong>{identificacao}</strong>
            </p>
            <p className="nota">
              O registro será cancelado, mas o histórico será preservado. A manutenção sai das pendências e das
              contagens. Comprovantes já gerados permanecem, identificados como invalidados.
            </p>
            <form action={cancelarManutencaoAdministrativa}>
              <input type="hidden" name="id" value={id} />
              <label>
                Justificativa
                <textarea
                  name="justificativa"
                  rows={4}
                  required
                  maxLength={LIMITE_JUSTIFICATIVA_CANCELAMENTO}
                  placeholder="Informe o motivo do cancelamento."
                />
              </label>
              <div className="acoes">
                <button className="botao-secundario" type="button" onClick={() => setAberto(false)}>
                  Voltar
                </button>
                <BotaoSubmit perigo pendenteTexto="Cancelando…">
                  Confirmar cancelamento
                </BotaoSubmit>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  )
}
