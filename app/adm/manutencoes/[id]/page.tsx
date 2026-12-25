import { Avisos } from '@/app/adm/componentes/Avisos'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { Painel } from '@/app/adm/componentes/Painel'
import { armazenarLiberacaoComprovante, atualizarComprovanteVisita, autorizarLiberacaoComprovante, cancelarManutencaoAvulsa, corrigirComprovanteVisita, excluirManutencaoAvulsa, liberarExecucao, reagendarVisita, retirarLiberacaoExecucao, trocarPrestadorVisita } from '@/app/adm/manutencoes/acoes'
import { ObservacoesEleva } from '@/app/adm/manutencoes/ObservacoesEleva'
import { CancelarManutencaoAdm } from '@/app/adm/manutencoes/CancelarManutencaoAdm'
import { EnvioWhatsapp } from '@/app/adm/manutencoes/EnvioWhatsapp'
import { LinkSindico } from '@/app/adm/manutencoes/LinkSindico'
import { TratamentoOcorrencia } from '@/app/adm/manutencoes/TratamentoOcorrencia'
import { dataHumana, hojeIso } from '@/lib/cadastros'
import { listarPrestadores } from '@/lib/consultas-cadastro'
import { opcoesPrestador } from '@/lib/consultas-contrato'
import { historicoExecucao, historicoOcorrencias, historicoReagendamentos, historicoVersoesComprovante, lerManutencao, retornosOcorrencias, type EquipamentoDaVisita } from '@/lib/consultas-manutencao'
import { dataHoraHumana, fraseManutencaoPdf, identificacaoCancelamento, podeCancelarAdministrativamente, rotuloManutencao, textoHistoricoExecucao, textoRegistroAnterior, visitaAtrasada } from '@/lib/manutencoes'
import { rotuloResultado } from '@/lib/execucao'
import { assinarFoto } from '@/lib/fotos'
import { lerResumoConfirmacao } from '@/lib/confirmacao-sindico-dados'
import { lerResumoEnvio } from '@/lib/whatsapp-comprovante-dados'
import { lerFichaAcompanhamento } from '@/lib/acompanhamento-comprovante-dados'
import { classificarAcompanhamento, textoAlertaWhatsapp } from '@/lib/acompanhamento-comprovante'
import { ConfirmacaoManual } from '@/app/adm/manutencoes/ConfirmacaoManual'
import { incluirComprovanteAcompanhamento } from '@/app/adm/manutencoes/acoes-acompanhamento'
import { lerResumoConfirmacaoManual } from '@/lib/confirmacao-manual-dados'
import { situacaoLiberacaoComprovante, type OcorrenciaDaLiberacao } from '@/lib/comprovante-liberacao'
import { rotuloContrato, rotuloStatusVisita } from '@/lib/contratos'
import { createClient } from '@/lib/supabase/server'

export const metadata = { title: 'Manutenção · ELEVA Manutenção' }

export default async function ManutencaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ erro?: string; salvo?: string }>
}) {
  const { id } = await params
  const query = await searchParams
  const visita = await lerManutencao(id)
  if (!visita) {
    return (
      <Painel atual="manutencoes">
        <h1>Manutenção</h1>
        <p className="vazio">Manutenção não encontrada.</p>
        <div className="acoes">
          <a className="botao" href="/adm/manutencoes">
            Voltar à agenda
          </a>
        </div>
      </Painel>
    )
  }

  const situacaoComprovante = situacaoLiberacaoComprovante(
    {
      registroAnterior: visita.registro_anterior,
      status: visita.status,
      caminho: visita.caminhoComprovante,
    },
    ocorrenciasParaLiberacao(visita.equipamentos),
  )
  const comprovanteVisivel = situacaoComprovante === 'liberada' || situacaoComprovante === 'invalidada'
  const leituraLink = comprovanteVisivel ? await lerResumoConfirmacao(visita.id) : null
  const leituraEnvio = situacaoComprovante === 'liberada' ? await lerResumoEnvio(visita.id) : null
  const leituraAcompanhamento = comprovanteVisivel ? await lerFichaAcompanhamento(visita.id) : null
  const leituraManual = comprovanteVisivel ? await lerResumoConfirmacaoManual(visita.id) : null
  const versoes = comprovanteVisivel ? await historicoVersoesComprovante(visita.id) : { erro: null, linhas: [] }
  const historico = await historicoReagendamentos(visita.id)
  const movimentos = visita.registro_anterior ? { erro: null, linhas: [] } : await historicoExecucao(visita.id)
  const prestadoresTroca = visita.status === 'programada' && !visita.registro_anterior
    ? (await opcoesPrestador(visita.prestador_id)).filter((item) => item.id !== visita.prestador_id)
    : []
  const supabase = await createClient()
  const fotos = await Promise.all(visita.equipamentos.map((item) => assinarFoto(supabase, item.foto)))
  const hoje = hojeIso()
  const atrasada = !visita.registro_anterior && visitaAtrasada(visita.status, visita.data_programada_atual, hoje)
  const titulo = rotuloManutencao(visita.tipo, visita.numero_visita, visita.quantidade_visitas)
  const frasePdf = fraseManutencaoPdf(visita.tipo, visita.numero_visita, visita.quantidade_visitas, visita.data_realizada)

  return (
    <Painel atual="manutencoes">
      <h1>{titulo}</h1>
      <p className="subtitulo">{visita.condominio_nome}</p>
      <Avisos erro={query.erro} salvo={query.salvo} />
      {atrasada ? <p className="alerta">Esta visita está atrasada. A data ainda pode ser alterada, sem mover as outras.</p> : null}
      {historico.erro ? (
        <p className="aviso" role="alert">
          {historico.erro}
        </p>
      ) : null}
      {movimentos.erro ? (
        <p className="aviso" role="alert">
          {movimentos.erro}
        </p>
      ) : null}

      <dl className="ficha">
        <div>
          <dt>Condomínio</dt>
          <dd>{visita.condominio_nome}</dd>
        </div>
        <div>
          <dt>Data</dt>
          <dd>{dataHumana(visita.data_programada_atual)}</dd>
        </div>
        <div>
          <dt>Data original</dt>
          <dd>{dataHumana(visita.data_programada_original)}</dd>
        </div>
        <div>
          <dt>Prestador</dt>
          <dd>{visita.prestador_nome ?? 'Sem prestador'}</dd>
        </div>
        <div>
          <dt>Visita</dt>
          <dd>{titulo}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{visita.registro_anterior ? 'Registro anterior' : atrasada ? 'Atrasada' : rotuloStatusVisita(visita.status)}</dd>
        </div>
        {visita.data_realizada ? (
          <div>
            <dt>Data efetiva</dt>
            <dd>{dataHumana(visita.data_realizada)}</dd>
          </div>
        ) : null}
        {visita.status === 'cancelada' && visita.canceladaEm ? (
          <div>
            <dt>Cancelada em</dt>
            <dd>{dataHoraHumana(visita.canceladaEm)}</dd>
          </div>
        ) : null}
        {visita.status === 'cancelada' && visita.canceladaPorNome ? (
          <div>
            <dt>Cancelada por</dt>
            <dd>{visita.canceladaPorNome}</dd>
          </div>
        ) : null}
        {visita.numero_contrato ? (
          <div>
            <dt>Contrato</dt>
            <dd>{rotuloContrato(visita.numero_contrato, visita.condominio_nome)}</dd>
          </div>
        ) : null}
      </dl>

      {frasePdf ? (
        <p className="alerta">
          {frasePdf}
          {visita.registro_anterior ? ` ${textoRegistroAnterior()}` : ''}
        </p>
      ) : null}

      <section className="bloco">
        <h2>Equipamentos verificados — {visita.equipamentos.length}</h2>
        {visita.equipamentos.length === 0 ? (
          <p className="vazio">
            {visita.registro_anterior ? textoRegistroAnterior() : 'Nenhum equipamento nesta visita.'}
          </p>
        ) : null}
        <ul className="historico">
          {visita.equipamentos.map((item, indice) => (
            <li key={`${indice}-${item.nome}`}>
              <div>
                <strong>{item.nome}</strong>
                <span className="meta">{rotuloResultado(item.resultado, item.resolvida)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <OcorrenciasDaVisita visitaId={visita.id} equipamentos={visita.equipamentos} fotos={fotos} />
      <ComprovanteDaVisita
        visitaId={visita.id}
        observacao={visita.observacaoAdministracao}
        situacao={situacaoComprovante}
        confirmado={Boolean(
          (leituraLink?.estado === 'ok' && leituraLink.resumo.confirmadoEm)
          || (leituraManual?.estado === 'ok' && leituraManual.resumo.origemVigente === 'manual'),
        )}
        exigeObservacao={ocorrenciasParaLiberacao(visita.equipamentos).some((item) => item.resolvidaNoLocal === false)}
        link={leituraLink}
        envio={leituraEnvio}
        acompanhamento={leituraAcompanhamento}
        manual={leituraManual}
        versoes={versoes}
      />

      {visita.registro_anterior ? null : (
        <section className="bloco">
          <h2>Liberação da execução</h2>
          {visita.execucaoLiberada && visita.status === 'programada' ? (
            <>
              <p className="nota">Execução liberada para o prestador. A programação continua visível nesta ficha.</p>
              <form action={retirarLiberacaoExecucao}>
                <input type="hidden" name="id" value={visita.id} />
                <div className="acoes">
                  <BotaoSubmit pendenteTexto="Retirando…">Retirar liberação</BotaoSubmit>
                </div>
              </form>
            </>
          ) : visita.execucaoLiberada ? (
            <p className="nota">Execução liberada para o prestador. A programação continua visível nesta ficha.</p>
          ) : visita.status === 'programada' ? (
            <>
              <p className="nota">
                O prestador ainda não vê esta manutenção no celular. A agenda administrativa permanece completa.
              </p>
              <form action={liberarExecucao}>
                <input type="hidden" name="id" value={visita.id} />
                <div className="acoes">
                  <BotaoSubmit pendenteTexto="Liberando…">Liberar execução</BotaoSubmit>
                </div>
              </form>
            </>
          ) : (
            <p className="nota">Esta manutenção não está liberada para o prestador.</p>
          )}
        </section>
      )}

      {visita.tipo === 'preventiva' && visita.status !== 'cancelada' ? (
        <p className="nota">
          Para mudar a data, reagende. A numeração, o saldo e o histórico permanecem.
        </p>
      ) : null}
      {visita.status === 'cancelada' ? (
        <section className="bloco">
          <h2>Cancelamento</h2>
          <p className="nota">Esta manutenção está cancelada. O histórico foi preservado.</p>
          {visita.justificativaCancelamento ? <p>{visita.justificativaCancelamento}</p> : null}
        </section>
      ) : null}

      {visita.status === 'programada' && !visita.registro_anterior ? (
        <section className="bloco">
          <h2>Prestador desta manutenção</h2>
          <p className="nota">
            Altera só esta visita. O prestador padrão do contrato e as demais visitas permanecem. Se a execução estiver
            liberada, a liberação sai e o novo prestador precisa de nova autorização.
          </p>
          {prestadoresTroca.length === 0 ? (
            <p className="vazio">Cadastre outro prestador ativo para trocar.</p>
          ) : (
            <form action={trocarPrestadorVisita}>
              <input type="hidden" name="id" value={visita.id} />
              <input type="hidden" name="prestador_atual" value={visita.prestador_id ?? ''} />
              <div className="grade">
                <label>
                  Novo prestador
                  <select name="prestador_id" required defaultValue="">
                    <option value="">Selecione</option>
                    {prestadoresTroca.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="acoes">
                <BotaoSubmit pendenteTexto="Trocando…">Trocar prestador</BotaoSubmit>
              </div>
            </form>
          )}
        </section>
      ) : null}

      {visita.registro_anterior ? null : (
        <section className="bloco">
          <h2>Histórico da execução</h2>
          {movimentos.linhas.length === 0 ? <p className="vazio">Nenhuma liberação, retirada ou troca de prestador.</p> : null}
          <ul className="historico">
            {movimentos.linhas.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{textoHistoricoExecucao(item.acao, item.prestadorAnterior, item.prestadorNovo)}</strong>
                  <span className="meta">
                    {item.autorNome ?? 'ADM'} · {dataHoraHumana(item.criadoEm)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visita.status === 'programada' ? (
        <section className="bloco">
          <h2>Reagendar</h2>
          <p className="nota">
            Altera só esta visita. As demais datas permanecem. A numeração, o saldo e o histórico desta visita também
            permanecem.
          </p>
          <FormReagendar id={visita.id} dataAtual={visita.data_programada_atual} />
        </section>
      ) : null}

      <section className="bloco">
        <h2>Histórico de reagendamentos</h2>
        {visita.status === 'programada' ? null : (
          <p className="nota">Só uma visita programada pode ter a data alterada.</p>
        )}
        {historico.linhas.length === 0 ? <p className="vazio">Nenhum reagendamento.</p> : null}
        <ul className="historico">
          {historico.linhas.map((item) => (
            <li key={item.id}>
              <div>
                <strong>
                  {dataHumana(item.data_anterior)} → {dataHumana(item.nova_data)}
                </strong>
                <span className="meta">
                  {item.autor_nome ?? 'ADM'} · {dataHoraHumana(item.criado_em)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {visita.tipo === 'avulsa' && visita.status === 'programada' ? (
        <section className="bloco">
          <h2>Excluir manutenção</h2>
          <p className="nota">
            Use somente se esta manutenção avulsa foi cadastrada por engano. A exclusão não altera as outras visitas nem a
            programação dos contratos.
          </p>
          <form action={excluirManutencaoAvulsa}>
            <input type="hidden" name="id" value={visita.id} />
            <label className="confirma">
              <input name="confirmar" type="checkbox" value="sim" required />
              Confirmo a exclusão desta manutenção avulsa
            </label>
            <div className="acoes">
              <BotaoSubmit perigo pendenteTexto="Excluindo…">
                Excluir manutenção
              </BotaoSubmit>
            </div>
          </form>
        </section>
      ) : null}
      {visita.tipo === 'avulsa' && (visita.status === 'programada' || visita.status === 'em_execucao') ? (
        <section className="bloco">
          <h2>Cancelar manutenção</h2>
          <p className="nota">
            Encerra esta manutenção avulsa e preserva o histórico. Não altera visitas preventivas nem o saldo dos contratos.
          </p>
          <form action={cancelarManutencaoAvulsa}>
            <input type="hidden" name="id" value={visita.id} />
            <label className="confirma">
              <input name="confirmar" type="checkbox" value="sim" required />
              Confirmo o cancelamento desta manutenção avulsa
            </label>
            <div className="acoes">
              <BotaoSubmit perigo pendenteTexto="Cancelando…">
                Cancelar manutenção
              </BotaoSubmit>
            </div>
          </form>
        </section>
      ) : null}
      {visita.tipo === 'avulsa' && visita.status === 'em_execucao' ? (
        <p className="nota">Manutenção já iniciada não pode ser excluída. O cancelamento preserva o histórico.</p>
      ) : null}
      {visita.tipo === 'avulsa' && visita.status !== 'programada' && visita.status !== 'em_execucao' ? (
        <p className="nota">Manutenção já encerrada não pode ser excluída nem cancelada. O histórico permanece.</p>
      ) : null}
      {podeCancelarAdministrativamente(visita.tipo, visita.status, visita.registro_anterior) ? (
        <CancelarManutencaoAdm
          id={visita.id}
          identificacao={identificacaoCancelamento(
            visita.tipo,
            visita.numero_visita,
            visita.quantidade_visitas,
            visita.condominio_nome,
            visita.data_programada_atual,
          )}
        />
      ) : null}

      <div className="acoes">
        <a className="botao botao-secundario" href="/adm/manutencoes">
          Voltar à agenda
        </a>
        {visita.contrato_id ? (
          <a className="botao botao-secundario" href={`/adm/contratos/${visita.contrato_id}/conferir`}>
            Ver contrato
          </a>
        ) : null}
      </div>
    </Painel>
  )
}

async function OcorrenciasDaVisita({
  visitaId,
  equipamentos,
  fotos,
}: {
  visitaId: string
  equipamentos: EquipamentoDaVisita[]
  fotos: (string | null)[]
}) {
  const ocorrencias = equipamentos
    .map((item, indice) => ({ item, foto: fotos[indice] ?? null }))
    .filter((entrada) => entrada.item.ocorrenciaId && entrada.item.descricao)
  const ids = ocorrencias.map((entrada) => entrada.item.ocorrenciaId).filter((id): id is string => Boolean(id))
  const [historico, retornos, prestadores] = await Promise.all([
    historicoOcorrencias(ids),
    retornosOcorrencias(ids),
    listarPrestadores(undefined, 'ativos'),
  ])

  return (
    <section className="bloco">
      <h2>Ocorrências identificadas</h2>
      {ocorrencias.length === 0 ? <p className="vazio">Nenhuma ocorrência nesta visita.</p> : null}
      {historico.erro ? (
        <p className="aviso" role="alert">
          {historico.erro}
        </p>
      ) : null}
      {retornos.erro ? (
        <p className="aviso" role="alert">
          {retornos.erro}
        </p>
      ) : null}
      {ocorrencias.map(({ item, foto }) => (
        <TratamentoOcorrencia
          key={item.ocorrenciaId}
          visitaId={visitaId}
          ocorrenciaId={item.ocorrenciaId ?? ''}
          nome={item.nome}
          resolvidaNoLocal={item.resolvida === true}
          descricao={item.descricao ?? ''}
          incluirNoPdf={item.incluirNoPdf}
          foto={foto}
          situacao={item.situacao ?? 'aberta'}
          necessitaOrcamento={item.necessitaOrcamento}
          orcamentoInformado={item.orcamentoInformado}
          providencia={item.providencia}
          solucao={item.solucao}
          historico={historico.linhas.filter((linha) => linha.ocorrenciaId === item.ocorrenciaId)}
          retornos={retornos.linhas.filter((linha) => linha.ocorrenciaId === item.ocorrenciaId)}
          prestadores={prestadores.linhas.filter((prestador) => prestador.ativo).map((prestador) => ({ id: prestador.id, nome: prestador.nome }))}
        />
      ))}
    </section>
  )
}

function ocorrenciasParaLiberacao(equipamentos: EquipamentoDaVisita[]): OcorrenciaDaLiberacao[] {
  return equipamentos
    .filter((item) => item.ocorrenciaId)
    .map((item) => ({
      resolvidaNoLocal: item.resolvida === true,
    }))
}

function ComprovanteDaVisita({
  visitaId,
  situacao,
  observacao,
  confirmado,
  exigeObservacao,
  link,
  envio,
  acompanhamento,
  manual,
  versoes,
}: {
  visitaId: string
  situacao: string
  observacao: string | null
  confirmado: boolean
  exigeObservacao: boolean
  link: Awaited<ReturnType<typeof lerResumoConfirmacao>> | null
  envio: Awaited<ReturnType<typeof lerResumoEnvio>> | null
  acompanhamento: Awaited<ReturnType<typeof lerFichaAcompanhamento>> | null
  manual: Awaited<ReturnType<typeof lerResumoConfirmacaoManual>> | null
  versoes: Awaited<ReturnType<typeof historicoVersoesComprovante>>
}) {
  const ficha = acompanhamento?.estado === 'ok' ? acompanhamento.ficha : null
  const fato = ficha?.ativado && ficha.incluida ? ficha.fato : null
  const situacaoAcompanhamento = fato ? classificarAcompanhamento(fato, new Date()) : null
  if (situacao === 'recusada') return null
  return (
    <section className="bloco">
      <h2>Comprovante</h2>
      {situacao === 'invalidada' ? (
        <p className="alerta">
          Comprovante invalidado. A manutenção foi cancelada. O arquivo original permanece.{' '}
          <a href={`/adm/manutencoes/${visitaId}/comprovante`}>Abrir comprovante</a>
        </p>
      ) : null}
      {situacao === 'liberada' ? (
        <p>
          Comprovante liberado.{' '}
          <a href={`/adm/manutencoes/${visitaId}/comprovante`}>Abrir comprovante</a>
        </p>
      ) : null}
      {versoes.erro ? (
        <p className="aviso" role="alert">
          {versoes.erro}
        </p>
      ) : null}
      {versoes.linhas.length > 1 ? (
        <div>
          <h3>Versões do comprovante</h3>
          <ul className="historico">
            {versoes.linhas.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>
                    {item.classe === 'original' ? 'Original' : item.classe === 'correcao' ? 'Correção' : 'Atualização'} · versão {item.ordem}
                  </strong>
                  <span className="meta">
                    {item.emitidoPorNome ?? 'ADM'} · {dataHoraHumana(item.emitidoEm)}
                  </span>
                  <a href={`/adm/manutencoes/${visitaId}/comprovante?ordem=${item.ordem}`}>Abrir esta versão</a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {situacao === 'invalidada' ? (
        <p className="nota">Novas confirmações pelo síndico estão impedidas. Confirmações anteriores permanecem.</p>
      ) : null}
      {situacao === 'liberada' && link ? (
        <LinkSindico
          visitaId={visitaId}
          indisponivel={link.estado === 'indisponivel'}
          linkAtivo={link.estado === 'ok' ? link.resumo.linkAtivo : false}
          emitidoEm={link.estado === 'ok' && link.resumo.emitidoEm ? dataHoraHumana(link.resumo.emitidoEm) : null}
          confirmadoEm={link.estado === 'ok' && link.resumo.confirmadoEm ? dataHoraHumana(link.resumo.confirmadoEm) : null}
          sindicoNome={link.estado === 'ok' ? link.resumo.sindicoNome : null}
          destinatarioNome={link.estado === 'ok' ? link.resumo.destinatarioNome : null}
          destinatarioPapel={link.estado === 'ok' ? link.resumo.destinatarioPapel : null}
          destinatarioComplemento={link.estado === 'ok' ? link.resumo.destinatarioComplemento : null}
          envioDisponivel={envio?.estado === 'ok'}
          recebimentoManual={manual?.estado === 'ok' && manual.resumo.origemVigente === 'manual'}
        />
      ) : null}
      {situacao === 'invalidada' && link?.estado === 'ok' && link.resumo.confirmadoEm ? (
        <p>
          Confirmação anterior pelo link em {dataHoraHumana(link.resumo.confirmadoEm)}. O registro permanece.
        </p>
      ) : null}
      {situacao === 'invalidada' && manual?.estado === 'ok' && manual.resumo.origemVigente === 'manual' ? (
        <p className="nota">A confirmação manual anterior permanece no histórico.</p>
      ) : null}
      {situacao === 'liberada' ? (
        <ConfirmacaoManual
          visitaId={visitaId}
          indisponivel={manual?.estado !== 'ok'}
          resumo={manual?.estado === 'ok' ? manual.resumo : null}
        />
      ) : null}
      {situacao === 'liberada' && ficha?.ativado && !ficha.incluida && ficha.podeIncluir ? (
        <form action={incluirComprovanteAcompanhamento}>
          <input type="hidden" name="visita_id" value={visitaId} />
          <p className="nota">Este comprovante é anterior ao acompanhamento. Incluí-lo não cria envio nem altera as datas.</p>
          <label className="confirma">
            <input type="checkbox" name="confirmacao" value="incluir no acompanhamento" required />
            Confirmo a inclusão deste comprovante no acompanhamento.
          </label>
          <div className="acoes">
            <BotaoSubmit secundario pendenteTexto="Incluindo…">Incluir no acompanhamento</BotaoSubmit>
          </div>
        </form>
      ) : null}
      {situacaoAcompanhamento === 'mais_de_3_dias' ? (
        <p className="alerta">A confirmação passou de 3 dias. O lembrete abaixo usa o envio já registrado.</p>
      ) : null}
      {fato?.alertaWhatsapp ? (
        <p className="aviso">
          {textoAlertaWhatsapp(Boolean(fato.primeiroEnvioEm))}{' '}
          <a href={`/adm/condominios/${fato.condominioId}`}>Atualizar contato</a>
        </p>
      ) : null}
      {situacao === 'liberada' && envio?.estado === 'ok' ? (
        <EnvioWhatsapp visitaId={visitaId} resumo={envio.resumo} />
      ) : null}
      {(situacao === 'liberada' || situacao === 'invalidada') && observacao ? (
        <div>
          <h3>Observações da ELEVA</h3>
          <p>{observacao}</p>
        </div>
      ) : null}
      {situacao === 'liberar' ? (
        <form action={armazenarLiberacaoComprovante}>
          <input type="hidden" name="visita_id" value={visitaId} />
          <p className="nota">O comprovante já pode ser liberado. As Observações da ELEVA são opcionais. Falta armazená-lo.</p>
          <ObservacoesEleva visitaId={visitaId} valorInicial={observacao ?? ''} />
          <div className="acoes">
            <BotaoSubmit pendenteTexto="Liberando…">Liberar comprovante</BotaoSubmit>
          </div>
        </form>
      ) : null}
      {situacao === 'autorizar' ? (
        <form action={autorizarLiberacaoComprovante}>
          <input type="hidden" name="visita_id" value={visitaId} />
          <p className="nota">
            A visita foi realizada e há uma questão em acompanhamento. Escreva as Observações da ELEVA que irão no comprovante.
            A descrição original só entra se o ADM marcar a ocorrência. Fotos, providências e soluções internas não entram no PDF.
            O orçamento pode continuar pendente e será tratado à parte com o cliente.
          </p>
          <ObservacoesEleva visitaId={visitaId} valorInicial={observacao ?? ''} obrigatoria />
          <div className="acoes">
            <BotaoSubmit pendenteTexto="Liberando…">Autorizar liberação do comprovante</BotaoSubmit>
          </div>
        </form>
      ) : null}
      {situacao === 'liberada' ? (
        <form action={confirmado ? corrigirComprovanteVisita : atualizarComprovanteVisita}>
          <input type="hidden" name="visita_id" value={visitaId} />
          <p className="nota">
            {confirmado
              ? 'O comprovante já foi confirmado. A correção formal preserva o documento original, a confirmação e o histórico. Depois será preciso novo envio e nova confirmação.'
              : 'Atualiza o comprovante desta manutenção. O PDF original permanece no histórico. A liberação, a data e a situação das ocorrências não mudam.'}
          </p>
          <ObservacoesEleva visitaId={visitaId} valorInicial={observacao ?? ''} obrigatoria={exigeObservacao} />
          <div className="acoes">
            <BotaoSubmit pendenteTexto={confirmado ? 'Corrigindo…' : 'Atualizando…'}>
              {confirmado ? 'Registrar correção do comprovante' : 'Atualizar comprovante'}
            </BotaoSubmit>
          </div>
        </form>
      ) : null}
    </section>
  )
}

function FormReagendar({ id, dataAtual }: { id: string; dataAtual: string }) {
  return (
    <form action={reagendarVisita}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="data_atual" value={dataAtual} />
      <div className="grade">
        <label>
          Nova data
          <input name="data" type="date" required defaultValue={dataAtual} />
        </label>
      </div>
      <div className="acoes">
        <BotaoSubmit pendenteTexto="Reagendando…">Salvar data</BotaoSubmit>
      </div>
    </form>
  )
}
