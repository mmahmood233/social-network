'use client'

import { useState, useEffect } from 'react'
import { Button, Card, CardBody, Avatar } from "@nextui-org/react"
import { CheckIcon, XMarkIcon } from "@heroicons/react/24/outline"
import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface JoinRequest {
  id: number
  userId: number
  groupId: number
  status: string
  createdAt: string
  user: {
    nickname: string
    avatar?: string
  }
}

interface GroupJoinRequestsProps {
  groupId: number
  onRequestHandled?: () => void
}

export default function GroupJoinRequests({ groupId, onRequestHandled }: GroupJoinRequestsProps) {
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    fetchRequests()
    
    // Add event listener for refresh requests
    const handleRefreshEvent = (event: CustomEvent) => {
      if (event.detail.groupId === groupId) {
        fetchRequests();
      }
    };
    
    window.addEventListener('refreshJoinRequests', handleRefreshEvent as EventListener);
    
    return () => {
      window.removeEventListener('refreshJoinRequests', handleRefreshEvent as EventListener);
    };
  }, [groupId])

  const fetchRequests = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/requests?groupId=${groupId}`, {
        withCredentials: true
      })
      if (response.data.success) {
        setRequests(response.data.requests || [])
      }
    } catch (err) {
      console.error('Error fetching join requests:', err)
      setRequests([])
    }
  }

  const handleRequest = async (requestId: number, action: 'accept' | 'reject') => {
    setIsLoading(true)
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/requests/${action}`, {
        requestId: requestId,
        groupId: groupId
      }, {
        withCredentials: true
      })
      if (response.data.success) {
        await fetchRequests()
        if (onRequestHandled) {
          onRequestHandled()
        }
      }
    } catch (err) {
      console.error(`Error ${action}ing request:`, err)
    } finally {
      setIsLoading(false)
    }
  }

  if (!requests || requests.length === 0) {
    return null
  }

  return (
    <Card className="mb-6">
      <CardBody>
        <h3 className="text-lg font-semibold mb-4">Join Requests</h3>
        <div className="space-y-4">
          {requests.map((request) => (
            <div key={request.id} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar
                  src={request.user.avatar}
                  name={request.user.nickname}
                  size="sm"
                />
                <div>
                  <p className="font-medium">{request.user.nickname}</p>
                  <p className="text-xs text-gray-500">
                    Requested {new Date(request.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  color="success"
                  size="sm"
                  isIconOnly
                  isLoading={isLoading}
                  onPress={() => handleRequest(request.id, 'accept')}
                >
                  <CheckIcon className="w-4 h-4" />
                </Button>
                <Button
                  color="danger"
                  size="sm"
                  isIconOnly
                  isLoading={isLoading}
                  onPress={() => handleRequest(request.id, 'reject')}
                >
                  <XMarkIcon className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardBody>
    </Card>
  )
}
