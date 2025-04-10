'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import axios from 'axios'
import { withAuth } from '@/utils/auth'
import { useWebSocket } from '@/contexts/WebSocketContext'
import { showSuccess, showError } from '@/utils/toast'
import Link from 'next/link'
import GroupInvitations from './components/GroupInvitations'
import GroupRequests from './components/GroupRequests'
import GroupDetails from './details'
import {
  UserIcon,
  UsersIcon,
  PlusCircleIcon,
  BellIcon,
  ClockIcon,
  MagnifyingGlassCircleIcon,
  ChatBubbleLeftEllipsisIcon,
  ArrowRightCircleIcon,
  XMarkIcon,
  CheckIcon
} from '@heroicons/react/24/outline'

// API URL from environment variables
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

// Group interface
interface GroupData {
  id: number
  title: string
  description: string
  creatorId: number
  creatorName: string
  members: number
  isMember: boolean
  isCreator: boolean
  createdAt: string
  requestSent?: boolean
}

// Main component
const GroupsHub = () => {
  // State management
  const router = useRouter()
  const searchParams = useSearchParams()
  const groupId = searchParams.get('id')
  
  // If groupId is present in the URL, show the group details page
  if (groupId) {
    return <GroupDetails />
  }
  
  const { isConnected, sendMessage } = useWebSocket()
  const [activeView, setActiveView] = useState<string>('my-groups')
  const [isCreating, setIsCreating] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [formData, setFormData] = useState({
    title: '',
    description: ''
  })
  const [allGroups, setAllGroups] = useState<GroupData[]>([])
  const [myGroups, setMyGroups] = useState<GroupData[]>([])
  const [discoverGroups, setDiscoverGroups] = useState<GroupData[]>([])
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0)

  // Form input handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  // Fetch all groups data
  const fetchGroups = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/api/groups`, {
        withCredentials: true
      })

      if (response.data.success) {
        const groups = response.data.groups || []
        setAllGroups(groups)
        
        // Filter groups based on membership
        setMyGroups(groups.filter((g: GroupData) => g.isMember || g.isCreator))
        setDiscoverGroups(groups.filter((g: GroupData) => !g.isMember && !g.isCreator))
      }
    } catch (error) {
      console.error('Failed to fetch groups:', error)
      showError('Could not load groups. Please try again later.')
    }
  }, [])

  // Create new group
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate form data
    if (!formData.title.trim()) {
      showError('Group title is required')
      return
    }
    
    setIsSubmitting(true)
    
    try {
      // Make API request with correct data structure
      const response = await axios.post(
        `${API_URL}/api/groups`,
        {
          title: formData.title,
          description: formData.description
        },
        { withCredentials: true }
      )
      
      // Handle successful response
      if (response.data.success) {
        // Reset form and state
        setFormData({ title: '', description: '' })
        setIsCreating(false)
        
        // Show success message
        showSuccess('Group created successfully!')
        
        // Refresh groups list
        setRefreshTrigger(prev => prev + 1)
        
        // Log success for debugging
        console.log('Group created:', response.data)
      }
    } catch (error: any) {
      // Handle error cases
      console.error('Error creating group:', error)
      const errorMessage = error.response?.data?.error || 'Failed to create group'
      showError(errorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Request to join a group
  const handleJoinRequest = async (groupId: number) => {
    try {
      setIsSubmitting(true)
      
      console.log('Sending join request for group:', groupId)
      
      // Use fetch API with simple JSON payload
      const response = await fetch(`${API_URL}/api/groups/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ groupId }),
        credentials: 'include'
      })
      
      const responseText = await response.text()
      console.log('Response status:', response.status)
      console.log('Response text:', responseText)
      
      let data
      try {
        data = JSON.parse(responseText)
      } catch (e) {
        console.error('Error parsing response:', e)
        throw new Error('Invalid response from server')
      }
      
      if (data.success) {
        showSuccess('Join request sent successfully')
        
        // Update local state to show request sent
        setDiscoverGroups(prev => 
          prev.map(group => 
            group.id === groupId ? { ...group, requestSent: true } : group
          )
        )
        
        // Trigger refresh of requests component
        window.dispatchEvent(new CustomEvent('refreshJoinRequests'))
      } else {
        throw new Error(data.error || 'Failed to send join request')
      }
    } catch (error: any) {
      console.error('Error sending join request:', error)
      
      // Show detailed error message
      const errorMessage = error.message || 'Failed to send join request'
      showError(errorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Filter groups based on search term
  const filterGroups = (groups: GroupData[]) => {
    if (!searchTerm.trim()) return groups
    
    const term = searchTerm.toLowerCase()
    return groups.filter(group => 
      group.title.toLowerCase().includes(term) ||
      group.description?.toLowerCase().includes(term) ||
      group.creatorName.toLowerCase().includes(term)
    )
  }

  // Handle WebSocket events
  useEffect(() => {
    // New group created
    const handleNewGroup = (event: CustomEvent) => {
      fetchGroups()
      
      const data = event.detail
      if (data.content?.message) {
        showSuccess(data.content.message)
      }
    }
    
    // Member joined a group
    const handleMemberJoined = (event: CustomEvent) => {
      const data = event.detail
      
      if (data.content?.groupId) {
        // Update member count in all relevant group lists
        const updateGroupInList = (list: GroupData[]) => 
          list.map(group => 
            group.id === data.content.groupId
              ? { ...group, members: data.content.memberCount || group.members + 1 }
              : group
          )
        
        setAllGroups(prev => updateGroupInList(prev))
        setMyGroups(prev => updateGroupInList(prev))
        setDiscoverGroups(prev => updateGroupInList(prev))
        
        // If current user joined, move group from discover to my groups
        const userId = parseInt(localStorage.getItem('userId') || '0')
        if (data.content.userId === userId) {
          const joinedGroup = discoverGroups.find(g => g.id === data.content.groupId)
          if (joinedGroup) {
            setDiscoverGroups(prev => prev.filter(g => g.id !== data.content.groupId))
            setMyGroups(prev => [...prev, { ...joinedGroup, isMember: true }])
          }
        }
      }
    }
    
    // Member left a group
    const handleMemberLeft = (event: CustomEvent) => {
      const data = event.detail
      
      if (data.content?.groupId) {
        // Update member count in all relevant group lists
        const updateGroupInList = (list: GroupData[]) => 
          list.map(group => 
            group.id === data.content.groupId
              ? { ...group, members: data.content.memberCount || group.members - 1 }
              : group
          )
        
        setAllGroups(prev => updateGroupInList(prev))
        setMyGroups(prev => updateGroupInList(prev))
        setDiscoverGroups(prev => updateGroupInList(prev))
        
        // If current user left, move group from my groups to discover
        const userId = parseInt(localStorage.getItem('userId') || '0')
        if (data.content.userId === userId) {
          const leftGroup = myGroups.find(g => g.id === data.content.groupId)
          if (leftGroup) {
            setMyGroups(prev => prev.filter(g => g.id !== data.content.groupId))
            setDiscoverGroups(prev => [...prev, { ...leftGroup, isMember: false }])
          }
        }
      }
    }
    
    // Invitation accepted locally
    const handleInvitationAccepted = () => {
      fetchGroups()
    }
    
    // Join request accepted
    const handleJoinRequestAccepted = () => {
      fetchGroups()
    }
    
    // Add event listeners
    window.addEventListener('group:newGroup', handleNewGroup as EventListener)
    window.addEventListener('group:memberJoined', handleMemberJoined as EventListener)
    window.addEventListener('group:memberLeft', handleMemberLeft as EventListener)
    window.addEventListener('invitationAcceptedLocally', handleInvitationAccepted as EventListener)
    window.addEventListener('group:joinRequestAccepted', handleJoinRequestAccepted as EventListener)
    window.addEventListener('refreshGroups', fetchGroups)
    
    // Clean up event listeners
    return () => {
      window.removeEventListener('group:newGroup', handleNewGroup as EventListener)
      window.removeEventListener('group:memberJoined', handleMemberJoined as EventListener)
      window.removeEventListener('group:memberLeft', handleMemberLeft as EventListener)
      window.removeEventListener('invitationAcceptedLocally', handleInvitationAccepted as EventListener)
      window.removeEventListener('group:joinRequestAccepted', handleJoinRequestAccepted as EventListener)
      window.removeEventListener('refreshGroups', fetchGroups)
    }
  }, [fetchGroups, myGroups, discoverGroups])

  // Initial data fetch
  useEffect(() => {
    fetchGroups()
  }, [fetchGroups, refreshTrigger])

  // Render create group form
  const renderCreateGroupForm = () => (
    <div className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-2xl p-6 shadow-lg border border-purple-100 animate-in slide-in-from-top duration-300">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-xl font-bold text-purple-800">Create New Group</h3>
        <button 
          onClick={() => setIsCreating(false)}
          className="p-2 rounded-full hover:bg-purple-100 transition-colors"
        >
          <XMarkIcon className="h-5 w-5 text-purple-600" />
        </button>
      </div>
      
      <form onSubmit={handleCreateGroup} className="space-y-4">
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-purple-700 mb-1">
            Group Name *
          </label>
          <input
            id="title"
            name="title"
            type="text"
            value={formData.title}
            onChange={handleInputChange}
            placeholder="Enter a name for your group"
            className="w-full px-4 py-2 bg-white border border-purple-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
            required
          />
        </div>
        
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-purple-700 mb-1">
            Description (Optional)
          </label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            placeholder="What's this group about?"
            rows={3}
            className="w-full px-4 py-2 bg-white border border-purple-200 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
          />
        </div>
        
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => setIsCreating(false)}
            className="px-4 py-2 border border-purple-300 rounded-lg text-purple-700 hover:bg-purple-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!formData.title.trim() || isSubmitting}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isSubmitting ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      </form>
    </div>
  )

  // Render my groups view
  const renderMyGroups = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-purple-900">My Groups</h2>
        <button 
          onClick={() => setIsCreating(true)}
          className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-full transition-colors"
          disabled={isCreating}
        >
          <PlusCircleIcon className="h-5 w-5" />
          <span>New Group</span>
        </button>
      </div>
      
      {isCreating && renderCreateGroupForm()}
      
      {myGroups.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-8 text-center">
          <div className="bg-purple-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-4">
            <UsersIcon className="h-10 w-10 text-purple-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">No Groups Yet</h3>
          <p className="mt-2 text-gray-600 max-w-md mx-auto">
            You haven't joined any groups yet. Create your own group or discover existing ones to get started.
          </p>
          <button 
            onClick={() => setIsCreating(true)}
            className="mt-4 inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2 rounded-full transition-colors"
          >
            <PlusCircleIcon className="h-5 w-5" />
            <span>Create Your First Group</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filterGroups(myGroups).map((group) => (
            <div 
              key={group.id} 
              className="bg-white rounded-2xl shadow-md overflow-hidden hover:shadow-lg transition-shadow duration-300 border border-gray-100 group"
            >
              <div className="p-6">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="text-lg font-semibold text-gray-900 group-hover:text-purple-700 transition-colors">{group.title}</h3>
                  {group.isCreator && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                      Creator
                    </span>
                  )}
                </div>
                
                <p className="text-gray-600 text-sm line-clamp-2 mb-4 h-10">
                  {group.description || 'No description provided'}
                </p>
                
                <div className="flex items-center text-sm text-gray-500 mb-4">
                  <UsersIcon className="h-4 w-4 mr-1.5 text-purple-500" />
                  <span>{group.members} {group.members === 1 ? 'member' : 'members'}</span>
                </div>
                
                <div className="flex gap-2">
                  <a
                    href={`/group?id=${group.id}`}
                    className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <UsersIcon className="h-4 w-4" />
                    <span>View</span>
                  </a>
                  <Link
                    href={`/chat/group/${group.id}`}
                    className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-purple-600 rounded-lg text-white hover:bg-purple-700 transition-colors"
                  >
                    <ChatBubbleLeftEllipsisIcon className="h-4 w-4" />
                    <span>Chat</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  // Render discover groups view
  const renderDiscoverGroups = () => (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-purple-900">Discover Groups</h2>
        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search groups..."
            className="pl-10 pr-4 py-2 border border-purple-200 rounded-full focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
          />
          <MagnifyingGlassCircleIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-purple-400" />
        </div>
      </div>

      {discoverGroups.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-8 text-center">
          <div className="bg-purple-100 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-4">
            <MagnifyingGlassCircleIcon className="h-10 w-10 text-purple-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900">No Groups to Discover</h3>
          <p className="mt-2 text-gray-600 max-w-md mx-auto">
            There are no public groups available to join at the moment. Why not create your own?
          </p>
          <button 
            onClick={() => {
              setActiveView('my-groups');
              setIsCreating(true);
            }}
            className="mt-4 inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2 rounded-full transition-colors"
          >
            <PlusCircleIcon className="h-5 w-5" />
            <span>Create a Group</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filterGroups(discoverGroups).map((group: GroupData) => (
            <div 
              key={group.id} 
              className="bg-white rounded-2xl shadow-md overflow-hidden hover:shadow-lg transition-shadow duration-300 border border-gray-100 group"
            >
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900 group-hover:text-purple-700 transition-colors mb-3">{group.title}</h3>
                <p className="text-gray-600 text-sm line-clamp-2 mb-4 h-10">
                  {group.description || 'No description provided'}
                </p>
                
                <div className="flex flex-col gap-2 text-sm text-gray-500 mb-4">
                  <div className="flex items-center">
                    <UsersIcon className="h-4 w-4 mr-1.5 text-purple-500" />
                    <span>{group.members} {group.members === 1 ? 'member' : 'members'}</span>
                  </div>
                  <div className="flex items-center">
                    <ClockIcon className="h-4 w-4 mr-1.5 text-purple-500" />
                    <span>Created {new Date(group.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center">
                    <UserIcon className="h-4 w-4 mr-1.5 text-purple-500" />
                    <span>Created by {group.creatorName}</span>
                  </div>
                </div>
                
                <button 
                  onClick={() => handleJoinRequest(group.id)}
                  disabled={isSubmitting || group.requestSent}
                  className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                    group.requestSent 
                      ? 'bg-gray-100 text-gray-500 cursor-not-allowed' 
                      : 'bg-purple-600 text-white hover:bg-purple-700'
                  }`}
                >
                  {group.requestSent ? (
                    <>
                      <CheckIcon className="h-5 w-5" />
                      <span>Request Sent</span>
                    </>
                  ) : (
                    <>
                      <ArrowRightCircleIcon className="h-5 w-5" />
                      <span>Request to Join</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  // Main render function
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 bg-gray-50 min-h-screen">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar */}
        <div className="lg:w-64 flex-shrink-0">
          <div className="sticky top-20">
            <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden">
              <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-purple-500 to-indigo-600 text-white">
                <h1 className="text-xl font-bold">Groups Hub</h1>
                <p className="text-sm text-purple-100 mt-1">Connect with others</p>
              </div>
              
              <nav className="p-3">
                <button
                  onClick={() => setActiveView('my-groups')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors mb-1 ${
                    activeView === 'my-groups' 
                      ? 'bg-purple-100 text-purple-800' 
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <UsersIcon className="h-5 w-5" />
                  <span className="font-medium">My Groups</span>
                </button>
                
                <button
                  onClick={() => setActiveView('discover')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors mb-1 ${
                    activeView === 'discover' 
                      ? 'bg-purple-100 text-purple-800' 
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <MagnifyingGlassCircleIcon className="h-5 w-5" />
                  <span className="font-medium">Discover</span>
                </button>
                
                <button
                  onClick={() => setActiveView('invitations')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors mb-1 ${
                    activeView === 'invitations' 
                      ? 'bg-purple-100 text-purple-800' 
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <BellIcon className="h-5 w-5" />
                  <span className="font-medium">Invitations</span>
                </button>
                
                <button
                  onClick={() => setActiveView('requests')}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors mb-1 ${
                    activeView === 'requests' 
                      ? 'bg-purple-100 text-purple-800' 
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <ClockIcon className="h-5 w-5" />
                  <span className="font-medium">Requests</span>
                </button>
              </nav>
              
              <div className="p-4 border-t border-gray-100">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                  <span className="text-sm text-gray-500">
                    {isConnected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Main Content */}
        <div className="flex-1">
          {activeView === 'my-groups' && renderMyGroups()}
          {activeView === 'discover' && renderDiscoverGroups()}
          {activeView === 'invitations' && <GroupInvitations />}
          {activeView === 'requests' && <GroupRequests />}
        </div>
      </div>
    </div>
  )
}

export default withAuth(GroupsHub)
