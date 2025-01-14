'use client'

import { useState, useEffect } from 'react'
import { Card, CardBody, Button } from "@nextui-org/react"

interface GroupInvitation {
  id: string
  groupId: string
  groupTitle: string
  inviterId: string
  inviterName: string
  status: 'pending' | 'accepted' | 'rejected'
}

export default function GroupInvitations() {
  const [invitations, setInvitations] = useState<GroupInvitation[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    fetchInvitations()
  }, [])

  const fetchInvitations = async () => {
    try {
      const response = await fetch('http://localhost:8800/api/groups/invitations', {
        credentials: 'include'
      })
      if (response.ok) {
        const data = await response.json()
        setInvitations(data)
      }
    } catch (err) {
      console.error('Error fetching invitations:', err)
    }
  }

  const handleInvitation = async (invitationId: string, action: 'accept' | 'reject') => {
    setIsLoading(true)
    try {
      const response = await fetch(`http://localhost:8800/api/groups/invitations/${invitationId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ action }),
      })

      if (response.ok) {
        fetchInvitations()
      }
    } catch (err) {
      console.error('Error handling invitation:', err)
    } finally {
      setIsLoading(false)
    }
  }

  if (invitations.length === 0) {
    return <p className="text-gray-500">No pending invitations</p>
  }

  return (
    <div className="space-y-4">
      {invitations.map((invitation) => (
        <Card key={invitation.id}>
          <CardBody className="flex flex-row justify-between items-center">
            <div>
              <p className="font-medium">{invitation.groupTitle}</p>
              <p className="text-sm text-gray-500">Invited by {invitation.inviterName}</p>
            </div>
            <div className="space-x-2">
              <Button
                color="success"
                size="sm"
                isLoading={isLoading}
                onClick={() => handleInvitation(invitation.id, 'accept')}
              >
                Accept
              </Button>
              <Button
                color="danger"
                size="sm"
                isLoading={isLoading}
                onClick={() => handleInvitation(invitation.id, 'reject')}
              >
                Reject
              </Button>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  )
}
