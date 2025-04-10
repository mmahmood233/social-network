'use client'

import { useState, useEffect } from 'react'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { showSuccess, showError } from '@/utils/toast'
import { UserPlusIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { useWebSocket } from '@/contexts/WebSocketContext'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface Invitation {
  id: number
  groupId: number
  groupTitle: string
  inviterId: number
  inviterName: string
  status: string
  createdAt: string
}

interface User {
  id: number
  name: string
  avatar?: string
}

interface GroupInvitationsProps {
  groupId?: number // Optional - if provided, only show invitations for this group
}

export default function GroupInvitations({ groupId }: GroupInvitationsProps) {
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
  const [myGroups, setMyGroups] = useState<{ id: number, title: string }[]>([])
  const { isConnected } = useWebSocket()

  // Fetch invitations
  const fetchInvitations = async () => {
    try {
      setIsLoading(true)
      const response = await axios.get(`${BASE_URL}/api/groups/invitations`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        // If groupId is provided, filter invitations for that group
        let filteredInvitations = response.data.invitations || []
        if (groupId) {
          filteredInvitations = filteredInvitations.filter(
            (inv: Invitation) => inv.groupId === groupId
          )
        }
        
        setInvitations(filteredInvitations)
      }
    } catch (error) {
      console.error('Error fetching invitations:', error)
      showError("Failed to load invitations")
    } finally {
      setIsLoading(false)
    }
  }

  // Fetch my groups (for invite dialog)
  const fetchMyGroups = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/my`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        setMyGroups(response.data.groups || [])
        
        // If groupId is provided, preselect it
        if (groupId) {
          setSelectedGroupId(groupId)
        } else if (response.data.groups && response.data.groups.length > 0) {
          // Otherwise select the first group
          setSelectedGroupId(response.data.groups[0].id)
        }
      }
    } catch (error) {
      console.error('Error fetching my groups:', error)
    }
  }

  // Search for users to invite
  const searchUsers = async () => {
    if (!searchQuery.trim()) {
      setSearchResults([])
      return
    }
    
    try {
      setIsLoading(true)
      const response = await axios.get(`${BASE_URL}/api/users/search?q=${searchQuery}`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        setSearchResults(response.data.users || [])
      }
    } catch (error) {
      console.error('Error searching users:', error)
      showError("Failed to search users")
    } finally {
      setIsLoading(false)
    }
  }

  // Send an invitation
  const sendInvitation = async (userId: number) => {
    if (!selectedGroupId) {
      showError("Please select a group")
      return
    }
    
    try {
      setIsLoading(true)
      const response = await axios.post(
        `${BASE_URL}/api/groups/invite`,
        {
          groupId: selectedGroupId,
          inviteeId: userId
        },
        { withCredentials: true }
      )
      
      if (response.data.success) {
        showSuccess("Invitation sent successfully")
        
        // Update search results to show invited status
        setSearchResults(prev => 
          prev.map(user => 
            user.id === userId 
              ? { ...user, invited: true } 
              : user
          )
        )
      }
    } catch (error: any) {
      console.error('Error sending invitation:', error)
      
      // Handle specific error messages from the server
      const errorMessage = error.response?.data?.error || "Failed to send invitation"
      showError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  // Respond to an invitation (accept or reject)
  const respondToInvitation = async (invitationId: number, response: 'accept' | 'reject') => {
    try {
      setIsLoading(true)
      const apiResponse = await axios.post(
        `${BASE_URL}/api/groups/invitation/respond`,
        {
          invitationId,
          response
        },
        { withCredentials: true }
      )
      
      if (apiResponse.data.success) {
        // Optimistically update the UI
        const invitation = invitations.find(inv => inv.id === invitationId)
        
        if (response === 'accept') {
          showSuccess(`You have joined ${invitation?.groupTitle || 'the group'}`)
        } else {
          showSuccess(`You have rejected the invitation to ${invitation?.groupTitle || 'the group'}`)
        }
        
        // Remove the invitation from the list
        setInvitations(prev => prev.filter(inv => inv.id !== invitationId))
        
        // Dispatch custom event for local UI updates
        const eventName = response === 'accept' 
          ? 'invitationAcceptedLocally' 
          : 'invitationRejectedLocally'
        
        window.dispatchEvent(new CustomEvent(eventName, {
          detail: {
            invitationId,
            groupId: invitation?.groupId,
            groupTitle: invitation?.groupTitle
          }
        }))
      }
    } catch (error) {
      console.error(`Error ${response}ing invitation:`, error)
      showError(`Failed to ${response} invitation`)
    } finally {
      setIsLoading(false)
    }
  }

  // Handle WebSocket events for real-time updates
  useEffect(() => {
    // Handler for invitation events
    const handleInvitation = (event: CustomEvent) => {
      const data = event.detail
      console.log('Invitation event received:', data)
      
      // Refresh invitations
      fetchInvitations()
      
      // Show toast notification
      showSuccess(data.content?.message || "You've been invited to join a group")
    }
    
    // Handler for invitation accepted events
    const handleInvitationAccepted = (event: CustomEvent) => {
      const data = event.detail
      console.log('Invitation accepted event received:', data)
      
      // Show toast notification
      showSuccess(data.content?.message || "Someone accepted your group invitation")
    }
    
    // Add event listeners
    window.addEventListener('group:invitation', handleInvitation as EventListener)
    window.addEventListener('group:invitationAccepted', handleInvitationAccepted as EventListener)
    
    // Listen for local events too
    window.addEventListener('refreshInvitations', fetchInvitations)
    
    // Clean up event listeners on unmount
    return () => {
      window.removeEventListener('group:invitation', handleInvitation as EventListener)
      window.removeEventListener('group:invitationAccepted', handleInvitationAccepted as EventListener)
      window.removeEventListener('refreshInvitations', fetchInvitations)
    }
  }, [])

  // Initial data fetch
  useEffect(() => {
    fetchInvitations()
    fetchMyGroups()
  }, [groupId])

  // Search users when query changes
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery) {
        searchUsers()
      }
    }, 500)

    return () => clearTimeout(delayDebounce)
  }, [searchQuery])

  // Display WebSocket connection status
  useEffect(() => {
    console.log('WebSocket connection status:', isConnected ? 'Connected' : 'Disconnected')
  }, [isConnected])

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Group Invitations</h2>
        
        {!groupId && (
          <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <UserPlusIcon className="h-4 w-4 mr-2" />
                Invite to Group
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite to Group</DialogTitle>
                <DialogDescription>
                  Search for users to invite to your group.
                </DialogDescription>
              </DialogHeader>
              
              {myGroups.length === 0 ? (
                <div className="text-center py-4">
                  <UserGroupIcon className="h-12 w-12 mx-auto text-gray-400" />
                  <h3 className="mt-2 text-lg font-medium">No groups</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    You need to create or join a group before you can invite others.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="group" className="text-sm font-medium">
                        Select Group
                      </label>
                      <select
                        id="group"
                        className="w-full p-2 border rounded-md"
                        value={selectedGroupId || ''}
                        onChange={(e) => setSelectedGroupId(parseInt(e.target.value))}
                      >
                        {myGroups.map((group) => (
                          <option key={group.id} value={group.id}>
                            {group.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="space-y-2">
                      <label htmlFor="search" className="text-sm font-medium">
                        Search Users
                      </label>
                      <Input
                        id="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Enter username or name"
                      />
                    </div>
                    
                    <div className="max-h-60 overflow-y-auto space-y-2">
                      {searchResults.length === 0 ? (
                        searchQuery ? (
                          <p className="text-center text-sm text-gray-500 py-4">
                            {isLoading ? 'Searching...' : 'No users found'}
                          </p>
                        ) : null
                      ) : (
                        searchResults.map((user: any) => (
                          <div 
                            key={user.id} 
                            className="flex items-center justify-between p-2 border rounded-md"
                          >
                            <div className="flex items-center space-x-2">
                              <Avatar>
                                <AvatarImage src={user.avatar} />
                                <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <span>{user.name}</span>
                            </div>
                            
                            <Button
                              size="sm"
                              disabled={isLoading || user.invited}
                              onClick={() => sendInvitation(user.id)}
                            >
                              {user.invited ? 'Invited' : 'Invite'}
                            </Button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsInviteDialogOpen(false)}>
                      Close
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        )}
      </div>
      
      {invitations.length === 0 ? (
        <div className="text-center py-10">
          <UserGroupIcon className="h-12 w-12 mx-auto text-gray-400" />
          <h3 className="mt-4 text-lg font-medium">No invitations</h3>
          <p className="mt-1 text-sm text-gray-500">
            You don't have any pending group invitations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {invitations.map((invitation) => (
            <Card key={invitation.id}>
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle>{invitation.groupTitle}</CardTitle>
                  <Badge>Invitation</Badge>
                </div>
                <CardDescription>
                  Invited by {invitation.inviterName}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">
                  {new Date(invitation.createdAt).toLocaleDateString()}
                </p>
              </CardContent>
              <CardFooter className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => respondToInvitation(invitation.id, 'reject')}
                  disabled={isLoading}
                >
                  Decline
                </Button>
                <Button
                  onClick={() => respondToInvitation(invitation.id, 'accept')}
                  disabled={isLoading}
                >
                  Accept
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
