export type OpcaoCondominio = {
  id: string
  nome: string
  detalhe?: string
  ativo?: boolean
}

export function ordenarCondominios(opcoes: OpcaoCondominio[]) {
  return [...opcoes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id.localeCompare(b.id))
}

export function filtrarCondominios(opcoes: OpcaoCondominio[], termo: string) {
  const alvo = termo.trim().toLocaleLowerCase('pt-BR')
  const ordenadas = ordenarCondominios(opcoes)
  if (!alvo) return ordenadas
  return ordenadas.filter((item) => {
    const campos = [item.nome, item.detalhe ?? '']
    return campos.some((campo) => campo.toLocaleLowerCase('pt-BR').includes(alvo))
  })
}

export function rotuloCondominio(item: OpcaoCondominio) {
  return item.ativo === false ? `${item.nome} (inativo)` : item.nome
}
