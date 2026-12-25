import { mkdir, writeFile } from 'node:fs/promises'
import { prepararComprovante, type VisitaParaComprovante } from '../lib/comprovante.ts'
import { carregarRecursosComprovante, gerarPdfComprovante } from '../lib/comprovante-pdf.ts'

// Exemplos locais da correção do comprovante. Dados inventados. Não lê o banco.

const base: VisitaParaComprovante = {
  tipo: 'preventiva',
  numeroVisita: 12,
  quantidadeVisitas: 36,
  registroAnterior: false,
  status: 'realizada',
  condominio: 'Residencial Exemplo do Comprovante',
  dataEfetiva: '2026-12-25',
  prestador: 'Prestador de Laboratório',
  equipamentos: [
    { nome: 'Esteira com inclinação e tela' },
    { nome: 'Bicicleta horizontal' },
    { nome: 'Elíptico' },
  ],
}

const ocorrencia = {
  equipamento: 'Esteira com inclinação e tela',
  descricao: 'A lona apresenta desgaste irregular e ruído na partida.',
}

const observacao = 'A visita foi realizada. A esteira segue em acompanhamento da ELEVA.'

const descricaoLonga = `${'Descrição longa da ocorrência para conferir a quebra de linha e a paginação do comprovante. '.repeat(28)}Fim da descrição longa.`

const exemplos = [
  {
    arquivo: 'tmp/comprovante-correcao-1-atual.pdf',
    observacao: null as string | null,
    ocorrencias: [] as Array<{ equipamento: string; descricao: string }>,
  },
  {
    arquivo: 'tmp/comprovante-correcao-2-ocorrencias.pdf',
    observacao: null,
    ocorrencias: [ocorrencia],
  },
  {
    arquivo: 'tmp/comprovante-correcao-3-observacoes.pdf',
    observacao,
    ocorrencias: [],
  },
  {
    arquivo: 'tmp/comprovante-correcao-4-ocorrencias-observacoes.pdf',
    observacao,
    ocorrencias: [ocorrencia],
  },
  {
    arquivo: 'tmp/comprovante-correcao-5-textos-longos.pdf',
    observacao: `${observacao} ${'Complemento longo das Observações da ELEVA para ocupar o limite. '.repeat(4)}`.slice(0, 400),
    ocorrencias: [{ equipamento: ocorrencia.equipamento, descricao: descricaoLonga }],
  },
]

async function main() {
  const recursos = await carregarRecursosComprovante()
  await mkdir('tmp', { recursive: true })

  for (const exemplo of exemplos) {
    const preparado = prepararComprovante(base, exemplo.observacao, exemplo.ocorrencias)
    if (!preparado.comprovante) throw new Error(preparado.erro ?? 'O comprovante não pôde ser gerado.')
    const gerado = await gerarPdfComprovante(preparado.comprovante, recursos)
    if (!gerado.pdf) throw new Error(gerado.erro ?? 'O comprovante não pôde ser gerado.')
    await writeFile(exemplo.arquivo, gerado.pdf)
    console.log(exemplo.arquivo)
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : 'O comprovante não pôde ser gerado.')
  process.exitCode = 1
})
