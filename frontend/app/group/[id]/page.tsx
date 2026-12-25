'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function GroupRedirectPage() {
  const router = useRouter()
  const { id } = useParams<{ id: string }>()

  useEffect(() => {
    // Redirect to the events page for this group
    router.replace(`/group/${id}/events`)
  }, [id, router])

  return (
    <div className="flex items-center justify-center h-screen">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mx-auto mb-4"></div>
        <p>Redirecting to group events...</p>
      </div>
    </div>
  )
}
