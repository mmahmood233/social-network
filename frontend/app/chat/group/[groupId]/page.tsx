'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { 
  PaperAirplaneIcon,
  ArrowLeftIcon,
  FaceSmileIcon
} from "@heroicons/react/24/outline"
import axios from 'axios'
import data from '@emoji-mart/data'
import Picker from '@emoji-mart/react'
import { withAuth } from '@/utils/auth'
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
        const newAvatarCache: Record<number, string> = {};
        
        // Store current user's avatar in localStorage for future use
        const currentUserId = parseInt(localStorage.getItem('userId') || '0');
        
        // Log the full response for debugging
        console.log('Group members response:', response.data);
        
        members.forEach((member: any) => {
          console.log('Processing member:', member);
          
          if (member.id && (member.username || member.name)) {
            newCache[member.id] = member.username || member.name;
            
            // Store avatar if available
            if (member.avatar) {
              console.log(`Member ${member.id} has avatar:`, member.avatar);
              newAvatarCache[member.id] = member.avatar;
              
              // If this is the current user, store avatar in localStorage
              if (member.id === currentUserId) {
                localStorage.setItem('userAvatar', member.avatar);
              }
            }
          }
        });
        
        setUserCache(prev => ({
          ...prev,
          ...newCache
        }));
        
        setAvatarCache(prev => ({
          ...prev,
          ...newAvatarCache
        }));
        
        console.log('Pre-populated user cache with group members:', newCache);
        console.log('Pre-populated avatar cache with group members:', newAvatarCache);
        
        // Update all existing messages with cached user info
        setMessages(prevMessages => {
          return prevMessages.map(msg => {
            const updatedMsg = { ...msg };
            // Update sender name if available in cache
            if (newCache[msg.senderId]) {
              updatedMsg.senderName = newCache[msg.senderId];
            }
            // Update sender avatar if available in cache
            if (newAvatarCache[msg.senderId]) {
              updatedMsg.senderAvatar = newAvatarCache[msg.senderId];
            }
            return updatedMsg;
          });
        });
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
      let senderAvatar = lastMessage.senderAvatar;
      
      if (lastMessage.senderId) {
        // Try to get name from cache first
        if (!senderName) {
          senderName = getUserNameById(lastMessage.senderId) || 'Unknown';
        }
        
        // Try to get avatar from cache
        if (!senderAvatar) {
          senderAvatar = getUserAvatarById(lastMessage.senderId);
        }
        
        // If not in cache, fetch in background without blocking
        if (senderName === 'Unknown' || senderName.startsWith('User ') || !senderAvatar) {
          // Immediately fetch user data for this sender
          fetchUserName(lastMessage.senderId);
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
            senderAvatar: senderAvatar || lastMessage.senderAvatar,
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
  // Avatar cache to store user avatars
  const [avatarCache, setAvatarCache] = useState<Record<number, string>>({});
  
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
  
  // Function to get user avatar by ID
  const getUserAvatarById = (userId: number): string | undefined => {
    // Check if we have the user avatar in our cache
    return avatarCache[userId];
  };
  
  // Function to fetch a username and avatar by ID and update the cache
  const fetchUserName = async (userId: number) => {
    try {
      // Skip if this is the current user - we already have their info
      const currentUserId = parseInt(localStorage.getItem('userId') || '0');
      if (userId === currentUserId) {
        // Still make sure we have the current user's avatar in cache
        const currentUserAvatar = localStorage.getItem('userAvatar');
        if (currentUserAvatar) {
          setAvatarCache(prev => ({
            ...prev,
            [userId]: currentUserAvatar
          }));
        }
        return;
      }
      
      console.log(`Fetching user data for user ${userId}`);
      const response = await axios.get(`${BASE_URL}/api/users/${userId}`, {
        withCredentials: true
      });
      
      if (response.data.success && response.data.user) {
        const user = response.data.user;
        const userName = user.username || user.name;
        
        // Update username cache
        if (userName) {
          setUserCache(prev => ({
            ...prev,
            [userId]: userName
          }));
          console.log(`Cached username for user ${userId}: ${userName}`);
          
          // Update all messages from this user with the new name
          setMessages(prevMessages => 
            prevMessages.map(msg => 
              msg.senderId === userId ? { ...msg, senderName: userName } : msg
            )
          );
        }
        
        // Update avatar cache if available
        if (user.avatar) {
          // Log the avatar data for debugging
          console.log(`User ${userId} avatar:`, user.avatar);
          
          setAvatarCache(prev => ({
            ...prev,
            [userId]: user.avatar
          }));
          console.log(`Cached avatar for user ${userId}: ${user.avatar}`);
          
          // Update all messages from this user with the new avatar
          setMessages(prevMessages => 
            prevMessages.map(msg => 
              msg.senderId === userId ? { ...msg, senderAvatar: user.avatar } : msg
            )
          );
        }
      }
    } catch (error) {
      console.error(`Error fetching user data for user ${userId}:`, error);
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
        // Set messages first
        setMessages(response.data.messages || [])
        
        // Then fetch user info for all message senders to ensure avatars are loaded
        const senderIds = new Set();
        response.data.messages?.forEach((msg: any) => {
          if (msg.senderId) {
            senderIds.add(msg.senderId);
          }
        });
        
        // Fetch user info for each unique sender
        Array.from(senderIds).forEach((senderId) => {
          // Only fetch if we don't already have this user's avatar
          if (!getUserAvatarById(Number(senderId))) {
            fetchUserName(Number(senderId));
          }
        });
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
    
    // Get current user's avatar from cache or localStorage
    let userAvatar = getUserAvatarById(userId);
    if (!userAvatar) {
      userAvatar = localStorage.getItem('userAvatar') || '';
      // Store in cache if available
      if (userAvatar) {
        setAvatarCache(prev => ({
          ...prev,
          [userId]: userAvatar as string
        }));
      }
    }
    
    // Create optimistic message immediately for UI responsiveness
    const optimisticMessage: Message = {
      senderId: userId,
      content: trimmedMessage,
      timestamp: new Date().toISOString(),
      senderName: userName,
      senderAvatar: userAvatar, // Include avatar if available
      clientMessageId,
      status: 'sending'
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
      senderAvatar: userAvatar, // Include avatar in the message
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
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b">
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
                <p className="text-sm text-muted-foreground">{groupDetails?.members} members</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              {/* All buttons removed as they're already in the navbar */}
            </div>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="container mx-auto p-4">
        <div className="bg-card rounded-lg border shadow-sm">
          {/* Messages */}
          <div className="h-[calc(100vh-280px)] overflow-y-auto p-4 w-full">
            <div className="flex flex-col space-y-4">
              {messages.length > 0 ? (
                messages.map((message, index) => {
                  const currentUserId = parseInt(localStorage.getItem('userId') || '0');
                  const isMyMessage = message.senderId === currentUserId;
                  
                  // Get sender name
                  const getSenderName = () => {
                    // For current user's messages
                    if (isMyMessage) {
                      // For the current user, use the name from the message object first
                      if (message.senderName && message.senderName !== 'Unknown' && !message.senderName.startsWith('User ')) {
                        // Update localStorage with this name to ensure consistency
                        if (localStorage.getItem('userName') !== message.senderName) {
                          localStorage.setItem('userName', message.senderName);
                        }
                        return message.senderName;
                      }
                      
                      // Fallback to localStorage if message doesn't have a proper name
                      const myName = localStorage.getItem('userName');
                      if (myName && !myName.startsWith('User ')) {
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
                  };
                  
                  return (
                    <div key={message.clientMessageId || index} className={`flex w-full ${isMyMessage ? 'justify-end' : 'justify-start'}`}>
                      <div className={`flex max-w-[75%] ${isMyMessage ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={`rounded-lg p-3 ${isMyMessage ? 'bg-primary text-primary-foreground rounded-tr-none' : 'bg-muted rounded-tl-none'}`}>
                          {!isMyMessage && (
                            <div className="font-medium text-sm mb-1">
                              {getSenderName()}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-all overflow-hidden overflow-wrap-anywhere hyphens-auto text-wrap min-w-0 max-w-full">{message.content}</p>
                          <div className={`flex ${isMyMessage ? 'justify-end' : 'justify-start'} items-center gap-1 mt-1 flex-shrink-0`}>
                            <p className="text-xs opacity-70 flex-shrink-0">
                              {new Date(message.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center text-muted-foreground py-4">
                  No messages yet. Start the conversation!
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Area */}
          <div className="border-t p-4 bg-card">
            <div className="flex items-center space-x-2">
              {/* Attachment button removed */}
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
