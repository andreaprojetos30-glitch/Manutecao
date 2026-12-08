import { Painel } from '@/app/adm/componentes/Painel'
import { criarManutencaoManual } from '@/app/adm/manutencoes/acoes'
import { FormNovaManutencao } from '@/app/adm/manutencoes/FormNovaManutencao'
import { opcoesCorretiva } from '@/lib/consultas-manutencao'
import { matrizAtiva, opcoesCondominio, opcoesPrestador } from '@/lib/consultas-contrato'

export const metadata = { title: 'Nova manutenção · ELEVA Manutenção' }

export default async function NovaManutencaoPage() {
  const [condominios, prestadores, matriz, contratos] = await Promise.all([
    opcoesCondominio(), opcoesPrestador(null), matrizAtiva(), opcoesCorretiva(),
  ])
  const condominiosAtivos = condominios.filter((item) => item.ativo)
  const prestadoresAtivos = prestadores.filter((item) => item.ativo)

  return (
    <Painel atual="manutencoes" extenso>
      <h1>Nova manutenção</h1>
      {condominiosAtivos.length === 0 ? <p className="vazio">Cadastre um condomínio ativo antes de criar a manutenção.</p> : null}
      {prestadoresAtivos.length === 0 ? <p className="vazio">Cadastre um prestador ativo antes de criar a manutenção.</p> : null}
      {condominiosAtivos.length > 0 && prestadoresAtivos.length > 0 ? (
        <FormNovaManutencao
          action={criarManutencaoManual}
          condominios={condominiosAtivos.map((item) => ({ id: item.id, nome: item.nome }))}
          prestadores={prestadoresAtivos.map((item) => ({ id: item.id, nome: item.nome }))}
          matriz={matriz.linhas.map((item) => ({ id: item.id, nome: item.nome }))}
          contratos={contratos.linhas}
          erroMatriz={matriz.erro}
          erroContratos={contratos.erro}
        />
      ) : null}
    </Painel>
  )
}
