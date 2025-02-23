'use client'

import { useState, useEffect } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Avatar, Chip } from "@nextui-org/react"
import { UserPlusIcon, UserMinusIcon } from "@heroicons/react/24/outline"
import axios from 'axios'
import AddMemberModal from './AddMemberModal'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface Member {
  id: number
  nickname: string
  avatar?: string
  role: string
}

interface Group {
  id: number
  title: string
  description: string
  creatorId: number
  members: number
  createdAt: string
  avatar?: string
}

interface GroupInfoModalProps {
  isOpen: boolean
  onClose: () => void
  group: Group | null
  currentUserId: number | null
}

export default function GroupInfoModal({ isOpen, onClose, group, currentUserId }: GroupInfoModalProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)

  useEffect(() => {
    if (isOpen && group) {
      fetchMembers()
    }
  }, [isOpen, group])

  const fetchMembers = async () => {
    if (!group) return
    
    setIsLoading(true)
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/${group.id}/members`, {
        withCredentials: true
      })
      if (response.data.success) {
        setMembers(response.data.members)
      }
    } catch (err) {
      console.error('Error fetching members:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const removeMember = async (memberId: number) => {
    if (!group) return
    
    setIsLoading(true)
    try {
      const response = await axios.delete(`${BASE_URL}/api/groups/${group.id}/members/${memberId}`, {
        withCredentials: true
      })
      if (response.data.success) {
        await fetchMembers() // Refresh member list
      }
    } catch (err) {
      console.error('Error removing member:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const isGroupCreator = group && currentUserId === group.creatorId

  return (
    <>
      <Modal 
        isOpen={isOpen} 
        onClose={onClose}
        size="2xl"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <h3 className="text-lg font-semibold">{group?.title}</h3>
            <p className="text-sm text-gray-500">{group?.description}</p>
          </ModalHeader>
          <ModalBody>
            <div className="flex justify-between items-center mb-4">
              <h4 className="text-md font-medium">Members ({members.length})</h4>
              {isGroupCreator && (
                <Button
                  color="primary"
                  variant="light"
                  startContent={<UserPlusIcon className="h-5 w-5" />}
                  onClick={() => setShowAddMember(true)}
                >
                  Add Member
                </Button>
              )}
            </div>

            <div className="space-y-2">
              {members.map(member => (
                <div key={member.id} className="flex items-center justify-between p-2 rounded-lg border border-gray-200">
                  <div className="flex items-center gap-2">
                    <Avatar
                      src={member.avatar}
                      name={member.nickname}
                      size="sm"
                    />
                    <span>{member.nickname}</span>
                    {member.role === 'creator' && (
                      <Chip size="sm" color="primary">Creator</Chip>
                    )}
                  </div>
                  {isGroupCreator && member.id !== currentUserId && (
                    <Button
                      color="danger"
                      variant="light"
                      isIconOnly
                      onClick={() => removeMember(member.id)}
                      isLoading={isLoading}
                    >
                      <UserMinusIcon className="h-5 w-5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button color="danger" variant="light" onClick={onClose}>
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <AddMemberModal
        isOpen={showAddMember}
        onClose={() => setShowAddMember(false)}
        groupId={group?.id || 0}
        onMemberAdded={fetchMembers}
      />
    </>
  )
}