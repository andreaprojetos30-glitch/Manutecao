import { BuscaCondominio } from '@/app/adm/componentes/BuscaCondominio'
import type { OpcaoCondominio } from '@/lib/busca-condominio'
import type { SituacaoContrato } from '@/lib/contratos'

export function BuscaContrato({
  acao,
  q,
  situacao,
  contratos,
}: {
  acao: string
  q: string
  situacao: SituacaoContrato
  contratos: OpcaoCondominio[]
}) {
  return (
    <form className="busca" action={acao} method="get">
      <div className="grade">
        <div className="largo">
          <BuscaCondominio
            rotulo="Buscar"
            nome="q"
            modo="texto"
            textoLivre
            opcoes={contratos}
            valorInicial={q}
            placeholder="Número ou condomínio"
            hrefLimpar={acao}
            vazio="Nenhum contrato encontrado."
            rotuloAbrirLista="Abrir lista de contratos"
          />
        </div>
        <label>
          Situação
          <select name="situacao" defaultValue={situacao}>
            <option value="ativos">Ativos</option>
            <option value="encerrados">Encerrados</option>
            <option value="cancelados">Cancelados</option>
            <option value="todos">Todos</option>
          </select>
        </label>
      </div>
      <div className="acoes">
        <button type="submit">Buscar</button>
        <a className="botao botao-secundario" href={acao}>
          Limpar
        </a>
      </div>
    </form>
  )
}
