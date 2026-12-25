import type { Metadata } from 'next'
import { NOME_ELEVA_OCORRENCIA } from '@/lib/eleva-ocorrencia'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: NOME_ELEVA_OCORRENCIA,
  description: 'Registro de ocorrência avulsa da ELEVA',
  applicationName: NOME_ELEVA_OCORRENCIA,
  appleWebApp: {
    capable: true,
    title: NOME_ELEVA_OCORRENCIA,
    statusBarStyle: 'default',
  },
  icons: {
    icon: [{ url: '/icone-atalho.png', sizes: '180x180', type: 'image/png' }],
    apple: [{ url: '/icone-atalho.png', sizes: '180x180', type: 'image/png' }],
  },
}

export default function OcorrenciaLayout({ children }: { children: React.ReactNode }) {
  return children
}
