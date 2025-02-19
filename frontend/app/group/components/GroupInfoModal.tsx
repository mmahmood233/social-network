'use client'

import { useState, useEffect } from 'react'
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  Button,
  Avatar,
  Input,
  Divider
} from "@nextui-org/react"
import { toast } from 'react-hot-toast'

interface GroupMember {
  id: number
  nickname: string
  avatar: string
  role: 'admin' | 'member'
}

interface GroupInfoModalProps {
  isOpen: boolean
  onClose: () => void
  group: {
    id: number
    title: string
    description: string
    creatorId: number
    members: number
    avatar?: string
  }
  currentUserId: number
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

export default function GroupInfoModal({ isOpen, onClose, group, currentUserId }: GroupInfoModalProps) {
  const [members, setMembers] = useState<GroupMember[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [isInviting, setIsInviting] = useState(false)

  useEffect(() => {
    if (isOpen && group.id) {
      fetchGroupMembers()
    }
  }, [isOpen, group.id])

  const fetchGroupMembers = async () => {
    try {
      setIsLoading(true)
      console.log('Fetching members for group:', group.id)
      const response = await fetch(`${BASE_URL}/api/groups/${group.id}/members`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      })
      
      console.log('Response status:', response.status)
      if (!response.ok) {
        throw new Error('Failed to fetch members')
      }

      const data = await response.json()
      console.log('Response data:', data)
      
      if (data.success) {
        console.log('Setting members:', data.members)
        setMembers(data.members || [])
      } else {
        throw new Error(data.error || 'Failed to fetch members')
      }
    } catch (err) {
      console.error('Error fetching group members:', err)
      setMembers([])
    } finally {
      setIsLoading(false)
    }
  }

  const handleRemoveMember = async (memberId: number) => {
    if (!confirm('Are you sure you want to remove this member?')) return

    setIsLoading(true)
    try {
      const response = await fetch(`${BASE_URL}/api/groups/${group.id}/members/${memberId}`, {
        method: 'DELETE',
        credentials: 'include'
      })

      if (response.ok) {
        setMembers(members.filter(member => member.id !== memberId))
      }
    } catch (err) {
      console.error('Error removing member:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleInviteMember = async () => {
    if (!inviteEmail) {
      toast.error('Please enter an email address');
      return;
    }
    
    try {
      setIsInviting(true);
      const response = await fetch(`${BASE_URL}/api/groups/invite`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          groupId: group.id,
          inviteeEmail: inviteEmail
        })
      });

      const data = await response.json();

      if (data.success) {
        toast.success(data.message || 'Invitation sent successfully');
        setInviteEmail('');
      } else {
        throw new Error(data.error || 'Failed to send invitation');
      }
    } catch (error: any) {
      console.error('Error inviting member:', error);
      toast.error(error.message || 'Failed to send invitation');
    } finally {
      setIsInviting(false);
    }
  };

  const filteredMembers = members.filter(member =>
    member.nickname.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose}
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center space-x-4">
          <Avatar
            src={group.avatar || "https://via.placeholder.com/150"}
            className="w-16 h-16"
          />
          <div>
            <h2 className="text-xl font-bold">{group.title}</h2>
            <p className="text-sm text-gray-500">{members.length} members</p>
          </div>
        </ModalHeader>
        
        <ModalBody>
          <div className="space-y-6">
            {/* Description */}
            <div>
              <h3 className="text-lg font-semibold mb-2">About</h3>
              <p className="text-gray-600">{group.description}</p>
            </div>

            <Divider />

            {/* Members Section */}
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Members</h3>
                {members.find(m => m.id === currentUserId)?.role === 'admin' && (
                  <Button
                    color="primary"
                    onClick={() => setInviteEmail('')}
                    size="sm"
                  >
                    Invite Members
                  </Button>
                )}
              </div>

              {/* Search Members */}
              <Input
                type="text"
                placeholder="Search members"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="mb-4"
              />

              {/* Members List */}
              <div className="space-y-4">
                {isLoading ? (
                  <div className="flex justify-center py-4">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                  </div>
                ) : (
                  filteredMembers.map((member) => (
                    <div key={member.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50">
                      <div className="flex items-center space-x-3">
                        <Avatar
                          src={member.avatar || "https://via.placeholder.com/150"}
                          className="w-10 h-10"
                        />
                        <div>
                          <p className="font-medium">{member.nickname}</p>
                          <p className="text-xs text-gray-500">
                            {member.role === 'admin' ? 'Admin' : 'Member'}
                          </p>
                        </div>
                      </div>
                      {members.find(m => m.id === currentUserId)?.role === 'admin' && 
                       member.id !== currentUserId && (
                        <Button
                          color="danger"
                          variant="light"
                          size="sm"
                          onClick={() => handleRemoveMember(member.id)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  ))
                )}

                {!isLoading && filteredMembers.length === 0 && (
                  <div className="text-center py-4 text-gray-500">
                    No members found
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalBody>
      </ModalContent>
    </Modal>
  )
}