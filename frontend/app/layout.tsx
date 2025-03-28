import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Providers } from "./providers";
import { Toaster } from 'react-hot-toast'
import dynamic from 'next/dynamic'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Social Network',
  description: 'Connect with friends and share your moments',
}

// Import the ConditionalNavigation component with no SSR
const ConditionalNavigation = dynamic(
  () => import('./components/ConditionalNavigation'),
  { ssr: false }
)

// Import the WebSocketStatus component with no SSR
const WebSocketStatus = dynamic(
  () => import('./components/WebSocketStatus'),
  { ssr: false }
)

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="light">
      <body className={`${inter.className} min-h-screen bg-background`}>
        <Providers>
          <ConditionalNavigation />
          <main>
            {children}
          </main>
          <WebSocketStatus />
          <Toaster />
        </Providers>
      </body>
    </html>
  )
}
