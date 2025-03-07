'use client'

import { useState, useEffect } from 'react'
import { Button, Card, CardBody, Avatar } from "@nextui-org/react"
import { CheckIcon, XMarkIcon } from "@heroicons/react/24/outline"
import axios from 'axios'
import toast from 'react-hot-toast'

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
  const [processingRequestIds, setProcessingRequestIds] = useState<number[]>([])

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
    // Track which request is being processed
    setProcessingRequestIds(prev => [...prev, requestId])
    
    try {
      // Optimistically update UI
      const requestToHandle = requests.find(r => r.id === requestId);
      if (action === 'accept' && requestToHandle) {
        // Remove from list immediately for better UX
        setRequests(prev => prev.filter(r => r.id !== requestId));
      }
      
      const response = await axios.post(`${BASE_URL}/api/groups/requests/${action}`, {
        requestId: requestId,
        groupId: groupId
      }, {
        withCredentials: true
      })
      
      if (response.data.success) {
        // Show success message
        if (action === 'accept' && requestToHandle) {
          toast.success(`${requestToHandle.user.nickname}'s request accepted`);
          
          // Get the current member count for the group
          try {
            const groupResponse = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
              withCredentials: true
            });
            
            const memberCount = groupResponse.data.group?.members || 0;
            
            // Dispatch a custom event to update UI across all pages
            const acceptEvent = new CustomEvent('joinRequestAcceptedLocally', { 
              detail: { 
                userId: requestToHandle.userId,
                groupId: groupId,
                username: requestToHandle.user.nickname,
                memberCount: memberCount
              } 
            });
            window.dispatchEvent(acceptEvent);
          } catch (err) {
            console.error('Error fetching group details for member count:', err);
            
            // Fallback - dispatch event without member count
            const acceptEvent = new CustomEvent('joinRequestAcceptedLocally', { 
              detail: { 
                userId: requestToHandle.userId,
                groupId: groupId,
                username: requestToHandle.user.nickname
              } 
            });
            window.dispatchEvent(acceptEvent);
          }
        } else if (action === 'reject' && requestToHandle) {
          toast.success(`${requestToHandle.user.nickname}'s request rejected`);
        }
        
        // Refresh requests
        await fetchRequests()
        
        // Call parent callback if provided
        if (onRequestHandled) {
          onRequestHandled()
        }
      }
    } catch (err) {
      console.error(`Error ${action}ing request:`, err)
      toast.error(`Error ${action === 'accept' ? 'accepting' : 'rejecting'} request`);
      
      // Refresh requests to ensure UI is in sync
      await fetchRequests();
    } finally {
      // Remove from processing list
      setProcessingRequestIds(prev => prev.filter(id => id !== requestId))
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
                  isLoading={processingRequestIds.includes(request.id)}
                  isDisabled={processingRequestIds.includes(request.id)}
                  onPress={() => handleRequest(request.id, 'accept')}
                >
                  <CheckIcon className="w-4 h-4" />
                </Button>
                <Button
                  color="danger"
                  size="sm"
                  isIconOnly
                  isLoading={processingRequestIds.includes(request.id)}
                  isDisabled={processingRequestIds.includes(request.id)}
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
