'use client'

import { NextUIProvider } from '@nextui-org/react'
import { useRouter } from 'next/navigation'
import { WebSocketProvider } from '@/contexts/WebSocketContext'
import { UnreadMessagesProvider } from '@/contexts/UnreadMessagesContext'

export function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter()

  return (
    <NextUIProvider>
      <UnreadMessagesProvider>
        <WebSocketProvider>
          {children}
        </WebSocketProvider>
      </UnreadMessagesProvider>
    </NextUIProvider>
  )
}
