import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Share - wwr.icu',
  description: 'Temporary file and text sharing',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
