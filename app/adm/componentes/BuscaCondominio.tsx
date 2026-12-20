'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { filtrarCondominios, rotuloCondominio, type OpcaoCondominio } from '@/lib/busca-condominio'

export function BuscaCondominio({
  rotulo,
  nome,
  opcoes,
  valorInicial = '',
  modo,
  obrigatorio = false,
  desabilitado = false,
  placeholder = 'Condomínio',
  textoLivre = false,
  hrefLimpar,
  vazio = 'Nenhum condomínio encontrado.',
  rotuloAbrirLista = 'Abrir lista de condomínios',
  aoMudar,
}: {
  rotulo: string
  nome: string
  opcoes: OpcaoCondominio[]
  valorInicial?: string
  modo: 'id' | 'texto'
  obrigatorio?: boolean
  desabilitado?: boolean
  placeholder?: string
  textoLivre?: boolean
  hrefLimpar?: string
  vazio?: string
  rotuloAbrirLista?: string
  aoMudar?: (valor: string) => void
}) {
  const inicial = opcoes.find((item) => (modo === 'id' ? item.id === valorInicial : item.nome === valorInicial))
  const [aberto, setAberto] = useState(false)
  const [filtrar, setFiltrar] = useState(false)
  const [termo, setTermo] = useState(modo === 'texto' ? valorInicial : inicial ? rotuloCondominio(inicial) : '')
  const [escolhido, setEscolhido] = useState(inicial?.id ?? '')
  const caixa = useRef<HTMLDivElement>(null)
  const visiveis = useMemo(() => filtrarCondominios(opcoes, filtrar ? termo : ''), [filtrar, opcoes, termo])

  useEffect(() => {
    function fechar(evento: MouseEvent) {
      if (!caixa.current?.contains(evento.target as Node)) setAberto(false)
    }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [])

  function abrirLista() {
    if (desabilitado) return
    setFiltrar(false)
    setAberto(true)
  }

  function escolher(item: OpcaoCondominio) {
    setEscolhido(item.id)
    setTermo(rotuloCondominio(item))
    setAberto(false)
    setFiltrar(false)
    aoMudar?.(modo === 'id' ? item.id : item.nome)
  }

  function limpar() {
    setEscolhido('')
    setTermo('')
    setAberto(false)
    setFiltrar(false)
    aoMudar?.('')
  }

  return (
    <div className="busca-condominio" ref={caixa}>
      <span className="busca-condominio-rotulo">{rotulo}</span>
      {modo === 'id' ? <input type="hidden" name={nome} value={escolhido} required={obrigatorio} disabled={desabilitado} /> : null}
      <div className="busca-condominio-campo">
        <input
          name={modo === 'texto' ? nome : undefined}
          value={termo}
          placeholder={placeholder}
          autoComplete="off"
          disabled={desabilitado}
          required={obrigatorio && modo === 'texto'}
          aria-autocomplete="list"
          aria-expanded={aberto}
          onFocus={abrirLista}
          onChange={(evento) => {
            const proximo = evento.target.value
            setTermo(proximo)
            setFiltrar(true)
            setAberto(true)
            if (modo === 'id' || !textoLivre) {
              setEscolhido('')
              aoMudar?.('')
            } else {
              aoMudar?.(proximo)
            }
          }}
        />
        <button
          className="busca-condominio-seta"
          type="button"
          aria-label={rotuloAbrirLista}
          disabled={desabilitado}
          onClick={() => {
            if (aberto) setAberto(false)
            else abrirLista()
          }}
        >
          ▾
        </button>
      </div>
      {termo || escolhido ? (
        hrefLimpar ? (
          <a className="busca-condominio-limpar" href={hrefLimpar}>
            Limpar seleção
          </a>
        ) : (
          <button className="busca-condominio-limpar" type="button" onClick={limpar} disabled={desabilitado}>
            Limpar seleção
          </button>
        )
      ) : null}
      {aberto && !desabilitado ? (
        <ul className="busca-condominio-lista" role="listbox">
          {visiveis.length === 0 ? <li className="vazio">{vazio}</li> : null}
          {visiveis.map((item) => (
            <li key={item.id}>
              <button type="button" role="option" aria-selected={item.id === escolhido} onClick={() => escolher(item)}>
                <strong>{rotuloCondominio(item)}</strong>
                {item.detalhe ? <span>{item.detalhe}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
