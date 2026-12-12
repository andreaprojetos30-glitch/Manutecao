import { Avisos } from '@/app/adm/componentes/Avisos'
import { AcessoCelular } from '@/app/prestador/AcessoCelular'
import { AtualizarLista } from '@/app/prestador/AtualizarLista'
import { Moldura } from '@/app/componentes/Moldura'
import { dataHumana, hojeIso, textoEquipamentos } from '@/lib/cadastros'
import { listarVisitasPrestador, type VisitaPrestador } from '@/lib/consultas-execucao'
import { acaoVisita, TEXTO_LISTA_VAZIA, visitaAberta } from '@/lib/execucao'
import { rotuloManutencao, visitaAtrasada } from '@/lib/manutencoes'
import { rotuloStatusVisita } from '@/lib/contratos'
import { classificarNavegador } from '@/lib/atalho'
import { exigirPrestadorOperando } from '@/lib/sessao'
import { headers } from 'next/headers'
import { GuiaAtalho } from '@/app/prestador/GuiaAtalho'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Minhas Manutenções · ELEVA Manutenção' }

export default async function PrestadorPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; salvo?: string; atalho?: string }>
}) {
  const sessao = await exigirPrestadorOperando()
  const query = await searchParams
  const cabecalho = await headers()
  const navegador = classificarNavegador(cabecalho.get('user-agent') ?? '')
  const host = cabecalho.get('x-forwarded-host') ?? cabecalho.get('host') ?? ''
  const proto = cabecalho.get('x-forwarded-proto') ?? 'https'
  const lista = await listarVisitasPrestador()
  const hoje = hojeIso()
  const abertas = lista.linhas.filter((visita) => visitaAberta(visita.status))

  return (
    <Moldura campo>
      <section className="campo">
        <h1>Minhas Manutenções</h1>
        <p className="subtitulo">Olá, {sessao.nome}. Estas são as visitas atribuídas a você.</p>
        <GuiaAtalho
          mostrarInicial={query.atalho === 'novo'}
          sistemaInicial={navegador.sistema}
          whatsappInicial={navegador.whatsapp}
          origemInicial={host ? `${proto}://${host}` : ''}
        />
        <Avisos erro={query.erro} salvo={query.salvo} />
        <AtualizarLista />
        {!lista.ativo ? (
          <p className="aviso" role="alert">
            Seu acesso à execução está inativo. Procure a ELEVA.
          </p>
        ) : null}
        {lista.erro ? (
          <p className="aviso" role="alert">
            {lista.erro}
          </p>
        ) : null}

        <h2>Para fazer</h2>
        {lista.ativo && abertas.length === 0 ? <p className="vazio">{TEXTO_LISTA_VAZIA}</p> : null}
        <ul className="visitas">
          {abertas.map((visita) => (
            <Cartao key={visita.id} visita={visita} hoje={hoje} />
          ))}
        </ul>
        {lista.limite ? <p className="limite">Há mais manutenções do que esta lista mostra. Procure a ELEVA se faltar alguma visita.</p> : null}
        <AcessoCelular />
      </section>
    </Moldura>
  )
}

function Cartao({ visita, hoje }: { visita: VisitaPrestador; hoje: string }) {
  const titulo = rotuloManutencao(visita.tipo, visita.numero_visita, visita.quantidade_visitas)
  const atrasada = visitaAtrasada(visita.status, visita.data_programada_atual, hoje)
  return (
    <li>
      <article>
        <strong>{visita.condominio_nome}</strong>
        <span>
          {titulo} — {dataHumana(visita.data_programada_atual)}
        </span>
        <span>{textoEquipamentos(visita.equipamentos)}</span>
        <span>{atrasada ? 'Atrasada' : rotuloStatusVisita(visita.status)}</span>
        <a className="botao" href={`/prestador/manutencoes/${visita.id}`}>
          {acaoVisita(visita.status)}
        </a>
      </article>
    </li>
  )
}
