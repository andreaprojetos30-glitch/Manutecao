import { Avisos } from '@/app/adm/componentes/Avisos'
import { Painel } from '@/app/adm/componentes/Painel'
import { LimparRascunhoAvulsa } from '@/app/adm/condominios/LimparRascunhoAvulsa'
import { PainelOcorrenciaAvulsa } from '@/app/adm/condominios/PainelOcorrenciaAvulsa'
import { dataHumana } from '@/lib/cadastros'
import { lerFichaOcorrenciaAvulsa, lerResumoEnvioAvulsa, lerResumoLinkAvulsa } from '@/lib/ocorrencia-avulsa-dados'

export const metadata = { title: 'Ocorrência avulsa · ELEVA Manutenção' }

export default async function OcorrenciaAvulsaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; ocorrenciaId: string }>
  searchParams: Promise<{ erro?: string; salvo?: string }>
}) {
  const { id, ocorrenciaId } = await params
  const query = await searchParams
  const ficha = await lerFichaOcorrenciaAvulsa(id, ocorrenciaId)
  if (!ficha) {
    return (
      <Painel atual="condominios">
        <h1>Ocorrência avulsa</h1>
        <p className="vazio">Ocorrência avulsa não encontrada.</p>
        <div className="acoes">
          <a className="botao botao-secundario" href={`/adm/condominios/${id}#ocorrencias`}>Voltar</a>
        </div>
      </Painel>
    )
  }

  const [resumoEnvio, resumoLink] = await Promise.all([
    lerResumoEnvioAvulsa(ficha.id),
    lerResumoLinkAvulsa(ficha.id),
  ])

  return (
    <Painel atual="condominios">
      <h1>Ocorrência avulsa</h1>
      <LimparRascunhoAvulsa condominioId={ficha.condominioId} />
      <Avisos erro={query.erro} salvo={query.salvo} />
      <dl className="ficha">
        <div>
          <dt>Condomínio</dt>
          <dd>{ficha.condominioNome}</dd>
        </div>
        <div>
          <dt>Contrato</dt>
          <dd>{ficha.contratoRotulo}</dd>
        </div>
        <div>
          <dt>Data</dt>
          <dd>{dataHumana(ficha.data)}</dd>
        </div>
        <div>
          <dt>Responsável</dt>
          <dd>{ficha.responsavel}</dd>
        </div>
      </dl>
      <section className="bloco">
        <h2>Observações</h2>
        <p>{ficha.observacoes}</p>
      </section>
      {ficha.fotos.length > 0 ? (
        <section className="bloco">
          <h2>Fotos</h2>
          <ul className="fotos-escolhidas">
            {ficha.fotos.map((foto) => (
              <li key={foto.caminho}>
                {foto.url ? <img src={foto.url} alt={`Foto ${foto.ordem}`} /> : <p className="nota">Foto indisponível.</p>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <PainelOcorrenciaAvulsa
        ficha={ficha}
        resumoEnvio={resumoEnvio}
        linkAtivo={Boolean(resumoLink?.linkAtivo)}
        confirmadoEm={resumoLink?.confirmadoEm ?? null}
        destinatarioNome={resumoLink?.destinatarioNome ?? null}
      />
      <div className="acoes">
        <a className="botao botao-secundario" href={`/adm/condominios/${id}#ocorrencias`}>Voltar à ficha</a>
      </div>
    </Painel>
  )
}
