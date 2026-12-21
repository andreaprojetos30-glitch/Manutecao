'use client'

import { useState, useTransition } from 'react'
import { BotaoSubmit } from '@/app/adm/componentes/BotaoSubmit'
import { CopiarLink } from '@/app/adm/prestadores/CopiarLink'
import {
  confirmarEnvioAvulsa,
  corrigirEnvioAvulsa,
  corrigirOcorrenciaAvulsa,
  editarOcorrenciaAvulsaAberta,
  emitirLinkAvulsa,
  gerarComunicadoOcorrenciaAvulsa,
  prepararEnvioAvulsa,
} from '@/app/adm/condominios/acoes-documento-avulsa'
import { dataHumana } from '@/lib/cadastros'
import { dataHoraHumana } from '@/lib/manutencoes'
import { LIMITE_OBSERVACAO_OCORRENCIA_AVULSA, textoContadorObservacao } from '@/lib/ocorrencia-avulsa'
import type { FichaOcorrenciaAvulsa } from '@/lib/ocorrencia-avulsa-dados'
import type { ResumoEnvio } from '@/lib/whatsapp-comprovante-resumo'

export function PainelOcorrenciaAvulsa({
  ficha,
  resumoEnvio,
  linkAtivo,
  confirmadoEm,
  destinatarioNome,
}: {
  ficha: FichaOcorrenciaAvulsa
  resumoEnvio: ResumoEnvio | null
  linkAtivo: boolean
  confirmadoEm: string | null
  destinatarioNome: string | null
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [aguardando, setAguardando] = useState(false)
  const [observacoes, setObservacoes] = useState(ficha.observacoes)
  const [pendente, iniciar] = useTransition()
  const envioAberto = Boolean(resumoEnvio?.historico.some((linha) => linha.classe === 'envio' && !linha.correcaoEm))

  return (
    <>
      <section className="bloco">
        <h2>Comunicado</h2>
        {ficha.caminhoPdf ? (
          <p>
            <a href={`/adm/condominios/${ficha.condominioId}/ocorrencias/${ficha.id}/pdf`}>Abrir o comunicado</a>
          </p>
        ) : (
          <p className="nota">O comunicado ainda não foi gerado.</p>
        )}
        {!ficha.fechada ? (
          <form action={gerarComunicadoOcorrenciaAvulsa}>
            <input type="hidden" name="condominio_id" value={ficha.condominioId} />
            <input type="hidden" name="ocorrencia_id" value={ficha.id} />
            <div className="acoes">
              <BotaoSubmit pendenteTexto="Gerando…">{ficha.caminhoPdf ? 'Gerar o comunicado de novo' : 'Gerar comunicado'}</BotaoSubmit>
            </div>
          </form>
        ) : null}
      </section>

      {!ficha.fechada ? (
        <section className="bloco">
          <h2>Ajuste antes do envio</h2>
          <form action={editarOcorrenciaAvulsaAberta}>
            <input type="hidden" name="condominio_id" value={ficha.condominioId} />
            <input type="hidden" name="ocorrencia_id" value={ficha.id} />
            <label>
              Data
              <input name="data" type="date" required defaultValue={ficha.data} />
            </label>
            <label className="observacao-avulsa">
              Observações
              <textarea
                name="observacoes"
                required
                rows={10}
                maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}
                value={observacoes}
                onChange={(evento) => setObservacoes(evento.target.value)}
              />
            </label>
            <p className="contador">{textoContadorObservacao(observacoes.length)}</p>
            <div className="acoes">
              <BotaoSubmit pendenteTexto="Salvando…">Salvar ajuste</BotaoSubmit>
            </div>
          </form>
        </section>
      ) : (
        <section className="bloco">
          <h2>Correção</h2>
          <p className="nota">A correção gera um novo documento. O original, as fotos, os envios e a confirmação permanecem.</p>
          <form action={corrigirOcorrenciaAvulsa}>
            <input type="hidden" name="condominio_id" value={ficha.condominioId} />
            <input type="hidden" name="ocorrencia_id" value={ficha.id} />
            <label>
              Data
              <input name="data" type="date" required defaultValue={ficha.data} />
            </label>
            <label className="observacao-avulsa">
              Observações
              <textarea
                name="observacoes"
                required
                rows={10}
                maxLength={LIMITE_OBSERVACAO_OCORRENCIA_AVULSA}
                value={observacoes}
                onChange={(evento) => setObservacoes(evento.target.value)}
              />
            </label>
            <p className="contador">{textoContadorObservacao(observacoes.length)}</p>
            <div className="acoes">
              <BotaoSubmit pendenteTexto="Corrigindo…">Registrar correção</BotaoSubmit>
            </div>
          </form>
        </section>
      )}

      <section className="bloco">
        <h2>Link do síndico</h2>
        {confirmadoEm ? (
          <p>Confirmação recebida pelo link em {dataHoraHumana(confirmadoEm)}. Este registro não autentica a identidade de quem clicou.</p>
        ) : (
          <>
            <p className="nota">O síndico abre o documento sem login e confirma o recebimento.</p>
            {destinatarioNome ? <p className="nota">Quem recebe agora: {destinatarioNome}.</p> : null}
            {erro ? <p className="aviso" role="alert">{erro}</p> : null}
            {url ? (
              <div>
                <p className="link-gerado">{url}</p>
                <CopiarLink url={url} />
              </div>
            ) : null}
            {ficha.caminhoPdf && !confirmadoEm ? (
              <div className="acoes">
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() =>
                    iniciar(async () => {
                      setErro(null)
                      const resultado = await emitirLinkAvulsa(ficha.id, ficha.condominioId)
                      if ('url' in resultado) {
                        setUrl(resultado.url)
                        return
                      }
                      if ('erro' in resultado) {
                        setErro(resultado.erro)
                        return
                      }
                      setErro('Não foi possível gerar o link.')
                    })
                  }
                >
                  {pendente ? 'Gerando…' : linkAtivo ? 'Gerar outro link' : 'Gerar link'}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>

      <section className="bloco">
        <h2>Envio pelo WhatsApp</h2>
        {resumoEnvio?.historico.length ? (
          <ul className="historico">
            {resumoEnvio.historico.map((linha) => (
              <li key={linha.id}>
                <div>
                  <strong>{linha.classe === 'lembrete' ? 'Lembrete registrado' : linha.classe === 'correcao' ? 'Correção registrada' : 'Envio registrado'}</strong>
                  <span className="meta">{dataHoraHumana(linha.registradoEm)} · {linha.responsavel}</span>
                </div>
                {(linha.classe === 'envio' || linha.classe === 'lembrete') && !linha.correcaoEm ? (
                  <form action={corrigirEnvioAvulsa}>
                    <input type="hidden" name="condominio_id" value={ficha.condominioId} />
                    <input type="hidden" name="ocorrencia_id" value={ficha.id} />
                    <input type="hidden" name="referencia_id" value={linha.id} />
                    <BotaoSubmit secundario pendenteTexto="Corrigindo…">Corrigir este registro</BotaoSubmit>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="nota">Abrir o WhatsApp não registra o envio. Depois de enviar a mensagem, confirme aqui.</p>
        {mensagem ? (
          <div>
            <p className="nota">Mensagem de conferência. O WhatsApp não será aberto.</p>
            {mensagem.split('\n').map((trecho, indice) => (
              <p key={indice}>{trecho || '\u00a0'}</p>
            ))}
          </div>
        ) : null}
        {resumoEnvio?.podePreparar || aguardando ? (
          <div className="acoes">
            {resumoEnvio?.podePreparar ? (
              <button
                type="button"
                disabled={pendente}
                onClick={() =>
                  iniciar(async () => {
                    setErro(null)
                    const resultado = await prepararEnvioAvulsa(ficha.id)
                    if ('erro' in resultado) {
                      setErro(resultado.erro)
                      setAguardando(false)
                      return
                    }
                    if (resultado.modo === 'laboratorio') {
                      setMensagem(resultado.mensagem)
                      setAguardando(true)
                      return
                    }
                    if (resultado.modo === 'abrir' && resultado.destino.startsWith('https://wa.me/')) {
                      window.open(resultado.destino, '_blank', 'noopener,noreferrer')
                      setMensagem(null)
                      setAguardando(true)
                      return
                    }
                    setErro('Não foi possível preparar a mensagem.')
                  })
                }
              >
                {pendente ? 'Preparando…' : envioAberto ? 'Enviar lembrete' : 'Enviar pelo WhatsApp'}
              </button>
            ) : null}
            {aguardando ? (
              <form action={confirmarEnvioAvulsa}>
                <input type="hidden" name="condominio_id" value={ficha.condominioId} />
                <input type="hidden" name="ocorrencia_id" value={ficha.id} />
                <BotaoSubmit pendenteTexto="Registrando…">{envioAberto ? 'Confirmar lembrete' : 'Confirmar envio'}</BotaoSubmit>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="bloco">
        <h2>Histórico</h2>
        <ul className="historico">
          {ficha.documentos.map((documento) => (
            <li key={documento.ordem}>
              <div>
                <strong>{documento.classe === 'correcao' ? 'Correção' : 'Documento original'}</strong>
                <span className="meta">{dataHumana(documento.data)} · {dataHoraHumana(documento.emitidoEm)}</span>
              </div>
              {documento.caminho ? (
                <a className="botao botao-secundario" href={`/adm/condominios/${ficha.condominioId}/ocorrencias/${ficha.id}/pdf?ordem=${documento.ordem}`}>
                  Abrir documento
                </a>
              ) : null}
            </li>
          ))}
        </ul>
        {ficha.confirmacoes.map((item) => (
          <p key={item.confirmadoEm} className="nota">
            Confirmação de {item.destinatarioNome} em {dataHoraHumana(item.confirmadoEm)}.
          </p>
        ))}
      </section>
    </>
  )
}
