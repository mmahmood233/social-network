'use client';

import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChevronLeft, ChevronRight, Send, Smile, LogOut, Search, MoreVertical, Phone, Video, UserPlus, Bell, BellOff, Trash, Archive, Paperclip, Image as ImageIcon, Mic, Settings, Moon, Sun, Info } from 'lucide-react';
import Picker from '@emoji-mart/react';
import data from '@emoji-mart/data';
import { format, isToday, isYesterday } from 'date-fns';
import { toast } from 'react-hot-toast';

// Configure axios defaults
axios.defaults.withCredentials = true;
axios.defaults.headers.common['Content-Type'] = 'application/json';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

const MESSAGE_CHAR_LIMIT = 3000;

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
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showUserInfo, setShowUserInfo] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [unreadMessages, setUnreadMessages] = useState<{[key: number]: number}>({});
  const [isAttachmentMenuOpen, setIsAttachmentMenuOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Removed typing functionality

  const onEmojiSelect = (emoji: any) => {
    setNewMessage(prev => prev + emoji.native);
    setShowEmojiPicker(false);
  };

  const formatMessageTime = (dateString: string) => {
    const date = new Date(dateString);
    if (isToday(date)) {
      return format(date, 'HH:mm');
    } else if (isYesterday(date)) {
      return 'Yesterday';
    } else {
      return format(date, 'dd/MM/yyyy');
    }
  };

  const filteredUsers = users.filter(user => {
    // Filter by search query
    if (searchQuery && !user.nickName.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    
    // Filter by active tab
    if (activeTab === 'online' && user.status !== 'online') {
      return false;
    }
    if (activeTab === 'unread' && !unreadMessages[user.userId]) {
      return false;
    }
    
    return true;
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };


  const toggleDarkMode = () => {
    setIsDarkMode(!isDarkMode);
    document.documentElement.classList.toggle('dark');
  };

  // Online status is now handled by the OnlineStatusManager component

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          setCurrentUserId(response.data.userId);
          fetchUsers();
          // Online status is now handled by the OnlineStatusManager component
        } else {
          router.push('/login');
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        router.push('/login');
      }
    };
    
    checkAuth();
    // Online status events are now handled by the OnlineStatusManager component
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
        
        // If this is a chat message and we're already chatting with this user,
        // clear any notifications from them
        if (data.type === 'chat' && selectedUser && data.senderId === selectedUser.userId) {
          console.log('Received message from current chat partner, clearing notifications');
          clearNotificationsForUser(data.senderId);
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
        
        if (data.type === 'chat') {
          console.log('Chat message received. Current user:', currentUserId);
          
          // If message is for the current chat
          if (selectedUser && (
            (data.senderId === currentUserId && data.receiverId === selectedUser.userId) ||
            (data.senderId === selectedUser.userId && data.receiverId === currentUserId)
          )) {
            console.log('Adding message to current chat:', data);
            setMessages(prev => [...prev, data]);
            setError(''); // Clear any previous errors
          } 
          // If message is from someone else, increment unread counter
          else if (data.senderId !== currentUserId) {
            setUnreadMessages(prev => ({
              ...prev,
              [data.senderId]: (prev[data.senderId] || 0) + 1
            }));
          }
        // Typing functionality completely removed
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
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        params: { followOnly: true },
        withCredentials: true
      });
      if (response.data && response.data.users) {
        console.log('Received users data:', response.data.users);
        // Keep existing status if available, otherwise default to offline
        setUsers(response.data.users.map((user: User) => ({
          ...user,
          status: user.status || 'offline'
        })));
      }
    } catch (err) {
      console.error('Error fetching users:', err);
      toast.error('Failed to fetch users');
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
      
      // Clear unread messages for this user
      if (unreadMessages[selectedUser.userId]) {
        setUnreadMessages(prev => ({
          ...prev,
          [selectedUser.userId]: 0
        }));
      }
    }
  }, [selectedUser, currentUserId]);
  
  // Check for userId query parameter when users are loaded
  useEffect(() => {
    console.log('Checking URL query parameters for userId...');
    
    // Only proceed if we have users loaded
    if (users.length > 0) {
      try {
        // Get URL query parameters
        const urlParams = new URLSearchParams(window.location.search);
        const userIdParam = urlParams.get('userId');
        console.log('userId from URL params:', userIdParam);
        
        if (userIdParam) {
          const userId = parseInt(userIdParam);
          console.log('Parsed user ID from URL:', userId);
          
          // Find the user in our users list
          const userToOpen = users.find(user => user.userId === userId);
          console.log('Found user to open chat with:', userToOpen);
          
          if (userToOpen) {
            console.log(`Setting selected user to ${userToOpen.nickName} (ID: ${userId})`);
            // Set the selected user
            setSelectedUser(userToOpen);
            
            // Clear the URL parameter after use (without refreshing the page)
            const newUrl = window.location.pathname;
            window.history.replaceState({}, document.title, newUrl);
            console.log('Cleared userId from URL parameters');
          } else {
            console.log(`User with ID ${userId} not found in users list`);
          }
        }
      } catch (error) {
        console.error('Error processing URL parameters:', error);
      }
    }
  }, [users]);
  
  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);
  
  // Set up activity tracking
  useEffect(() => {
    // Define the activity handler inside the effect to ensure it has access to the latest state
    const handleUserActivity = () => {
      // Only send status update if it's been more than 5 minutes since last update
      const now = Date.now();
      if (now - lastStatusUpdate > 5 * 60 * 1000 && socket && socket.readyState === WebSocket.OPEN) {
        const statusData = {
          type: 'status',
          userId: currentUserId,
          status: 'online'
        };
        socket.send(JSON.stringify(statusData));
        setLastStatusUpdate(now);
      }
    };
    
    window.addEventListener('mousemove', handleUserActivity);
    window.addEventListener('keydown', handleUserActivity);
    window.addEventListener('click', handleUserActivity);
    
    return () => {
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('click', handleUserActivity);
    };
  }, [currentUserId, socket, lastStatusUpdate]);

  // Clear unread messages when selecting a user
  useEffect(() => {
    if (selectedUser) {
      // Clear unread messages for this user
      setUnreadMessages(prev => {
        const newState = { ...prev };
        delete newState[selectedUser.userId];
        return newState;
      });
    }
  }, [selectedUser]);

  const handleUserSelect = (user: User) => {
    // Clear messages before loading new ones
    setMessages([]);
    setSelectedUser(user);
    fetchMessages(user.userId);
    
    // Clear notifications for this user
    clearNotificationsForUser(user.userId);
  };
  
  // Function to clear notifications for a specific user
  const clearNotificationsForUser = async (userId: number) => {
    try {
      console.log(`Clearing notifications for user ID: ${userId}`);
      
      // Call API to clear notifications for this specific user
      await axios.post(`${BASE_URL}/api/notifications/clear-by-sender`, {
        senderId: userId
      }, {
        withCredentials: true
      });
      
      console.log(`Successfully cleared notifications for user ID: ${userId}`);
    } catch (error) {
      console.error('Error clearing notifications:', error);
    }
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
      // Send the message
      const messageData = {
        type: 'chat',
        senderId: currentUserId,
        receiverId: selectedUser.userId,
        content: newMessage.trim(),
        createdAt: new Date().toISOString(),
        senderName: 'John Doe', // Add senderName property
        // Add metadata for rich messages if needed
        metadata: {
          isAttachment: false,
          attachmentType: null,
          attachmentUrl: null
        }
      };

      socket.send(JSON.stringify(messageData));
      setNewMessage('');
      setError(''); // Clear any previous errors
      setIsAttachmentMenuOpen(false);
      scrollToBottom();
      
      // Typing functionality removed
    } catch (error) {
      console.error('Failed to send message:', error);
      setError('Failed to send message');
    }
  };
  
  // Input change handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length <= MESSAGE_CHAR_LIMIT) {
      setNewMessage(value);
    }
  };
  
  
  const sendAttachment = (type: string, url: string) => {
    if (!selectedUser || !currentUserId || !socket || !canMessage) {
      return;
    }
    
    try {
      const messageData = {
        type: 'chat',
        senderId: currentUserId,
        receiverId: selectedUser.userId,
        content: `Sent ${type}`,
        createdAt: new Date().toISOString(),
        senderName: 'John Doe',
        metadata: {
          isAttachment: true,
          attachmentType: type,
          attachmentUrl: url
        }
      };
      
      socket.send(JSON.stringify(messageData));
      setIsAttachmentMenuOpen(false);
    } catch (error) {
      console.error('Failed to send attachment:', error);
      setError('Failed to send attachment');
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
    <div className="flex h-screen w-screen max-w-full overflow-hidden bg-background text-foreground">
      {/* Sidebar */}
      <div
        className={`bg-card transition-all duration-300 ${isSidebarOpen ? 'w-80' : 'w-20'} flex flex-col border-r flex-shrink-0`}
      >
        {/* Sidebar Header */}
        <div className="p-4 flex items-center justify-between bg-card border-b">
          {isSidebarOpen && (
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">Messages</h1>
              <Badge variant="outline" className="ml-2">{users.length}</Badge>
            </div>
          )}
          <div className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={toggleDarkMode}>
                    {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Toggle theme</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  >
                    {isSidebarOpen ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{isSidebarOpen ? 'Collapse' : 'Expand'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
        
        {/* Search and Tabs */}
        {isSidebarOpen && (
          <div className="p-3 border-b">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Tabs defaultValue="all" onValueChange={setActiveTab} className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="all" className="flex-1">All</TabsTrigger>
                <TabsTrigger value="online" className="flex-1">Online</TabsTrigger>
                <TabsTrigger value="unread" className="flex-1">
                  Unread
                  {Object.values(unreadMessages).reduce((a, b) => a + b, 0) > 0 && (
                    <Badge variant="destructive" className="ml-2">
                      {Object.values(unreadMessages).reduce((a, b) => a + b, 0)}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}
        
        {/* Users List */}
        <ScrollArea className="flex-1">
          {filteredUsers.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              <p className="mb-4">You aren't following anyone and no one follows you yet.</p>
              <Link href="/search" className="px-4 py-2 bg-primary text-primary-foreground rounded">
                Find users to follow
              </Link>
            </div>
          ) : (
            filteredUsers.map((user) => (
              <div
                key={user.userId}
                onClick={() => handleUserSelect(user)}
                className={`p-4 flex items-center gap-3 cursor-pointer hover:bg-accent/50 transition-colors ${selectedUser?.userId === user.userId ? 'bg-accent' : ''}`}
              >
                <div className="relative">
                  <Avatar>
                    <AvatarImage src={getAvatarUrl(user.avatar) || ''} />
                    <AvatarFallback>{user.nickName[0].toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {user.status === 'online' && (
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 border-2 border-background"></span>
                  )}
                </div>
                
                {isSidebarOpen && (
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline">
                      <p className="font-medium truncate">{user.nickName}</p>
                      <span className="text-xs text-muted-foreground">
                        {user.lastMessageTimestamp ? formatMessageTime(user.lastMessageTimestamp) : ''}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <p className="text-sm text-muted-foreground truncate">
                        {user.status === 'online' ? 'Online' : 'Offline'}
                      </p>
                      {unreadMessages[user.userId] > 0 && (
                        <Badge variant="destructive" className="ml-2">{unreadMessages[user.userId]}</Badge>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </ScrollArea>
        
        {/* Sidebar Footer */}
        <div className="p-4 border-t">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="icon" onClick={handleLogout}>
                  <LogOut className="h-5 w-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side={isSidebarOpen ? 'top' : 'right'}>Logout</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {selectedUser ? (
          <>
            {/* Header */}
            <div className="p-4 bg-card border-b flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                  <AvatarFallback>{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <Link href={`/${selectedUser.nickName}`} className="text-lg font-semibold hover:underline">
                    {selectedUser.nickName}
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${selectedUser.status === 'online' ? 'bg-green-500' : 'bg-gray-400'}`}></span>
                    <p className="text-sm text-muted-foreground">{selectedUser.status === 'online' ? 'Online' : 'Offline'}</p>

                    {/* Debug button */}

                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <Phone className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Voice call</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <Video className="h-5 w-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">Video call</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <MoreVertical className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setShowUserInfo(!showUserInfo)}>
                      <Info className="mr-2 h-4 w-4" /> View profile
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Bell className="mr-2 h-4 w-4" /> Mute notifications
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Archive className="mr-2 h-4 w-4" /> Archive chat
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <Trash className="mr-2 h-4 w-4" /> Delete chat
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
              {/* Main Messages Area */}
              <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                {/* Messages */}
                <ScrollArea className="flex-1 p-6 bg-background overflow-x-hidden w-full">
                  {error && (
                    <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 mb-4 max-w-full">
                      <p className="text-destructive text-sm break-words">
                        {error}
                      </p>
                    </div>
                  )}
                  
                  {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-muted-foreground">
                      <div className="text-center">
                        <p className="text-lg font-medium">No messages yet</p>
                        <p className="text-sm">Send a message to start the conversation</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 w-full overflow-hidden">
                      {messages.map((message, index) => {
                        const isFirstInGroup = index === 0 || messages[index - 1].senderId !== message.senderId;
                        const isLastInGroup = index === messages.length - 1 || messages[index + 1].senderId !== message.senderId;
                        
                        return (
                          <div
                            key={message.id}
                            className={`flex ${message.senderId === currentUserId ? 'justify-end' : 'justify-start'} w-full`}
                          >
                            <div className="flex items-end gap-2 max-w-[90%] min-w-0">
                              {message.senderId !== currentUserId && isLastInGroup && (
                                <Avatar className="h-8 w-8 flex-shrink-0">
                                  <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                                  <AvatarFallback>{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                                </Avatar>
                              )}
                              
                              <div
                                className={`max-w-full min-w-0 break-words p-3 ${isFirstInGroup ? 'rounded-t-lg' : ''} 
                                  ${isLastInGroup ? 'rounded-b-lg' : ''} 
                                  ${message.senderId === currentUserId 
                                    ? `${isFirstInGroup ? 'rounded-tl-lg' : ''} ${isLastInGroup ? 'rounded-bl-lg' : ''} bg-primary text-primary-foreground` 
                                    : `${isFirstInGroup ? 'rounded-tr-lg' : ''} ${isLastInGroup ? 'rounded-br-lg' : ''} bg-muted`
                                  }`}
                              >
                                <p className="whitespace-pre-wrap break-all overflow-hidden overflow-wrap-anywhere hyphens-auto text-wrap min-w-0 max-w-full">{message.content}</p>
                                <div className="flex justify-end items-center gap-1 mt-1 flex-shrink-0">
                                  <p className="text-xs opacity-70 flex-shrink-0">
                                    {formatMessageTime(message.createdAt)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </ScrollArea>

                {/* Message Input */}
                <div className="p-4 bg-card border-t relative">
                  {showEmojiPicker && (
                    <div className="absolute bottom-16 left-4 z-10">
                      <Picker data={data} onEmojiSelect={(e: any) => setNewMessage((prev) => prev + e.native)} />
                    </div>
                  )}
                  
                  {isAttachmentMenuOpen && (
                    <div className="absolute bottom-16 right-4 bg-card rounded-lg shadow-lg border p-2 z-10">
                      <div className="grid grid-cols-3 gap-2">
                        <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => sendAttachment('image', 'https://example.com/image.jpg')}>
                          <ImageIcon className="h-5 w-5" />
                        </Button>
                        <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => sendAttachment('file', 'https://example.com/file.pdf')}>
                          <Paperclip className="h-5 w-5" />
                        </Button>
                        <Button variant="outline" size="icon" className="h-10 w-10" onClick={() => setIsRecording(!isRecording)}>
                          <Mic className="h-5 w-5" />
                        </Button>
                      </div>
                    </div>
                  )}
                  
                  {canMessage ? (
                    <form onSubmit={sendMessage} className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      >
                        <Smile className="h-5 w-5" />
                      </Button>
                      
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsAttachmentMenuOpen(!isAttachmentMenuOpen)}
                      >
                        <Paperclip className="h-5 w-5" />
                      </Button>
                      
                      <Input
                        value={newMessage}
                        onChange={handleInputChange}
                        placeholder="Type a message..."
                        className="flex-1"
                        maxLength={MESSAGE_CHAR_LIMIT}
                      />
                      
                      <Button type="submit" disabled={!newMessage.trim()}>
                        <Send className="mr-2 h-4 w-4" /> Send
                      </Button>

                      <div className="flex justify-end">
                      <span className={`text-xs ${newMessage.length >= MESSAGE_CHAR_LIMIT ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {newMessage.length}/{MESSAGE_CHAR_LIMIT} characters
                        {newMessage.length >= MESSAGE_CHAR_LIMIT && ' (limit reached)'}
                      </span>
                    </div>
                    </form>
                  ) : (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                      <p className="text-yellow-500 text-sm">{error || 'You cannot send messages to this user'}</p>
                    </div>
                  )}
                </div>
              </div>
              
              {/* User Info Sidebar */}
              {showUserInfo && (
                <div className="w-80 border-l bg-card p-4 flex flex-col overflow-y-auto">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold">Profile</h3>
                    <Button variant="ghost" size="icon" onClick={() => setShowUserInfo(false)}>
                      <ChevronRight className="h-5 w-5" />
                    </Button>
                  </div>
                  
                  <div className="flex flex-col items-center mb-6">
                    <Avatar className="h-24 w-24 mb-4">
                      <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                      <AvatarFallback className="text-2xl">{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <h2 className="text-xl font-bold">{selectedUser.nickName}</h2>
                    <p className="text-sm text-muted-foreground">{selectedUser.status === 'online' ? 'Online' : 'Offline'}</p>
                  </div>
                  
                  <Separator className="my-4" />
                  
                  <div className="space-y-4">
                    {selectedUser.firstName && selectedUser.lastName && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">Full Name</h4>
                        <p>{selectedUser.firstName} {selectedUser.lastName}</p>
                      </div>
                    )}
                    
                    {selectedUser.email && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">Email</h4>
                        <p>{selectedUser.email}</p>
                      </div>
                    )}
                    
                    {selectedUser.aboutMe && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">About</h4>
                        <p>{selectedUser.aboutMe}</p>
                      </div>
                    )}
                  </div>
                  
                  <Separator className="my-4" />
                  
                  <div className="mt-auto space-y-2">
                    <Button variant="outline" className="w-full justify-start">
                      <BellOff className="mr-2 h-4 w-4" /> Mute Notifications
                    </Button>
                    <Button variant="outline" className="w-full justify-start">
                      <Trash className="mr-2 h-4 w-4" /> Delete Chat
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <Card className="w-[400px] p-6">
              <div className="text-center space-y-4">
                <h2 className="text-2xl font-bold">Welcome to Messages</h2>
                <p className="text-muted-foreground">Select a conversation from the sidebar or start a new chat</p>
                <Button className="mt-2">
                  <UserPlus className="mr-2 h-4 w-4" /> New Conversation
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}