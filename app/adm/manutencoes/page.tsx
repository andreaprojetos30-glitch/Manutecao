import { Avisos } from '@/app/adm/componentes/Avisos'
import { Painel } from '@/app/adm/componentes/Painel'
import { BuscaManutencao } from '@/app/adm/manutencoes/BuscaManutencao'
import { ListaAcompanhamento } from '@/app/adm/manutencoes/ListaAcompanhamento'
import { PainelAcompanhamento } from '@/app/adm/manutencoes/PainelAcompanhamento'
import { dataHumana, hojeIso, termoBusca } from '@/lib/cadastros'
import { nomesCondominiosAdm } from '@/lib/consultas-cadastro'
import { opcoesPrestador } from '@/lib/consultas-contrato'
import { listarManutencoes, type VisitaLista } from '@/lib/consultas-manutencao'
import { lerFatosAcompanhamento } from '@/lib/acompanhamento-comprovante-dados'
import {
  montarListaAcompanhamento,
  situacaoAcompanhamento,
} from '@/lib/acompanhamento-comprovante'
import { agruparManutencoesPorMes, areaManutencoes, dataDaAgenda, rotuloManutencao, textoLiberacaoAgenda, textoManutencoes, visitaAtrasada, type AreaManutencoes } from '@/lib/manutencoes'
import { rotuloStatusVisita } from '@/lib/contratos'

export const metadata = { title: 'Manutenções · ELEVA Manutenção' }

export default async function ManutencoesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; area?: string; prestador?: string; de?: string; ate?: string; acompanhamento?: string; erro?: string; salvo?: string }>
}) {
  const params = await searchParams
  const area = params.area === 'finalizadas' || params.area === 'programacao'
    ? params.area
    : areaManutencoes(params.status ?? '')
  const modo = situacaoAcompanhamento(params.acompanhamento)
  const leitura = await lerFatosAcompanhamento()
  const acompanhamentoAtivo = leitura.estado === 'ok' && leitura.fatos.ativado
  const agora = new Date()
  const listaAcompanhamento = leitura.estado === 'ok' && leitura.fatos.ativado
    ? montarListaAcompanhamento({
        itens: leitura.fatos.itens,
        agora,
        situacao: modo,
        busca: modo ? termoBusca(params.q) : '',
      })
    : null
  const mostrandoAcompanhamento = Boolean(modo && acompanhamentoAtivo && listaAcompanhamento)
  const condominios = await nomesCondominiosAdm()
  const [lista, prestadores] = mostrandoAcompanhamento
    ? [null, []] as const
    : await Promise.all([
        listarManutencoes(area, params),
        opcoesPrestador(listaPrestadorAtual(params.prestador)),
      ])
  const hoje = hojeIso()

  return (
    <Painel atual="manutencoes" extenso>
      <div className="topo">
        <h1>Manutenções</h1>
        <a className="botao" href="/adm/manutencoes/nova">
          Nova manutenção
        </a>
      </div>
      <p className="nota">Consulte a programação e o histórico de manutenções.</p>
      <Avisos erro={params.erro} salvo={params.salvo} />
      {leitura.estado === 'indisponivel' ? (
        <p className="nota">O acompanhamento ainda não está disponível neste ambiente.</p>
      ) : (
        <PainelAcompanhamento
          ativado={acompanhamentoAtivo}
          contagens={listaAcompanhamento?.contagens ?? null}
          atual={mostrandoAcompanhamento ? modo : null}
          busca={listaAcompanhamento?.busca ?? ''}
        />
      )}
      {mostrandoAcompanhamento && listaAcompanhamento && modo ? (
        <ListaAcompanhamento modo={modo} busca={listaAcompanhamento.busca} linhas={listaAcompanhamento.linhas} condominios={condominios} />
      ) : (
        <>
          {lista?.erro ? (
            <p className="aviso" role="alert">
              {lista.erro}
            </p>
          ) : null}
          <nav aria-label="Áreas de manutenções" className="acoes">
            <a className={area === 'programacao' ? 'botao' : 'botao botao-secundario'} aria-current={area === 'programacao' ? 'page' : undefined} href={linkArea('programacao', params)}>Programação</a>
            <a className={area === 'finalizadas' ? 'botao' : 'botao botao-secundario'} aria-current={area === 'finalizadas' ? 'page' : undefined} href={linkArea('finalizadas', params)}>Finalizadas</a>
          </nav>
          <BuscaManutencao
            area={area}
            q={lista?.termo ?? ''}
            status={lista?.status ?? 'todos'}
            prestador={lista?.prestador ?? 'todos'}
            inicio={lista?.inicio ?? ''}
            fim={lista?.fim ?? ''}
            prestadores={prestadores.map((item) => ({ id: item.id, nome: item.nome }))}
            condominios={condominios}
          />
          <p className="contador" role="status">
            {textoManutencoes(lista?.linhas.length ?? 0)}
          </p>
          {lista && !lista.erro && lista.linhas.length === 0 ? <p className="vazio">Nenhuma manutenção encontrada.</p> : null}
          {area === 'programacao' && lista ? (
            <>
              <GruposManutencao
                titulo="Aguardando administração"
                visitas={lista.linhas.filter((item) => item.status === 'aguardando_administracao')}
                hoje={hoje}
                abrirTodos
              />
              <GruposManutencao
                titulo="Programadas e em execução"
                visitas={lista.linhas.filter((item) => item.status !== 'aguardando_administracao')}
                hoje={hoje}
                expandirBusca={Boolean(lista.termo)}
              />
            </>
          ) : null}
          {area === 'finalizadas' && lista ? (
            <>
              <GruposManutencao titulo="Realizadas" visitas={lista.linhas.filter((item) => item.status === 'realizada')} hoje={hoje} recentePrimeiro expandirBusca={Boolean(lista.termo)} />
              <GruposManutencao titulo="Canceladas" visitas={lista.linhas.filter((item) => item.status === 'cancelada')} hoje={hoje} recentePrimeiro expandirBusca={Boolean(lista.termo)} />
            </>
          ) : null}
        </>
      )}
    </Painel>
  )
}

function linkArea(area: AreaManutencoes, params: { q?: string; prestador?: string; de?: string; ate?: string }) {
  const busca = new URLSearchParams({ area })
  for (const campo of ['q', 'prestador', 'de', 'ate'] as const) {
    const valor = params[campo]
    if (valor) busca.set(campo, valor)
  }
  return `/adm/manutencoes?${busca}`
}

function GruposManutencao({
  titulo, visitas, hoje, recentePrimeiro = false, abrirTodos = false, expandirBusca = false,
}: {
  titulo: string
  visitas: VisitaLista[]
  hoje: string
  recentePrimeiro?: boolean
  abrirTodos?: boolean
  expandirBusca?: boolean
}) {
  if (visitas.length === 0) return null
  const meses = agruparManutencoesPorMes(visitas, recentePrimeiro ? 'decrescente' : 'crescente')
  return (
    <section className="agenda-grupos">
      <h2>{titulo}</h2>
      {meses.map(({ mes, titulo, visitas }, indice) => (
        <details className="agenda-mes" key={mes} open={abrirTodos || expandirBusca || indice === 0 || (!recentePrimeiro && mes === hoje.slice(0, 7))}>
          <summary><strong>{titulo}</strong><span>{textoManutencoes(visitas.length)}</span></summary>
          <ul className="lista">
            {visitas.map((item) => {
              const atrasada = !item.registro_anterior && visitaAtrasada(item.status, item.data_programada_atual, hoje)
              const data = dataHumana(dataDaAgenda(item))
              const quando = item.status === 'realizada' && item.data_realizada ? `Realizada em ${data}` : data
              const marca = textoLiberacaoAgenda(item.status, item.registro_anterior, item.execucaoLiberada)
              return (
                <li key={item.id}>
                  <a className={atrasada ? 'atrasada' : undefined} href={`/adm/manutencoes/${item.id}`}>
                    <strong>{rotuloManutencao(item.tipo, item.numero_visita, item.quantidade_visitas)}</strong>
                    <span className="meta">
                      {item.condominio_nome} · {quando} · {item.registro_anterior ? 'Registro anterior' : (item.prestador_nome ?? 'Sem prestador')}
                    </span>
                    <span className={atrasada ? 'selo selo-atrasada' : item.status === 'programada' ? 'selo' : 'selo selo-inativo'}>
                      {item.registro_anterior ? 'Registro anterior' : atrasada ? 'Atrasada' : rotuloStatusVisita(item.status)}
                    </span>
                    {marca ? <span className="marca-liberacao">{marca}</span> : null}
                  </a>
                </li>
              )
            })}
          </ul>
        </details>
      ))}
    </section>
  )
}

function listaPrestadorAtual(valor: string | undefined) {
  return valor && /^[0-9a-f-]{36}$/i.test(valor) ? valor : null
}
