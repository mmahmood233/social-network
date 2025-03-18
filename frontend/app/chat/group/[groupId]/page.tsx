'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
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
import { useWebSocket } from '@/contexts/WebSocketContext'
import { v4 as uuidv4 } from 'uuid'
import type { ReactElement } from 'react'

interface Message {
  id?: number
  senderId: number
  content: string
  timestamp: string
  senderName: string
  senderAvatar?: string
  clientMessageId?: string
  status?: 'sending' | 'sent' | 'error'
}

interface GroupDetails {
  id: number
  title: string
  description: string
  members: number
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

const GroupChatPage = (): ReactElement => {
  const router = useRouter()
  const params = useParams()
  const groupId = parseInt(params.groupId as string)
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [groupDetails, setGroupDetails] = useState<GroupDetails | null>(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const isSendingRef = useRef(false)
  const { sendMessage, lastMessage, isConnected } = useWebSocket()
  
  // Display connection status for debugging
  useEffect(() => {
    console.log('WebSocket connection status:', isConnected ? 'Connected' : 'Disconnected')
  }, [isConnected])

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
      fetchGroupMembers() // Fetch group members to pre-populate user cache
    }
  }, [groupId])
  
  // Fetch all group members to pre-populate the user cache
  const fetchGroupMembers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}/members`, {
        withCredentials: true
      });
      
      if (response.data.success && response.data.members) {
        const members = response.data.members;
        const newCache: Record<number, string> = {};
        
        members.forEach((member: any) => {
          if (member.id && (member.username || member.name)) {
            newCache[member.id] = member.username || member.name;
          }
        });
        
        setUserCache(prev => ({
          ...prev,
          ...newCache
        }));
        
        console.log('Pre-populated user cache with group members:', newCache);
      }
    } catch (error) {
      console.error('Error fetching group members:', error);
    }
  };

  // Optimized handler for incoming WebSocket messages
  useEffect(() => {
    if (!lastMessage) return

    // Fast path: Only process relevant group messages
    if (lastMessage.type === 'groupChat' && lastMessage.groupId === groupId) {
      // Fast extraction with type checking
      let messageContent = '';
      let clientMessageId = '';
      let messageStatus: 'sending' | 'sent' | 'error' = 'sent'; // Default status
      
      // Extract content with minimal type checking
      if (typeof lastMessage.content === 'object' && lastMessage.content !== null) {
        const contentObj = lastMessage.content as any;
        messageContent = contentObj.content || '';
        clientMessageId = contentObj.clientMessageId || '';
        messageStatus = contentObj.status || 'sent';
      } else if (typeof lastMessage.content === 'string') {
        messageContent = lastMessage.content;
      }
      
      // Skip processing if missing critical data
      if (!clientMessageId) return;
      
      // Fast path: Use existing sender name or get from cache
      let senderName = lastMessage.senderName;
      if (!senderName && lastMessage.senderId) {
        // Try to get from cache first
        senderName = getUserNameById(lastMessage.senderId) || 'Unknown';
        
        // If not in cache, fetch in background without blocking
        if (senderName === 'Unknown' || senderName.startsWith('User ')) {
          setTimeout(() => fetchUserName(lastMessage.senderId), 0);
        }
      }

      // Optimized message state update with immutable pattern
      setMessages((prevMessages: Message[]) => {
        // Fast lookup with Map instead of findIndex for large message lists
        const messageMap = new Map(prevMessages.map(msg => [msg.clientMessageId, msg]));
        const existingMessage = messageMap.get(clientMessageId);
        
        if (!existingMessage) {
          // New message - add it
          const newMsg: Message = {
            id: lastMessage.id,
            senderId: lastMessage.senderId,
            content: messageContent,
            timestamp: lastMessage.timestamp || new Date().toISOString(),
            senderName: senderName || 'Unknown',
            senderAvatar: lastMessage.senderAvatar,
            clientMessageId: clientMessageId,
            status: messageStatus as 'sending' | 'sent' | 'error'
          }
          return [...prevMessages, newMsg];
        }

        // Update existing message - only if status or ID changed
        if (existingMessage.status !== 'sent' || !existingMessage.id) {
          return prevMessages.map(msg => 
            msg.clientMessageId === clientMessageId 
              ? { ...msg, status: 'sent', id: lastMessage.id || msg.id }
              : msg
          );
        }
        
        // No changes needed
        return prevMessages;
      });
    }
  }, [lastMessage, groupId])

  // User cache to store usernames
  const [userCache, setUserCache] = useState<Record<number, string>>({});
  
  // Helper function to get username by ID from cache or fetch it
  const getUserNameById = (userId: number): string | null => {
    // If this is the current user, use the stored username
    const currentUserId = parseInt(localStorage.getItem('userId') || '0');
    if (userId === currentUserId) {
      return localStorage.getItem('userName');
    }
    
    // Check if we have this user in our cache
    if (userCache[userId]) {
      return userCache[userId];
    }
    
    // If not in cache, fetch it (will be updated asynchronously)
    fetchUserName(userId);
    return null;
  };
  
  // Function to fetch a username by ID and update the cache
  const fetchUserName = async (userId: number) => {
    try {
      const response = await axios.get(`${BASE_URL}/api/users/${userId}`, {
        withCredentials: true
      });
      
      if (response.data.success && response.data.user) {
        const userName = response.data.user.username || response.data.user.name;
        if (userName) {
          setUserCache(prev => ({
            ...prev,
            [userId]: userName
          }));
          console.log(`Cached username for user ${userId}: ${userName}`);
        }
      }
    } catch (error) {
      console.error(`Error fetching username for user ${userId}:`, error);
    }
  };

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

  const handleSendMessage = () => {
    // Ultra-fast path: Only prevent empty messages, remove duplicate check for speed
    const trimmedMessage = newMessage.trim()
    if (!trimmedMessage) return
    
    // Generate client message ID once
    const clientMessageId = uuidv4()
    
    // Fast path: Get user info from localStorage (no async operations)
    const userIdStr = localStorage.getItem('userId')
    const userId = parseInt(userIdStr || '0')
    const userName = localStorage.getItem('userName') || `User ${userId}`
    
    // Create optimistic message immediately for UI responsiveness
    const optimisticMessage: Message = {
      senderId: userId,
      content: trimmedMessage,
      timestamp: new Date().toISOString(),
      senderName: userName,
      clientMessageId
      // No status needed anymore
    }
    
    // Immediately update UI with optimistic message
    setMessages((prev: Message[]) => [...prev, optimisticMessage])
    
    // Clear input field immediately for better UX
    setNewMessage('')
    setShowEmojiPicker(false)
    
    // Prepare WebSocket message with minimal properties
    const wsMessage = {
      type: 'groupChat',
      groupId,
      senderName: userName,
      senderId: userId,
      content: {
        content: trimmedMessage,
        clientMessageId
      }
    }
    
    // Send message immediately
    sendMessage(wsMessage)
    
    // No need to reset sending flag as we're not using it anymore
    
    // Skip background username fetch for maximum speed
  }

  const onEmojiSelect = (emoji: { native: string }) => {
    setNewMessage((prev: string) => prev + emoji.native)
    setShowEmojiPicker(false)
  }

  // This ensures the component returns a value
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
                messages.map((message, index) => (
                  <div key={message.clientMessageId || index} className="flex items-start space-x-3">
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                      {message.senderAvatar ? (
                        <img src={message.senderAvatar} alt={message.senderName} className="w-full h-full rounded-full" />
                      ) : (
                        <span className="text-sm">{(message.senderName || 'U')[0].toUpperCase()}</span>
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-baseline justify-between">
                        <div className="flex items-baseline space-x-2">
                          <span className="font-medium">
                            {(() => {
                              // For current user's messages
                              const currentUserId = parseInt(localStorage.getItem('userId') || '0');
                              if (message.senderId === currentUserId) {
                                // For the current user, use the name from the message object first
                                // This ensures we use the server-provided name which is most accurate
                                if (message.senderName && message.senderName !== 'Unknown' && !message.senderName.startsWith('User ')) {
                                  console.log('Using server-provided name for current user:', message.senderName);
                                  // Update localStorage with this name to ensure consistency
                                  if (localStorage.getItem('userName') !== message.senderName) {
                                    localStorage.setItem('userName', message.senderName);
                                    console.log('Updated localStorage with server name:', message.senderName);
                                  }
                                  return message.senderName;
                                }
                                
                                // Fallback to localStorage if message doesn't have a proper name
                                const myName = localStorage.getItem('userName');
                                if (myName && !myName.startsWith('User ')) {
                                  console.log('Using my name from localStorage:', myName);
                                  return myName;
                                }
                              }
                              
                              // For messages with User in the name, keep that display
                              if (message.senderName && message.senderName.startsWith('User ')) {
                                return message.senderName;
                              }
                              
                              // For other users, try the cache first
                              if (userCache[message.senderId]) {
                                return userCache[message.senderId];
                              }
                              
                              // If we have a sender name that's not 'Unknown', use it
                              if (message.senderName && message.senderName !== 'Unknown') {
                                return message.senderName;
                              }
                              
                              // Last resort: show User ID
                              return `User ${message.senderId}`;
                            })()}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(message.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        {/* Status display removed for cleaner UI */}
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
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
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
                      disabled={!isConnected || isSendingRef.current}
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

export default withAuth(GroupChatPage as React.ComponentType)
