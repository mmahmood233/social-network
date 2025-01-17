'use client'

import { useState, useEffect } from 'react'
import { Card, CardBody, Button } from "@nextui-org/react"

interface GroupRequest {
  id: string
  userId: string
  username: string
  groupId: string
  status: 'pending' | 'accepted' | 'rejected'
}

interface GroupRequestsProps {
  groupId: string
}

export default function GroupRequests({ groupId }: GroupRequestsProps) {
  const [requests, setRequests] = useState<GroupRequest[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    fetchRequests()
  }, [groupId])

  const fetchRequests = async () => {
    try {
      const response = await fetch(`http://localhost:8800/api/groups/${groupId}/request`, {
        credentials: 'include'
      })
      if (response.ok) {
        const data = await response.json()
        setRequests(data)
      }
    } catch (err) {
      console.error('Error fetching group requests:', err)
    }
  }

  const handleRequest = async (requestId: string, action: 'accept' | 'reject') => {
    setIsLoading(true)
    try {
      const response = await fetch(`http://localhost:8800/api/groups/${groupId}/request/${requestId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ action }),
      })

      if (response.ok) {
        fetchRequests()
      }
    } catch (err) {
      console.error('Error handling request:', err)
    } finally {
      setIsLoading(false)
    }
  }

  if (requests.length === 0) {
    return <p className="text-gray-500">No pending requests</p>
  }

  return (
    <div className="space-y-4">
      {requests.map((request) => (
        <Card key={request.id}>
          <CardBody className="flex flex-row justify-between items-center">
            <span>{request.username}</span>
            <div className="space-x-2">
              <Button
                color="success"
                size="sm"
                isLoading={isLoading}
                onClick={() => handleRequest(request.id, 'accept')}
              >
                Accept
              </Button>
              <Button
                color="danger"
                size="sm"
                isLoading={isLoading}
                onClick={() => handleRequest(request.id, 'reject')}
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
