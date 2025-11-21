import './global.css'

export const metadata = {
  title: 'Familiekalender',
  description: 'Familie-ukeplan synkronisert med Google Kalender',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="no">
      <body>{children}</body>
    </html>
  )
}
