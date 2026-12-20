'use client'

import { useEffect } from 'react'

export function LimparRascunhoAvulsa({ condominioId }: { condominioId: string }) {
  useEffect(() => {
    window.sessionStorage.removeItem(`eleva.ocorrencia-avulsa.${condominioId}`)
  }, [condominioId])
  return null
}
