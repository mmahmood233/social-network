'use client';

import { useState, useEffect } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import data from '@emoji-mart/data'
import Picker from '@emoji-mart/react'
import Image from 'next/image';
import Link from 'next/link';

// Configure axios defaults
axios.defaults.withCredentials = true;
axios.defaults.headers.common['Content-Type'] = 'application/json';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

// Helper function to get full avatar URL
const getAvatarUrl = (avatarPath: string | undefined) => {
  if (!avatarPath) return null;
  if (avatarPath === '') return null;
  
  // If it's already a full URL, return as is
  if (avatarPath.startsWith('http')) return avatarPath;
  
  // Extract just the filename from the path
  const filename = avatarPath.split('/').pop();
  
  // Always construct URL with uploads/avatars path
  const fullUrl = `${BASE_URL}/uploads/avatars/${filename}`;
  console.log('Avatar path:', avatarPath);
  console.log('Constructed URL:', fullUrl);
  return fullUrl;
};

// Types
interface User {
  userId: number;
  nickName: string;
  dateOfBirth: string;
  gender: string;
  firstName: string;
  lastName: string;
  email: string;
  avatar?: string;  // URL to user's avatar image
  aboutMe?: string;
  status: string;  // 'online' | 'offline'
  lastMessageTimestamp?: string;
  profileVisibility: string;
}

interface Message {
  id: number;
  senderId: number;
  receiverId: number;
  content: string;
  createdAt: string;
  senderName: string;
}

// Chat Page Component
export default function ChatPage() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [error, setError] = useState('');
  const [canMessage, setCanMessage] = useState(true);
  const [lastStatusUpdate, setLastStatusUpdate] = useState<number>(Date.now());

  const onEmojiSelect = (emoji: any) => {
    setNewMessage(prev => prev + emoji.native);
    setShowEmojiPicker(false);
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          setCurrentUserId(response.data.userId);
          fetchUsers();
        } else {
          router.push('/login');
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        router.push('/login');
      }
    };

    checkAuth();
  }, [router]);

  useEffect(() => {
    if (currentUserId) {
      // Initialize WebSocket connection
      const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws';
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        console.log('WebSocket Connected');
        // Request initial user list on connection
        ws.send(JSON.stringify({ type: 'getUserList' }));
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WebSocket message received:', data);
        
        if (data.type === 'error') {
          setError(data.content);
          return;
        }

        if (data.type === 'status') {
          const now = Date.now();
          // Only update if it's been more than 100ms since last update
          if (now - lastStatusUpdate > 100) {
            setLastStatusUpdate(now);
            setUsers(prevUsers => {
              const updatedUsers = prevUsers.map(user => {
                if (user.userId === parseInt(data.content.userID)) {
                  return { ...user, status: data.content.status };
                }
                return user;
              });
              return updatedUsers;
            });
          }
          return;
        }

        if (data.type === 'userList') {
          // Update online users when receiving the initial list
          setUsers(prevUsers => {
            return prevUsers.map(user => {
              const onlineUser = data.content.find((u: any) => parseInt(u.userID) === user.userId);
              return {
                ...user,
                status: onlineUser ? 'online' : 'offline'
              };
            });
          });
          return;
        }
        
        if (data.type === 'chat' && selectedUser) {
          console.log('Chat message received. Current user:', currentUserId, 'Selected user:', selectedUser.userId);
          if (
            (data.senderId === currentUserId && data.receiverId === selectedUser.userId) ||
            (data.senderId === selectedUser.userId && data.receiverId === currentUserId)
          ) {
            console.log('Adding message to chat:', data);
            setMessages(prev => [...prev, data]);
            setError(''); // Clear any previous errors
          }
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        // When WebSocket closes, mark user as offline
        setUsers(prevUsers => prevUsers.map(user => {
          if (user.userId === currentUserId) {
            return { ...user, status: 'offline' };
          }
          return user;
        }));
      };

      setSocket(ws);

      // Send a heartbeat every 30 seconds to keep the connection alive
      const heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);

      return () => {
        clearInterval(heartbeatInterval);
        if (ws.readyState === WebSocket.OPEN) {
          // Send offline status before closing
          ws.send(JSON.stringify({ 
            type: 'status',
            content: {
              userID: currentUserId,
              status: 'offline'
            }
          }));
          ws.close();
        }
      };
    }
  }, [currentUserId, selectedUser]);

  const fetchUsers = async () => {
    try {
      const response = await axios.get<{success: boolean, users: User[]}>(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      
      if (response.data.success && Array.isArray(response.data.users)) {
        const userList = response.data.users;
        console.log('Raw user data:', userList);
        
        // Log each user's avatar information
        userList.forEach(user => {
          console.log(`User ${user.nickName} avatar info:`, {
            rawPath: user.avatar,
            processedUrl: getAvatarUrl(user.avatar)
          });
        });
        
        const validUsers = userList.filter(user => user && typeof user.userId === 'number');
        setUsers(validUsers);
      } else {
        console.error('Invalid response format:', response.data);
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        router.push('/login');
      }
    }
  };

  useEffect(() => {
    if (selectedUser) {
      // Check if we can message the selected user
      const checkMessagePermission = async () => {
        try {
          const response = await fetch(`${BASE_URL}/api/messages/can-message?userId=${selectedUser.userId}`, {
            credentials: 'include'
          });
          
          if (response.ok) {
            const data = await response.json();
            setCanMessage(data.success);
            if (!data.success) {
              setError(data.error);
            } else {
              setError('');
            }
          }
        } catch (error) {
          console.error('Error checking message permissions:', error);
          setCanMessage(false);
          setError('Unable to verify messaging permissions');
        }
      };
      
      checkMessagePermission();
    }
  }, [selectedUser]);

  const fetchMessages = async (otherUserId: number) => {
    if (!currentUserId) return;
    
    try {
      console.log('Fetching messages between', currentUserId, 'and', otherUserId);
      const response = await axios.get<{messages: Message[]}>(`${BASE_URL}/api/messages`, {
        params: {
          userId: otherUserId,
          limit: 50
        },
        withCredentials: true
      });

      console.log('Fetched messages:', response.data);
      if (response.data.messages) {
        const formattedMessages = response.data.messages.map(msg => ({
          id: msg.id,
          senderId: msg.senderId,
          receiverId: msg.receiverId,
          content: msg.content,
          createdAt: msg.createdAt,
          senderName: msg.senderName
        }));
        console.log('Setting messages for chat between', currentUserId, 'and', otherUserId, ':', formattedMessages);
        setMessages(formattedMessages);
      }
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  };

  useEffect(() => {
    if (selectedUser && currentUserId) {
      setMessages([]); // Clear messages
      console.log('Selected user changed, fetching messages');
      fetchMessages(selectedUser.userId);
    }
  }, [selectedUser, currentUserId]);

  const handleUserSelect = (user: User) => {
    // Clear messages before loading new ones
    setMessages([]);
    setSelectedUser(user);
    fetchMessages(user.userId);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !currentUserId || !newMessage.trim() || !socket || !canMessage) {
      if (!canMessage) {
        setError('You cannot send messages to this user');
      }
      return;
    }

    try {
      const messageData = {
        type: 'chat',
        senderId: currentUserId,
        receiverId: selectedUser.userId,
        content: newMessage.trim(),
        createdAt: new Date().toISOString(),
        senderName: 'John Doe', // Add senderName property
      };

      socket.send(JSON.stringify(messageData));
      setNewMessage('');
      setError(''); // Clear any previous errors
    } catch (error) {
      console.error('Failed to send message:', error);
      setError('Failed to send message');
    }
  };

  const handleLogout = async () => {
    try {
      // Send offline status through WebSocket if connected
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'status',
          content: {
            userID: currentUserId,
            status: 'offline'
          }
        }));
      }

      // Call logout endpoint
      await axios.post(`${BASE_URL}/api/logout`, {}, {
        withCredentials: true
      });

      // Close WebSocket connection
      if (socket) {
        socket.close();
      }

      // Redirect to login page
      router.push('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    <div className="flex h-screen bg-[#111b21]">
      {/* User List Sidebar */}
      <div className="w-[30%] bg-[#202c33] border-r border-[#313d45]">
        {/* Search Bar */}
        <div className="p-3 bg-[#202c33] border-b border-[#313d45]">
          <div className="relative">
            <input
              type="text"
              placeholder="Search or start new chat"
              className="w-full py-1.5 px-4 pl-10 bg-[#2a3942] text-gray-200 rounded-lg focus:outline-none"
            />
            <svg
              className="absolute left-3 top-2 h-5 w-5 text-gray-400"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        {/* Users List */}
        <div className="overflow-y-auto h-[calc(100vh-64px)]">
          {users.map((user) => (
            user && user.userId ? (
              <div
                key={`user-${user.userId}`}
                onClick={() => handleUserSelect(user)}
                className={`p-3 flex items-center space-x-3 cursor-pointer hover:bg-[#2a3942] transition-colors ${
                  selectedUser?.userId === user.userId ? 'bg-[#2a3942]' : ''
                }`}
              >
                {/* User Avatar */}
                <div className="relative">
                  {user.avatar && getAvatarUrl(user.avatar) ? (
                    <div className="w-12 h-12 rounded-full overflow-hidden relative">
                      <Image
                        src={getAvatarUrl(user.avatar) || ''}
                        alt={user.nickName}
                        width={48}
                        height={48}
                        className="object-cover rounded-full"
                        onError={(e) => {
                          console.error('Failed to load avatar for user:', {
                            nickname: user.nickName,
                            avatarPath: user.avatar,
                            fullUrl: getAvatarUrl(user.avatar)
                          });
                          const target = e.target as HTMLImageElement;
                          const parent = target.parentElement;
                          if (parent) {
                            parent.querySelector('.fallback-avatar')?.setAttribute('style', 'display: flex');
                          }
                          target.style.display = 'none';
                        }}
                      />
                      <div className="fallback-avatar absolute inset-0 flex items-center justify-center bg-[#6b7c85]" style={{ display: 'none' }}>
                        <span className="text-lg text-white">{user.nickName.charAt(0).toUpperCase()}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#6b7c85] flex items-center justify-center">
                      <span className="text-lg text-white">{user.nickName.charAt(0).toUpperCase()}</span>
                    </div>
                  )}
                  {user.status === 'online' && (
                    <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-[#202c33]"></div>
                  )}
                </div>
                
                {/* User Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline">
                    <Link 
                      href={`/${user.nickName}`}
                      className="text-white hover:underline"
                      onClick={(e) => e.stopPropagation()} // Prevent triggering handleUserSelect
                    >
                      {user.nickName}
                    </Link>
                    <span className="text-xs text-gray-400">12:00</span>
                  </div>
                  <p className="text-sm text-gray-400 truncate">
                    {user.status === 'online' ? 'online' : 'offline'}
                  </p>
                </div>
              </div>
            ) : null
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col bg-[#0b141a]">
        {selectedUser ? (
          <>
            {/* Chat Header */}
            <div className="bg-[#202c33] p-4 flex items-center border-b border-[#313d45]">
              {/* User Avatar in Header */}
              <div className="relative">
                {selectedUser.avatar && getAvatarUrl(selectedUser.avatar) ? (
                  <div className="w-10 h-10 rounded-full overflow-hidden">
                    <Image
                      src={getAvatarUrl(selectedUser.avatar) || ''}
                      alt={selectedUser.nickName}
                      width={40}
                      height={40}
                      className="object-cover"
                      onError={(e) => {
                        console.error('Failed to load avatar for selected user:', {
                          nickname: selectedUser.nickName,
                          avatarPath: selectedUser.avatar,
                          fullUrl: getAvatarUrl(selectedUser.avatar)
                        });
                        const target = e.target as HTMLImageElement;
                        const parent = target.parentElement;
                        if (parent) {
                          parent.querySelector('.fallback-avatar')?.setAttribute('style', 'display: flex');
                        }
                        target.style.display = 'none';
                      }}
                    />
                    <div className="fallback-avatar absolute inset-0 flex items-center justify-center bg-[#6b7c85]" style={{ display: 'none' }}>
                      <span className="text-lg text-white">{selectedUser.nickName.charAt(0).toUpperCase()}</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#6b7c85] flex items-center justify-center">
                    <span className="text-lg text-white">
                      {selectedUser.nickName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
              <div className="ml-4">
                <Link 
                  href={`/${selectedUser.nickName}`}
                  className="text-white hover:underline"
                >
                  {selectedUser.nickName}
                </Link>
                <p className="text-sm text-gray-400">
                  {selectedUser.status === 'online' ? 'online' : 'offline'}
                </p>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 flex flex-col-reverse">
              <div className="space-y-4 flex flex-col">
                {error && (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 mb-4">
                    <p className="text-red-500 text-sm">{error}</p>
                  </div>
                )}
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.senderId === currentUserId ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`max-w-[70%] break-words rounded-lg px-4 py-2 ${
                        message.senderId === currentUserId
                          ? 'bg-[#005c4b] text-white'
                          : 'bg-[#202c33] text-white'
                      }`}
                    >
                      <p>{message.content}</p>
                      <span className="text-xs text-gray-400 block mt-1">
                        {new Date(message.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Message Input */}
            <div className="p-4 bg-[#202c33] border-t border-[#313d45]">
              {canMessage ? (
                <form onSubmit={sendMessage} className="flex items-center space-x-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type a message"
                      className="w-full py-2 px-4 bg-[#2a3942] text-white rounded-lg focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!newMessage.trim()}
                    className="px-4 py-2 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Send
                  </button>
                </form>
              ) : (
                <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                  <p className="text-yellow-500 text-sm">{error || 'You cannot send messages to this user'}</p>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            <div className="text-center">
              <svg className="w-16 h-16 mx-auto mb-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z" />
              </svg>
              <p className="text-lg">Select a chat to start messaging</p>
            </div>
          </div>
        )}
      </div>
      <button onClick={handleLogout}>Logout</button>
    </div>
  );
}
