export const ENDERECO_PRESTADOR = '/prestador'
export const CHAVE_ATALHO_DISPENSADO = 'eleva-atalho-visto'

export type SistemaAtalho = 'iphone' | 'android' | 'outro'

export type NavegadorAcesso = {
  sistema: SistemaAtalho
  whatsapp: boolean
}

export type FiguraAtalho = 'compartilhar' | 'pontos' | 'inicio' | 'adicionar' | 'chrome' | 'safari'

export type PassoAtalho = {
  figura: FiguraAtalho
  titulo: string
  texto: string
}

export function classificarNavegador(userAgent: string): NavegadorAcesso {
  const agente = userAgent || ''
  const whatsapp = /WhatsApp/i.test(agente)
  const iphone = /iPhone|iPad|iPod/i.test(agente)
  const android = /Android/i.test(agente)
  const sistema: SistemaAtalho = iphone ? 'iphone' : android ? 'android' : 'outro'
  return { sistema, whatsapp }
}

export function podeConsumirAtivacao(navegador: NavegadorAcesso) {
  return !navegador.whatsapp
}

export function linkAbrirNoChrome(urlAbsoluta: string) {
  let lida: URL
  try {
    lida = new URL(urlAbsoluta)
  } catch {
    return null
  }
  if (lida.protocol !== 'https:' && lida.protocol !== 'http:') return null
  const caminho = `${lida.host}${lida.pathname}${lida.search}`
  const esquema = lida.protocol.replace(':', '')
  return `intent://${caminho}#Intent;scheme=${esquema};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(lida.toString())};end`
}

export function passosSairDoWhatsapp(sistema: SistemaAtalho): PassoAtalho[] {
  if (sistema === 'android') {
    return [
      {
        figura: 'chrome',
        titulo: 'Abrir no Chrome',
        texto: 'Toque em Abrir no Chrome.',
      },
      {
        figura: 'pontos',
        titulo: 'Se continuar no WhatsApp',
        texto: 'Toque nos três pontos e escolha Abrir no Chrome.',
      },
      {
        figura: 'adicionar',
        titulo: 'Ativar depois',
        texto: 'Só então toque em Ativar meu acesso.',
      },
    ]
  }
  return [
    {
      figura: 'pontos',
      titulo: 'Menu do WhatsApp',
      texto: 'Toque nos três pontos desta página.',
    },
    {
      figura: 'safari',
      titulo: 'Safari',
      texto: 'Escolha Abrir no Safari.',
    },
    {
      figura: 'adicionar',
      titulo: 'Ativar depois',
      texto: 'No Safari, toque em Ativar meu acesso.',
    },
  ]
}

export function passosCriarAtalho(sistema: SistemaAtalho): PassoAtalho[] {
  if (sistema === 'android') {
    return [
      {
        figura: 'pontos',
        titulo: 'Menu do Chrome',
        texto: 'Toque nos três pontos no canto da tela.',
      },
      {
        figura: 'inicio',
        titulo: 'Adicionar à tela inicial',
        texto: 'Escolha Adicionar à tela inicial.',
      },
      {
        figura: 'adicionar',
        titulo: 'Confirmar',
        texto: 'Confirme. O ícone da ELEVA fica na tela inicial.',
      },
    ]
  }
  if (sistema === 'iphone') {
    return [
      {
        figura: 'compartilhar',
        titulo: 'Compartilhar',
        texto: 'No Safari, toque no quadrado com a seta para cima.',
      },
      {
        figura: 'inicio',
        titulo: 'Tela de Início',
        texto: 'Escolha Adicionar à Tela de Início.',
      },
      {
        figura: 'adicionar',
        titulo: 'Adicionar',
        texto: 'Toque em Adicionar. O ícone da ELEVA fica na tela inicial.',
      },
    ]
  }
  return []
}
