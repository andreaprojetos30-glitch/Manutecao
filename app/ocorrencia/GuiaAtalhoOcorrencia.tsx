'use client'

import { useEffect, useState } from 'react'
import { PassosAtalho } from '@/app/prestador/PassosAtalho'
import {
  classificarNavegador,
  passosCriarAtalho,
  type SistemaAtalho,
} from '@/lib/atalho'
import { CHAVE_ATALHO_ELEVA_OCORRENCIA, NOME_ELEVA_OCORRENCIA } from '@/lib/eleva-ocorrencia'

export function GuiaAtalhoOcorrencia() {
  const [aberto, setAberto] = useState(false)
  const [sistema, setSistema] = useState<SistemaAtalho>('outro')
  const [whatsapp, setWhatsapp] = useState(false)

  useEffect(() => {
    const lido = classificarNavegador(navigator.userAgent)
    setSistema(lido.sistema)
    setWhatsapp(lido.whatsapp)
  }, [])

  const passos = passosCriarAtalho(sistema)

  return (
    <section className="atalho-guia" aria-label="Atalho ELEVA Ocorrência">
      <p className="atalho-entrada">
        <button className="link-atalho" type="button" onClick={() => setAberto((atual) => !atual)}>
          Colocar na tela inicial
        </button>
      </p>
      {aberto ? (
        <>
          <img className="atalho-icone" src="/icone-atalho.png" alt="Ícone ELEVA" />
          <p className="subtitulo">
            O atalho abre {NOME_ELEVA_OCORRENCIA}. No iPhone e no Android, use o nome {NOME_ELEVA_OCORRENCIA}.
          </p>
          {whatsapp ? (
            <p className="aviso">Abra esta página no Chrome ou no Safari antes de criar o ícone.</p>
          ) : null}
          {sistema === 'outro' ? (
            <div className="atalho-escolha">
              <button type="button" onClick={() => setSistema('iphone')}>iPhone</button>
              <button type="button" className="botao-secundario" onClick={() => setSistema('android')}>Android</button>
            </div>
          ) : (
            <PassosAtalho passos={passos} />
          )}
          <p className="nota">
            Este atalho é independente do ADM e do prestador. Ele não substitui os ícones já existentes.
          </p>
          <button
            type="button"
            className="botao-secundario"
            onClick={() => {
              try {
                window.localStorage.setItem(CHAVE_ATALHO_ELEVA_OCORRENCIA, 'sim')
              } catch {
                // A dispensa fica só neste aparelho.
              }
              setAberto(false)
            }}
          >
            Pronto
          </button>
        </>
      ) : null}
    </section>
  )
}
