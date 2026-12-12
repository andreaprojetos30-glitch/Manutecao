'use client'

import { useEffect, useState } from 'react'
import { PassosAtalho } from '@/app/prestador/PassosAtalho'
import {
  CHAVE_ATALHO_DISPENSADO,
  classificarNavegador,
  passosCriarAtalho,
  type SistemaAtalho,
} from '@/lib/atalho'

export function GuiaAtalho({
  mostrarInicial,
  sistemaInicial,
}: {
  mostrarInicial: boolean
  sistemaInicial: SistemaAtalho
}) {
  const [aberto, setAberto] = useState(mostrarInicial)
  const [sistema, setSistema] = useState(sistemaInicial)

  useEffect(() => {
    const lido = classificarNavegador(navigator.userAgent).sistema
    if (lido !== 'outro') setSistema(lido)
    if (window.location.pathname === '/prestador' && window.location.search) {
      window.history.replaceState(null, '', '/prestador')
    }
    if (mostrarInicial && window.localStorage.getItem(CHAVE_ATALHO_DISPENSADO) === 'sim') {
      setAberto(false)
    }
  }, [mostrarInicial])

  function pronto() {
    try {
      window.localStorage.setItem(CHAVE_ATALHO_DISPENSADO, 'sim')
    } catch {
      // O aparelho pode recusar a memória local. A orientação só deixa de abrir sozinha.
    }
    setAberto(false)
  }

  if (!aberto) {
    return (
      <p className="atalho-entrada">
        <button className="link-atalho" type="button" onClick={() => setAberto(true)}>
          Colocar na tela inicial
        </button>
      </p>
    )
  }

  const passos = passosCriarAtalho(sistema)

  return (
    <section className="atalho-guia" aria-label="Atalho na tela inicial">
      <img className="atalho-icone" src="/icone-atalho.png" alt="Ícone ELEVA" />
      <h2>Colocar na tela inicial</h2>
      <p>O atalho abre esta página, Minhas Manutenções, neste navegador.</p>
      {passos.length === 0 ? (
        <div className="atalho-escolha">
          <button type="button" onClick={() => setSistema('iphone')}>
            Estou no iPhone
          </button>
          <button className="botao-secundario" type="button" onClick={() => setSistema('android')}>
            Estou no Android
          </button>
        </div>
      ) : (
        <PassosAtalho passos={passos} />
      )}
      <button type="button" onClick={pronto}>
        Pronto
      </button>
    </section>
  )
}
