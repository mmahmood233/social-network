'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Input, Card, CardBody, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@nextui-org/react"
import { 
  PlusIcon, 
  UserPlusIcon, 
  ChatBubbleLeftIcon,
  PhoneIcon,
  VideoCameraIcon,
  EllipsisHorizontalIcon,
  PaperClipIcon,
  PaperAirplaneIcon,
  CalendarIcon
} from "@heroicons/react/24/outline";
import axios from 'axios'
import GroupInfoModal from './components/GroupInfoModal'
// import GroupInvitations from './components/GroupInvitations'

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

interface Member {
  id: number
  nickname: string
  avatar?: string
  role: string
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
  const [members, setMembers] = useState<Member[]>([])

// Add the click handler
const handleGroupClick = (group: Group) => {
  if (group.isMember) {
    setSelectedGroup(group);
    setShowGroupInfo(true);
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
    <div className="min-h-screen bg-[#f5f5f5]">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="container mx-auto px-4 py-3">
          <nav className="flex items-center space-x-2 text-sm text-gray-600">
            <button onClick={() => router.push('/')} className="hover:text-gray-900">Home</button>
            <span>/</span>
            <button onClick={() => setSelectedGroup(null)} className="hover:text-gray-900">Groups</button>
            {selectedGroup && (
              <>
                <span>/</span>
                <span className="text-gray-900">{selectedGroup.title}</span>
              </>
            )}
          </nav>
        </div>
      </div>

      {selectedGroup ? (
        // Group Detail View
        <div className="container mx-auto p-4">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h1 className="text-2xl font-semibold mb-2">{selectedGroup.title}</h1>
            <p className="text-gray-600 mb-4">{selectedGroup.description}</p>
            
            <div className="flex items-center text-sm text-gray-500 space-x-4 mb-6">
              <div className="flex items-center">
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                <span>{selectedGroup.members} members</span>
              </div>
              <div className="flex items-center">
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span>Created on {new Date(selectedGroup.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="flex space-x-3 mb-8">
              <Button 
                color="primary"
                startContent={<PlusIcon className="w-4 h-4" />}
              >
                Create Post
              </Button>
              <Button 
                color="primary"
                variant="bordered"
                startContent={<UserPlusIcon className="w-4 h-4" />}
              >
                Invite Members
              </Button>
              <Button 
                color="primary"
                variant="bordered"
                startContent={<CalendarIcon className="w-4 h-4" />}
              >
                Create Event
              </Button>
              <Button
                color="primary"
                variant="bordered"
                startContent={<ChatBubbleLeftIcon className="w-4 h-4" />}
                onClick={() => router.push(`/chat/group/${selectedGroup?.id}`)}
              >
                Open Group Chat
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Members Section */}
              <div>
                <div className="bg-white rounded-lg border p-4">
                  <h2 className="font-semibold mb-4">Members</h2>
                  <div className="space-y-3">
                    {members.length > 0 ? (
                      members.map((member) => (
                        <div key={member.id} className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                            {member.avatar ? (
                              <img src={member.avatar} alt={member.nickname} className="w-full h-full rounded-full" />
                            ) : (
                              <span className="text-sm">{member.nickname[0].toUpperCase()}</span>
                            )}
                          </div>
                          <span className="flex-1">{member.nickname}</span>
                          <span className="text-xs text-gray-500">{member.role}</span>
                        </div>
                      ))
                    ) : (
                      <div className="text-center text-gray-500 py-4">
                        No members found
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Events Section */}
              <div className="md:col-span-2">
                <div className="bg-white rounded-lg border p-4">
                  <h2 className="font-semibold mb-4">Upcoming Events</h2>
                  <div className="space-y-4">
                    <div className="text-center text-gray-500 py-4">
                      No upcoming events
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        // Groups List View
        <div className="container mx-auto p-4">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-semibold">Groups</h1>
            <Button 
              color="primary"
              onClick={onOpen}
              startContent={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              }
            >
              Create Group
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((group) => (
              <div 
                key={group.id}
                className="bg-white rounded-lg border shadow-sm hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => handleGroupClick(group)}
              >
                <div className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold">{group.title}</h3>
                    {group.isMember ? (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">Joined</span>
                    ) : (
                      <Button
                        size="sm"
                        color="primary"
                        variant="flat"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleJoinRequest(group.id);
                        }}
                      >
                        Request to Join
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 mb-3">{group.description}</p>
                  <div className="flex items-center text-sm text-gray-500">
                    <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                    </svg>
                    <span>{group.members} members</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      <Modal 
        isOpen={isOpen} 
        onClose={onClose}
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
  );
}