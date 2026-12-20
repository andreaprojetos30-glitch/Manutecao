'use client'

import { useState } from 'react'
import { Sair } from '@/app/componentes/Sair'

export function MinhaConta() {
  const [aberto, setAberto] = useState(false)

  return (
    <div className="minha-conta">
      <button
        className="botao-secundario"
        type="button"
        aria-expanded={aberto}
        aria-haspopup="menu"
        onClick={() => setAberto((atual) => !atual)}
      >
        Minha conta
      </button>
      {aberto ? (
        <div className="minha-conta-menu" role="menu">
          <a href="/adm/conta" role="menuitem">
            Alterar senha
          </a>
          <Sair />
        </div>
      ) : null}
    </div>
  )
}
