'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Input, Card, CardBody, CardHeader, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@nextui-org/react"
import axios from 'axios'
import GroupInfoModal from './components/GroupInfoModal'
import GroupInvitations from './components/GroupInvitations'

// Configure axios defaults
axios.defaults.withCredentials = true
axios.defaults.headers.common['Content-Type'] = 'application/json'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface Group {
  id: number
  title: string
  description: string
  creatorId: number
  members: number
  isMember: boolean
  createdAt: string
  avatar?: string
}


export default function GroupPage() {
  const router = useRouter()
  const [groups, setGroups] = useState<Group[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [newGroup, setNewGroup] = useState({ title: '', description: '' })
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)

// Add the click handler
const handleGroupClick = (group: Group) => {
  if (group.isMember) {
    setSelectedGroup(group);
  }
};

  const onOpen = () => setIsOpen(true)
  const onClose = () => {
    setIsOpen(false)
    setError('')
    setNewGroup({ title: '', description: '' })
  }

  useEffect(() => {
    fetchGroups()
    // Fetch current user ID
    fetch(`${BASE_URL}/api/user`, {
      credentials: 'include'
    })
    .then(res => res.json())
    .then(data => {
      setCurrentUserId(data.userId)
    })
    .catch(err => console.error('Error fetching user:', err))
  }, [])

  const fetchGroups = async () => {
    try {
      console.log('Starting fetchGroups...');
      console.log('Using BASE_URL:', BASE_URL);
      
      const response = await axios.get(`${BASE_URL}/api/groups`, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
      
      console.log('Full response:', {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        data: response.data
      });
      
      if (response.data.success) {
        console.log('Setting groups:', response.data.groups);
        setGroups(response.data.groups || []);
      } else {
        console.error('Failed to fetch groups:', {
          error: response.data.error,
          details: response.data.details
        });
        setGroups([]);
      }
    } catch (err) {
      if (axios.isAxiosError(err)) {
        console.error('Axios error:', {
          message: err.message,
          response: {
            data: err.response?.data,
            status: err.response?.status,
            statusText: err.response?.statusText,
            headers: err.response?.headers
          },
          request: {
            url: err.config?.url,
            method: err.config?.method,
            withCredentials: err.config?.withCredentials,
            headers: err.config?.headers
          }
        });
      } else {
        console.error('Error in fetchGroups:', err);
      }
      setGroups([]);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    if (!newGroup.title || !newGroup.description) {
      setError('Please fill in all fields')
      setIsLoading(false)
      return
    }

    try {
      console.log('Creating group:', newGroup)
      const response = await axios.post(`${BASE_URL}/api/groups/create`, newGroup, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      })

      console.log('Create group response:', {
        status: response.status,
        statusText: response.statusText,
        data: response.data
      })

      if (response.data && response.data.success) {
        onClose()
        await fetchGroups() // Refresh the groups list
        setNewGroup({ title: '', description: '' })
      } else {
        setError(response.data.error || response.data.details || 'Failed to create group')
      }
    } catch (err) {
      console.error('Error creating group:', {
        error: err,
        response: axios.isAxiosError(err) ? {
          status: err.response?.status,
          data: err.response?.data,
          headers: err.response?.headers
        } : null
      })
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.error || err.response?.data?.details || 'Network error. Please try again.')
      } else {
        setError('An unexpected error occurred')
      }
    } finally {
      setIsLoading(false)
    }
  }

  const handleJoinRequest = async (groupId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/join/request`, {
        groupId: groupId
      }, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      })
      if (response.data && response.data.success) {
        await fetchGroups()
      }
    } catch (err) {
      console.error('Error requesting to join group:', err)
    }
  }

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Left sidebar */}
      <div className="w-1/4 bg-white border-r flex flex-col">
        <div className="p-4 border-b flex justify-between items-center">
          <h1 className="text-xl font-bold">Groups</h1>
          <Button color="primary" size="sm" onClick={onOpen}>
            New Group
          </Button>
        </div>
        
        {/* Group Invitations */}
        <div className="p-4 border-b">
          <GroupInvitations onInvitationAccepted={() => fetchGroups()} />
        </div>
        
        {/* Groups list */}
        <div className="flex-1 overflow-y-auto">
          {groups.map((group) => (
            <div
              key={group.id}
              className={`p-4 border-b hover:bg-gray-50 cursor-pointer ${
                selectedGroup?.id === group.id ? 'bg-gray-100' : ''
              }`}
              onClick={() => handleGroupClick(group)}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-semibold">{group.title}</h3>
                  <p className="text-sm text-gray-600 line-clamp-2">{group.description}</p>
                </div>
                {!group.isMember ? (
                  <Button 
                    color="primary" 
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleJoinRequest(group.id);
                    }}
                    className="ml-2"
                  >
                    Join
                  </Button>
                ) : (
                  <span className="text-sm text-green-500 ml-2">
                    Member
                  </span>
                )}
              </div>
              <div className="mt-2 text-xs text-gray-500">
                {group.members} members
              </div>
            </div>
          ))}
        </div>
      </div>
  
      {/* Right side - Chat interface or welcome screen */}
      <div className="flex-1 flex flex-col">
        {selectedGroup ? (
          <>
            {/* Chat header */}
            <div className="bg-white p-4 border-b flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div>
                  <h2 className="font-semibold">{selectedGroup.title}</h2>
                  <p className="text-sm text-gray-500">{selectedGroup.members} members</p>
                </div>
              </div>
              <Button
                color="primary"
                variant="light"
                size="sm"
                onPress={() => setShowGroupInfo(true)}
              >
                Group Info
              </Button>
            </div>

            {/* Chat messages area */}
            <div className="flex-1 bg-[#e5ded8] p-4 overflow-y-auto">
              {/* You can add messages here later */}
              <div className="flex justify-center items-center h-full text-gray-500">
                <div className="text-center">
                  <p className="mb-2">Messages are end-to-end encrypted</p>
                  <p>No messages yet</p>
                </div>
              </div>
            </div>
  
            {/* Message input */}
            <div className="bg-white p-4 flex items-center space-x-4">
              <div className="flex-1">
                <input
                  type="text"
                  placeholder="Type a message"
                  className="w-full px-4 py-2 border rounded-full focus:outline-none focus:border-primary"
                  disabled
                />
              </div>
              <button className="p-2 rounded-full bg-primary text-white">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-gray-50">
            <div className="text-center text-gray-500">
              <h2 className="text-xl font-semibold mb-2">Welcome to Groups</h2>
              <p>Select a group to start chatting</p>
            </div>
          </div>
        )}
      </div>

      {/* Add GroupInfoModal */}
      {selectedGroup && currentUserId && (
        <GroupInfoModal
          isOpen={showGroupInfo}
          onClose={() => setShowGroupInfo(false)}
          group={selectedGroup}
          currentUserId={currentUserId}
        />
      )}

      {/* Create Group Modal - Keep your existing Modal code */}
      <Modal 
        isOpen={isOpen} 
        onClose={onClose}
        scrollBehavior="inside"
      >
        <ModalContent>
          <form onSubmit={handleCreateGroup}>
            <ModalHeader>Create New Group</ModalHeader>
            <ModalBody>
              <div className="space-y-4">
                <Input
                  label="Title"
                  placeholder="Enter group title"
                  value={newGroup.title}
                  onChange={(e) => setNewGroup({ ...newGroup, title: e.target.value })}
                  required
                />
                <Input
                  label="Description"
                  placeholder="Enter group description"
                  value={newGroup.description}
                  onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
                  required
                />
                {error && <p className="text-red-500 text-sm">{error}</p>}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button 
                color="danger" 
                variant="light" 
                type="button" 
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button 
                color="primary" 
                type="submit"
                isLoading={isLoading}
              >
                Create Group
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </div>
  )
}