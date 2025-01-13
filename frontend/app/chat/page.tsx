'use client';

import { useState, useEffect } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';

// Configure axios defaults
axios.defaults.withCredentials = true;
axios.defaults.headers.common['Content-Type'] = 'application/json';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8800';

// Types
interface User {
  userId: number;
  nickName: string;
  status?: string;
  date_of_birth?: string;
  gender?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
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
      const ws = new WebSocket(process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8800/ws');
      
      ws.onopen = () => {
        console.log('WebSocket Connected');
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WebSocket message received:', data);
        if (data.type === 'chat' && selectedUser) {
          console.log('Chat message received. Current user:', currentUserId, 'Selected user:', selectedUser.userId);
          if (
            (data.senderId === currentUserId && data.receiverId === selectedUser.userId) ||
            (data.senderId === selectedUser.userId && data.receiverId === currentUserId)
          ) {
            console.log('Adding message to chat:', data);
            setMessages(prev => [...prev, data]);
          }
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
      };

      setSocket(ws);

      return () => {
        ws.close();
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
        console.log('First user:', userList[0]);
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
    if (!selectedUser || !currentUserId || !newMessage.trim() || !socket) return;

    const messageData = {
      type: 'chat',
      senderId: currentUserId,
      receiverId: selectedUser.userId,
      content: newMessage.trim(),
      createdAt: new Date().toISOString(),
      senderName: 'John Doe', // Add senderName property
    };

    try {
      socket.send(JSON.stringify(messageData));
      setNewMessage('');
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  return (
    <div className="flex h-screen bg-gray-100">
      {/* User List Sidebar */}
      <div className="w-1/4 bg-white border-r border-gray-200 p-4">
        <h2 className="text-xl font-semibold mb-4">Users</h2>
        <div className="space-y-2">
          {users.map((user) => (
            user && user.userId ? (
              <div
                key={`user-${user.userId}`}
                onClick={() => handleUserSelect(user)}
                className={`p-3 rounded-lg cursor-pointer hover:bg-gray-100 ${
                  selectedUser?.userId === user.userId ? 'bg-blue-50' : ''
                }`}
              >
                <div className="flex items-center">
                  <div className="flex-1">
                    <h3 className="font-medium">{user.nickName}</h3>
                    <p className="text-sm text-gray-500">
                      {user.status === 'online' ? (
                        <span className="text-green-500">● Online</span>
                      ) : (
                        <span className="text-gray-400">● Offline</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ) : null
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedUser ? (
          <>
            {/* Chat Header */}
            <div className="bg-white p-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold">{selectedUser.nickName}</h2>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.senderId === currentUserId ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[70%] p-3 rounded-lg ${
                      message.senderId === currentUserId
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-200'
                    }`}
                  >
                    <p>{message.content}</p>
                    <p className="text-xs mt-1 opacity-70">
                      {new Date(message.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Message Input */}
            <div className="bg-white p-4 border-t border-gray-200">
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && sendMessage(e)}
                  placeholder="Type a message..."
                  className="flex-1 p-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={sendMessage}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 focus:outline-none"
                >
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            Select a user to start chatting
          </div>
        )}
      </div>
    </div>
  );
}
