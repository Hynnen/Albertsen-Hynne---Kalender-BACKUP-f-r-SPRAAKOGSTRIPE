import './global.css'
import PwaRegister from './pwa-register'
import FeedbackWidget from '@/components/FeedbackWidget'
import HowtoModal from '@/components/HowtoModal'
import FreemiumModal from '@/components/FreemiumModal'
import { Analytics } from '@vercel/analytics/next'

export const metadata = {
  title: 'Familio',
  description: 'Din families digitale knutepunkt – kalender, oppgaver, ukepenger og mer',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Familio',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="no">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#0d1117" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body>
        {children}
        <FeedbackWidget />
        <HowtoModal />
        <FreemiumModal />
        <PwaRegister />
        <Analytics />
      </body>
    </html>
  )
}
