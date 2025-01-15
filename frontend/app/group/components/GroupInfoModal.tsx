'use client'

import { useState, useEffect } from 'react'
import {
  Modal,
  ModalContent,
  Button,
  Avatar,
  Input,
  Divider
} from "@nextui-org/react"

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

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8800'

export default function GroupInfoModal({ isOpen, onClose, group, currentUserId }: GroupInfoModalProps) {
  const [members, setMembers] = useState<GroupMember[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)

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

  const filteredMembers = members.filter(member =>
    member.nickname.toLowerCase().includes(searchQuery.toLowerCase())
  )

  return (
    <div className={`fixed top-0 right-0 h-full w-[400px] bg-white shadow-lg transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-xl font-semibold">Group Info</h2>
          <Button isIconOnly variant="light" onClick={onClose}>
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </Button>
        </div>

        {/* Group Info Section */}
        <div className="p-4 border-b">
          <div className="flex items-center space-x-4">
            <Avatar
              src={group.avatar || "https://via.placeholder.com/150"}
              className="w-16 h-16"
            />
            <div>
              <h3 className="text-lg font-semibold">{group.title}</h3>
              <p className="text-sm text-gray-500">{members.length} members</p>
            </div>
          </div>
        </div>

        {/* Search Bar */}
        <div className="p-4 border-b">
          <Input
            type="text"
            placeholder="Search members"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />
        </div>

        {/* Members List */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-4">
            <h4 className="text-sm font-semibold text-gray-500 mb-3">
              {members.length} MEMBERS
            </h4>
            <div className="space-y-3">
              {isLoading ? (
                <div className="flex justify-center items-center h-32">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : (
                filteredMembers.map((member) => (
                  <div key={member.id} className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Avatar
                        src={member.avatar || "https://via.placeholder.com/150"}
                        className="w-10 h-10"
                        alt={member.nickname}
                      />
                      <div>
                        <p className="font-medium">
                          {member.nickname}
                          {member.id === currentUserId && " (You)"}
                        </p>
                        {member.role === 'admin' && (
                          <span className="text-sm text-green-600">Group admin</span>
                        )}
                      </div>
                    </div>
                    {group.creatorId === currentUserId && member.id !== currentUserId && (
                      <Button
                        size="sm"
                        color="danger"
                        variant="light"
                        isLoading={isLoading}
                        onPress={() => handleRemoveMember(member.id)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Add Members Button */}
        <div className="p-4 border-t">
          <Button 
            className="w-full"
            color="primary"
            variant="flat"
          >
            Add Members
          </Button>
        </div>
      </div>
    </div>
  )
}