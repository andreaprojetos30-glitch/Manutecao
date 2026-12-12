'use client'

import { useEffect, useState } from 'react'
import { PassosAtalho } from '@/app/prestador/PassosAtalho'
import {
  CHAVE_ATALHO_DISPENSADO,
  classificarNavegador,
  linkAbrirNoChrome,
  passosAbrirForaDoWhatsapp,
  passosCriarAtalho,
  type SistemaAtalho,
} from '@/lib/atalho'

export function GuiaAtalho({
  mostrarInicial,
  sistemaInicial,
  whatsappInicial,
  origemInicial,
}: {
  mostrarInicial: boolean
  sistemaInicial: SistemaAtalho
  whatsappInicial: boolean
  origemInicial: string
}) {
  const [aberto, setAberto] = useState(mostrarInicial)
  const [sistema, setSistema] = useState(sistemaInicial)
  const [whatsapp, setWhatsapp] = useState(whatsappInicial)
  const [origem, setOrigem] = useState(origemInicial)

  useEffect(() => {
    const lido = classificarNavegador(navigator.userAgent)
    if (lido.sistema !== 'outro') setSistema(lido.sistema)
    setWhatsapp(lido.whatsapp)
    setOrigem(window.location.origin)
    if (window.location.pathname === '/prestador' && window.location.search) {
      window.history.replaceState(null, '', '/prestador')
    }
    try {
      if (window.localStorage.getItem(CHAVE_ATALHO_DISPENSADO) === 'sim') setAberto(false)
    } catch {
      // Sem memória local, a orientação pode aparecer de novo neste aparelho.
    }
  }, [])

  function deixarParaDepois() {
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

  const passos = whatsapp ? passosAbrirForaDoWhatsapp(sistema) : passosCriarAtalho(sistema)
  const chrome = whatsapp && sistema === 'android' && origem ? linkAbrirNoChrome(`${origem}/prestador`) : null
  const titulo = whatsapp ? 'Abra fora do WhatsApp' : 'Colocar na tela inicial'
  const texto = whatsapp
    ? 'O ícone não funciona nesta tela. Abra no navegador do celular e crie o atalho lá.'
    : sistema === 'android'
      ? 'No Chrome, siga estes três passos.'
      : sistema === 'iphone'
        ? 'No Safari, siga estes três passos.'
        : 'Escolha o seu celular para ver os passos.'

  return (
    <section className="atalho-guia" aria-label={titulo}>
      <img className="atalho-icone" src="/icone-atalho.png" alt="Ícone ELEVA" />
      <h2>{titulo}</h2>
      <p>{texto}</p>
      {chrome ? (
        <a className="botao" href={chrome}>
          Abrir no Chrome
        </a>
      ) : null}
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
      <button className="botao-secundario" type="button" onClick={deixarParaDepois}>
        Deixar para depois
      </button>
    </section>
  )
}
