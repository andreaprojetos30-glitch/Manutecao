import type { PassoAtalho } from '@/lib/atalho'

function Figura({ nome }: { nome: PassoAtalho['figura'] }) {
  if (nome === 'compartilhar') {
    return (
      <svg className="traco" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3v10" />
        <path d="M8 7l4-4 4 4" />
        <path d="M6 11v8h12v-8" />
      </svg>
    )
  }
  if (nome === 'pontos') {
    return (
      <svg className="traco" viewBox="0 0 24 24" aria-hidden="true">
        <circle className="ponto" cx="12" cy="5" r="1.6" />
        <circle className="ponto" cx="12" cy="12" r="1.6" />
        <circle className="ponto" cx="12" cy="19" r="1.6" />
      </svg>
    )
  }
  if (nome === 'chrome' || nome === 'safari') {
    return (
      <svg className="traco" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    )
  }
  if (nome === 'inicio') {
    return (
      <svg className="traco" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="6" height="6" />
        <rect x="14" y="4" width="6" height="6" />
        <rect x="4" y="14" width="6" height="6" />
        <rect x="14" y="14" width="6" height="6" />
      </svg>
    )
  }
  return (
    <svg className="traco" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  )
}

export function PassosAtalho({ passos }: { passos: PassoAtalho[] }) {
  return (
    <ol className="atalho-passos">
      {passos.map((passo, indice) => (
        <li className="atalho-passo" key={`${indice + 1}-${passo.titulo}`}>
          <span className="atalho-numero">{indice + 1}</span>
          <span className="atalho-figura">
            <Figura nome={passo.figura} />
          </span>
          <span className="atalho-texto">
            <strong>{passo.titulo}</strong>
            {passo.texto}
          </span>
        </li>
      ))}
    </ol>
  )
}
