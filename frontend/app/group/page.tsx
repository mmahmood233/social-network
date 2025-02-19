'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Input, Card, CardBody, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@nextui-org/react"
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
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Groups</h1>
        <Button 
          color="primary"
          onClick={onOpen}
        >
          Create Group
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {groups.map((group) => (
          <Card 
            key={group.id} 
            isPressable 
            onPress={() => handleGroupClick(group)}
            className="hover:shadow-lg transition-shadow"
          >
            <CardBody className="p-4">
              <div className="flex items-center space-x-4">
                <div className="w-16 h-16 rounded-full bg-gray-200 overflow-hidden">
                  {group.avatar && (
                    <img 
                      src={group.avatar} 
                      alt={group.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold">{group.title}</h3>
                  <p className="text-sm text-gray-500 line-clamp-2">{group.description}</p>
                  <div className="flex justify-between items-center mt-2">
                    <p className="text-xs text-gray-400">{group.members} members</p>
                    {!group.isMember && (
                      <Button 
                        color="primary" 
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleJoinRequest(group.id);
                        }}
                      >
                        Join
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>

      {groups.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-500">No groups found</p>
          <Button 
            color="primary" 
            variant="flat"
            className="mt-4"
            onClick={onOpen}
          >
            Create Your First Group
          </Button>
        </div>
      )}

      {/* Create Group Modal */}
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

      {/* Group Info Modal */}
      {selectedGroup && currentUserId && (
        <GroupInfoModal
          isOpen={showGroupInfo}
          onClose={() => setShowGroupInfo(false)}
          group={selectedGroup}
          currentUserId={currentUserId}
        />
      )}
    </div>
  )
}