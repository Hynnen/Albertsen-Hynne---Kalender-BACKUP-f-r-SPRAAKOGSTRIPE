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
      <head>
        {/* Unngå mobil-zoom ved input < 16px */}
        <style>{`
          input, textarea, select {
            font-size: 16px !important;
          }

          /* Dark theme base */
          :root {
            --bg: #0d1117;
            --bg2: #161b22;
            --bg3: #1f2937;
            --card: #111827;
            --text: #e5e7eb;
            --border: #30363d;
            --accent: #3b82f6;
          }

          body {
            margin: 0;
            padding: 0;
            background-color: var(--bg);
            color: var(--text);
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
              Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
            min-height: 100vh;
          }

          /* Smooth scroll */
          html {
            scroll-behavior: smooth;
          }

          /* Kiosk-mode iPad optimalisering */
          body {
            touch-action: manipulation;
            overscroll-behavior: none;
          }

          /* Buttons – enkel dark style */
          button {
            background: var(--bg2);
            color: var(--text);
            border: 1px solid var(--border);
            padding: 6px 12px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 16px;
          }

          button:hover {
            background: var(--bg3);
          }
        `}</style>
      </head>

      <body>{children}</body>
    </html>
  )
}
