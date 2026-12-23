import type { Metadata, Viewport } from 'next'
import { AuthProvider } from '@/lib/auth'
import { aplicarAparencia, CHAVE_APARENCIA } from '@/lib/aparencia'
import './globals.css'

export const metadata: Metadata = {
  title: 'Nidaris, a casa dos seus aluguéis',
  description: 'Organize imóveis, clientes, contratos, serviços e finanças em um único lugar.',
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
}

export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f7f5f0' }, { media: '(prefers-color-scheme: dark)', color: '#111819' }] }

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // o script escreve o modo e as cores no <html> antes de a página aparecer
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `(${aplicarAparencia.toString()})(${JSON.stringify(CHAVE_APARENCIA)})` }} /></head>
      <body className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
