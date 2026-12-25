import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const root = path.resolve(import.meta.dirname, '..')
const ler = (relativo) => fs.readFileSync(path.join(root, relativo), 'utf8')

const fundacao = ler('supabase/migrations/20261005180000_fundacao.sql').replace(
  /create extension if not exists pgcrypto;\s*/i,
  '',
)

if (/default\s+'prestador'/i.test(fundacao) || /:=\s*'prestador'/.test(fundacao)) {
  throw new Error('A migration não pode atribuir perfil prestador por padrão')
}
if (!fundacao.includes('raw_app_meta_data')) {
  throw new Error('O perfil precisa ser lido de app_metadata')
}
if (fundacao.includes("raw_user_meta_data->>'perfil'")) {
  throw new Error('O perfil não pode ser lido de user_metadata')
}
if (!fundacao.includes('perfil_explicito')) {
  throw new Error('Falta a função que só aceita admin ou prestador')
}

const db = new PGlite({ extensions: { pgcrypto } })

async function aplicar(nome, sql) {
  try {
    await db.exec(sql)
  } catch (error) {
    console.error(`Falhou em ${nome}: ${error.message}`)
    if (error.detail) console.error(error.detail)
    if (error.position) console.error(`posição ${error.position}`)
    process.exit(1)
  }
}

await aplicar('pgcrypto', 'create extension if not exists pgcrypto')
await aplicar('preparar', ler('supabase/tests/preparar.sql'))
await aplicar('fundacao', fundacao)
await aplicar('storage', ler('supabase/migrations/20261005180100_storage.sql'))
await aplicar('testes', ler('supabase/tests/fundacao.sql'))
await aplicar('cadastros', ler('supabase/migrations/20261005190000_cadastros.sql'))
await aplicar('matriz', ler('supabase/migrations/20261005210000_matriz_nome.sql'))
await aplicar('testes-cadastros', ler('supabase/tests/cadastros.sql'))
await aplicar('contratos', ler('supabase/migrations/20261005230000_contratos.sql'))
await aplicar('fim-contrato', ler('supabase/migrations/20261005240000_fim_contrato_calculado.sql'))
await aplicar('composicao', ler('supabase/migrations/20261005250000_composicao_contrato.sql'))
await aplicar('selecao', ler('supabase/migrations/20261005260000_selecao_equipamentos.sql'))
await aplicar('selecao-anon', ler('supabase/migrations/20261005261000_revoga_anon_selecao.sql'))
await aplicar('testes-contratos', ler('supabase/tests/contratos.sql'))
await aplicar('agenda', ler('supabase/migrations/20261009170000_agenda_manutencoes.sql'))
await aplicar('testes-agenda', ler('supabase/tests/agenda.sql'))
await aplicar('excluir-avulsa', ler('supabase/migrations/20261009180000_excluir_avulsa.sql'))
await aplicar('testes-exclusao-avulsa', ler('supabase/tests/exclusao-avulsa.sql'))
await aplicar('fotos-prestador', ler('supabase/migrations/20261010120000_fotos_prestador.sql'))
await aplicar('storage-fotos', ler('supabase/migrations/20261010130000_storage_fotos.sql'))
await aplicar('acesso-prestador', ler('supabase/migrations/20261010140000_acesso_prestador.sql'))
await aplicar('testes-execucao', ler('supabase/tests/execucao.sql'))
await aplicar('testes-acesso-prestador', ler('supabase/tests/acesso-prestador.sql'))
await aplicar('tratamento-ocorrencias', ler('supabase/migrations/20261014140000_tratamento_ocorrencias.sql'))
await aplicar('testes-tratamento-ocorrencias', ler('supabase/tests/tratamento-ocorrencias.sql'))
await aplicar('visitas-anteriores', ler('supabase/migrations/20261017120000_visitas_anteriores.sql'))
await aplicar('testes-visitas-anteriores', ler('supabase/tests/visitas-anteriores.sql'))
await aplicar('visitas-anteriores-numeracao', ler('supabase/migrations/20261025170000_visitas_anteriores_numeracao.sql'))
await aplicar('testes-visitas-anteriores-numeracao', ler('supabase/tests/visitas-anteriores-numeracao.sql'))
await aplicar(
  'extensions-digest',
  `create schema if not exists extensions;
   create or replace function extensions.digest(payload bytea, algorithm text)
   returns bytea language sql immutable as $$ select public.digest(payload, algorithm) $$;
   create or replace function extensions.digest(payload text, algorithm text)
   returns bytea language sql immutable as $$ select public.digest(payload, algorithm) $$;`,
)
await aplicar('confirmacao-sindico', ler('supabase/migrations/20261025180000_confirmacao_sindico.sql'))
await aplicar('testes-confirmacao-sindico', ler('supabase/tests/confirmacao-sindico.sql'))
await aplicar('comprovante-liberacao', ler('supabase/migrations/20261025190000_comprovante_liberacao.sql'))
await aplicar('testes-comprovante-liberacao', ler('supabase/tests/comprovante-liberacao.sql'))
await aplicar('link-confirmacao-sindico', ler('supabase/migrations/20261025200000_link_confirmacao_sindico.sql'))
await aplicar('testes-link-confirmacao-sindico', ler('supabase/tests/link-confirmacao-sindico.sql'))
await aplicar('destinatario-comprovante', ler('supabase/migrations/20261026130000_destinatario_comprovante.sql'))
await aplicar('testes-destinatario-comprovante', ler('supabase/tests/destinatario-comprovante.sql'))
await aplicar('encerrar-link-confirmado', ler('supabase/migrations/20261026140000_encerrar_link_confirmado.sql'))
await aplicar('testes-encerrar-link-confirmado', ler('supabase/tests/encerrar-link-confirmado.sql'))
await aplicar('envio-whatsapp-comprovante', ler('supabase/migrations/20261026150000_envio_whatsapp_comprovante.sql'))
await aplicar('testes-envio-whatsapp-comprovante', ler('supabase/tests/envio-whatsapp-comprovante.sql'))
await aplicar('acompanhamento-comprovante', ler('supabase/migrations/20261101180000_acompanhamento_comprovante.sql'))
await aplicar('testes-acompanhamento-comprovante', ler('supabase/tests/acompanhamento-comprovante.sql'))
await aplicar('confirmacao-manual', ler('supabase/migrations/20261101190000_confirmacao_manual.sql'))
await aplicar('testes-confirmacao-manual', ler('supabase/tests/confirmacao-manual.sql'))
await aplicar('biblioteca-documentos', ler('supabase/migrations/20261110213000_biblioteca_documentos.sql'))
await aplicar('testes-biblioteca-documentos', ler('supabase/tests/biblioteca-documentos.sql'))
await aplicar(
  'preparar-pessoa-sindico',
  `reset role;
insert into public.sindicos (id, condominio_id, nome, whatsapp, email, data_inicio, data_fim, ativo) values
    ('e5111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-000000000010', 'Maria Igual', '19988887777', 'maria.igual@test', date '2020-01-01', date '2020-06-01', false),
    ('e5222222-2222-4222-8222-222222222222', '00000000-0000-4000-8000-000000000011', 'Maria Igual', '19988887777', 'maria.igual@test', date '2020-01-01', date '2020-06-01', false)`,
)
await aplicar('pessoa-sindico', ler('supabase/migrations/20261122150000_pessoa_sindico.sql'))
await aplicar('testes-pessoa-sindico', ler('supabase/tests/pessoa-sindico.sql'))
await aplicar('foto-opcional-ocorrencia', ler('supabase/migrations/20261122180000_foto_opcional_ocorrencia.sql'))
await aplicar('testes-foto-opcional-ocorrencia', ler('supabase/tests/foto-opcional-ocorrencia.sql'))
await aplicar('visitas-anteriores-contrato', ler('supabase/migrations/20261124190000_visitas_anteriores_contrato.sql'))
await aplicar('testes-visitas-anteriores-saldo', ler('supabase/tests/visitas-anteriores-saldo.sql'))
await aplicar('cancelamento-somente-avulsa', ler('supabase/migrations/20261124203000_cancelamento_somente_avulsa.sql'))
await aplicar('testes-cancelamento-somente-avulsa', ler('supabase/tests/cancelamento-somente-avulsa.sql'))
await aplicar('liberacao-execucao', ler('supabase/migrations/20261124220000_liberacao_execucao.sql'))
await aplicar('testes-liberacao-execucao', ler('supabase/tests/liberacao-execucao.sql'))
await aplicar('retirada-liberacao-prestador', ler('supabase/migrations/20261124233000_retirada_liberacao_prestador.sql'))
await aplicar('testes-retirada-liberacao-prestador', ler('supabase/tests/retirada-liberacao-prestador.sql'))
await aplicar('lista-prestador-aberta', ler('supabase/migrations/20261130180000_lista_prestador_aberta.sql'))
await aplicar('testes-lista-prestador-aberta', ler('supabase/tests/lista-prestador-aberta.sql'))
await aplicar('conclusao-comprovante', ler('supabase/migrations/20261202180000_conclusao_comprovante.sql'))
await aplicar('testes-conclusao-comprovante', ler('supabase/tests/conclusao-comprovante.sql'))

await aplicar('criacao-manutencao-corretiva', ler('supabase/migrations/20261208100000_criacao_manutencao_corretiva.sql'))
await aplicar('testes-criacao-manutencao-corretiva', ler('supabase/tests/criacao-manutencao-corretiva.sql'))
await aplicar('cancelamento-administrativo', ler('supabase/migrations/20261220160000_cancelamento_administrativo.sql'))
await aplicar('testes-cancelamento-administrativo', ler('supabase/tests/cancelamento-administrativo.sql'))
await aplicar('ocorrencia-avulsa', ler('supabase/migrations/20261212180000_ocorrencia_avulsa.sql'))
await aplicar('testes-ocorrencia-avulsa', ler('supabase/tests/ocorrencia-avulsa.sql'))
await aplicar('ocorrencia-avulsa-chave', ler('supabase/migrations/20261212200000_ocorrencia_avulsa_chave.sql'))
await aplicar('testes-ocorrencia-avulsa-chave', ler('supabase/tests/ocorrencia-avulsa-chave.sql'))
await aplicar('ocorrencia-avulsa-documento', ler('supabase/migrations/20261220210000_ocorrencia_avulsa_documento.sql'))
await aplicar('testes-ocorrencia-avulsa-documento', ler('supabase/tests/ocorrencia-avulsa-documento.sql'))
await aplicar('comprovante-ocorrencias-observacoes', ler('supabase/migrations/20261225210000_comprovante_ocorrencias_observacoes.sql'))
await aplicar('testes-comprovante-ocorrencias-observacoes', ler('supabase/tests/comprovante-ocorrencias-observacoes.sql'))

const fim = await db.query("select status from public.manutencoes where id = '00000000-0000-4000-8000-000000000060'")
if (fim.rows[0]?.status !== 'realizada') {
  throw new Error('A visita 0060 deveria terminar realizada')
}

console.log('banco ok')
