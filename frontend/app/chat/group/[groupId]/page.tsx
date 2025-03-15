'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { 
  PhoneIcon, 
  VideoCameraIcon, 
  PaperClipIcon, 
  PaperAirplaneIcon,
  ArrowLeftIcon,
  FaceSmileIcon
} from "@heroicons/react/24/outline"
import axios from 'axios'
import data from '@emoji-mart/data'
import Picker from '@emoji-mart/react'
import { withAuth } from '@/utils/auth'
import LogoutButton from '../../../components/LogoutButton'

interface Message {
  id: number
  senderId: number
  content: string
  timestamp: string
  senderName: string
  senderAvatar?: string
}

interface GroupDetails {
  id: number
  title: string
  description: string
  members: number
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

function GroupChatPage() {
  const router = useRouter()
  const params = useParams()
  const groupId = params.groupId as string
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [groupDetails, setGroupDetails] = useState<GroupDetails | null>(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const pollingInterval = useRef<NodeJS.Timeout | null>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    if (groupId) {
      console.log('Group ID:', groupId)
      fetchGroupDetails()
      fetchMessages()
      
      // Start polling for new messages
      pollingInterval.current = setInterval(fetchMessages, 3000)
    }

    return () => {
      if (pollingInterval.current) {
        clearInterval(pollingInterval.current)
      }
    }
  }, [groupId])

  const fetchGroupDetails = async () => {
    try {
      console.log('Fetching group details for group:', groupId)
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
        withCredentials: true
      })
      if (response.data.success) {
        setGroupDetails(response.data.group)
      }
    } catch (error) {
      console.error('Error fetching group details:', error)
    }
  }

  const fetchMessages = async () => {
    try {
      console.log('Fetching messages for group:', groupId)
      const response = await axios.get(`${BASE_URL}/api/chat/group/${groupId}/messages`, {
        withCredentials: true
      })
      console.log('Messages response:', response.data)
      if (response.data.success) {
        setMessages(response.data.messages || [])
      }
    } catch (error) {
      console.error('Error fetching messages:', error)
    }
  }

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return

    try {
      console.log('Sending message to group:', groupId)
      const response = await axios.post(`${BASE_URL}/api/chat/group/${groupId}/messages`, {
        content: newMessage
      }, {
        withCredentials: true
      })
      console.log('Send message response:', response.data)

      if (response.data.success) {
        setNewMessage('')
        fetchMessages() // Refresh messages immediately
      }
    } catch (error) {
      console.error('Error sending message:', error)
    }
  }

  const onEmojiSelect = (emoji: any) => {
    setNewMessage(prev => prev + emoji.native)
    setShowEmojiPicker(false)
  }

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      {/* Header */}
      <div className="bg-white border-b">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button
                type="button"
                className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                onClick={() => router.back()}
              >
                <ArrowLeftIcon className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg font-semibold">{groupDetails?.title}</h1>
                <p className="text-sm text-gray-500">{groupDetails?.members} members</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
              >
                <PhoneIcon className="w-5 h-5" />
              </button>
              <button
                type="button"
                className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
              >
                <VideoCameraIcon className="w-5 h-5" />
              </button>
              <LogoutButton 
                className="font-medium p-0 inline-flex items-center justify-center bg-transparent hover:bg-transparent shadow-none border-0"
                showTooltip={false}
              >
                Logout
              </LogoutButton>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="container mx-auto p-4">
        <div className="bg-white rounded-lg border shadow-sm">
          {/* Messages */}
          <div className="h-[calc(100vh-280px)] overflow-y-auto p-4">
            <div className="flex flex-col space-y-4">
              {messages.length > 0 ? (
                messages.map((message) => (
                  <div key={message.id} className="flex items-start space-x-3">
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                      {message.senderAvatar ? (
                        <img src={message.senderAvatar} alt={message.senderName} className="w-full h-full rounded-full" />
                      ) : (
                        <span className="text-sm">{message.senderName[0].toUpperCase()}</span>
                      )}
                    </div>
                    <div>
                      <div className="flex items-baseline space-x-2">
                        <span className="font-medium">{message.senderName}</span>
                        <span className="text-xs text-gray-500">
                          {new Date(message.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-gray-800 mt-1">{message.content}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center text-gray-500 py-4">
                  No messages yet. Start the conversation!
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Area */}
          <div className="border-t p-4">
            <div className="flex items-center space-x-2">
              <button
                type="button"
                className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
              >
                <PaperClipIcon className="w-5 h-5" />
              </button>
              <div className="relative flex-1">
                <div className="relative w-full">
                  <Input
                    placeholder="Type a message..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                    className="pr-20"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center space-x-2">
                    <button
                      type="button"
                      className="h-8 w-8 p-0 inline-flex items-center justify-center rounded-md"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    >
                      <FaceSmileIcon className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      className="h-8 w-8 p-0 inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground"
                      onClick={handleSendMessage}
                    >
                      <PaperAirplaneIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {showEmojiPicker && (
                  <div className="absolute bottom-full right-0 mb-2">
                    <Picker
                      data={data}
                      onEmojiSelect={onEmojiSelect}
                      theme="light"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default withAuth(GroupChatPage)
