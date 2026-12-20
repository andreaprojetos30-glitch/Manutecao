import { Avisos } from '@/app/adm/componentes/Avisos'
import { BuscaCondominio } from '@/app/adm/componentes/BuscaCondominio'
import { Lista } from '@/app/adm/componentes/Lista'
import { Painel } from '@/app/adm/componentes/Painel'
import { listarCondominios, nomesCondominiosAdm } from '@/lib/consultas-cadastro'

export const metadata = { title: 'Condomínios · ELEVA Manutenção' }

export default async function CondominiosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; situacao?: string; erro?: string; salvo?: string }>
}) {
  const params = await searchParams
  const [lista, condominios] = await Promise.all([
    listarCondominios(params.q, params.situacao),
    nomesCondominiosAdm(),
  ])

  return (
    <Painel atual="condominios">
      <div className="topo">
        <h1>Condomínios</h1>
        <a className="botao" href="/adm/condominios/novo">
          Novo condomínio
        </a>
      </div>
      <Avisos erro={params.erro} salvo={params.salvo} />
      {lista.erro ? (
        <p className="aviso" role="alert">
          {lista.erro}
        </p>
      ) : null}
      <form className="busca" action="/adm/condominios" method="get">
        <div className="grade">
          <div className="largo">
            <BuscaCondominio
              rotulo="Buscar"
              nome="q"
              modo="texto"
              textoLivre
              opcoes={condominios}
              valorInicial={lista.termo}
              placeholder="Nome, cidade ou bairro"
              hrefLimpar="/adm/condominios"
            />
          </div>
          <label>
            Situação
            <select name="situacao" defaultValue={lista.situacao}>
              <option value="ativos">Ativos</option>
              <option value="inativos">Inativos</option>
              <option value="todos">Todos</option>
            </select>
          </label>
        </div>
        <div className="acoes">
          <button type="submit">Buscar</button>
          <a className="botao botao-secundario" href="/adm/condominios">
            Limpar
          </a>
        </div>
      </form>
      {lista.limite ? <p className="limite">Há mais resultados. Refine a busca.</p> : null}
      <Lista
        vazio="Nenhum condomínio encontrado."
        itens={lista.linhas.map((item) => ({
          chave: item.id,
          href: `/adm/condominios/${item.id}`,
          titulo: item.nome,
          meta: `${item.bairro} · ${item.cidade}/${item.estado}`,
          ativo: item.ativo,
        }))}
      />
    </Painel>
  )
}
