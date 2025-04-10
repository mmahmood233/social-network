'use client'

import { useState, useEffect } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { showSuccess, showError } from '@/utils/toast'
import { UserGroupIcon } from '@heroicons/react/24/outline'
import { useWebSocket } from '@/contexts/WebSocketContext'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface JoinRequest {
  id: number
  groupId: number
  groupTitle: string
  status: string
  createdAt: string
}

export default function GroupRequests() {
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const { isConnected } = useWebSocket()

  // Fetch join requests
  const fetchJoinRequests = async () => {
    try {
      setIsLoading(true)
      const response = await axios.get(`${BASE_URL}/api/groups/join/requests`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        setJoinRequests(response.data.requests || [])
      }
    } catch (error) {
      console.error('Error fetching join requests:', error)
      showError("Failed to load join requests")
    } finally {
      setIsLoading(false)
    }
  }

  // Cancel a join request
  const cancelJoinRequest = async (requestId: number) => {
    try {
      setIsLoading(true)
      const response = await axios.post(
        `${BASE_URL}/api/groups/join/cancel`,
        { requestId },
        { withCredentials: true }
      )
      
      if (response.data.success) {
        showSuccess("Join request cancelled")
        
        // Remove the request from the list
        setJoinRequests(prev => prev.filter(req => req.id !== requestId))
        
        // Dispatch custom event for local UI updates
        window.dispatchEvent(new CustomEvent('joinRequestCancelledLocally', {
          detail: { requestId }
        }))
      }
    } catch (error) {
      console.error('Error cancelling join request:', error)
      showError("Failed to cancel join request")
    } finally {
      setIsLoading(false)
    }
  }

  // Handle WebSocket events for real-time updates
  useEffect(() => {
    // Handler for join request accepted event
    const handleJoinRequestAccepted = (event: CustomEvent) => {
      const data = event.detail
      console.log('Join request accepted event received:', data)
      
      if (data.content) {
        // Remove the request from the list
        setJoinRequests(prev => 
          prev.filter(req => req.groupId !== data.content.groupId)
        )
        
        // Show toast notification
        showSuccess(`You have been accepted to join ${data.content.groupTitle || 'the group'}`)
        
        // Dispatch custom event to refresh groups
        window.dispatchEvent(new CustomEvent('refreshGroups'))
      }
    }
    
    // Handler for join request rejected event
    const handleJoinRequestRejected = (event: CustomEvent) => {
      const data = event.detail
      console.log('Join request rejected event received:', data)
      
      if (data.content) {
        // Remove the request from the list
        setJoinRequests(prev => 
          prev.filter(req => req.id !== data.content.requestId)
        )
        
        // Show toast notification
        showError(`Your request to join ${data.content.groupTitle || 'the group'} was rejected`)
      }
    }
    
    // Add event listeners
    window.addEventListener('group:joinRequestAccepted', handleJoinRequestAccepted as EventListener)
    window.addEventListener('group:joinRequestRejected', handleJoinRequestRejected as EventListener)
    
    // Listen for local events too
    window.addEventListener('refreshJoinRequests', fetchJoinRequests)
    
    // Clean up event listeners on unmount
    return () => {
      window.removeEventListener('group:joinRequestAccepted', handleJoinRequestAccepted as EventListener)
      window.removeEventListener('group:joinRequestRejected', handleJoinRequestRejected as EventListener)
      window.removeEventListener('refreshJoinRequests', fetchJoinRequests)
    }
  }, [])

  // Initial data fetch
  useEffect(() => {
    fetchJoinRequests()
  }, [])

  // Display WebSocket connection status
  useEffect(() => {
    console.log('WebSocket connection status:', isConnected ? 'Connected' : 'Disconnected')
  }, [isConnected])

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">My Join Requests</h2>
      
      {joinRequests.length === 0 ? (
        <div className="text-center py-10">
          <UserGroupIcon className="h-12 w-12 mx-auto text-gray-400" />
          <h3 className="mt-4 text-lg font-medium">No pending requests</h3>
          <p className="mt-1 text-sm text-gray-500">
            You don't have any pending requests to join groups.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {joinRequests.map((request) => (
            <Card key={request.id}>
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle>{request.groupTitle}</CardTitle>
                  <Badge variant="outline">Pending</Badge>
                </div>
                <CardDescription>
                  Requested to join on {new Date(request.createdAt).toLocaleDateString()}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  variant="outline"
                  onClick={() => cancelJoinRequest(request.id)}
                  disabled={isLoading}
                  className="w-full"
                >
                  Cancel Request
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
