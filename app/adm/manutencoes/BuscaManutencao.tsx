import { BuscaCondominio } from '@/app/adm/componentes/BuscaCondominio'
import type { OpcaoCondominio } from '@/lib/busca-condominio'
import type { AreaManutencoes, FiltroPrestador, FiltroStatusVisita } from '@/lib/manutencoes'

type Prestador = { id: string; nome: string }

export function BuscaManutencao({
  area,
  q,
  status,
  prestador,
  inicio,
  fim,
  prestadores,
  condominios,
}: {
  area: AreaManutencoes
  q: string
  status: FiltroStatusVisita
  prestador: FiltroPrestador
  inicio: string
  fim: string
  prestadores: Prestador[]
  condominios: OpcaoCondominio[]
}) {
  return (
    <form className="busca" action="/adm/manutencoes" method="get">
      <input type="hidden" name="area" value={area} />
      <div className="grade">
        <div className="largo">
          <BuscaCondominio
            rotulo="Buscar"
            nome="q"
            modo="texto"
            textoLivre
            opcoes={condominios}
            valorInicial={q}
            placeholder="Condomínio"
            hrefLimpar={`/adm/manutencoes?area=${area}`}
          />
        </div>
        <label>
          Status
          <select name="status" defaultValue={status}>
            <option value="todos">Todos</option>
            {area === 'programacao' ? (
              <>
                <option value="programada">Programada</option>
                <option value="em_execucao">Em execução</option>
                <option value="aguardando_administracao">Aguardando administração</option>
              </>
            ) : (
              <>
                <option value="realizada">Realizada</option>
                <option value="cancelada">Cancelada</option>
              </>
            )}
          </select>
        </label>
        <label>
          Prestador
          <select name="prestador" defaultValue={prestador}>
            <option value="todos">Todos</option>
            <option value="sem">Sem prestador</option>
            {prestadores.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          De
          <input name="de" type="date" defaultValue={inicio} />
        </label>
        <label>
          Até
          <input name="ate" type="date" defaultValue={fim} />
        </label>
      </div>
      <div className="acoes">
        <button type="submit">Buscar</button>
        <a className="botao botao-secundario" href={`/adm/manutencoes?area=${area}`}>
          Limpar
        </a>
      </div>
    </form>
  )
}
