import { Sair } from '@/app/componentes/Sair'
import { FormElevaOcorrencia } from '@/app/ocorrencia/FormElevaOcorrencia'
import { GuiaAtalhoOcorrencia } from '@/app/ocorrencia/GuiaAtalhoOcorrencia'
import { Moldura } from '@/app/componentes/Moldura'
import { hojeIso } from '@/lib/cadastros'
import { listarCondominios } from '@/lib/consultas-cadastro'
import { NOME_ELEVA_OCORRENCIA } from '@/lib/eleva-ocorrencia'
import { exigirAdmOcorrencia } from '@/lib/sessao'

export default async function ElevaOcorrenciaPage() {
  const sessao = await exigirAdmOcorrencia()
  const lista = await listarCondominios(undefined, 'ativos')

  return (
    <Moldura campo rotulo="Ocorrência">
      <section className="cartao eleva-ocorrencia-cartao">
        <div className="topo">
          <h1>{NOME_ELEVA_OCORRENCIA}</h1>
          <Sair />
        </div>
        <p className="subtitulo">Registre a ocorrência da visita. A revisão continua no painel ADM.</p>
        {lista.erro ? (
          <p className="aviso" role="alert">Não foi possível carregar os condomínios.</p>
        ) : (
          <FormElevaOcorrencia
            condominios={lista.linhas.map((item) => ({ id: item.id, nome: item.nome }))}
            responsavelNome={sessao.nome}
            dataInicial={hojeIso()}
          />
        )}
        <GuiaAtalhoOcorrencia />
      </section>
    </Moldura>
  )
}
