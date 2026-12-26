# ELEVA MANUTENÇÃO

## Documento Mestre — MVP concluído

**Versão:** 1.33
**Status:** Publicada em 26 de dezembro de 2026, no commit `d387668` da branch `production`. A correção do comprovante PDF está no ar. A `main` permanece em `8c9d210`. A Vercel acompanha somente `production`. Nenhuma publicação segue sem o build completo de produção aprovado. Operação oficial desde 2 de dezembro de 2026. O contrato 2026-005 — Marinas Praia Flat foi regularizado conforme a seção 45. Em 26 de dezembro de 2026, a Andrea atualizou o comprovante real da visita 12/36 do Residencial João Faustino Monteiro; o original permanece no histórico, conforme a seção 51. O envio desse comprovante ao síndico permanece pendência operacional. A reorganização visual da ficha de manutenção do ADM fica registrada como melhoria futura, ainda sem execução. Esta etapa está encerrada.
**Empresa:** ELEVA

## 1. Instrução principal

Leia este documento integralmente antes de desenvolver. Ele é a fonte de
verdade das regras de negócio do ELEVA Manutenção.

- Não alterar regras definidas.
- Não inventar regras de negócio.
- Se houver decisão de negócio realmente não especificada, parar e
  perguntar.
- Decisões técnicas podem ser tomadas desde que não alterem o
  comportamento do produto.
- Desenvolver e validar por fases.
- Priorizar simplicidade, confiabilidade, mobile e baixo retrabalho.
- Todo o projeto segue a identidade visual da ELEVA, definida na seção 5.
- Nunca exibir IDs técnicos ao usuário.
- Nenhuma navegação pode criar registros vazios; registros só existem
  após salvamento válido ou automação intencional.
- Nenhuma publicação pode ser realizada sem a aprovação prévia do build
  completo de produção. O comando é `npm run build`. Se o build falhar,
  o envio à branch `production` e o deploy na Vercel ficam interrompidos.
  Não desligar a verificação de tipos e não usar `any` nem `ts-ignore`
  para contornar o erro.

## 2. Visão do produto

O ELEVA Manutenção é o sistema operacional da ELEVA para administrar
manutenção de equipamentos de academias em condomínios e outros
clientes.

Princípio: **mais simples que planilha, mais organizado que WhatsApp e
mais confiável que a memória.**

O prestador registra fatos. A ELEVA interpreta, administra e se comunica
com o cliente.

## 3. Escopo do MVP

O MVP deve permitir:

1. cadastrar condomínios/clientes e síndicos;
2. manter histórico de síndicos/contatos;
3. cadastrar prestadores e matriz de equipamentos;
4. cadastrar contratos e equipamentos por contrato;
5. gerar visitas mensais automaticamente;
6. cadastrar manutenção avulsa;
7. reagendar individualmente qualquer visita já criada, preservando
   histórico e sem mover as seguintes;
8. executar visita pelo celular;
9. marcar cada equipamento como OK ou Ocorrência;
10. registrar ocorrência com resolução no local, descrição e foto;
11. finalizar somente quando todos os equipamentos forem tratados;
12. encaminhar pendências ao ADM;
13. controlar orçamento, retorno e comunicação;
14. gerar PDF simples como evidência de execução contratual;
15. manter histórico operacional;
16. oferecer dashboard administrativo enxuto.

## 4. Perfis

Não há autocadastro público. O ADM cria ou libera o usuário já com perfil
explícito: `admin` ou `prestador`. O sistema não atribui perfil
automaticamente. Usuário sem um desses dois perfis, ou inativo, não
acessa as áreas operacionais.

### ADM ELEVA

Acesso operacional completo: cadastros, contratos, agenda,
reagendamento, ocorrências, orçamento, retorno, classificação, textos,
comunicação, relatórios, correções e histórico.

### Prestador

Vê apenas visitas atribuídas. Em cada equipamento escolhe somente **OK**
ou **Ocorrência**. Na ocorrência informa apenas:

- Resolvida no local? Sim/Não
- Descrição do que encontrou
- Foto

Os três campos são obrigatórios. Sem eles, a ocorrência não é salva.

Não decide cobertura contratual, orçamento, retorno, classificação,
texto ao síndico, envio ao síndico ou status administrativo.

### Síndico

Sem login no MVP. Recebe comunicação e relatório pela ELEVA.

## 5. UX obrigatória

Mobile-first; poucos cliques; linguagem clara; labels amigáveis; nenhuma
exibição de UUID/ID; busca por nome/cidade/bairro; telas simples; mínimo
de decisões para prestador; campos administrativos invisíveis ao
prestador; cancelar formulário não persiste nada; nenhum clique cria
ocorrência vazia.

### Identidade visual

Todo o projeto segue a identidade visual da ELEVA. Telas do prestador e
do ADM, login, PDF, estados vazios, mensagens e qualquer peça gerada
pelo sistema usam a mesma marca. Não criar paleta, tipografia ou
logotipo próprios, e não deixar a identidade para refinar depois.

| Token | Uso |
|---|---|
| `#1e3a2b` | verde da marca: títulos, ações principais, faixas |
| `#b08d57` | dourado da marca; apoio em `#d4bc8a` e `#8d7044` |
| `#f3f0ea` | fundo |
| Cormorant Garamond | títulos e wordmark ELEVA |
| Outfit | rótulos, textos e interface |

Verde e dourado prevalecem. Cores de estado (erro, sucesso, alerta)
existem só para feedback e não substituem a marca. O logo da ELEVA
aparece no acesso e no PDF.

## 6. Modelo de dados

Preferência: Supabase/PostgreSQL. Usar UUIDs internamente.

### usuarios

id, nome, email, telefone, perfil(`admin` | `prestador` | nulo), ativo,
created_at, updated_at.

Perfil nulo significa conta ainda não liberada. Não usar nulo como
sinônimo de prestador.

### condominios

id, nome, cep, endereco, numero(opcional), complemento, bairro, cidade,
estado, quantidade_unidades, ativo, observacoes, timestamps.

Ao informar um CEP válido, a tela preenche logradouro, bairro, cidade e
UF quando o serviço devolver esses dados. Número e complemento continuam
manuais e podem ficar vazios. Depois do preenchimento, o ADM pode
corrigir qualquer campo. CEP inválido, CEP não encontrado ou serviço
indisponível mostram um aviso e não impedem o cadastro manual. A busca
de condomínios continua por nome, cidade e bairro.

### sindicos

id, condominio_id, nome, whatsapp, email, data_inicio, data_fim, ativo,
timestamps. Não sobrescrever histórico na troca. No máximo um síndico
ativo por condomínio.

### prestadores

id, usuario_id(opcional), nome, whatsapp obrigatório, email, ativo,
observacoes, timestamps.

Na interface, o acesso ao aplicativo é Sim ou Não. O padrão é Não. Não
cadastra o prestador sem login. Sim libera o acesso a partir do e-mail,
sempre com perfil exclusivamente `prestador`, sem mostrar identificador,
metadado ou qualquer outro conceito técnico. A ELEVA envia um link de
ativação, de uso único e com prazo. No celular, o prestador ativa o
acesso e escolhe um PIN numérico de exatamente 3 dígitos. A sessão do
Supabase permanece no aparelho. O PIN só desbloqueia essa sessão: não
substitui a autenticação e não é aceito sozinho pelo servidor. A ELEVA
não vê o PIN. Tentativas repetidas pausam o desbloqueio e, se continuarem,
exigem nova ativação. O ADM pode revogar o acesso ou pedir nova ativação
sem conhecer o PIN. Trocar para Não remove o login. Não enfraquecer RLS
nem autenticação para simplificar essa tela. O prestador autenticado
continua vendo só o que o perfil Prestador permite.

O prestador pode colocar Minhas Manutenções na tela inicial do celular.
O atalho abre `/prestador` no mesmo navegador em que o acesso foi ativado.
Não é um aplicativo instalado. A orientação aparece depois do PIN e pode
ser dispensada naquele aparelho; o link Colocar na tela inicial continua
disponível. A ativação feita dentro do WhatsApp não vale para o atalho:
o link precisa ser aberto no Chrome ou no Safari antes de ser usado. Se
o atalho abrir um navegador sem a sessão desse aparelho, o prestador pede
um novo link à ELEVA. O PIN de três números e o prazo de desbloqueio
permanecem.

### equipamentos_matriz

id, nome, ativo. A interface mostra somente o nome do equipamento e
ativo/inativo. Não é ficha técnica: categoria, fabricante, modelo e
observações não aparecem e não devem voltar à tela. Se essas colunas
ainda existirem no banco por causa da migration já aplicada, ficam sem
uso e sem apagar dados antigos. Informações de um equipamento dentro de
um condomínio ficam em equipamentos do contrato, não na matriz.

A tela Equipamentos mostra a matriz inteira, em ordem alfabética pelo
nome, sem teto fixo de poucos itens. O padrão é Todos. Há busca pelo
nome e filtro Ativos, Inativos ou Todos. O total fica visível, por
exemplo “32 equipamentos”. Cada item tem Editar e Ativar/Inativar, para
o ADM ver, localizar e administrar sem abrir a ficha só para consultar
ou mudar a situação. No celular a lista é vertical. No desktop ela usa
a largura em colunas. Se a quantidade crescer, o restante entra por
carregamento progressivo, com o total sempre visível. Não exibir
categoria, fabricante, modelo, observações nem IDs.

### contratos

id, numero_contrato amigável, condominio_id, tipo(`mensal`),
data_inicio_contrato, data_fim_contrato, data_inicio_manutencao,
quantidade_visitas, visitas_anteriores, prestador_padrao_id(opcional),
status(`ativo` | `encerrado` | `cancelado`), observacoes, timestamps.

Nas telas administrativas, a identificação do contrato é o número
amigável seguido do nome do condomínio, com um espaço entre eles:
`2026-001 Nome do condomínio`. A palavra Contrato não entra nessa
identificação, nem parênteses ou outro separador. O valor gravado em
`numero_contrato` continua sendo só o número. A busca da lista de
contratos encontra o número, o nome do condomínio e a identificação
completa.

No MVP todo contrato é mensal. Não existe tipo `avulso`. Duração
configurável; cenários comuns 12/36/48 meses. `data_inicio_contrato` é
o início da vigência. `data_inicio_manutencao` é a referência das
visitas. `data_fim_contrato` é obrigatório e calculado: a data da
última visita mensal. O ADM não informa essa data.

### equipamentos_contrato

id, contrato_id, equipamento_matriz_id, identificacao opcional, ativo,
observacoes, timestamps. A composição atual são os registros ativos.
`data_entrada` e `data_saida` podem continuar no banco por
compatibilidade e não participam da operação do MVP. O equipamento
pertence ao contrato e não é recriado por visita.

O ADM inclui os equipamentos em lote, a partir dos itens ativos da
matriz. A tela lista a matriz inteira, em ordem alfabética, com busca
pelo nome, um checkbox por equipamento e a quantidade daquele tipo. A
quantidade padrão é 1. Marcar Esteira com quantidade 3 cria três
unidades de Esteira, sem repetir a inclusão. Não há amostra fixa nem
limite de três itens. Equipamento inativo da matriz não entra em
seleção nova; o que já estiver no contrato permanece até ser retirado.

O nome de cada unidade vem sempre da matriz. A identificação individual
é opcional, nasce vazia e não é preenchida com 01, 02 nem com o texto
“sem identificação”. Se o ADM quiser, informa depois uma identificação
para aquela unidade, por exemplo 01 ou outro texto curto. Na composição,
a identificação aparece ao lado do nome somente quando existir. O ADM
pode editar a identificação, retirar a unidade ou adicionar outros
equipamentos.

### manutencoes

id, condominio_id, contrato_id, numero_visita, data_programada_original,
data_programada_atual, data_realizada, prestador_id,
execucao_liberada_em, execucao_liberada_por,
tipo(`preventiva` | `corretiva` | `corretiva_complementar` | `avulsa`),
origem(`automatica` | `manual`), status, finalizada_em, finalizada_por,
observacoes_administrativas, pdf_url, ocorrencia_origem_id, timestamps.

- `condominio_id` é obrigatório.
- `preventiva`: exige contrato e `numero_visita`. Exibe Visita X/Y,
  com Y = `quantidade_visitas`. O número é a posição permanente no
  contrato. Reagendamento não muda esse número.
- `corretiva`: exige contrato, sem numeração X/Y. Não consome visita
  preventiva.
- `corretiva_complementar`: exige `ocorrencia_origem_id`, sem numeração
  X/Y. O histórico parte da ocorrência e encontra os retornos. Não
  consome visita preventiva.
- `avulsa`: sem contrato, sem `numero_visita` e sem ocorrência de
  origem. É uma visita criada pelo ADM para um condomínio. Não consome
  visita preventiva.
- `visitas_anteriores`, no contrato, conta as preventivas feitas antes
  do sistema. Entra na numeração e no saldo. Não gera linha de
  manutenção.
- `registro_anterior`, na manutenção, marca registro antigo do modelo
  anterior. Contrato novo não usa essa marca. Não é execução do
  prestador.

Status da visita:

- `programada` enquanto nenhum OK e nenhuma ocorrência tiverem sido
  registrados. Abrir ou visualizar a visita não muda o status.
- `em_execucao` no primeiro OK ou na primeira ocorrência registrada.
- Ao finalizar, tudo OK ou somente ocorrências resolvidas no local vira
  `realizada`.
- Ao finalizar, pelo menos uma ocorrência não resolvida vira
  `aguardando_administracao`. A visita permanece nesse status até o ADM
  liberar o comprovante, com as Observações da ELEVA obrigatórias.
- A liberação do comprovante passa essa visita para `realizada`,
  qualquer que seja a situação da ocorrência. A ocorrência continua
  aberta até a ELEVA resolvê-la.
- `cancelada` somente pelo ADM. Na manutenção avulsa, o fluxo já
  existente permanece: só enquanto ela não estiver realizada,
  aguardando administração ou cancelada. Preventiva e corretiva podem
  ser canceladas pelo ADM, inclusive depois de realizadas e liberadas,
  com justificativa obrigatória. O retorno complementar não é
  cancelado. O registro anterior também não é cancelado.

### historico_reagendamentos

id, manutencao_id, data_anterior, nova_data, alterado_por,
motivo(opcional), created_at.

### itens_manutencao

id, manutencao_id, equipamento_contrato_id, equipamento_matriz_id,
nome_identificacao, resultado(`pendente` | `ok` | `ocorrencia`),
registrado_por, registrado_em, observacao(opcional).

Visita de contrato aponta `equipamento_contrato_id`. Visita avulsa
aponta `equipamento_matriz_id` e o nome daquela execução. Unicidade: no
máximo um item principal por equipamento por manutenção.

### ocorrencias

id, item_manutencao_id, resolvida_no_local, descricao_original,
foto_url, necessita_orcamento, necessita_retorno, classificacao_interna,
descricao_padronizada, texto_para_sindico, enviar_para_sindico,
status_ocorrencia, observacoes_administrativas, data_registro,
timestamps.

`resolvida_no_local`, `descricao_original` e `foto_url` são obrigatórios
e são as únicas entradas do prestador. A foto é obrigatória em toda
ocorrência, resolvida no local ou não.

`necessita_orcamento` e `necessita_retorno` são Sim/Não definidos pelo
ADM.

Status permitidos: `aberta`, `em_analise`, `aguardando_orcamento`,
`aguardando_aprovacao`, `aguardando_execucao`, `retorno_programado`,
`aguardando_retorno`, `resolvida`, `encerrada`. A ocorrência não precisa
passar por todos. Nasce `resolvida` quando foi resolvida no local, e
`aberta` quando não foi. Na Fase 5A o ADM escolhe, dentro da própria
manutenção: Em análise, Aguardando orçamento, Aguardando aprovação do
condomínio, Aguardando execução, Retorno técnico programado ou
Resolvida. Essa situação não substitui o status da visita. A visita
só passa de aguardando administração para realizada quando o comprovante
é liberado.

Classificações previstas, apenas informativas: Contratual; Corretiva;
Corretiva complementar/retorno; Corretiva fora de contrato/com custo.
Não disparam automação no MVP.

## 7. Contratos e agenda

### Mensal

ADM informa **Data de Início da Manutenção**, **quantidade de visitas**
e **visitas realizadas anteriormente**. A quantidade anterior começa em
zero. O sistema gera a programação mensal automática só das visitas que
ainda faltam, a partir da data de início da manutenção. A quantidade
contratada continua definindo a última visita e o fim do contrato.

`data_fim_contrato` não é digitado. É a data da última visita dessa
programação, calculada com a mesma regra das visitas mensais. No
formulário, o valor aparece na hora e muda se o ADM alterar o início da
manutenção ou a quantidade, para conferência antes de salvar e antes de
gerar a programação.

Exemplo: início da manutenção em 14/10/2026 e 12 visitas. A programação
vai de 14/10/2026 até 14/09/2027. O fim do contrato fica em 14/09/2027.

`data_inicio_contrato` é o início da vigência contratual. Não gera as
visitas e não define o fim. O fim vem da programação de manutenção.

Depois que a programação foi gerada, o condomínio, o início da
manutenção, a quantidade e as visitas anteriores permanecem. O fim
permanece junto, porque depende do início da manutenção e da quantidade.
A retirada de visitas ainda intactas é o único modo de aumentar as
visitas anteriores.

### Contrato já em andamento

A numeração é a posição permanente da preventiva no contrato. O ADM
informa, no cadastro, quantas visitas já ocorreram antes do sistema. O
valor começa em zero, fica gravado no contrato e atravessa os
equipamentos até a geração. Não há campo para ajustar a data de cada
visita no cadastro.

O calendário continua mensal a partir do início da manutenção: a visita
N cai no mês N. Visitas anteriores entram na contagem e não criam
manutenção, checklist, foto, ocorrência nem comprovante. A programação
criada começa na visita seguinte, na data mensal original.

Exemplo: 36 visitas contratadas e 23 anteriores. A programação cria 13
manutenções, da visita 24/36 à 36/36. A visita 24 fica na data mensal
da 24ª posição. O fim do contrato continua sendo a data da visita 36.
Contrato novo, com zero anteriores, nasce da visita 1 até a última.

O resumo da ficha mostra:

- total de visitas contratadas;
- visitas realizadas anteriormente;
- visitas realizadas pelo sistema;
- visitas restantes;
- próxima visita.

Realizada pelo sistema é a preventiva concluída no aplicativo, com
status `realizada` ou `aguardando_administracao`. A passagem de
aguardando administração para realizada, na liberação do comprovante,
não altera essa contagem nem a numeração da visita. Restante é a
preventiva ainda `programada` ou `em_execucao`. A próxima é a de menor
número entre as restantes, com a data atual daquela visita. Antes da
geração, as restantes são as que serão programadas e a próxima usa a
data mensal. A preventiva cancelada fica fora das realizadas e das
restantes e não libera número novo. A numeração das demais visitas
permanece. Avulsa, corretiva e retorno técnico não consomem o saldo.

Depois da programação, a quantidade anterior só aumenta pela retirada
de visitas iniciais ainda intactas. A retirada informa quantas saem
agora e soma esse número ao que já está gravado. Não conta de novo as
que já estavam fora da agenda. Pelo menos uma visita permanece. Visita
iniciada, reagendada, com execução, ocorrência ou comprovante não sai.
A numeração e as datas das que ficam não mudam.

Um ajuste de data não se faz no contrato. O ADM reagenda a visita
individualmente em Manutenções. O histórico guarda a data anterior e o
histórico já existente da visita permanece. As demais visitas, a
numeração, as visitas anteriores e a quantidade contratada permanecem.
Reagendar não cancela e não retira a visita da agenda.

O prestador não vê visita anterior: ela não tem ficha. A execução feita
no aplicativo continua distinta, com checklist, finalização e data do
dia em que foi concluída.

Para dia inexistente em determinado mês, usar o último dia válido
daquele mês. Se a última visita cair nesse dia, o fim do contrato usa
o mesmo dia.

### Alteração de data

ADM pode alterar individualmente a data de qualquer visita ainda
`programada`, inclusive futura ou atrasada. Visita em execução,
realizada, aguardando administração ou cancelada não muda de data.
**Alterar uma visita nunca altera automaticamente as seguintes.** Toda
mudança gera histórico com a data anterior, a nova data, o usuário
responsável e o momento da alteração. O prestador não reagenda.

A agenda do ADM lista as visitas, com condomínio, data, prestador,
identificação da visita e status. Há busca por condomínio e filtros por
data, prestador e status. Visita programada com data anterior a hoje
aparece como atrasada. A visita programada também mostra, de forma
discreta, Liberada ao prestador ou Não liberada. Essa marca não substitui
o status, não entra nos filtros e não altera a ordem por prioridade.
Abrir a visita não muda o status.

### Avulsa

Não existe contrato avulso. A manutenção avulsa é uma visita criada
manualmente pelo ADM para um condomínio, com data, prestador e
equipamentos ativos da matriz selecionados para aquela execução. Não
depende de equipamentos já vinculados a um contrato.

Não usa numeração Visita X/Y. Na interface e no PDF o rótulo é
**Manutenção Avulsa** mais a data. A data pode ser alterada depois, com
o mesmo histórico, e essa alteração não mexe na programação preventiva.

Avulsa cadastrada por engano pode ser excluída somente pelo ADM, e
somente enquanto estiver `programada`, sem registro de execução e sem
ocorrência. A tela pede confirmação. A exclusão remove a visita e os
registros preparatórios ligados a ela, como itens ainda pendentes e o
histórico de reagendamento daquela visita. A auditoria guarda o
responsável, a data e hora e a identificação da visita, no formato
Manutenção Avulsa mais a data. Essa exclusão não altera as outras
visitas nem a programação dos contratos.

Visita já iniciada, realizada, aguardando administração ou cancelada não
é apagada. Manutenção preventiva do contrato não pode ser excluída
individualmente. A data da preventiva programada só muda pelo
reagendamento, que preserva a numeração, o saldo contratual e o
histórico.

O cancelamento da manutenção avulsa permanece no fluxo já existente, e
somente enquanto ela não estiver realizada, aguardando administração ou
já cancelada. O ADM confirma na tela. A visita permanece gravada, com o
histórico, e o status passa a `cancelada`. Essa operação não altera a
programação nem o saldo de nenhum contrato.

O ADM também cancela preventiva e corretiva na ficha, inclusive quando
já realizadas e liberadas. A tela pede confirmação, identifica a
manutenção, avisa que o histórico será preservado e exige justificativa.
O banco grava status `cancelada`, data, hora, ADM responsável e
justificativa. Não há exclusão definitiva. A manutenção cancelada sai
das pendências, não aceita novo preenchimento e não entra nas contagens
de execução nem nos indicadores contratuais. A numeração e a
programação das demais visitas permanecem. Cancelar corretiva não mexe
na contagem das preventivas. Comprovante já gerado permanece,
identificado como invalidado na ficha e no acesso público. Novas
confirmações do síndico ficam impedidas. Confirmações anteriores,
inclusive manuais, permanecem. Ocorrências vinculadas e seus status
permanecem, sem encerramento automático. Cancelamento duplicado é
recusado. Outras manutenções não mudam. Retorno complementar não entra
neste fluxo.

A retirada de visitas intactas, usada para contabilizar manutenções
feitas antes da implantação, continua sendo outra operação. Ela soma a
quantidade no contrato e tira da agenda as visitas ainda intactas. Não
grava status `cancelada` e não se confunde com o cancelamento.

## 8. Itens da visita

A composição do contrato é a lista atual de equipamentos ativos. Na
geração da programação, cada visita preventiva recebe essa composição.
A geração não se repete e não muda porque a composição mudou.

Depois da programação, alterar a composição não recria a agenda e não
altera datas.

- Visitas `realizada`, `em_execucao`, `aguardando_administracao` e
  `cancelada` não mudam.
- Visita `programada` com data anterior a hoje não muda.
- Visita `programada` de hoje em diante recebe a composição atual.
  Equipamento novo entra como pendente. Equipamento retirado sai quando
  o item ainda está pendente. A identificação nova acompanha só essas
  visitas.
- O histórico das demais visitas conserva o equipamento e o nome que
  já tinha.

Retirar um equipamento que já consta em visita protegida inativa o
vínculo e preserva esses itens. Retirar um equipamento que só está em
visitas futuras programadas, ou que ainda não entrou em visita, exclui
o vínculo.

Antes da programação, o ADM adiciona e retira equipamentos sem criar
visitas. A inclusão é a seleção em lote descrita em equipamentos do
contrato: checkbox, quantidade e identificação opcional. O nome exibido
é o da matriz.

Garantir ausência de duplicidade. Navegação nunca gera registro vazio.

Na avulsa, os itens são os equipamentos que o ADM selecionou para aquela
execução, a partir da matriz, com nome de identificação.

## 9. Fluxo do prestador

Tela inicial: visitas liberadas de hoje, próximas e atrasadas, e as que
estão em execução, com condomínio, data, identificação da visita, tipo
e situação. Preventiva mostra Visita X/Y. Avulsa mostra Manutenção
Avulsa e a data. Visita feita antes do sistema não tem ficha e não
aparece para o prestador.

Ao abrir visita: condomínio, data, identificação da visita, lista
completa dos equipamentos e contador de progresso. Abrir a visita não
muda o status.

Cada equipamento começa Pendente e recebe:

- **OK**: registra usuário/data/hora.
- **Ocorrência**: formulário com Resolvida no local?, Descrição e Foto,
  todos obrigatórios. Sem os três, nada é salvo.

O sistema vincula automaticamente manutenção, item, equipamento,
contrato quando houver, condomínio e prestador. O prestador não
seleciona vínculos.

A área do prestador se chama **Minhas Manutenções**. Ele vê somente as
visitas atribuídas a ele, já liberadas para execução e ainda em aberto:
programadas, inclusive atrasadas, e em execução, sem limite de três
registros. Não há seção de histórico nessa tela. Realizadas, aguardando
administração e canceladas não aparecem na listagem nem no endereço
direto. A consulta do celular, o servidor e a permissão de leitura no
banco recusam essas fichas. Itens, ocorrências e fotos dessas visitas
acompanham a mesma leitura. O ADM continua vendo o histórico completo,
com status, saldo, comprovante, ocorrência e confirmação do síndico.
Quando não há manutenção pendente, a tela informa: “Nenhuma manutenção
pendente. As próximas manutenções aparecerão aqui após a liberação da
administração ELEVA.” Cada visita em aberto mostra condomínio, data,
tipo, Visita X/Y quando for contratual, status e quantidade de
equipamentos. Avulsa aparece como Manutenção Avulsa e a data, sem
numeração.

A programação não libera a execução. Preventiva contratual, avulsa,
corretiva e retorno técnico nascem sem liberação para o prestador. O
ADM continua vendo toda a programação. Na ficha da manutenção, o botão
**Liberar execução** libera só aquela visita para o celular do prestador
atribuído. Sem essa liberação, ela não aparece em Minhas Manutenções e
não pode ser executada. Enquanto a visita permanece `programada`, o ADM
pode **Retirar liberação**. A visita some na hora das consultas do
prestador e não aceita acesso direto nem execução. Depois que a execução
começou, a liberação não sai.

Na mesma ficha, e só enquanto a visita está `programada`, o ADM pode
trocar o prestador daquela manutenção. A troca não altera o prestador
padrão do contrato nem as outras visitas. Se a visita estava liberada,
a liberação anterior sai sozinha e o novo prestador só a recebe depois
de nova autorização.

Cada liberação, retirada e troca fica no histórico da ficha, com o
responsável, a data e o horário. Um registro novo não apaga os
anteriores. Visita em execução e já liberada permanece na lista do
prestador. Visita encerrada sai dessa lista e do acesso direto; o
registro permanece no ADM.

A lista pode ser atualizada sem bloquear o celular e sem novo login. O
botão **Atualizar** busca de novo as visitas atribuídas ao prestador. A
mesma busca ocorre quando ele volta a Minhas Manutenções ou reabre o
aplicativo. A sessão autenticada permanece. OK, ocorrência, correção e
finalização não mudam.

Abrir a visita não muda o status. O primeiro OK ou a primeira ocorrência
salva passa a visita para `em_execucao`. O progresso fica visível, por
exemplo “4 de 6 equipamentos verificados”, com o texto Pendente, OK ou
Ocorrência em cada equipamento. A identificação individual aparece
junto do nome quando existir.

Antes da finalização, o prestador pode corrigir: trocar OK por
ocorrência, voltar para OK, alterar descrição, foto ou a resposta de
resolvida no local. A correção não duplica o item nem a ocorrência.
A finalização continua gravando o status, a data e, quando a visita não
tem pendência, o comprovante. Pendência não resolvida continua indo
para aguardando administração, e o comprovante continua esperando a
Observações da ELEVA. Esses passos acontecem antes de a ficha sair do celular.
Em seguida o prestador vê a confirmação de conclusão e volta para
Minhas Manutenções. Sem as Observações da ELEVA, a visita permanece aguardando
administração. Quando o ADM libera o comprovante, a visita passa a
realizada e a ocorrência permanece com a ELEVA até a resolução.
Depois de finalizada, cancelada ou aguardando administração, o prestador
não abre e não edita a ficha.

A ocorrência só nasce ao salvar descrição, foto e Resolvida no local.
Cancelar o formulário não grava nada. Foto é obrigatória e fica no
bucket privado `fotos`. Resolvida no local permanece no histórico
interno, sem pendência para o síndico. Não resolvida fica `aberta` para
a ELEVA, sem orçamento, classificação ou mensagem ao síndico. Essas
decisões continuam com o ADM.

Prestador inativo ou sem acesso não executa. Ele não reagenda, não
cancela, não altera equipamento de contrato e não vê visita de outro
prestador.

## 10. Finalização

**Finalizar manutenção** pede confirmação. Só conclui quando todos os
equipamentos estiverem OK ou Ocorrência. Se faltar verificação, a
mensagem informa quantos equipamentos ainda faltam. Uma segunda
finalização não é aceita. Ao finalizar, registrar data/hora/usuário e
bloquear edição normal pelo prestador.

- Tudo OK, ou ocorrências somente resolvidas no local: status
  `realizada`.
- Pelo menos uma ocorrência não resolvida: status
  `aguardando_administracao` e a pendência segue para o ADM.
- Sem as Observações da ELEVA, o comprovante não sai e a visita continua
  aguardando administração.
- Com as Observações da ELEVA, a liberação do comprovante passa a visita para
  `realizada`. A situação da ocorrência não muda com essa passagem.

ADM pode corrigir com rastreabilidade. Cancelar a visita é ação
exclusiva do ADM.

## 11. Ocorrências

### Resolvida no local

Nasce com status `resolvida`. Permanece no histórico interno. Não
aparece ao síndico como pendência/ocorrência externa. No PDF, o
equipamento pode constar como verificado/concluído.

### Não resolvida

Nasce com status `aberta`. O tratamento acontece na tela da manutenção
em que a ocorrência foi registrada. Não há tela independente de
ocorrências. O ADM consulta a descrição e a foto originais, registra
observação ou providência, escolhe a situação e, ao resolver, registra
a solução. O registro do prestador não é alterado. Cada movimentação
fica no histórico da ocorrência, com data, hora, responsável, situação
anterior e nova quando houver mudança, e o texto registrado. O histórico
não pode ser apagado. A manutenção finalizada pelo prestador permanece
como registro, mesmo com o acompanhamento ainda aberto.

Classificação interna, descrição padronizada e texto ao síndico continuam
previstos e não fazem parte desta entrega. Não disparam automação.

## 12. Retorno

Segunda ida para resolver ocorrência não é nova preventiva mensal. Na
própria ocorrência, o ADM programa um retorno `corretiva_complementar`,
com `ocorrencia_origem_id`, a data e o prestador. O retorno usa o mesmo
condomínio e o mesmo equipamento, não recebe número de visita preventiva
e não altera as outras datas do contrato. A execução pelo prestador é a
já existente. A consulta da ocorrência mostra os retornos ligados a ela.
Enquanto houver retorno programado ou em execução, não se cria outro.

## 13. Orçamento

Decisão administrativa. `necessita_orcamento` é Sim/Não definido pelo
ADM. Aprovação externa pode ser registrada pelo ADM. Não criar módulo
financeiro completo sem nova definição.

## 14. Síndico

Sem portal no MVP. ADM decide comunicação, texto, orçamento e relatório.
O comprovante liberado pode ser encaminhado manualmente pelo WhatsApp ao
destinatário ativo do condomínio. Abrir o WhatsApp não registra o envio:
o ADM confirma o envio ou o lembrete. O lembrete usa texto próprio e
informa que o comprovante continua aguardando confirmação, sem parecer
um novo envio. A correção é individual de cada envio ou lembrete e
preserva o histórico integral. Integração automática de WhatsApp ou
e-mail continua fora do MVP.

## 15. PDF

Simples, profissional, preferencialmente uma página quando possível.
Deve ser **evidência de execução contratual**.

Conteúdo: identidade ELEVA, condomínio, contrato amigável quando houver,
identificação da visita, tipo, data, prestador, equipamentos
verificados, resultados, ocorrências comunicáveis, fotos pertinentes,
conclusão e status de execução.

Preventiva concluída traz, em destaque, a posição e a data efetiva:

**MANUTENÇÃO 7 DE 12 — REALIZADA EM 10/10/2026**

O número e o total são os da preventiva. A data é o dia da finalização
no aplicativo. A data programada não substitui essa frase. Visita
anterior ao sistema não tem comprovante. Avulsa: Manutenção Avulsa e
a data, sem X/Y. Corretiva e retorno também não usam a contagem
preventiva.

Não mostrar IDs, classificação interna nem ocorrência resolvida no local
como pendência externa. As observações administrativas internas da
ocorrência também ficam fora do PDF.

O ADM pode escrever Observações da ELEVA no comprovante, no campo
já existente `observacao_administracao`. Sem ocorrência não resolvida, o
preenchimento é opcional. Com ocorrência não resolvida, o preenchimento
continua obrigatório para liberar o comprovante. O limite permanece em
400 caracteres.

A descrição original da ocorrência só entra no PDF quando o ADM marca
**Incluir ocorrência no PDF**. A seleção não altera a situação técnica
da ocorrência. Foto, providência, solução e observações internas
continuam fora do comprovante.

O comprovante mantém uma única relação, **Equipamentos atendidos**,
com todos os equipamentos da manutenção e os marcadores dourados.
Quando a ocorrência foi selecionada, a descrição original aparece
imediatamente abaixo do nome, em fonte menor, alinhada ao nome e sem
repetir o equipamento. Não há seção separada de ocorrências nem
títulos como Ocorrência, Problema ou Ressalva. Equipamento sem
ocorrência selecionada permanece só com o nome e o marcador.
**Observações da ELEVA** continua seção independente.

A seleção grava automaticamente, sem recarregar a ficha. O texto ainda
não salvo das Observações da ELEVA e a posição de rolagem permanecem.
O PDF só é gerado ou atualizado quando o ADM libera, atualiza ou
corrige o comprovante.

Depois da liberação, o ADM pode atualizar o comprovante ainda não
confirmado ou registrar correção formal depois da confirmação. O PDF
original permanece. A nova versão usa `{id}/comprovante-N.pdf`. A
liberação, a data de realização, o status técnico e a contagem de
visitas não mudam. Links ativos são revogados na nova versão, para o
síndico não confirmar um arquivo desatualizado. Nova emissão e nova
confirmação seguem o fluxo atual.

O PDF usa a mesma identidade visual da seção 5.

## 16. Dashboard ADM

Priorizar: próximas visitas, atrasadas, realizadas, ocorrências
aguardando análise, retornos, orçamento pendente e contratos ativos.
Evitar BI excessivo no MVP.

## 17. Telas mínimas

Dashboard; Condomínios; Síndicos; Contratos; Equipamentos do contrato;
Prestadores; Agenda/Manutenções; Detalhe da visita; Ocorrências;
Tratamento da ocorrência; Histórico; Relatórios/PDFs.

## 18. Segurança

Supabase Auth preferencial. Sem autocadastro público. O perfil
operacional é gravado na liberação administrativa e só aceita `admin`
ou `prestador`. Ausência de perfil válido não recebe área operacional.
Cada administrador entra com a própria conta. A tela inicial cumprimenta
pelo nome dessa conta, e os históricos administrativos mostram o mesmo
nome. Sair encerra só o dispositivo atual, então duas contas podem
trabalhar ao mesmo tempo. A senha de uma conta nova é escolhida pela
própria pessoa, num link de recuperação individual, temporário e de uso
único. A página desse link grava apenas a senha da sessão de recuperação.
Ela não cria usuário, não altera perfil e não consulta a operação.

RLS/políticas por perfil. Prestador só acessa dados necessários às
visitas atribuídas. ADM acessa operação completa. Não confiar em
ocultação frontend. Storage protegido para fotos/PDFs. Nunca expor
chaves privadas. Cancelamento só pelo ADM, também no banco. A avulsa
continua no fluxo já existente. Preventiva e corretiva só mudam para
`cancelada` pela função administrativa, com justificativa. Atualização
direta do status continua bloqueada.

## 19. Integridade/auditoria

Rastrear reagendamento, finalização, alteração administrativa, retorno,
cancelamento e a exclusão de avulsa ainda não iniciada. Preferir
exclusão lógica para histórico relevante. A exceção é a avulsa
`programada` sem execução e sem ocorrência: ela pode ser removida, e o
rastro fica na auditoria. Proibir
ocorrência órfã, ocorrência sem foto ou sem descrição, item sem
manutenção, equipamento de outro contrato, duplicidade do equipamento na
visita, finalização com pendência e cancelamento por prestador.

## 20. IDs

IDs técnicos jamais aparecem na interface. Mostrar nomes humanos como
Condomínio Porta do Sol, Contrato 2026-001, Visita 5/12, Esteira 01,
Manutenção Avulsa 12/03/2026.

## 21. Erros e estados vazios

Tratar carregamento, nenhum registro, erro de rede, falha ao salvar,
foto não enviada e formulário inválido. Nunca deixar página em branco.
Desabilitar botão durante salvamento e prevenir duplo envio. Falha de
foto, descrição ou resolução no local impede salvar a ocorrência e
explica o motivo.

## 22. Fotos

Obrigatória em toda ocorrência. Permitir captura/seleção mobile, preview
e feedback de upload. Falha de upload não pode ser silenciosa nem gravar
a ocorrência sem a foto.

## 23. Critérios de aceite do MVP

O sistema deve passar ponta a ponta por:

1. cadastro de condomínio/síndico/prestador;
2. contrato mensal com início da manutenção e quantidade de visitas;
3. geração da agenda por essa regra, com o fim do contrato igual à data
   da última visita;
4. composição atual do contrato nas visitas, preservando o histórico já
   executado ou iniciado;
5. prestador vê e abre visita sem mudar o status só por abrir;
6. equipamento OK;
7. outro equipamento com ocorrência;
8. ocorrência só salva com resolução, descrição e foto;
9. vínculo automático;
10. finalização bloqueada com pendências;
11. finalização após todos tratados, com status `realizada` ou
    `aguardando_administracao` conforme a regra da seção 10;
12. ocorrência não resolvida chega ao ADM com status `aberta`;
13. ADM classifica e trata sem automação da classificação;
14. resolvida no local fica só no histórico interno, com status
    `resolvida`;
15. reagendamento futuro não altera visitas seguintes;
16. histórico de reagendamento preservado;
17. retorno complementar vinculado à ocorrência de origem;
18. PDF gerado como evidência de execução, e avulsa sem numeração X/Y;
19. nenhum ID visível;
20. nenhum clique cria ocorrência vazia;
21. reload não perde dados;
22. prestador não acessa administração;
23. não há autocadastro;
24. usuário sem perfil `admin` ou `prestador` não entra nas áreas
    operacionais;
25. cancelamento pelo ADM: avulsa no fluxo já existente; preventiva e
    corretiva com justificativa, preservando histórico, numeração e
    ocorrências.

## 24. Testes obrigatórios

A) tudo OK; B) ocorrência resolvida no local; C) ocorrência não
resolvida com foto e tratamento; D) reagendamento; E) retorno
complementar; F) proteção de rota administrativa; G) conta sem perfil
válido; H) manutenção avulsa sem numeração X/Y; I) agenda com dia
inexistente e fim do contrato igual à data da última visita.

## 25. Fora do MVP / V2

Relatórios gerenciais avançados; custos por ocorrência; IA para
padronização; áudio; portal do síndico; aprovação online de orçamento;
WhatsApp avançado; dashboards financeiros; orçamento completo; BI; push;
assinatura eletrônica; estoque/peças. Contrato avulso e autocadastro
público também ficam de fora. Depois do início oficial da v1.28, o
planejamento vigente é somente o da seção 31. Comunicados e relatórios
gerenciais permanecem fora desse planejamento.

## 26. Arquitetura sugerida

Aplicação web responsiva/PWA; frontend moderno compatível com o projeto;
Supabase/PostgreSQL; Supabase Auth; Supabase Storage; migrations SQL
versionadas; `.env`; deploy cloud; sistema deve funcionar sem computador
local ligado.

## 27. Ordem de desenvolvimento

**Fase 1 — Fundação:** projeto, banco, migrations, autenticação sem
autocadastro, perfis explícitos, RLS.
**Fase 2 — Cadastros:** condomínios com consulta de CEP, síndicos,
prestadores com acesso ao aplicativo Sim/Não, matriz só com nome.
**Fase 3 — Contratos:** contrato mensal, equipamentos, agenda automática,
avulsa, reagendamento/histórico. A adequação dos contratos já em
andamento registra as preventivas anteriores, com confirmação do ADM,
sem checklist fictício, preservando numeração e datas mensais. Ela fica
pronta antes dos relatórios. O PDF que imprime a frase da manutenção
entra na Fase 6.
**Fase 4 — Prestador:** agenda, visita, equipamentos, OK/Ocorrência,
foto, progresso, finalização.
**Fase 5A — Tratamento na manutenção:** situação, providência, solução,
histórico e retorno técnico, dentro da visita. Sem fila separada.
**Fase 5B — Relatórios:** ainda não iniciada. Classificação, texto ao
síndico e PDF continuam fora desta etapa.
**Fase 6 — Relatório:** PDF, armazenamento privado e consulta. O
comprovante é a evidência da execução. Sem pendência encaminhada à
administração, o PDF sai sem observação. Com pendência encaminhada, o
PDF pode conter somente a ressalva escrita pelo ADM. Informações
técnicas das ocorrências não são copiadas automaticamente.
**Fase 7 — QA/piloto:** critérios de aceite, bugs, mobile e primeiro
teste real.

Ao fim de cada fase: testar, informar implementado, listar pendências e
aguardar validação antes de mudanças estruturais.

## 28. Decisões permitidas e proibidas

Pode decidir sozinho: componentes, arquivos, bibliotecas auxiliares,
padrões de código, índices, cache, responsividade, validações técnicas,
erros e otimizações.

Não pode decidir sozinho: aumentar decisões do prestador; mudar fluxo de
ocorrência; contrato; reagendamento; conteúdo externo ao síndico;
cobrança; classificação de negócio; finalização; perfis; exclusão de
histórico; automações comerciais; trazer V2 para MVP; alterar conceito
do PDF; inventar paleta, fonte ou marca diferentes da identidade visual
da ELEVA; recolocar categoria, fabricante, modelo ou observações na
matriz; limitar a matriz ou a seleção de equipamentos do contrato a uma
amostra fixa de poucos itens; gerar identificação obrigatória para cada
unidade; voltar o acesso do prestador para escolha técnica de usuário.

Se necessário: **pare, descreva a dúvida objetivamente e peça decisão.**

## 29. Definição de sucesso

No primeiro piloto, um prestador deve executar uma visita real pelo
celular sem treinamento complexo, enquanto o ADM acompanha execução,
trata exceções e produz evidência clara do serviço.

## 30. Resumo do andamento

Registro em 14 de novembro de 2026.

A Etapa 2 da Fase 6 — envio do comprovante pelo WhatsApp — está
concluída no ambiente de desenvolvimento. O Bloco 3A, indicadores de
acompanhamento, permanece aprovado nesse ambiente após validação visual
em 1º de novembro de 2026. Os quatro indicadores foram aprovados:
Aguardando envio, Aguardando confirmação, Mais de 3 dias e Confirmados.
A tela apresenta os prazos em dias. A regra interna permanece de 72
horas exatas: no instante das 72 horas a manutenção continua em
Aguardando confirmação. O marco de ativação permanece vazio até o ADM
confirmá-lo. A prévia temporária usada na validação foi removida. O
Bloco 3B está concluído e aprovado no laboratório em 6 de novembro de
2026, depois da validação funcional e visual. Foram aprovados a
confirmação manual pelo ADM, a justificativa obrigatória, a correção
com histórico auditável, o PDF de Confirmação de Recebimento, a
Declaração de Correção, inclusive o texto introdutório revisado, e a
preservação dos documentos originais. O marco de acompanhamento
continua desligado. Não houve deploy nem alterações em produção. A
Etapa 1 do Bloco 3C — Biblioteca de Documentos está concluída, testada
e aprovada no laboratório em 14 de novembro de 2026. A biblioteca fica
na ficha do condomínio, com os acessos Manutenções, Documentos,
Ocorrências e Contratos. A consulta é por ano e pelas categorias
Manutenções, Confirmações e Ocorrências. Os documentos se agrupam pela
data efetiva da manutenção e reutilizam os PDFs já gravados, sem
duplicação e sem geração de novos arquivos. A abertura administrativa
dos comprovantes, das confirmações e das declarações foi validada. O
acesso administrativo permanece separado dos links públicos revogados:
o ADM consulta o arquivo gravado e o link revogado não abre o documento.
Os ajustes dessa navegação e dessa consulta ficaram somente no
laboratório. Os Blocos 3A e 3B permanecem aprovados. As Etapas 2 a 5
do Bloco 3C seguem pendentes de implementação.

Decisões finais da Etapa 2:

1. O texto do lembrete é diferente do primeiro envio. Ele informa que o
   comprovante continua aguardando confirmação e que o link é o mesmo
   do envio já realizado.
2. Cada envio ou lembrete é corrigido individualmente. O registro
   original permanece e a correção entra no histórico.

O Bloco 3A acrescenta quatro indicadores na página Manutenções:
Aguardando envio, Aguardando confirmação, Mais de 3 dias e Confirmados.
O prazo começa no envio inicial válido confirmado pelo ADM. Lembrete
não o reinicia. Link revogado não sustenta envio. Confirmação já
registrada permanece. Comprovante anterior ao marco só entra por
inclusão explícita do ADM, sem envio fictício. A ordenação segue a
liberação mais antiga, o primeiro envio válido mais antigo ou a
confirmação mais recente, conforme a situação. A busca dentro do
indicador é pelo nome do condomínio.

Permanecem no projeto o código e os testes dessas etapas, inclusive
`supabase/tests/envio-whatsapp-comprovante.sql` e
`supabase/tests/acompanhamento-comprovante.sql`. Os dados fictícios do
laboratório local ficam como estão.

Pendências para uma publicação futura, ainda sem execução:

- autorizar a aplicação, no ambiente real, das migrations da Fase 6 que
  ainda não tenham sido publicadas, inclusive
  `20261026150000_envio_whatsapp_comprovante.sql`,
  `20261101180000_acompanhamento_comprovante.sql` e
  `20261101190000_confirmacao_manual.sql`;
- definir `APP_PUBLIC_ORIGIN` com o endereço HTTPS público real e uma
  `TOKEN_LINK_CHAVE` exclusiva desse ambiente, sem reutilizar a chave
  nem a origem de conferência do laboratório;
- publicar somente depois dessa autorização;
- iniciar o marco de acompanhamento só com confirmação do ADM, fora
  desta implementação de laboratório.

------------------------------------------------------------------------

# PROMPT INICIAL PARA GROK / CURSOR

Você será responsável pelo desenvolvimento do sistema **ELEVA
Manutenção**.

Antes de escrever ou alterar código, leia integralmente
`ELEVA_MANUTENCAO_MASTER.md`. Este documento é a fonte de verdade das
regras de negócio. Não substitua suas regras por suposições. A versão
1.4 mantém o que a 1.3 fechou e define a listagem da matriz: todos os
equipamentos, em ordem alfabética, com busca, filtro, total visível e
Editar ou Ativar/Inativar em cada item. Não limitar essa tela a uma
amostra fixa, nem recriar categoria, fabricante, modelo ou observações.
A versão 1.5 calcula o fim do contrato como a data da última visita
mensal, a partir do início da manutenção e da quantidade. O ADM não
digita essa data. Início do contrato continua sendo apenas a vigência.
A versão 1.6 trata os equipamentos do contrato como a composição atual.
Não há data de entrada nem data de saída na operação. Depois da
programação, a mudança vale só para visitas futuras ainda programadas.
A versão 1.7 inclui esses equipamentos em lote, a partir da matriz
ativa, com quantidade por tipo. A identificação de cada unidade é
opcional, nasce vazia e não é gerada automaticamente. A versão 1.8
abre a agenda de manutenções no painel do ADM, com busca, filtros e
destaque de atrasadas. O reagendamento vale só para visita programada,
registra o histórico e não move as outras datas. A manutenção avulsa
nasce sem contrato e sem numeração Visita X/Y, com equipamentos ativos
da matriz. A versão 1.9 permite ao ADM excluir uma manutenção avulsa
cadastrada por engano, somente enquanto estiver programada e sem
execução ou ocorrência. A exclusão pede confirmação, fica na auditoria
e não altera as outras visitas nem a programação dos contratos. Visita
já iniciada e preventiva de contrato não são excluídas. A versão 1.10
abre Minhas Manutenções para o prestador executar no celular: OK,
ocorrência com foto, correção antes de finalizar e finalização como
realizada ou aguardando administração. A avulsa usa o mesmo fluxo, sem
numeração. O tratamento administrativo da ocorrência continua fora
desta etapa. A versão 1.11 troca a senha inicial longa do prestador por
ativação de uso único. Depois, o celular permanece conectado e abre com
um PIN de 3 números, que não autentica sozinho. O ADM revoga ou pede
nova ativação sem ver o PIN. As permissões da Fase 4 permanecem. A
versão 1.12 atualiza Minhas Manutenções pelo botão Atualizar e também
quando o prestador volta à tela ou reabre o aplicativo, sem bloquear,
desbloquear ou entrar de novo. A execução da visita permanece a da
versão 1.10. A versão 1.13 trata a ocorrência dentro da manutenção em
que ela foi registrada. O ADM acompanha a situação, registra providência
e solução e programa retorno técnico vinculado à ocorrência, sem nova
visita preventiva e sem alterar a programação do contrato. O prestador
não muda o tratamento administrativo. Relatórios e PDF não entram nesta
etapa. A versão 1.14 passou a cobrir o contrato já em andamento. A
versão 1.21 substitui a coleta de data efetiva e a ficha fictícia. A
numeração N/total permanece, o calendário mensal permanece e o
reagendamento continua individual. Corretiva, retorno e avulsa não
entram na contagem. O PDF da preventiva concluída no sistema destaca a
frase com a data da finalização. Se a manutenção tiver pendência
encaminhada à administração, esse PDF pode conter a ressalva escrita
exclusivamente pelo ADM. Informações técnicas das ocorrências não são
copiadas automaticamente.
A versão 1.15 registra a Etapa 2 da Fase 6, o envio manual do comprovante
pelo WhatsApp, como concluída no desenvolvimento em 1º de novembro de
2026 e ainda sem publicação. O lembrete tem texto próprio: o comprovante
continua aguardando confirmação e o link é o do envio já realizado. A
correção aponta para um envio ou lembrete específico e preserva o
histórico integral. A Etapa 3 não entra nesta versão.
A versão 1.16 acrescenta o Bloco 3A no desenvolvimento: quatro
indicadores de acompanhamento na página Manutenções, prazo de 72 horas
contado do envio inicial válido e marco de ativação vazio até confirmação
explícita do ADM. Confirmação manual, PDF de confirmação e biblioteca
documental não entram nesta versão.
A versão 1.17 encerra o Bloco 3A no laboratório em 1º de novembro de
2026, depois da validação visual dos quatro indicadores. A apresentação
do prazo permanece em dias e a fronteira interna permanece em 72 horas
exatas. O marco de ativação continua vazio. A prévia temporária não
permanece no projeto.
A versão 1.18 registra o Bloco 3B implementado no laboratório, ainda
sem validação visual e sem encerramento. A confirmação manual, a
correção auditada e o PDF de recebimento passam a existir nesse
ambiente. O marco de acompanhamento permanece vazio. A regra de 72 horas
e a apresentação em dias permanecem as da versão 1.17. Não houve
publicação nem deploy.
A versão 1.19 encerra o Bloco 3B no laboratório em 6 de novembro de
2026, depois da validação funcional e visual. Permanecem aprovados a
confirmação manual pelo ADM, a justificativa obrigatória, a correção
com histórico auditável, o PDF de Confirmação de Recebimento, a
Declaração de Correção, inclusive o texto introdutório revisado, e a
preservação dos documentos originais. O Bloco 3A permanece aprovado. O
marco de acompanhamento continua desligado. Não houve deploy nem
alterações em produção. O Bloco 3C ainda não foi iniciado. A próxima
etapa é o planejamento do Bloco 3C — Documentos por condomínio.
A versão 1.20 encerra a Etapa 1 do Bloco 3C — Biblioteca de Documentos
no laboratório em 14 de novembro de 2026, depois da validação final da
usuária. A biblioteca fica integrada à ficha do condomínio, com os
acessos Manutenções, Documentos, Ocorrências e Contratos. A consulta
filtra por ano e pelas categorias Manutenções, Confirmações e
Ocorrências. Os documentos se agrupam pela data efetiva da manutenção.
A biblioteca reutiliza os PDFs existentes, sem duplicá-los e sem gerar
arquivos novos. Foram validadas a abertura administrativa dos
comprovantes, das confirmações e das declarações, e a separação entre
esse acesso e os links públicos revogados. Os ajustes de navegação e
consulta ficaram exclusivamente no laboratório. Os Blocos 3A e 3B
permanecem preservados, o marco de acompanhamento continua desligado e
a produção permanece sem alterações. As Etapas 2 a 5 do Bloco 3C
permanecem pendentes de implementação.
A versão 1.21 grava, no contrato, as visitas realizadas antes do
sistema. Contrato novo começa em zero. A programação mensal continua
automática e não cria ficha para essas visitas. A ficha mostra o total
contratado, as anteriores, as realizadas pelo sistema, as restantes e a
próxima visita. Avulsa, corretiva e retorno não consomem esse saldo. A
retirada posterior de visitas intactas soma só as que saem agora, sem
contar de novo as que já estavam fora da agenda. A data de uma visita
continua sendo ajustada pelo reagendamento individual, com histórico,
sem mover as demais nem alterar a numeração ou a quantidade contratada.
Esta versão foi migrada e publicada em produção em 24 de novembro de 2026.
A versão 1.22 impede o cancelamento da visita preventiva do contrato.
Ela só pode ser reagendada, e o reagendamento preserva a numeração, o
saldo contratual e o histórico da visita. O cancelamento fica exclusivo
da manutenção avulsa ainda não encerrada. Corretiva e retorno também
não se cancelam. A retirada de visitas intactas, para manutenções
anteriores à implantação, permanece como já estava e não é cancelamento.
Esta versão foi migrada e publicada em produção em 24 de novembro de 2026.
A versão 1.23 separa a programação da autorização de execução.
Preventiva, avulsa, corretiva e retorno nascem sem liberação para o
prestador. O ADM continua vendo toda a agenda. Na ficha, o botão
Liberar execução libera só aquela visita para o celular. Sem a
liberação, ela não aparece em Minhas Manutenções e não pode ser
executada. Visita já iniciada ou encerrada permanece no histórico.
Esta versão foi migrada e publicada em produção em 24 de novembro de 2026.
A liberação individual no celular do prestador foi validada manualmente
em produção.
A versão 1.24 permite ao ADM retirar a liberação enquanto a visita ainda
está programada. Depois da retirada, ela sai das consultas do prestador
e não aceita acesso direto nem execução. O ADM pode trocar o prestador
só daquela visita programada. Se ela estava liberada, a liberação
anterior sai e o novo prestador precisa de nova autorização. O prestador
padrão do contrato e as demais visitas permanecem. Liberações, retiradas
e trocas ficam no histórico da ficha, com responsável, data e horário.
Na agenda, a visita programada mostra Liberada ao prestador ou Não
liberada, sem mudar status, filtros ou a ordem por prioridade. Esta
versão foi migrada e publicada em produção em 24 de novembro de 2026.
A retirada da liberação no celular do prestador foi validada
manualmente em produção. A troca individual de prestador segue
coberta pelos testes de laboratório.
A versão 1.25 deixa em Minhas Manutenções somente a visita programada
já liberada, inclusive atrasada, e a visita em execução. A seção de
histórico sai da tela do prestador. Realizada, cancelada e aguardando
administração também deixam de abrir pelo endereço direto, no servidor
e na leitura do banco. Ao concluir, o celular mostra a confirmação e
volta à listagem. A finalização, o status, o saldo, o comprovante, a
ocorrência e a confirmação do síndico permanecem. O ADM conserva o
histórico. Esta versão foi migrada e publicada em produção em 2 de dezembro de 2026.
A versão 1.26 libera o comprovante e, nesse momento, passa a visita de
aguardando administração para realizada. Sem a ressalva obrigatória, a
visita continua aguardando. A ocorrência permanece na situação definida
pela ELEVA e pode continuar aberta. Saldo, numeração, histórico,
comprovante e confirmação do síndico permanecem. Visitas que já tinham
comprovante liberado e ainda aguardavam administração passam a
realizada, só no status. A alteração direta do status continua bloqueada.
Esta versão foi migrada e publicada em produção em 2 de dezembro de 2026.
A versão 1.27 apresenta o contrato nas telas administrativas como o
número seguido do nome do condomínio: 2026-001 Nome do condomínio. O
número gravado permanece. A busca de contratos encontra o número, o
nome do condomínio e a identificação completa. PDFs, numeração e regras
contratuais permanecem. Não houve migração de banco. Esta versão foi
publicada em produção em 2 de dezembro de 2026.
A versão 1.28 identifica cada administrador pelo próprio nome na tela
inicial e nos históricos. O acesso existente conserva e-mail, senha e
perfil. A segunda conta administrativa é a ADM - Priscila. A senha
dessa conta é definida diretamente pela ELEVA, sem link por e-mail e
sem registro no chat, no código, nos registros ou no GitHub. A página
de definição por link só grava a senha da sessão de recuperação: não
cria usuário, não altera permissão e não consulta dados operacionais.
O cadastro público permanece desabilitado. As sessões de dispositivos
diferentes continuam independentes. A identificação existente passou a
ADM - Andrea, com o mesmo e-mail, a mesma senha e o mesmo acesso. A
conta ADM - Priscila foi criada em produção em 2 de dezembro de 2026,
com o e-mail contato.elevafitness1@gmail.com, perfil administrativo e
status ativo. As permissões são as do perfil admin, as mesmas da Andrea.
Não houve migração de banco. Esta versão foi publicada em produção em
2 de dezembro de 2026.
Na mesma data, depois da validação dos acessos ADM - Andrea e ADM - Priscila
e da identificação visual dos contratos, os registros fictícios foram
excluídos da produção. A cópia de restauração é a de 2 de dezembro de 2026,
às 21:26, e permanece íntegra. Permanecem os dois administradores, com
credenciais e acessos, o catálogo de nove equipamentos, a configuração do
sistema, a estrutura, as funções, as políticas, as migrações e os buckets.
O contador de contratos de 2026 voltou a zero, para que o primeiro contrato
oficial seja 2026-001.
A versão 1.29 cria a manutenção corretiva pelo ADM. Ela exige condomínio
ativo, contrato ativo desse condomínio, data, prestador ativo e ao menos
um equipamento ativo do contrato. A visita nasce programada, com origem
manual, sem numeração de visita e sem liberação de execução. Não consome
o saldo contratual. A agenda separa Programação e Finalizadas. Na
programação ficam as que aguardam administração e as programadas ou em
execução. Nas finalizadas, realizadas e canceladas ficam separadas. Cada
grupo se organiza por mês. A migração apenas criou a função de criação.
Nenhum registro oficial foi incluído, alterado ou excluído. Esta versão
foi migrada e publicada em produção em 7 de dezembro de 2026 e aguarda
validação prática. Ela permanece disponível para retorno no commit 71885b1.
A versão 1.30 acrescenta o atalho na tela inicial do celular do prestador.
O endereço permanente é `/prestador`. Não há aplicativo instalável, manifest
nem service worker, e não há alteração de banco. O ícone é o logotipo
oficial da ELEVA, em quadrado, sem recortar a marca. Depois de guardar o
PIN, a orientação abre uma vez. Pronto grava a dispensa só naquele aparelho.
Quem já tem acesso encontra Colocar na tela inicial. No iPhone os passos são
Compartilhar, Adicionar à Tela de Início e Adicionar, no Safari. No Android
são o menu do Chrome, Adicionar à tela inicial e Confirmar. Se o sistema não
for reconhecido, a tela pede iPhone ou Android. O link de ativação aberto
dentro do WhatsApp não é consumido: o prestador abre no Chrome ou no Safari
antes de ativar. Se a sessão desse aparelho não estiver mais no navegador,
a tela informa que a ELEVA precisa enviar um novo link, aberto fora do
WhatsApp, e que o PIN será pedido de novo. O PIN continua com três números
e as regras atuais de sessão e desbloqueio permanecem. Não houve migração
nem alteração de dados oficiais. A cópia da produção anterior a esta
publicação é a de 12 de dezembro de 2026, às 10:53, e os backups anteriores
permanecem. Esta versão foi publicada em produção em 12 de dezembro de 2026
e aguarda validação prática com prestador já cadastrado, sem novo link de
ativação. O retorno à versão 1.29 é a republicação do commit 71885b1.
A orientação desse atalho foi corrigida na branch correcao-atalho-130, a
partir do commit 9a54a0b, sem publicação e sem alteração de banco. O
atalho continua manual: não há manifesto, service worker nem instalação
automática. Depois do PIN, a orientação abre uma vez. Deixar para depois
grava a dispensa só naquele navegador. Colocar na tela inicial mostra os
passos de novo. Os passos são numerados. No Chrome: três pontos, Adicionar
à tela inicial e Adicionar. No Safari: Compartilhar, Adicionar à Tela de
Início e Adicionar. Dentro do WhatsApp, a tela pede para abrir no Chrome
ou no Safari antes de criar o ícone. A sessão desse navegador interno não
acompanha essa abertura. Uma aba do Chrome que não se identifica como
WhatsApp continua tratada como Chrome. A validação visual no computador
foi aprovada em 12 de dezembro de 2026. A imagem quebrada do ícone na
primeira captura era só da demonstração local, servida fora do aplicativo.
No código, o arquivo permanece em public/icone-atalho.png e a tela pede
/icone-atalho.png. Não houve alteração de código por causa dessa captura,
e a suíte não foi repetida. A suíte npm test já executada nesta correção
aprovou 120 testes, com 0 falhas. A validação em celulares reais Android
e iPhone permanece pendente.

## 31. Cancelamento administrativo de manutenção

Em 20 de dezembro de 2026, o cancelamento administrativo de preventiva e
corretiva foi implementado na branch `cancelamento-adm-130`, a partir de
`correcao-atalho-130` no commit `e2bc30a`. A `main` e a branch original
do atalho permanecem. Os commits da ocorrência avulsa não entram nesta
branch. Não houve push, deploy, migration em produção nem cancelamento
de manutenção real.

O botão **Cancelar manutenção** fica na ficha, só para o ADM. A janela
identifica a manutenção, avisa que o histórico será preservado, exige
justificativa e oferece Voltar e Confirmar cancelamento. A avulsa
continua com o fluxo anterior. Preventiva e corretiva podem ser
canceladas mesmo depois de realizadas e liberadas. O retorno
complementar e o registro anterior não entram neste fluxo.

A migration `20261220160000_cancelamento_administrativo` acrescenta
data, responsável e justificativa do cancelamento, atualiza a função
administrativa e impede nova confirmação pública, identificando o
comprovante invalidado. O comprovante original permanece. Ocorrências
permanecem com o status que já tinham. A preventiva cancelada sai das
realizadas e das restantes, sem renumerar as demais visitas. Cancelar
corretiva não altera a contagem preventiva.

Em 20 de dezembro de 2026, `npm test` aprovou 120 testes, sem falhas.
`npm run test:db` concluiu com `banco ok` no PGlite, em memória.
`npx tsc --noEmit` permaneceu com os mesmos 56 diagnósticos preexistentes
da branch de origem, todos em arquivos de teste. No laboratório isolado
`http://127.0.0.1:3010`, a ficha da preventiva programada mostrou o botão
**Cancelar manutenção** e a janela com identificação, aviso de histórico
preservado, justificativa, Voltar e Confirmar cancelamento. A janela foi
fechada sem cancelar. A avulsa manteve o fluxo anterior. O aviso público
de comprovante invalidado permanece coberto pelos testes automatizados e
aguarda validação visual do ADM. A validação do atalho em celulares reais
continua pendente. A publicação depende de migration no banco publicado.
A manutenção real do Residencial João Faustino Monteiro não foi
cancelada.

## 32. Alteração de senha do ADM

Em 20 de dezembro de 2026, a área administrativa passou a ter **Minha
conta** no canto superior direito. O menu oferece Alterar senha e Sair.
A troca pede a senha atual, a nova senha e a confirmação. A senha atual
é conferida no acesso oficial. A nova senha é gravada só nesse acesso.
Nenhuma senha entra em tabela própria, registro ou histórico. As
permissões e o login existentes permanecem. Não houve migration.

## 33. Busca de condomínios na área administrativa

Em 20 de dezembro de 2026, os campos de busca e de seleção de condomínio
da área administrativa passaram a ter seta para abrir a lista, sem
exigir digitação. A lista abre em ordem alfabética. A pesquisa por
digitação permanece. A seleção pode ser limpa para voltar à
visualização de todos. Os filtros de situação, status, prestador e
período permanecem. Não houve migration.

## 34. Hierarquia visual dos títulos da área administrativa

Em 20 de dezembro de 2026, os títulos de seção da área administrativa
passaram a ter verde-escuro, peso maior, tamanho de hierarquia e uma
marcação vertical dourada à esquerda. O espaçamento entre as seções
aumentou. O fundo claro e a identidade da ELEVA permanecem. Os títulos
de referência são Recebimento dos comprovantes, Síndicos e Registrar
novo síndico. Os textos, os fluxos e as regras de negócio não mudaram.

## 35. Verificação da produção em 20 de dezembro de 2026

A consulta foi só de leitura. Nenhuma configuração da Vercel e nenhum
dado do banco publicado foram alterados.

O commit publicado em `https://eleva-manutencao.vercel.app` é
`8c9d2108685ba85c95e2149c3f252c66440924ca`, da `main`. A publicação
automática da `main` está ativa: o commit `9a54a0b` da versão 1.30 foi
publicado em 12 de dezembro de 2026 e, no mesmo dia, a `main` avançou
até `8c9d210`. O CSS publicado contém o visual da ocorrência avulsa e
não contém a janela de cancelamento.

No banco publicado, as tabelas da ocorrência avulsa não existem. As
colunas de cancelamento administrativo também não existem. A interface
da Etapa 2 da ocorrência avulsa está no ar sem a migration
correspondente. O cancelamento, a correção do atalho e as três
melhorias administrativas desta branch não estão publicados.

A consolidação segura preserva a `main` e a branch
`correcao-atalho-130`. Não se envia código novo para a `main` enquanto
a publicação automática estiver ativa. A linha operacional permanece
em `cancelamento-adm-130`, a partir da versão 1.30, com a correção do
atalho, o cancelamento e as melhorias administrativas. A ocorrência
avulsa permanece na `main`. Antes de qualquer publicação, a decisão
é: partir do commit publicado `8c9d210`, incorporar o trabalho
operacional e aplicar só as migrations necessárias; ou publicar a
linha operacional e retirar da produção a interface da ocorrência
avulsa ainda sem banco. O cancelamento só pode ir ao ar depois da
própria migration. O retorno continua sendo republicar um commit
conhecido, como `9a54a0b` ou `8c9d210`.

## 36. Testes e laboratório das melhorias administrativas

Em 20 de dezembro de 2026, `npm test` aprovou 125 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`. `npx tsc --noEmit`
permaneceu com 58 diagnósticos, todos em arquivos de teste: os 56
preexistentes e dois novos do mesmo tipo TS5097, um da alteração de
senha e outro da busca de condomínios. No laboratório isolado
`http://127.0.0.1:3010`, foram vistas a Minha conta, a alteração de
senha com recusa da senha atual incorreta, a busca de condomínios com
seta, digitação e limpeza, os títulos de seção e a janela de
cancelamento. A janela foi fechada sem cancelar. Nenhuma manutenção
do laboratório ficou cancelada. O aviso público de comprovante
invalidado permanece coberto pelos testes automatizados. Não houve
push, deploy nem migration em produção.

## 37. Correção dos diagnósticos novos

Em 20 de dezembro de 2026, os dois TS5097 novos saíram com a retirada
da extensão `.ts` nas importações de `lib/alterar-senha.test.ts` e
`lib/busca-condominio.test.ts`. Os testes desses arquivos continuaram
aprovados. A configuração global do TypeScript não mudou. Os 56
diagnósticos preexistentes permaneceram, linha por linha, iguais aos
da verificação anterior. `npm test` aprovou 125 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`.

## 38. Dados fictícios para a validação da publicação

No mesmo dia, o laboratório isolado `127.0.0.1:5432/eleva_manutencao_teste`
recebeu o condomínio fictício **Condomínio Publicação Laboratório**.
Nenhum registro já existente foi alterado no conteúdo. As colunas de
liberação da execução, ausentes nesse banco local e exigidas pelo
gatilho do cancelamento, foram acrescentadas só nesse laboratório.
Nada foi feito no banco publicado. A manutenção real do Residencial
João Faustino Monteiro não foi cancelada.

Ficaram três corretivas fictícias:

1. Uma programada, pronta para o cancelamento completo.
2. Uma já cancelada, com responsável, data e justificativa, para
   conferir o histórico preservado.
3. Uma já realizada, com comprovante e link público, depois cancelada,
   para a tela **Este comprovante foi invalidado. A manutenção foi
   cancelada.**

A conta fictícia `adm.laboratorio@eleva.teste` permanece com a senha
`laboratorio-local`. A troca completa foi conferida no laboratório e a
senha foi devolvida a esse valor. O cancelamento completo da corretiva
programada permanece disponível e não foi confirmado.

## 39. Plano para separar desenvolvimento e produção

Este plano ainda não foi executado. A Vercel não foi alterada. Não
houve push, deploy, cherry-pick nem migration em produção.

1. A `main` permanece a linha de desenvolvimento. Hoje ela está em
   `8c9d210`, com a Etapa 2 da ocorrência avulsa.
2. Criar a branch `production` a partir do HEAD aprovado de
   `cancelamento-adm-130`. Ela recebe somente versões já aprovadas.
3. Na Vercel, desligar a publicação automática da `main` e apontar a
   produção exclusivamente para `production`.
4. Antes da publicação, gravar o backup do banco publicado e marcar o
   commit atualmente no ar, `8c9d210`.
5. Publicar o HEAD aprovado de `cancelamento-adm-130` pela branch
   `production`. Essa linha contém a versão 1.30, a correção do atalho,
   o cancelamento administrativo e as três melhorias administrativas.
6. Aplicar em produção somente a migration
   `20261220160000_cancelamento_administrativo`. A migration da
   ocorrência avulsa não entra.
7. A ocorrência avulsa permanece integralmente na `main`. Ela não é
   enviada para `production`.
8. A recuperação é republicar `8c9d210` ou `9a54a0b` e restaurar o
   backup do banco se a migration já tiver sido aplicada.

## 40. Início oficial da operação

Em 2 de dezembro de 2026, a ELEVA concluiu as validações finais e as
aprovou. O MVP da ELEVA Manutenção v1.28 está concluído e liberado para
utilização com dados reais. Esta etapa está encerrada.

A partir desta data, todo dado cadastrado em produção é dado oficial da
ELEVA. Nenhum teste pode ser realizado em produção sem autorização
expressa.

As únicas evoluções futuras registradas são:

1. Ocorrência avulsa.
2. Agenda visual de manutenções, com identificação por prestador.

Comunicados e relatórios gerenciais estão fora do planejamento atual.
A versão 1.29 foi autorizada depois deste início oficial, migrada e
publicada em 7 de dezembro de 2026, e aguarda validação prática. Ela
permanece disponível para retorno no commit 71885b1. A versão 1.30, atalho
na tela inicial do celular, foi publicada em 12 de dezembro de 2026, sem
migração e sem alteração de dados oficiais. A correção da orientação está
na branch correcao-atalho-130, aprovada visualmente no computador em 12 de
dezembro de 2026, sem publicação. A validação em celulares reais Android e
iPhone permanece pendente. O cancelamento administrativo de preventiva e
corretiva está na branch `cancelamento-adm-130`, sem publicação. A
alteração de senha do ADM, a busca de condomínios e o destaque dos
títulos administrativos também estão nessa branch, sem publicação.
A produção publicada em 20 de dezembro de 2026 está no commit
`8c9d210` da `main`. A publicação da linha operacional está preparada
na branch `cancelamento-adm-130`, sem push e sem alteração da Vercel.
A ocorrência avulsa permanece na `main`. As duas evoluções acima
permanecem pendentes. Fora delas, da versão 1.30, deste cancelamento
e das melhorias administrativas autorizadas, nenhuma outra evolução
está autorizada. A conclusão da ocorrência avulsa na linha operacional
está na seção 41.

## 41. Conclusão da ocorrência avulsa

Em 20 de dezembro de 2026, a ocorrência avulsa foi concluída na branch
`ocorrencia-avulsa`, criada a partir da `production` no commit
`7c8cf4e`. Essa base já contém as cinco melhorias publicadas: a
orientação do atalho, o cancelamento administrativo, a alteração de
senha do ADM, a busca de condomínios e o destaque dos títulos. A
`main` e a `production` não foram alteradas. Não houve push, deploy,
alteração da Vercel nem migration no banco publicado.

O fluxo completo ficou no código desta branch. O cadastro é exclusivo
do ADM, na ficha do condomínio, e exige contrato ativo, data e
observações obrigatórias de até 1.800 caracteres. As fotos são
opcionais, no máximo 6, e ficam no bucket privado `fotos`, na pasta
`avulsas/` da própria ocorrência. O PDF oficial usa a identidade da
ELEVA, o condomínio, o número do contrato, o síndico vigente no
momento da geração, a data, o responsável ELEVA e o texto inteiro.
O nome do síndico fica no arquivo emitido. As fotos entram nas
páginas seguintes. O comunicado aceita JPG e PNG. HEIC e WEBP são
recusados na geração, com mensagem clara.

O link individual do síndico abre em `/o/`, sem login, separado do
comprovante `/c/`. A confirmação de recebimento é obrigatória e
encerra o link. O envio pelo WhatsApp segue a experiência do
comprovante: abrir a mensagem não registra o envio; o ADM confirma
depois. O histórico permanece na ficha do condomínio, com o
responsável. Antes do envio, o ADM pode ajustar o texto e gerar o PDF
de novo. Depois do envio, a correção gera um documento novo e
preserva o original, as fotos, os envios e a confirmação. A exclusão
continua proibida. A ocorrência avulsa é informativa: não altera
contagem de manutenções, equipamentos, orçamento nem ocorrências da
visita.

A migration `20261220210000_ocorrencia_avulsa_documento` libera o
reaproveitamento da foto na correção e acrescenta a leitura pública,
o resumo do link, o resumo do envio e a leitura do bloco cifrado. As
migrations `20261212180000_ocorrencia_avulsa` e
`20261212200000_ocorrencia_avulsa_chave` continuam necessárias e
ainda não estão no banco publicado.

Em 20 de dezembro de 2026, `npm test` aprovou 131 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`. A suíte SQL aplicou as
migrations da ocorrência depois do cancelamento administrativo, no
PGlite, e desfez os dados no final. No laboratório isolado
`http://127.0.0.1:3010`, com banco `127.0.0.1:5432/eleva_manutencao_teste`
e mock `127.0.0.1:54321`, o ADM Laboratório cadastrou a ocorrência do
Condomínio Publicação Laboratório, enviou duas fotos JPG, gerou o
PDF, emitiu o link, conferiu a mensagem de laboratório sem abrir o
WhatsApp, registrou o envio e o síndico confirmou o recebimento. A
correção gerou o segundo documento e o PDF original permaneceu com o
texto anterior. A ficha passou a mostrar Aguardando envio. O
condomínio sem contrato ativo mostrou o aviso aprovado. As rotas do
ADM redirecionaram o anônimo. A agenda continuou com 15 manutenções,
7 na programação e 8 nas finalizadas. As ocorrências de visita
permaneceram 2.

A publicação ainda depende de homologação e de autorização. O plano
é: homologar neste laboratório; gravar o backup do banco publicado;
aplicar em produção, nesta ordem, as três migrations da ocorrência
avulsa; publicar o HEAD aprovado da branch `ocorrencia-avulsa` pela
`production`; e manter o retorno no commit `7c8cf4e`. A `main` não
recebe este código enquanto a publicação automática dela estiver
ativa. O retorno seguro está na seção 42.

## 42. Homologação da busca de contratos e da nova ocorrência

Em 20 de dezembro de 2026, a homologação pediu dois ajustes na branch
`ocorrencia-avulsa`. A `main` e a `production` não foram alteradas. Não
houve push, deploy, alteração da Vercel nem migration ou escrita no
banco publicado.

A consulta de produção foi só de leitura. Havia 9 condomínios e 8
contratos. Todos os contratos tinham número. Não havia número
repetido. Nenhum condomínio tinha mais de um contrato. Os números
iam de `2026-001` a `2026-008`, todos ativos. A lista da seta na tela
de contratos mostrava só o nome do condomínio porque lia o cadastro
de condomínios, e não os contratos. Isso não era duplicidade nem
falta de numeração no banco.

Na tela de contratos, a seta passou a listar o número seguido do nome
do condomínio, no mesmo padrão da lista: `2026-001 Nome`. A busca
encontra o número, o nome e a identificação completa. As demais telas
continuam buscando condomínio por nome, cidade e bairro.

O cadastro da ocorrência avulsa permanece na ficha do condomínio:
Condomínios, selecionar o condomínio, Ocorrências, Nova ocorrência.
Não é preciso abrir a ficha do contrato. O botão **Nova ocorrência**
fica no início da seção, no mesmo verde dos demais cadastros. O
endereço de homologação abre o formulário vazio e não grava registro
enquanto o ADM não salvar.

Fotos de iPhone: o envio aceita JPG, PNG, WEBP, HEIC e HEIF, até 8 MB.
No iPhone com formato Mais compatível, a foto costuma chegar em JPG.
Com Alta eficiência, pode chegar HEIC. A prévia de HEIC pode falhar
no computador. O comunicado da ocorrência avulsa só inclui JPG e PNG.
HEIC e WEBP são recusados na geração, com a mensagem para enviar a
foto em JPG ou PNG. A homologação no celular deve preferir JPG.

O backup continua obrigatório antes de publicar. Restaurar esse
backup por cima da produção apaga visitas, ocorrências, fotos e
confirmações gravadas depois da cópia. Se o problema for só o
aplicativo, o retorno é republicar o commit anterior e manter o
banco. As migrations da ocorrência avulsa só criam estrutura nova.
Se já houver operação depois do backup, o banco atual permanece.
A restauração só cabe com autorização da ELEVA e somente se nenhum
registro operacional tiver sido criado depois da cópia.

Em 20 de dezembro de 2026, `npm test` aprovou 132 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`. No laboratório isolado
`http://127.0.0.1:3010`, a seta de contratos mostrou `2026-001 Manoá
Residencie` e `LAB-PUB-130 Condomínio Publicação Laboratório`. A
busca por `2026-001` e por `Publicação` encontrou cada contrato. A
tela de condomínios manteve a lista por nome. O formulário vazio
abriu pelo botão e pelo endereço direto, e foi fechado sem salvar.
A ocorrência já existente no laboratório permaneceu.

Todo o projeto — telas, PDF e peças geradas — segue a identidade visual
da ELEVA (seção 5): verde `#1e3a2b`, dourado `#b08d57`, fundo `#f3f0ea`,
Cormorant Garamond nos títulos e Outfit na interface. Não substituir
essa marca por outro visual.

IDs são internos e nunca aparecem como informação de interface. Nenhuma
navegação ou abertura de formulário pode criar registros vazios.

Quando houver decisão de negócio não definida, pare e pergunte antes de
implementar.

## 43. Ajuste final do PDF da ocorrência avulsa

Em 20 de dezembro de 2026, a homologação pediu o ajuste final do PDF
da ocorrência avulsa na branch `ocorrencia-avulsa`. A `main` e a
`production` não foram alteradas. Não houve push, deploy, alteração
da Vercel nem migration ou escrita no banco publicado.

O PDF original e o PDF de correção passam a mostrar, abaixo do
contrato, o campo Síndico com o nome do síndico vigente cadastrado
no condomínio. O campo Contrato mostra somente o número. O título
Responsável passa a ser Responsável ELEVA. A identidade visual, as
fontes e as cores permanecem as do PDF atual. O limite de 1.800
caracteres das observações permanece, e o texto inteiro continua no
documento.

O nome do síndico entra no arquivo no momento da geração. Os
documentos já emitidos permanecem com o arquivo anterior. A correção
gera um PDF novo e não reescreve o original. Sem síndico vigente, o
comunicado não é gerado.

Em 20 de dezembro de 2026, `npm test` aprovou 135 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`. Os PDFs de conferência
ficaram em `tmp/ocorrencia-avulsa-original.pdf`,
`tmp/ocorrencia-avulsa-correcao.pdf` e
`tmp/ocorrencia-avulsa-1800.pdf`.

A publicação continua dependendo de homologação e de autorização.

## 44. Publicação da ocorrência avulsa e regra do build

Em 20 de dezembro de 2026, o deploy da Vercel do commit `c3596a1` falhou
na compilação:

```text
./app/adm/condominios/PainelOcorrenciaAvulsa.tsx:203:31
Type error: Argument of type 'string | undefined' is not assignable to parameter of type 'SetStateAction<string | null>'.
```

O site permaneceu na versão anterior durante essa falha. A migration da
ocorrência avulsa já estava aplicada e não foi repetida. O backup não
foi repetido. O banco não foi restaurado. A `main` não foi alterada.

A correção tornou explícitos os retornos do link e do envio. O sucesso
traz a URL, o erro traz texto, o laboratório traz a mensagem e a abertura
traz o destino do WhatsApp. O painel só apresenta o erro quando ele é
texto. A pasta local `tmp`, já ignorada pelo Git, saiu da compilação, no
mesmo critério já usado para `scripts`.

Na mesma data, `npm test` aprovou 135 testes, sem falhas. `npm run test:db`
concluiu com `banco ok`. `npm run build` concluiu com sucesso antes do
novo envio.

O commit da correção é `c22aa241d9b7889e63c75d63c0d019f966229cef`. A
branch `production` recebeu esse commit por fast-forward, sem force push.
A Vercel concluiu o deploy `HtjrV484GFphTztF8Jydx7LVgbQf`. O endereço
`https://eleva-manutencao.vercel.app` passou a servir esse commit. A
`main` permanece em `8c9d210`.

As validações sem escrita confirmaram:

- o login publicado abre;
- `/adm`, `/adm/condominios`, `/adm/contratos` e `/adm/manutencoes` sem
  sessão redirecionam ao login;
- `/prestador` sem sessão vai para `/prestador/sem-sessao`;
- `/o` e `/c` sem token válido informam que o link não está disponível;
- o CSS publicado contém a ocorrência avulsa;
- as contagens operacionais permaneceram em 9 condomínios, 8 contratos,
  152 manutenções, 1.250 itens, 1 ocorrência de visita, 6 usuários,
  4 prestadores, 17 registros de auditoria e 0 ocorrências avulsas;
- a última migration continua `20261220210000`.

A abertura autenticada da busca, da ficha, do botão Nova ocorrência e do
formulário não foi concluída nesta publicação: o navegador de validação
não tinha sessão de ADM. Nenhum registro operacional foi criado ou
alterado. Nenhuma mensagem foi enviada.

Regra permanente: nenhuma publicação pode ser realizada sem a aprovação
prévia do build completo de produção.

## 45. Regularização do contrato 2026-005 — Marinas Praia Flat

Em 25 de dezembro de 2026, a ELEVA autorizou a regularização em produção
do contrato 2026-005, do Condomínio Residencial Hotelaria do Marinas
Praia Flat. A correção usou o SQL ensaiado em cópia isolada do backup
das 12h00, com SHA-256
`44e6a332124a72f3e023ef1a3ad358dc9c59a666c17149dbb4435abdf520646c`.
A gravação ocorreu numa única transação, com rollback em caso de erro.
Não houve publicação, migration, alteração da `main` nem da
`production`.

O backup permanece em
`C:\Users\Andrea\Backups\ELEVA-Manutencao\2026-12-25_12-00`. Os
históricos das visitas 18, 19 e 20 ficam nessa cópia.

Antes da regularização, o contrato tinha início da manutenção em
15/07/2024, 17 visitas anteriores, 19 fichas programadas de 18/36 a
36/36 e encerramento em 15/06/2027. As visitas 18, 19 e 20 não tinham
sido executadas nem confirmadas. A visita 18 estava reagendada para
17/12/2026 e liberada ao prestador. A visita 30 estava reagendada para
16/12/2026 e também liberada.

A regularização retirou somente as fichas 18, 19 e 20 desse contrato,
atualizou o início da manutenção para 15/04/2025, registrou 20 visitas
anteriores e recalculou o encerramento para 15/03/2028. As 16 visitas
restantes, 21/36 a 36/36, ficaram no dia 15, de dezembro/2026 a
março/2028. A próxima é 21/36 em 15/12/2026. A última é 36/36 em
15/03/2028. A visita 30 passou a 15/09/2027. As liberações indevidas
das visitas 18 e 30 foram retiradas. O histórico do reagendamento da
visita 30 foi preservado. Os 9 equipamentos ativos e o prestador
Geovane Nascimento permaneceram.

A conferência somente leitura das 16h39 confirmou:

- 36 visitas contratadas, 20 anteriores, 0 realizadas no sistema e 16
  restantes;
- série mensal íntegra, sem visita liberada no Marinas;
- visitas 18, 19 e 20 ausentes da agenda;
- gatilhos `contratos_proteger_agenda`, `manutencoes_atualizar` e
  `manutencoes_excluir` reabilitados;
- totais de 8 contratos, 149 manutenções, 1.223 itens e 22 auditorias.

O contrato 2026-006 — Águas de Camaçari permaneceu inalterado: 36
contratadas, 20 anteriores, 16 restantes, próxima 21/36 em 17/12/2026,
última 36/36 em 15/03/2028, início da manutenção em 15/04/2025 e
`updated_at` de 08/12/2026. Os demais contratos mantiveram cadastro,
quantidades e `updated_at` anteriores à regularização.

## 46. ELEVA Ocorrência

Em 25 de dezembro de 2026, a ELEVA autorizou o acesso independente
ELEVA Ocorrência, destinado ao registro de ocorrências avulsas durante
as visitas das administradoras. A branch `eleva-ocorrencia` partiu da
`production`. A `main` e a `production` não foram alteradas. Não houve
push, deploy, migration nem escrita no banco publicado. Os contratos
regularizados na seção 45 permaneceram intactos.

O endereço é `/ocorrencia`. O acesso reutiliza o módulo de ocorrência
avulsa, o mesmo banco, a autenticação atual e as regras já existentes.
Somente o ADM autenticado entra. Depois do login, a administradora
volta direto a essa interface. O prestador e a conta sem perfil
continuam fora. O menu administrativo completo não aparece.

A tela é exclusiva para o celular. O condomínio é escolhido por busca
e mostra somente o nome. Com um contrato ativo, a identificação é
automática. Com vários, vale a escolha já existente. Sem contrato
ativo, permanece o aviso atual. A data nasce com o dia de hoje e pode
ser alterada. As observações são obrigatórias, com o limite de 1.800
caracteres e o contador. O responsável é a administradora autenticada.
O botão principal é Salvar ocorrência. O ditado usa o teclado nativo
do celular.

As fotos continuam opcionais, até 6, pela câmera ou pela galeria. O
armazenamento e o comunicado continuam aceitando somente JPG, JPEG e
PNG. No iPhone, a foto HEIC é convertida para JPG neste acesso, sem
alterar as fotos das manutenções tradicionais nem as permissões do
armazenamento. Se a conversão falhar, a tela pede JPG, JPEG ou PNG.

Ao salvar, a ocorrência entra no painel ADM para revisão. A tela
confirma o sucesso e oferece registrar nova ocorrência. O botão fica
bloqueado durante o envio. Este acesso não gera PDF, não envia
WhatsApp e não pede confirmação do síndico.

O atalho da tela inicial chama-se ELEVA Ocorrência e abre `/ocorrencia`.
Ele é independente dos atalhos do ADM e do prestador. Não há manifesto
nem instalação automática.

A configuração de domínio próprio permanece para depois do acesso à
HostGator.

No laboratório, o endereço `/ocorrencia` pediu login e devolveu a
administradora a essa tela. A busca mostrou somente o nome do
condomínio. Com um contrato ativo, o número apareceu sozinho. Sem
contrato ativo, o aviso existente permaneceu e o botão ficou bloqueado.
A ocorrência com fotos foi gravada, apareceu na ficha do ADM como
aguardando comunicado, e o comunicado não foi gerado. A foto HEIC de
laboratório foi convertida para JPG neste acesso. O identificador da
tela continua usando `crypto.randomUUID` quando o navegador oferece e,
no acesso HTTP da rede local, gera um UUID versão 4 com
`crypto.getRandomValues`. A Andrea validou o fluxo no laboratório em
25 de dezembro de 2026.

## 47. Publicação do ELEVA Ocorrência

Em 25 de dezembro de 2026, a ELEVA autorizou a publicação depois da
validação no laboratório. Não houve migration. A última migration
continua `20261220210000`. O acesso reutiliza o cadastro, o
armazenamento e as regras da ocorrência avulsa já publicados.

A suíte completa aprovou 139 testes, sem falhas. `npm run test:db`
concluiu com `banco ok`. O build completo de produção incluiu
`/ocorrencia` antes do envio.

O commit publicado é `8b6a90d70de195057934603199409677276330dd`. A
branch `production` recebeu esse commit por fast-forward, sem force
push. A `main` permanece em `8c9d210`. A Vercel concluiu o deploy
`HPz9x2ViKSrKFrp2KvPjmvKEGcHp`. O endereço oficial é
`https://eleva-manutencao.vercel.app/ocorrencia`.

As validações sem escrita confirmaram:

- `/ocorrencia` sem sessão vai para `/login?proximo=/ocorrencia`;
- o login desse retorno apresenta ELEVA Ocorrência;
- `/adm` sem sessão vai para `/login`;
- `/prestador` sem sessão vai para `/prestador/sem-sessao`;
- `/c` e `/o` sem token válido informam que o link não está disponível;
- a última migration continua `20261220210000`;
- permanecem 0 ocorrências avulsas;
- o contrato 2026-005 — Marinas Praia Flat permanece com 36 visitas,
  20 anteriores e início em 15/04/2025;
- o contrato 2026-006 — Águas de Camaçari permanece com 36 visitas,
  20 anteriores, início em 15/04/2025 e `updated_at` de 08/12/2026;
- os totais lidos foram 9 condomínios, 8 contratos, 149 manutenções,
  1.223 itens, 7 ocorrências de visita, 7 usuários, 5 prestadores e
  25 registros de auditoria.

Nenhum registro operacional foi criado ou alterado nesta publicação.
Nenhuma ocorrência fictícia foi cadastrada. O domínio próprio não foi
configurado. A validação autenticada no endereço oficial permanece com
a Andrea.

## 48. Correção do comprovante PDF — laboratório

Em 25 de dezembro de 2026, a ELEVA autorizou o desenvolvimento no
laboratório. A produção não foi alterada. O registro real da visita
12/36 do Residencial João Faustino Monteiro permanece como está até
publicação e autorização específica.

A migration `20261225210000` acrescenta a seleção da ocorrência no PDF,
as versões do comprovante e a confirmação ligada à versão vigente. As
Observações da ELEVA reaproveitam `observacao_administracao`. Sem
ocorrência não resolvida, o texto é opcional. Com ocorrência não
resolvida, continua obrigatório. O limite de 400 caracteres permanece.

Comprovante liberado e ainda não confirmado pode ser atualizado na
mesma manutenção. Comprovante já confirmado segue correção formal. O
documento original, a confirmação anterior, o status técnico e a
contagem de visitas permanecem. Na nova versão, os links ativos são
revogados. O síndico precisa de novo link para confirmar o arquivo
vigente.

Em 25 de dezembro de 2026, a Andrea aprovou a apresentação da seleção
e das Observações da ELEVA e pediu dois ajustes: a descrição
selecionada passa a ficar sob o equipamento no PDF, e a marcação da
ocorrência deixa de recarregar a ficha.

No mesmo dia, a Andrea concluiu a validação visual e funcional da
correção do comprovante PDF. Os sete itens foram aprovados. A suíte
completa aprovou 142 testes, sem falhas. `npm run test:db` concluiu
com `banco ok`. O build completo de produção terminou com sucesso.

A versão aprovada ficou preservada no commit `d387668` da branch
`correcao-comprovante-pdf`. A publicação ocorreu em 26 de dezembro
de 2026, conforme a seção 49. O comprovante real da visita 12/36 do
Residencial João Faustino Monteiro não foi alterado.

Pendências:

- O comprovante real do João Faustino foi atualizado pela Andrea em
  26 de dezembro de 2026, conforme a seção 51.
- Não iniciar outras funcionalidades nesta publicação.
- A validação autenticada no endereço oficial ocorreu em 26 de dezembro
  de 2026, conforme a seção 50.

## 49. Publicação da correção do comprovante PDF

Em 26 de dezembro de 2026, a ELEVA autorizou a publicação depois da
preparação, do backup das 20:10, da restauração isolada e da revisão
da migration. O backup permanece em
`C:\Users\Andrea\Backups\ELEVA-Manutencao\2026-12-26_20-10`, com
SHA-256 do banco
`5b850df345b158672eb21e965ab05a5b659acf68faa99cd20c6962f002ef4506`.
A produção não havia mudado depois dessa cópia. Não houve novo backup
e o backup não foi restaurado sobre a produção.

`npm run build` concluiu com sucesso no commit aprovado
`d38766874f77fb9a5e6b3feb2bb4e955b5755b89`. A migration
`20261225210000` foi aplicada em produção numa única transação, com
verificações de integridade, e registrada em
`supabase_migrations.schema_migrations`. A última migration passou a
ser `20261225210000`.

A conferência confirmou:

- preservação dos registros existentes: 9 condomínios, 8 contratos,
  149 manutenções, 1.223 itens, 7 ocorrências de visita, 7 usuários,
  5 prestadores e 25 registros de auditoria;
- cinco comprovantes originais em `documentos_comprovante`;
- duas confirmações vinculadas aos respectivos documentos originais;
- nenhuma ocorrência anterior selecionada automaticamente para o PDF;
- contratos 2026-005 — Marinas Praia Flat e 2026-006 — Águas de
  Camaçari inalterados;
- comprovante da visita 12/36 do Residencial João Faustino Monteiro
  intacto, com o mesmo caminho, a mesma data de liberação e sem
  Observações da ELEVA.

O commit publicado é `d38766874f77fb9a5e6b3feb2bb4e955b5755b89`. A
branch `production` recebeu esse commit por fast-forward, sem force
push. A `main` permanece em `8c9d210`. A Vercel concluiu o deploy
`7Ao3gJz4zHXvpNzeRDSChTMKfQdY`. O endereço oficial é
`https://eleva-manutencao.vercel.app`.

As validações sem escrita confirmaram:

- o login publicado abre;
- `/ocorrencia` sem sessão vai para `/login?proximo=/ocorrencia`;
- o login desse retorno apresenta ELEVA Ocorrência;
- `/adm` e `/adm/manutencoes/selecao-pdf` sem sessão vão para `/login`;
- `/prestador` sem sessão vai para `/prestador/sem-sessao`;
- `/c` e `/o` sem token válido informam que o link não está disponível;
- o CSS publicado contém a seleção da ocorrência no PDF e as
  Observações da ELEVA;
- a última migration é `20261225210000`;
- permanecem 0 ocorrências avulsas e 0 ocorrências marcadas para o PDF.

Nenhum registro operacional fictício foi criado. O comprovante real
do João Faustino não foi alterado. A validação autenticada no
endereço oficial ocorreu em 26 de dezembro de 2026, conforme a
seção 50.

## 50. Validação em produção e encerramento

Em 26 de dezembro de 2026, a Andrea validou no endereço oficial a
correção do comprovante PDF, na manutenção preventiva 12/36 do
Residencial João Faustino Monteiro, contrato 2026-003. A seleção
individual das ocorrências para inclusão no PDF estava disponível.
Na primeira leitura da ficha, o campo Observações da ELEVA não foi
encontrado.

A conferência no laboratório reproduziu o mesmo cenário: manutenção
realizada, ocorrências resolvidas, comprovante já liberado e ainda
não confirmado. O campo Observações da ELEVA permanece na ficha, no
bloco Comprovante, depois das ocorrências. Com o comprovante já
liberado e o texto ainda vazio, o campo fica no formulário Atualizar
comprovante. A suíte completa aprovou 142 testes, sem falhas.
`npm run test:db` concluiu com `banco ok`. O build completo de
produção terminou com sucesso. Não houve alteração de código. O
registro real do João Faustino não foi alterado.

Fica registrada, como melhoria futura e ainda sem execução, a
reorganização visual da ficha de manutenção do ADM, especialmente:

- a apresentação dos equipamentos;
- a localização das Observações da ELEVA;
- a organização das ocorrências.

Essa reorganização não entra nesta versão. A ficha publicada
permanece como está. O CRM não foi iniciado nesta pasta.

Pendências:

- O comprovante real do João Faustino foi atualizado pela Andrea em
  26 de dezembro de 2026, conforme a seção 51.
- Reorganizar visualmente a ficha de manutenção do ADM somente em
  desenvolvimento futuro autorizado.

## 51. Atualização do comprovante real e encerramento definitivo

Em 26 de dezembro de 2026, a Andrea confirmou que atualizou o
comprovante real da preventiva 12/36 do Residencial João Faustino
Monteiro, contrato 2026-003, e validou o novo PDF e a preservação do
original no histórico.

A consulta exclusivamente de leitura, às 20:54, confirmou:

- status `realizada`, data efetiva 25/12/2026 e liberação original
  em 25/12/2026 às 20:02;
- PDF vigente no caminho `comprovante-2.pdf` da mesma manutenção;
- documento original preservado em `comprovante.pdf`, com a mesma
  emissão de 25/12/2026;
- versão 2, classe `atualizacao`, emitida em 26/12/2026 às 20:49,
  ligada ao original;
- Observações da ELEVA gravadas na manutenção e na versão vigente;
- duas ocorrências resolvidas marcadas para o PDF;
- original no armazenamento com 65.912 bytes e data de 25/12/2026;
- novo PDF no armazenamento com 66.928 bytes e data de 26/12/2026;
- nenhuma confirmação do síndico, nenhum link ativo e nenhuma
  comunicação de envio;
- última migration `20261225210000`;
- totais de 9 condomínios, 8 contratos, 149 manutenções, 1.223 itens,
  7 ocorrências de visita, 7 usuários, 5 prestadores, 0 ocorrências
  avulsas e 2 confirmações do síndico;
- 6 documentos de comprovante, 2 ocorrências marcadas para o PDF e
  26 registros de auditoria.

Não houve divergência. Nenhum registro foi alterado nesta conferência.
O envio ao síndico permanece pendência operacional.

A reorganização visual da ficha de manutenção do ADM continua
melhoria futura, ainda sem execução. O CRM não foi iniciado nesta
pasta. Esta etapa do ELEVA Manutenção fica encerrada.

Pendências:

- Enviar ao síndico o comprovante vigente da preventiva 12/36 do
  Residencial João Faustino Monteiro.
- Reorganizar visualmente a ficha de manutenção do ADM somente em
  desenvolvimento futuro autorizado.
