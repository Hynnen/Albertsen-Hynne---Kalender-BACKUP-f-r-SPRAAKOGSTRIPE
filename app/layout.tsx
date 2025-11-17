export const metadata = {
  title: 'Familiekalender',
  description: 'Familie ukeplan med Google Calendar sync',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="no">
      <body
        style={{
          backgroundColor: '#0d1117',        // moderne mørk bakgrunn
          color: '#e6edf3',                  // lesbar lys tekst
          fontFamily: 'Inter, system-ui, sans-serif',
          margin: 0,
          padding: 0,
          minHeight: '100vh',
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
        }}
      >
        {children}
      </body>
    </html>
  )
}
