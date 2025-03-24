'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './profile.module.css';
import modalStyles from './modal.module.css';
import followRequestStyles from './followRequests.module.css';
import { BellIcon } from '@heroicons/react/24/solid';
import { CalendarIcon, UserPlusIcon, ArrowRightOnRectangleIcon, HomeIcon, MagnifyingGlassIcon, ChatBubbleLeftRightIcon, HeartIcon, PlusIcon, UserIcon, SunIcon, MoonIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import axios from 'axios';
import GroupNotifications from '../components/GroupNotifications';
import { showInfo, showSuccess, showError } from '../../utils/toast';
import * as Separator from '@radix-ui/react-separator';
import * as Avatar from '@radix-ui/react-avatar';
import * as Tabs from '@radix-ui/react-tabs';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || BASE_URL.replace('http://', 'ws://').replace('https://', 'wss://');

console.log('BASE_URL:', BASE_URL);
console.log('WS_URL:', WS_URL);

interface User {
  id: number;
  nickname: string;
  avatar?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
}

interface ApiResponse {
  success: boolean;
  followers?: User[];
  following?: User[];
  error?: string;
}

interface FollowRequest {
  id: number;
  followerId?: number;
  followerUsername?: string;
  follower_id?: number;
  username?: string;
  avatar?: string;
  createdAt?: string;
  created_at?: string;
  status?: string;
}

interface UserProfile {
  userID: string;
  username: string;
  firstName: string;
  lastName: string;
  bio: string;
  gender: string;
  avatar: string;
  followersCount: number;
  followingCount: number;
  isCurrentUser: boolean;
  profileVisibility: 'public' | 'private';
}

interface Post {
  post_id: number;
  user_id: number;
  post_content: string;
  post_created_at: string;
  privacy_level: string;
  nickname: string;
  avatar: string;
  like_count: number;
  dislike_count: number;
  user_liked: boolean;
  user_disliked: boolean;
  image_path: string | null;
  comment_count?: number;
}

interface FollowNotification {
  id: number;
  type: string;
  userId: number;
  senderId: number;
  senderUsername: string;
  senderAvatar?: string;
  createdAt: string;
  read: boolean;
  status: 'pending' | 'accepted' | 'rejected';
  message?: string;
  requestId?: number;
}

interface ChatNotification {
  id: number;
  userId: number;
  senderId: number;
  type: string;
  message: string;
  sender: string;
  createdAt: string;
  read: boolean;
}

interface Comment {
  comment_id: number;
  username: string;
  created_at: string;
  comment_content: string;
  like_count?: number;
  dislike_count?: number;
  user_liked?: boolean;
  user_disliked?: boolean;
  user_id?: number;
}

interface GroupNotification {
  id: number;
  user_id: number;
  notification_type: string;
  notification_text: string;
  created_at: string;
  read: boolean;
  group_id: number;
}

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";
  
const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatarPath.startsWith('http://')) {
    return avatarPath;
  }
  
  // Remove any leading slashes and ensure proper path structure
  const cleanPath = avatarPath.replace(/^\/+/, '');
  if (!cleanPath.includes('uploads/avatars/')) {
    if (cleanPath.startsWith('avatars/')) {
      return `http://localhost:8080/uploads/${cleanPath}`;
    } else {
      return `http://localhost:8080/uploads/avatars/${cleanPath}`;
    }
  }
  
  return `http://localhost:8080/${cleanPath}`;
};

// Modal component with shadcn UI styling
const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 dark:bg-opacity-70 backdrop-blur-sm">
      <div className="relative w-full max-w-6xl max-h-[90vh] bg-white dark:bg-gray-800 rounded-xl shadow-2xl overflow-hidden transform transition-all duration-300 border border-gray-100 dark:border-gray-700">
        <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
        <div className="relative">
          <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-800 dark:to-gray-900">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 p-2"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-1 overflow-y-auto max-h-[70vh]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

// GroupNotificationModal component to display group invitations
const GroupNotificationModal = ({ 
  isOpen, 
  onClose, 
  notification, 
  onAccept, 
  onReject 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  notification: GroupNotification | null;
  onAccept: (notification: GroupNotification) => void;
  onReject: (notification: GroupNotification) => void;
}) => {
  if (!notification) return null;

  const formattedDate = new Date(notification.created_at).toLocaleString();

  return (
    <div className={`fixed inset-0 flex items-center justify-center z-50 ${isOpen ? 'visible' : 'invisible'}`}>
      <div className="fixed inset-0 bg-black bg-opacity-30" onClick={onClose}></div>
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md relative z-10">
        <div className="border border-gray-200 rounded-lg p-4 shadow-sm">
          <div className="flex flex-col space-y-3">
            <div className="text-lg font-semibold">
              {notification.notification_text}
            </div>
            <div className="text-sm text-gray-500">
              {formattedDate}
            </div>
            <div className="flex space-x-3 mt-2">
              <button
                onClick={() => onAccept(notification)}
                className="px-4 py-2 bg-green-100 text-green-800 rounded-md hover:bg-green-200 transition-colors"
              >
                Accept
              </button>
              <button
                onClick={() => onReject(notification)}
                className="px-4 py-2 bg-red-100 text-red-800 rounded-md hover:bg-red-200 transition-colors"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// GroupInviteNotification component to display group invitations
const GroupInviteNotification = ({ 
  notifications, 
  onAccept, 
  onReject,
  isLoading
}: { 
  notifications: GroupNotification[];
  onAccept: (notification: GroupNotification) => Promise<void>;
  onReject: (notification: GroupNotification) => Promise<void>;
  isLoading: boolean;
}) => {
  
  if (isLoading) {
    return <div className="text-center py-4">Loading notifications...</div>;
  }
  
  if (notifications.length === 0) {
    return null;
  }
  
  return (
    <div className="mt-6">
      <h3 className="text-lg font-semibold mb-3">Group Invitations</h3>
      <div className="space-y-3">
        {notifications.map((notification) => (
          <div 
            key={notification.id} 
            className="border border-gray-200 rounded-lg p-4 shadow-sm"
          >
            <div className="flex flex-col space-y-3">
              <div className="text-base font-medium">
                {notification.notification_text}
              </div>
              <div className="text-sm text-gray-500">
                {new Date(notification.created_at).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric'
                })}
              </div>
              <div className="flex space-x-3 mt-2">
                <button
                  onClick={() => onAccept(notification)}
                  className="px-4 py-2 bg-green-100 text-green-800 rounded-md hover:bg-green-200 transition-colors"
                >
                  Accept
                </button>
                <button
                  onClick={() => onReject(notification)}
                  className="px-4 py-2 bg-red-100 text-red-800 rounded-md hover:bg-red-200 transition-colors"
                >
                  Reject
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function ProfilePage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked' | 'followers' | 'following'>('posts');
  const [showModal, setShowModal] = useState(false);
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
  const [acceptedRequests, setAcceptedRequests] = useState<FollowRequest[]>([]);
  const [rejectedRequests, setRejectedRequests] = useState<FollowRequest[]>([]);
  const [unreadRequestsCount, setUnreadRequestsCount] = useState(0);
  const [showPostModal, setShowPostModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [postComments, setPostComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [groupNotifications, setGroupNotifications] = useState<GroupNotification[]>([]);
  const [chatNotifications, setChatNotifications] = useState<ChatNotification[]>([]);
  const [showNotification, setShowNotification] = useState(false);
  const [unreadGroupNotificationsCount, setUnreadGroupNotificationsCount] = useState(0);
  const [unreadChatNotificationsCount, setUnreadChatNotificationsCount] = useState(0);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserNickname, setCurrentUserNickname] = useState('');
  const [isProcessingNotification, setIsProcessingNotification] = useState(false);
  const [postsError, setPostsError] = useState('');
  const [followNotifications, setFollowNotifications] = useState<FollowNotification[]>([]);
  const [unreadFollowNotificationsCount, setUnreadFollowNotificationsCount] = useState(0);
  const [groupInvitations, setGroupInvitations] = useState<any[]>([]);
  const [groupEvents, setGroupEvents] = useState<any[]>([]);
  const [groupJoinRequests, setGroupJoinRequests] = useState<any[]>([]);
  const [followStatus, setFollowStatus] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const socketRef = React.useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);

  // Toggle theme function
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    
    // Update localStorage and apply theme
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
      document.documentElement.style.setProperty('--color-text-light', '#ffffff');
      document.documentElement.style.setProperty('--color-primary', '#3b82f6');
      document.documentElement.style.setProperty('--color-border', '#333333');
      document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
      document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
      document.documentElement.style.setProperty('--color-card-bg', '#1e1e1e');
      document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.3)');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
      document.documentElement.style.setProperty('--color-text-light', '#262626');
      document.documentElement.style.setProperty('--color-primary', '#0095f6');
      document.documentElement.style.setProperty('--color-border', '#dbdbdb');
      document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
      document.documentElement.style.setProperty('--color-text-primary', '#262626');
      document.documentElement.style.setProperty('--color-card-bg', '#ffffff');
      document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.1)');
    }
  };

  // Initialize theme from localStorage on component mount
  useEffect(() => {
    // Check if window is defined (client-side)
    if (typeof window !== 'undefined') {
      // Get theme from localStorage or use system preference
      const savedTheme = localStorage.getItem('theme');
      const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      
      // Apply theme
      if (savedTheme === 'dark' || (!savedTheme && systemPrefersDark)) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
        setTheme('dark');
        document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
        document.documentElement.style.setProperty('--color-text-light', '#ffffff');
        document.documentElement.style.setProperty('--color-primary', '#3b82f6');
        document.documentElement.style.setProperty('--color-border', '#333333');
        document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
        document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
        document.documentElement.style.setProperty('--color-card-bg', '#1e1e1e');
        document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.3)');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
        setTheme('light');
        document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
        document.documentElement.style.setProperty('--color-text-light', '#262626');
        document.documentElement.style.setProperty('--color-primary', '#0095f6');
        document.documentElement.style.setProperty('--color-border', '#dbdbdb');
        document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
        document.documentElement.style.setProperty('--color-text-primary', '#262626');
        document.documentElement.style.setProperty('--color-card-bg', '#ffffff');
        document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.1)');
      }
    }
  }, []);

  // Initialize WebSocket connection
  useEffect(() => {
    if (!currentUserId) {
      console.log('No current user ID, not connecting to WebSocket');
      return;
    }
    
    console.log('Initializing WebSocket connection for profile page with user ID:', currentUserId);
    
    // Initialize WebSocket connection using the general endpoint that's known to work
    const wsUrl = `${WS_URL}/ws`;
    console.log('Connecting to WebSocket URL:', wsUrl);
    
    const ws = new WebSocket(wsUrl);
    let heartbeatInterval: NodeJS.Timeout | null = null;
    
    ws.onopen = () => {
      console.log('WebSocket connected in profile page');
      socketRef.current = ws;
      setIsConnected(true);
      
      // Send user identification to help server route messages correctly
      const identifyMessage = {
        type: 'identify',
        content: {
          userId: currentUserId,
          page: 'profile'
        }
      };
      console.log('Sending identify message:', identifyMessage);
      ws.send(JSON.stringify(identifyMessage));
      
      // Send a heartbeat every 30 seconds to keep the connection alive
      heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          console.log('Sending heartbeat');
          ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);
    };
    
    ws.onclose = (event) => {
      console.log('WebSocket disconnected in profile page. Code:', event.code, 'Reason:', event.reason);
      socketRef.current = null;
      setIsConnected(false);
      
      // Clear heartbeat interval
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error in profile page:', error);
      setIsConnected(false);
    };
    
    // Cleanup function
    return () => {
      console.log('Cleaning up WebSocket connection');
      
      // Clear heartbeat interval
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
      
      // Properly close the connection when component unmounts
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        console.log('Closing WebSocket connection');
        ws.close(1000, 'Component unmounting');
      }
      
      // Remove all event listeners
      ws.onopen = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
    };
  }, [currentUserId]);

  // Handle WebSocket messages
  useEffect(() => {
    if (!socketRef.current) return;

    const handleWebSocketMessage = (event: MessageEvent) => {
      try {
        console.log('WebSocket message received:', event.data);
        const data = JSON.parse(event.data);
        
        // Check message type and handle accordingly
        if (data.type === 'follow') {
          console.log('Received follow event:', data);
          handleFollowEvent(data);
        } else if (data.type === 'notification') {
          console.log('Received notification:', data);
          handleNotificationEvent(data);
        } else if (data.type === 'group') {
          console.log('Received group notification:', data);
          handleGroupEvent(data);
        } else if (data.type === 'chat') {
          console.log('Received chat message:', data);
          handleChatEvent(data);
        } else if (data.type === 'userList') {
          console.log('Received user list:', data);
          // Handle user list updates
        } else if (data.type === 'heartbeat') {
          console.log('Received heartbeat from server');
          // Send pong response to keep connection alive
          if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({ type: 'pong' }));
            console.log('Sent pong response');
          }
        } else {
          console.log('Unknown message type:', data.type);
        }
      } catch (error) {
        console.error('Error handling WebSocket message:', error);
      }
    };

    if (socketRef.current) {
      socketRef.current.addEventListener('message', handleWebSocketMessage);
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.removeEventListener('message', handleWebSocketMessage);
      }
    };
  }, [socketRef]);

  // Handle follow events from WebSocket
  const handleFollowEvent = (data: any) => {
    console.log('Follow event received:', data);
    
    // Check if this follow event is relevant to the current user
    if (
      (data.content.targetUserId === parseInt(currentUserId)) || 
      (data.content.followerUserId === parseInt(currentUserId))
    ) {
      console.log('Follow event is relevant to current user');
      
      // If the current user is being followed
      if (data.content.targetUserId === parseInt(currentUserId)) {
        const followerName = data.content.followerUsername || 'Someone';
        
        if (data.content.status === 'pending') {
          showSuccess(`${followerName} sent you a follow request`);
          
          // Update notification count
          setNotificationCounts(prev => ({
            ...prev,
            followRequests: prev.followRequests + 1
          }));
          
          // Refresh follow requests
          fetchFollowRequests();
        } else if (data.content.status === 'accepted') {
          showSuccess(`${followerName} is now following you`);
          
          // Update followers count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followersCount: prevProfile.followersCount + 1
              };
            }
            return prevProfile;
          });
          
          // Refresh followers list
          fetchFollowers();
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          if (data.content.status === 'removed') {
            showSuccess(`${followerName} removed their follow request`);
            
            // Update notification count
            setNotificationCounts(prev => ({
              ...prev,
              followRequests: Math.max(0, prev.followRequests - 1)
            }));
            
            // Refresh follow requests
            fetchFollowRequests();
          } else {
            showSuccess(`${followerName} unfollowed you`);
            
            // Update followers count
            setUserProfile(prevProfile => {
              if (prevProfile) {
                return {
                  ...prevProfile,
                  followersCount: Math.max(0, prevProfile.followersCount - 1)
                };
              }
              return prevProfile;
            });
            
            // Refresh followers list
            fetchFollowers();
          }
        }
      }
      
      // If the current user is following someone
      if (data.content.followerUserId === parseInt(currentUserId)) {
        const targetName = data.content.targetUsername || 'Someone';
        
        if (data.content.status === 'pending') {
          showSuccess(`You sent a follow request to ${targetName}`);
        } else if (data.content.status === 'accepted') {
          showSuccess(`${targetName} accepted your follow request`);
          
          // Update following count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followingCount: prevProfile.followingCount + 1
              };
            }
            return prevProfile;
          });
          
          // Refresh following list
          fetchFollowing();
        } else if (data.content.status === 'declined') {
          showSuccess(`${targetName} declined your follow request`);
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          showSuccess(`You unfollowed ${targetName}`);
          
          // Update following count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followingCount: Math.max(0, prevProfile.followingCount - 1)
              };
            }
            return prevProfile;
          });
          
          // Refresh following list
          fetchFollowing();
        }
      }
    }
  };

  // Handle notification events from WebSocket
  const handleNotificationEvent = (data: any) => {
    console.log('Processing notification event:', data);
    
    // Refresh notifications based on the notification type
    if (data.content && data.content.type) {
      // Extract IDs from notification message if present
      let requestId = 0;
      let followerId = 0;
      let userId = 0;
      let username = '';
      
      if (data.content.message) {
        // Extract requestId from message
        const requestIdMatch = data.content.message.match(/requestId:(\d+)/);
        if (requestIdMatch && requestIdMatch[1]) {
          requestId = parseInt(requestIdMatch[1]);
        }
        
        // Extract followerId from message
        const followerIdMatch = data.content.message.match(/followerId:(\d+)/);
        if (followerIdMatch && followerIdMatch[1]) {
          followerId = parseInt(followerIdMatch[1]);
        }
        
        // Extract userId from message
        const userIdMatch = data.content.message.match(/userId:(\d+)/);
        if (userIdMatch && userIdMatch[1]) {
          userId = parseInt(userIdMatch[1]);
        }
        
        // Extract username from message (e.g., "username wants to follow you")
        const usernameMatch = data.content.message.match(/^([^\s]+)/);
        if (usernameMatch && usernameMatch[1]) {
          username = usernameMatch[1];
        }
      }
      
      if (data.content.type === 'follow_request' || data.content.type === 'follow' || 
          data.content.type === 'follow_accepted') {
        
        // Immediately update the UI with the new data
        if (data.content.type === 'follow_request') {
          // Create a new follow request object from the websocket data
          const newRequest = {
            id: data.content.id || requestId || Date.now(), // Use provided ID or generate a temporary one
            userId: data.content.user_id || userId,
            followerId: data.content.sender_id || followerId,
            username: username || data.content.sender || 'User',
            avatar: data.content.sender_avatar || '',
            status: 'pending',
            createdAt: data.content.created_at || new Date().toISOString()
          };
          
          // Update the follow requests state immediately
          setFollowRequests(prev => {
            // Check if this request already exists to avoid duplicates
            const exists = prev.some(req => req.id === newRequest.id || 
              (req.followerId === newRequest.followerId && req.userId === newRequest.userId));
            
            if (!exists) {
              // Update unread count
              setUnreadRequestsCount(count => count + 1);
              return [...prev, newRequest];
            }
            return prev;
          });
        } else if (data.content.type === 'follow_accepted') {
          // If a follow request was accepted, move it from pending to accepted
          setFollowRequests(prev => {
            // Find the request that was accepted
            const targetRequestIndex = prev.findIndex(req => 
              req.id === requestId || req.followerId === followerId);
            
            if (targetRequestIndex !== -1) {
              // Create a copy of the array without the accepted request
              return prev.filter((_, index) => index !== targetRequestIndex);
            }
            return prev;
          });
          
          // Add to accepted requests
          setAcceptedRequests(prev => {
            const targetRequest = followRequests.find(req => 
              req.id === requestId || req.followerId === followerId);
            
            if (targetRequest) {
              const updatedRequest = {...targetRequest, status: 'accepted'};
              return [...prev, updatedRequest];
            }
            return prev;
          });
        }
        
        // Show a toast notification
        if (data.content.message) {
          showSuccess(data.content.message);
        }
        
        // Also fetch from the database to ensure consistency, but the UI is already updated
        fetchFollowNotifications();
        fetchFollowRequests();
        
        // Update the follow notifications state in real-time
        if (data.content.type === 'follow_request') {
          setFollowNotifications(prev => [...prev, {
            id: data.content.id,
            type: 'follow_request',
            userId: data.content.user_id,
            senderId: data.content.sender_id || followerId,
            senderUsername: username || data.content.sender || 'User',
            senderAvatar: data.content.sender_avatar || '',
            createdAt: data.content.created_at,
            read: false,
            status: 'pending'
          }]);
        } else if (data.content.type === 'follow_accepted') {
          setFollowNotifications(prev => [...prev, {
            id: data.content.id,
            type: 'follow_accepted',
            userId: data.content.user_id,
            senderId: data.content.sender_id || userId,
            senderUsername: username || data.content.sender || 'User',
            senderAvatar: data.content.sender_avatar || '',
            createdAt: data.content.created_at,
            read: false,
            status: 'accepted'
          }]);
        }
      } else if (data.content.type && data.content.type.includes('group')) {
        // Refresh group notifications
        fetchGroupNotifications();
        
        // Show notification based on the event type
        if (data.content.message) {
          showSuccess(data.content.message);
        }
      }
    }
    
    // Update the total unread count
    setTotalUnreadCount(prevCount => {
      const newCount = prevCount + 1;
      return newCount;
    });
  };

  // Handle chat events from WebSocket
  const handleChatEvent = (data: any) => {
    console.log('Processing chat event:', data);
    
    // Show a toast notification for new messages if we're not in the chat
    if (data.content && data.content.message && data.content.sender) {
      // Only show notification if it's not from the current user
      if (data.content.senderId !== parseInt(currentUserId)) {
        showSuccess(`New message from ${data.content.sender}: ${data.content.message}`);
      }
    }
  };

  // Handle notification events from WebSocket
  const handleNotification = (data: any) => {
    console.log('Notification event received:', data);
    
    // Function to clean notification messages by removing text inside brackets
    const cleanNotificationMessage = (message: string): string => {
      // Remove patterns like (variableName:value) or (variableName:value,anotherName:value)
      return message.replace(/\s*\([^)]*?\)/g, '');
    };
    
    // Show toast notification
    if (data.content.message) {
      showSuccess(cleanNotificationMessage(data.content.message));
    }
    
    // Refresh notifications to get the latest data
    fetchFollowRequests();
    fetchGroupNotifications();
    
    // Update the notifications state in real-time
    if (data.content.notification_type === 'follow_request') {
      setFollowNotifications(prev => [...prev, {
        id: data.content.id,
        type: 'follow_request',
        userId: data.content.user_id,
        senderId: data.content.sender_id,
        senderUsername: data.content.sender || 'User',
        senderAvatar: data.content.sender_avatar || '',
        createdAt: data.content.created_at,
        read: false,
        status: 'pending'
      }]);
    } else if (data.content.notification_type === 'follow') {
      setFollowNotifications(prev => [...prev, {
        id: data.content.id,
        type: 'follow',
        userId: data.content.user_id,
        senderId: data.content.sender_id,
        senderUsername: data.content.sender || 'User',
        senderAvatar: data.content.sender_avatar || '',
        createdAt: data.content.created_at,
        read: false,
        status: 'accepted'
      }]);
    }
  };

  // Handle group events from WebSocket
  const handleGroupEvent = (data: any) => {
    console.log('Group event received:', data);
    
    // Refresh group notifications to get the latest data
    fetchGroupNotifications();
    
    // Show notification based on the event type
    if (data.content.eventType === 'invitation') {
      showSuccess(`You've been invited to join group "${data.content.groupTitle}"`);
      
      // Update the group notifications state in real-time
      setGroupNotifications(prev => [...prev, {
        id: data.content.id,
        user_id: data.content.user_id,
        notification_type: data.content.notification_type,
        notification_text: data.content.notification_text,
        created_at: data.content.created_at,
        read: false,
        group_id: data.content.group_id
      }]);
    } else if (data.content.eventType === 'joinRequest') {
      showSuccess(`New join request for group "${data.content.groupTitle}"`);
      
      // Update the group notifications state in real-time
      setGroupNotifications(prev => [...prev, {
        id: data.content.id,
        user_id: data.content.user_id,
        notification_type: data.content.notification_type,
        notification_text: data.content.notification_text,
        created_at: data.content.created_at,
        read: false,
        group_id: data.content.group_id
      }]);
    } else if (data.content.eventType === 'memberJoined') {
      showSuccess(`${data.content.userNickname} joined group "${data.content.groupTitle}"`);
      
      // Update the group notifications state in real-time
      setGroupNotifications(prev => [...prev, {
        id: data.content.id,
        user_id: data.content.user_id,
        notification_type: data.content.notification_type,
        notification_text: data.content.notification_text,
        created_at: data.content.created_at,
        read: false,
        group_id: data.content.group_id
      }]);
    }
  };

  // Fetch follow requests
  const fetchFollowRequests = async () => {
    try {
      console.log('Fetching follow requests...');
      const response = await fetch(`${BASE_URL}/api/follow-requests`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        console.error('Failed to fetch follow requests:', response.status);
        return;
      }

      const data = await response.json();
      console.log('Follow requests response:', data);

      if (data.success && data.requests) {
        // Filter requests by status
        const pending = data.requests.filter((req: any) => req.status === 'pending');
        const accepted = data.requests.filter((req: any) => req.status === 'accepted');
        const rejected = data.requests.filter((req: any) => req.status === 'rejected');
        
        setFollowRequests(pending);
        setAcceptedRequests(accepted);
        setRejectedRequests(rejected);
        setUnreadRequestsCount(pending.length);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
    }
  };

  // Fetch group notifications
  const fetchGroupNotifications = async () => {
    try {
      console.log('Fetching group notifications in profile page');
      
      // Use axios with withCredentials like the GroupNotifications component
      const response = await fetch(`${BASE_URL}/api/notifications`, {
        credentials: 'include',
      });
      
      console.log('Group notifications response:', response);
      
      if (response.ok) {
        const data = await response.json();
        console.log('Group notifications data:', data);
        
        if (data.success) {
          const allNotifications = data.notifications || [];
          console.log('All notifications:', allNotifications);
          
          // Filter for group-related notifications
          const groupNotifications = allNotifications.filter((n: any) => 
            (n.type && n.type.includes('group')) || 
            (n.message && n.message.toLowerCase().includes('group'))
          );
          
          console.log('Filtered group notifications:', groupNotifications);
          
          // Filter notifications by type
          const invitations = groupNotifications.filter((n: any) => 
            n.type === 'group_invitation' || 
            (n.message && n.message.toLowerCase().includes('invite'))
          );
          
          const events = groupNotifications.filter((n: any) => 
            n.type === 'group_event' || 
            (n.message && n.message.toLowerCase().includes('event'))
          );
          
          const requests = groupNotifications.filter((n: any) => 
            n.type === 'group_join_request' || 
            (n.message && n.message.toLowerCase().includes('join request'))
          );
          
          console.log('Group invitations:', invitations);
          console.log('Group events:', events);
          console.log('Group join requests:', requests);
          
          setGroupInvitations(invitations);
          setGroupEvents(events);
          setGroupJoinRequests(requests);
          
          // Update the group notifications state
          setGroupNotifications(groupNotifications);
        } else {
          console.error('Failed to fetch notifications:', data.error);
        }
      } else {
        console.error('Failed to fetch notifications:', response.status);
      }
    } catch (error) {
      console.error('Error fetching group notifications:', error);
    }
  };

  // Fetch follow notifications
  const fetchFollowNotifications = async () => {
    try {
      console.log('Fetching follow notifications');
      
      const response = await fetch(`${BASE_URL}/api/notifications`, {
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        console.error('Failed to fetch notifications:', response.status);
        return;
      }

      const data = await response.json();
      
      if (data.success && data.notifications) {
        // Filter for both follow and follow_request notifications
        const followNotifs = data.notifications.filter(
          (notification: any) => 
            notification.type === 'follow' || 
            notification.notification_type === 'follow' ||
            notification.type === 'follow_request' || 
            notification.notification_type === 'follow_request'
        );
        
        console.log('Follow notifications filtered:', followNotifs);
        
        // Transform the notifications to match our FollowNotification interface
        const formattedFollowNotifications: FollowNotification[] = followNotifs.map((notif: any) => {
          // Extract request ID from message if present
          let requestId = null;
          let followerId = null;
          let userId = null;
          
          if (notif.message) {
            // Extract requestId
            const requestIdMatch = notif.message.match(/requestId:(\d+)/);
            if (requestIdMatch && requestIdMatch[1]) {
              requestId = parseInt(requestIdMatch[1]);
            }
            
            // Extract followerId
            const followerIdMatch = notif.message.match(/followerId:(\d+)/);
            if (followerIdMatch && followerIdMatch[1]) {
              followerId = parseInt(followerIdMatch[1]);
            }
            
            // Extract userId
            const userIdMatch = notif.message.match(/userId:(\d+)/);
            if (userIdMatch && userIdMatch[1]) {
              userId = parseInt(userIdMatch[1]);
            }
          }
          
          return {
            id: notif.id,
            type: notif.type || notif.notification_type,
            userId: userId || notif.user_id || notif.userId,
            senderId: followerId || notif.sender_id || notif.senderId,
            senderUsername: notif.sender || notif.senderUsername || 'User',
            senderAvatar: notif.sender_avatar || notif.senderAvatar,
            createdAt: notif.created_at || notif.createdAt,
            read: notif.read || false,
            status: notif.status || (notif.type === 'follow_request' || notif.notification_type === 'follow_request' ? 'pending' : 'accepted'),
            message: notif.message, // Store the original message to extract IDs later
            requestId: requestId // Store the extracted request ID
          };
        });
        
        setFollowNotifications(formattedFollowNotifications);
        setUnreadFollowNotificationsCount(formattedFollowNotifications.filter(n => !n.read).length);
      }
    } catch (error) {
      console.error('Error fetching follow notifications:', error);
    }
  };

  // Clean notification messages by removing text inside brackets
  const cleanNotificationMessage = (message: string): string => {
    // Remove patterns like (variableName:value) or (variableName:value,anotherName:value)
    return message.replace(/\s*\([^)]*?\)/g, '');
  };

  // Function to mark group notification as read
  const handleMarkAsRead = async (notificationId: number) => {
    try {
      const response = await fetch(`${BASE_URL}/api/notifications/mark-as-read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          notificationId
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to mark notification as read');
      }

      const data = await response.json();
      if (data.success) {
        // Update the notification in the list
        setGroupNotifications(groupNotifications.map(notification => {
          if (notification.id === notificationId) {
            return { ...notification, read: true };
          }
          return notification;
        }));
        setUnreadGroupNotificationsCount(unreadGroupNotificationsCount - 1);
        setTotalUnreadCount(totalUnreadCount - 1);
      } else {
        throw new Error(data.error || 'Failed to mark notification as read');
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Mark follow notification as read
  const handleMarkFollowNotificationAsRead = async (notificationId: number) => {
    try {
      const response = await fetch(`${BASE_URL}/api/notifications/mark-as-read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          notificationId
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to mark notification as read');
      }

      const data = await response.json();
      if (data.success) {
        // Update the notification in the list
        setFollowNotifications(followNotifications.map(notification => {
          if (notification.id === notificationId) {
            return { ...notification, read: true };
          }
          return notification;
        }));
        setUnreadFollowNotificationsCount(unreadFollowNotificationsCount - 1);
      } else {
        throw new Error(data.error || 'Failed to mark notification as read');
      }
    } catch (error) {
      console.error('Error marking follow notification as read:', error);
    }
  };

  // Handle follow request response (accept or decline)
  const handleFollowRequestResponse = async (requestId: number, accept: boolean) => {
    try {
      setFollowRequestLoading(requestId);
      
      const targetRequest = followRequests.find(req => req.id === requestId);
      if (!targetRequest) {
        showError('Follow request not found');
        setFollowRequestLoading(null);
        return;
      }
      
      // Use the correct endpoint based on accept/reject
      const endpoint = accept 
        ? `${BASE_URL}/api/follow/accept` 
        : `${BASE_URL}/api/follow/reject`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requestId
        })
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        // Remove the request from the list
        setFollowRequests(prev => prev.filter(req => req.id !== requestId));
        
        // Update notification counts
        setNotificationCounts(prev => ({
          ...prev,
          followRequests: Math.max(0, prev.followRequests - 1)
        }));
        
        // Show success message
        showSuccess(accept ? 
          `You accepted ${targetRequest.username || targetRequest.followerUsername}'s follow request` : 
          `You declined ${targetRequest.username || targetRequest.followerUsername}'s follow request`
        );
        
        // Immediately update followers count if accepted
        if (accept) {
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followersCount: prevProfile.followersCount + 1
              };
            }
            return prevProfile;
          });
          
          // Send WebSocket notification if accepting
          if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && targetRequest) {
            const notificationData = {
              type: 'follow',
              content: {
                status: 'accepted',
                targetUserId: parseInt(currentUserId),
                targetUsername: userProfile?.username,
                followerUserId: targetRequest.follower_id || targetRequest.followerId,
                followerUsername: targetRequest.username || targetRequest.followerUsername,
                timestamp: Date.now()
              }
            };
            
            socketRef.current.send(JSON.stringify(notificationData));
            console.log('Sent follow acceptance notification via WebSocket:', notificationData);
          }
          
          // Refresh followers list
          fetchFollowers();
        } else {
          // Send WebSocket notification if declining
          if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && targetRequest) {
            const notificationData = {
              type: 'follow',
              content: {
                status: 'declined',
                targetUserId: parseInt(currentUserId),
                targetUsername: userProfile?.username,
                followerUserId: targetRequest.follower_id || targetRequest.followerId,
                followerUsername: targetRequest.username || targetRequest.followerUsername,
                timestamp: Date.now()
              }
            };
            
            socketRef.current.send(JSON.stringify(notificationData));
            console.log('Sent follow decline notification via WebSocket:', notificationData);
          }
        }
      } else {
        showError(data.error || 'Failed to respond to follow request');
      }
    } catch (error) {
      console.error('Error responding to follow request:', error);
      showError('An error occurred while responding to the follow request');
    } finally {
      setFollowRequestLoading(null);
    }
  };

  // Navigate to follower's profile
  const handleViewFollowerProfile = (notification: FollowNotification) => {
    handleMarkFollowNotificationAsRead(notification.id);
    if (notification.senderId) {
      router.push(`/profile/${notification.senderId}`);
      showSuccess(`Viewing ${notification.senderUsername}'s profile`);
    } else {
      router.push('/profile');
    }
  };

  // Fetch follow requests when component mounts
  useEffect(() => {
    fetchFollowRequests();
    fetchGroupNotifications();
    fetchFollowNotifications();
    
    // Set up WebSocket event listener for real-time notifications
    const handleWebSocketNotification = (event: CustomEvent) => {
      console.log('Received new notification event in profile page', event);
      fetchGroupNotifications();
      fetchFollowNotifications();
    };
    
    const handleGroupInvitation = (event: CustomEvent) => {
      console.log('Received group invitation event in profile page', event);
      fetchGroupNotifications();
    };
    
    const handleGroupJoinRequest = (event: CustomEvent) => {
      console.log('Received group join request event in profile page', event);
      fetchGroupNotifications();
    };
    
    const handleGroupEvent = (event: CustomEvent) => {
      console.log('Received group event notification in profile page', event);
      fetchGroupNotifications();
    };
    
    // Add event listeners for various notification types
    window.addEventListener('newNotification', handleWebSocketNotification as EventListener);
    window.addEventListener('groupInvitation', handleGroupInvitation as EventListener);
    window.addEventListener('groupJoinRequest', handleGroupJoinRequest as EventListener);
    window.addEventListener('groupEvent', handleGroupEvent as EventListener);
    window.addEventListener('refreshInvitations', handleGroupInvitation as EventListener);
    window.addEventListener('invitationAcceptedLocally', handleGroupInvitation as EventListener);
    window.addEventListener('invitationRejectedLocally', handleGroupInvitation as EventListener);
    
    // Set up polling for notifications
    const interval = setInterval(() => {
      fetchFollowRequests();
      fetchGroupNotifications();
      fetchFollowNotifications();
    }, 30000); // Poll every 30 seconds
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('newNotification', handleWebSocketNotification as EventListener);
      window.removeEventListener('groupInvitation', handleGroupInvitation as EventListener);
      window.removeEventListener('groupJoinRequest', handleGroupJoinRequest as EventListener);
      window.removeEventListener('groupEvent', handleGroupEvent as EventListener);
      window.removeEventListener('refreshInvitations', handleGroupInvitation as EventListener);
      window.removeEventListener('invitationAcceptedLocally', handleGroupInvitation as EventListener);
      window.removeEventListener('invitationRejectedLocally', handleGroupInvitation as EventListener);
    };
  }, []);

  useEffect(() => {
    fetchFollowRequests();
    const interval = setInterval(fetchFollowRequests, 30000); // Fetch every 30 seconds
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (userProfile?.isCurrentUser) {
      fetchFollowRequests();
    }
  }, [userProfile]);

  // Fetch user profile
  const fetchUserProfile = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
        credentials: 'include',
      });

      if (!sessionResponse.ok) {
        if (sessionResponse.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Session fetch failed');
      }

      const sessionData = await sessionResponse.json();
      if (!sessionData.success || !sessionData.loggedIn) {
        router.replace('/login');
        return;
      }

      // Get user ID from the correct path in session data
      const userId = sessionData.user?.id || sessionData.userId;
      setCurrentUserId(userId);

      // Fetch user profile
      const profileResponse = await fetch(`${BASE_URL}/api/user/profile?id=${userId}`, {
        credentials: 'include'
      });
      
      if (!profileResponse.ok) {
        if (profileResponse.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch profile');
      }

      const profileData = await profileResponse.json();
      if (profileData.success && profileData.profile) {
        setCurrentUserNickname(profileData.profile.username || profileData.profile.nickname);
        
        const userProfileData = {
          userID: profileData.profile.userID || userId,
          username: profileData.profile.username,
          firstName: profileData.profile.firstName,
          lastName: profileData.profile.lastName,
          bio: profileData.profile.bio || '',
          gender: profileData.profile.gender || '',
          avatar: profileData.profile.avatar || '',
          followersCount: profileData.profile.followersCount || 0,
          followingCount: profileData.profile.followingCount || 0,
          isCurrentUser: String(profileData.profile.userID) === String(userId),
          profileVisibility: profileData.profile.profileVisibility || 'public',
          nickname: profileData.profile.username || profileData.profile.nickname
        };
        setUserProfile(userProfileData);
        
        // Fetch posts, followers, and following after setting profile
        fetchPosts();
      } else {
        throw new Error(profileData.error || 'Failed to load profile data');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      setError(error instanceof Error ? error.message : 'Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch user posts
  const fetchPosts = async () => {
    if (!userProfile?.userID) return;

    try {
      const endpoint = activeTab === 'posts' 
        ? `${BASE_URL}/api/posts/user/${userProfile.userID}` 
        : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;

      const response = await fetch(endpoint, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to fetch ${activeTab}`);
      }

      const data = await response.json();

      if (data.success) {
        const posts = data.posts || [];
        if (activeTab === 'posts') {
          setPosts(posts);
          setPostsError(posts.length === 0 ? "No posts made yet" : '');
        } else {
          setLikedPosts(posts);
        }
      } else {
        console.error(`Failed to fetch ${activeTab}: ${data.error || 'Unknown error'}`);
        setPostsError(data.error || `Failed to fetch ${activeTab}`);
        if (activeTab === 'posts') {
          setPosts([]);
        } else {
          setLikedPosts([]);
        }
      }
    } catch (error) {
      console.error(`Error fetching ${activeTab}:`, error);
      setPostsError((error as Error).message);
      if (activeTab === 'posts') {
        setPosts([]);
      } else {
        setLikedPosts([]);
      }
    }
  };

  // Function to fetch liked posts
  const fetchLikedPosts = async () => {
    try {
      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }

      console.log(`Fetching liked posts for user ID:`, userProfile.userID);
      
      const response = await fetch(`${BASE_URL}/api/posts/liked/${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch liked posts`);
      }

      const data = await response.json();
      console.log(`Liked posts data:`, data);
      
      if (data.success) {
        setLikedPosts(data.posts || []);
      } else {
        setError(data.error || `Failed to fetch liked posts`);
      }
    } catch (error) {
      console.error(`Error fetching liked posts:`, error);
      setError(`Failed to fetch liked posts`);
    }
  };

  useEffect(() => {
    fetchUserProfile();
  }, [router]);

  useEffect(() => {
    const fetchPosts = async () => {
      if (!userProfile?.userID) return;

      try {
        const endpoint = activeTab === 'posts' 
          ? `${BASE_URL}/api/posts/user/${userProfile.userID}` 
          : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;

        const response = await fetch(endpoint, {
          credentials: 'include'
        });

        if (!response.ok) {
          if (response.status === 401) {
            router.replace('/login');
            return;
          }
          throw new Error(`Failed to fetch ${activeTab}`);
        }

        const data = await response.json();

        if (data.success) {
          const posts = data.posts || [];
          if (activeTab === 'posts') {
            setPosts(posts);
            setPostsError(posts.length === 0 ? "No posts made yet" : '');
          } else {
            setLikedPosts(posts);
          }
        } else {
          console.error(`Failed to fetch ${activeTab}: ${data.error || 'Unknown error'}`);
          setPostsError(data.error || `Failed to fetch ${activeTab}`);
          if (activeTab === 'posts') {
            setPosts([]);
          } else {
            setLikedPosts([]);
          }
        }
      } catch (error) {
        console.error(`Error fetching ${activeTab}:`, error);
        setPostsError((error as Error).message);
        if (activeTab === 'posts') {
          setPosts([]);
        } else {
          setLikedPosts([]);
        }
      }
    };

    if (!isLoading && userProfile) {
      fetchPosts();
    }
  }, [userProfile, activeTab, isLoading, router]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        if (!userProfile?.userID) return;

        // Fetch followers count
        const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${userProfile.userID}`, {
          credentials: 'include'
        });

        // Fetch following count
        const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${userProfile.userID}`, {
          credentials: 'include'
        });

        let followersData = { success: false, users: [] };
        let followingData = { success: false, users: [] };

        if (followersResponse.ok) {
          try {
            followersData = await followersResponse.json();
          } catch (error) {
            console.error('Error parsing followers response:', error);
          }
        } else {
          console.error('Followers response not ok:', followersResponse.status);
        }

        if (followingResponse.ok) {
          try {
            followingData = await followingResponse.json();
          } catch (error) {
            console.error('Error parsing following response:', error);
          }
        } else {
          console.error('Following response not ok:', followingResponse.status);
        }

        // Set followers and following data
        setFollowers(followersData.users || []);
        setFollowing(followingData.users || []);

      } catch (error) {
        console.error('Error fetching users:', error);
        setFollowers([]);
        setFollowing([]);
      }
    };

    if (activeTab === 'followers' || activeTab === 'following') {
      fetchUsers();
    }
  }, [userProfile?.userID, activeTab]);

  useEffect(() => {
    const checkFollowStatus = async () => {
      if (!userProfile?.userID) {
        console.log('No user ID, skipping follow status check');
        return;
      }
      
      // Skip checking follow status for your own profile
      if (userProfile.isCurrentUser) {
        console.log('Skipping follow status check for own profile');
        return;
      }

      try {
        const response = await fetch(`${BASE_URL}/api/follow/status?targetUserId=${userProfile.userID}`, {
          credentials: 'include'
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setFollowStatus(data.status);
          }
        }
      } catch (error) {
        console.error('Error checking follow status:', error);
      }
    };

    checkFollowStatus();
  }, [userProfile?.userID]);

  // Function to handle post click and fetch comments
  const handlePostClick = async (post: Post) => {
    setSelectedPost(post);
    setShowPostModal(true);
    
    try {
      console.log("Fetching comments for post:", post.post_id);
      // Clear existing comments before fetching new ones
      setPostComments([]);
      
      const response = await fetch(`${BASE_URL}/api/comments?postId=${post.post_id}`, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch comments');
      }
      
      const data = await response.json();
      
      if (data.success) {
        // Map the comments to the expected format
        const formattedComments = data.comments ? data.comments.map((comment: any) => ({
          comment_id: comment.id,
          username: comment.username,
          created_at: comment.created_at,
          comment_content: comment.content,
          like_count: comment.like_count || 0,
          dislike_count: comment.dislike_count || 0,
          user_liked: comment.user_liked || false,
          user_disliked: comment.user_disliked || false,
          user_id: comment.user_id
        })) : [];
        
        setPostComments(formattedComments);
      } else {
        // Only show error if it's not just an empty comments array
        if (data.comments && data.comments.length === 0) {
          // Don't show error for empty comments
          setPostComments([]);
        } else {
          throw new Error(data.error || 'Failed to fetch comments');
        }
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      // Only show error toast if we're not just missing comments
      if (error instanceof Error && error.message !== 'Failed to fetch comments') {
        showError('Failed to fetch comments');
      }
    }
  };
  
  // Function to handle comment like
  const toggleCommentLike = async (commentId: number) => {
    try {
      const response = await fetch(`${BASE_URL}/api/comments/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          commentId: commentId
        }),
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to like comment');
      }
      
      const data = await response.json();
      
      if (data.success) {
        // Update the comments state with the updated like status
        setPostComments(prevComments => 
          prevComments.map(comment => 
            comment.comment_id === commentId
              ? {
                  ...comment,
                  like_count: data.likeCount || comment.like_count,
                  dislike_count: data.dislikeCount || comment.dislike_count,
                  user_liked: data.userLiked,
                  user_disliked: data.userDisliked
                }
              : comment
          )
        );
      } else {
        throw new Error(data.error || 'Failed to like comment');
      }
    } catch (error) {
      console.error('Error liking comment:', error);
      showError('Failed to like comment');
    }
  };

  // Function to handle comment dislike
  const toggleCommentDislike = async (commentId: number) => {
    try {
      const response = await fetch(`${BASE_URL}/api/comments/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          commentId: commentId
        }),
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to dislike comment');
      }
      
      const data = await response.json();
      
      if (data.success) {
        // Update the comments state with the updated dislike status
        setPostComments(prevComments => 
          prevComments.map(comment => 
            comment.comment_id === commentId
              ? {
                  ...comment,
                  like_count: data.likeCount || comment.like_count,
                  dislike_count: data.dislikeCount || comment.dislike_count,
                  user_liked: data.userLiked,
                  user_disliked: data.userDisliked
                }
              : comment
          )
        );
      } else {
        throw new Error(data.error || 'Failed to dislike comment');
      }
    } catch (error) {
      console.error('Error disliking comment:', error);
      showError('Failed to dislike comment');
    }
  };

  const handleUserClick = (user: User) => {
    if (user.id.toString() === currentUserId) {
      router.push('/profile');
    } else {
      router.push(`/${user.username}`);
    }
  };

  const renderModalContent = () => {
    const users = activeTab === 'followers' ? followers : following;
    
    if (users.length === 0) {
      return (
        <div className="py-8 text-center">
          <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
            </svg>
          </div>
          <p className="text-gray-500 dark:text-gray-400 font-medium">
            {activeTab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
          </p>
        </div>
      );
    }
    
    return (
      <div className="space-y-3 p-4">
        {users.map((user) => (
          <Link 
            key={user.id} 
            href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
            className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"
          >
            <div className="flex-shrink-0">
              <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm group-hover:shadow transition-all duration-200">
                <Image
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  fill
                  className="object-cover"
                />
              </div>
            </div>
            
            <div className="ml-3 flex-1">
              <div className="flex flex-col">
                <div className="flex items-center">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                    {user.nickname || user.username}
                  </h3>
                  {user.verified && (
                    <span className="ml-1 text-blue-500 dark:text-blue-400">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  @{user.username}
                </p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    );
  };

  const handleTabChange = (tab: 'posts' | 'liked') => {
    setActiveTab(tab);
    setShowModal(false);
  };

  const closePostModal = () => {
    setShowPostModal(false);
    setSelectedPost(null);
    setPostComments([]);
  };

  // PostModal component for displaying post details and comments
  const PostModal = () => {
    if (!selectedPost) return null;

    // Function to get avatar URL for a comment author
    const getCommentAvatarUrl = async (username: string) => {
      // First check if the user is in followers or following lists
      const user = [...followers, ...following].find(u => u.username === username);
      if (user && user.avatar) {
        return `${BASE_URL}/${user.avatar}`;
      }
      
      // If not found in local lists, fetch from the database
      try {
        const response = await fetch(`${BASE_URL}/api/user/profile?username=${encodeURIComponent(username)}`, {
          credentials: 'include'
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.profile && data.profile.avatar) {
            return `${BASE_URL}/${data.profile.avatar}`;
          }
        }
      } catch (error) {
        console.error('Error fetching user profile for avatar:', error);
      }
      
      // Fallback to default avatar
      return DEFAULT_AVATAR;
    };

    // Function to get comment avatar synchronously (for rendering)
    const [commentAvatars, setCommentAvatars] = useState<{[key: string]: string}>({});
    
    // Load comment avatars when comments change
    useEffect(() => {
      const loadCommentAvatars = async () => {
        const avatarPromises = postComments.map(async (comment) => {
          const avatarUrl = await getCommentAvatarUrl(comment.username);
          return { username: comment.username, avatarUrl };
        });
        
        const avatarResults = await Promise.all(avatarPromises);
        const avatarMap = avatarResults.reduce((map, { username, avatarUrl }) => {
          map[username] = avatarUrl;
          return map;
        }, {} as {[key: string]: string});
        
        setCommentAvatars(avatarMap);
      };
      
      if (postComments.length > 0) {
        loadCommentAvatars();
      }
    }, [postComments]);
    
    // Get avatar URL for comment display
    const getCommentAvatarUrlForDisplay = (username: string) => {
      return commentAvatars[username] || DEFAULT_AVATAR;
    };
    
    // Toggle like for a post with optimistic UI update
    const togglePostLike = async () => {
      // Optimistic update
      const wasLiked = selectedPost.user_liked;
      const wasDisliked = selectedPost.user_disliked;
      
      // Create a copy of the selected post with updated state
      const updatedPost = {
        ...selectedPost,
        user_liked: !wasLiked,
        user_disliked: wasDisliked ? false : wasDisliked,
        like_count: wasLiked 
          ? Math.max(0, selectedPost.like_count - 1) 
          : selectedPost.like_count + 1,
        dislike_count: wasDisliked && !wasLiked
          ? Math.max(0, selectedPost.dislike_count - 1)
          : selectedPost.dislike_count
      };
      
      // Update UI immediately
      setSelectedPost(updatedPost);
      
      // Also update in the posts list
      setPosts(prevPosts => 
        prevPosts.map(post => 
          post.post_id === selectedPost.post_id ? updatedPost : post
        )
      );
      
      // Make API call
      try {
        await handleLikeDislike(selectedPost.post_id, 'like');
      } catch (error) {
        // If API call fails, revert to original state
        setSelectedPost(selectedPost);
        setPosts(prevPosts => 
          prevPosts.map(post => 
            post.post_id === selectedPost.post_id ? selectedPost : post
          )
        );
        console.error('Error toggling post like:', error);
      }
    };
    
    // Toggle dislike for a post with optimistic UI update
    const togglePostDislike = async () => {
      // Optimistic update
      const wasLiked = selectedPost.user_liked;
      const wasDisliked = selectedPost.user_disliked;
      
      // Create a copy of the selected post with updated state
      const updatedPost = {
        ...selectedPost,
        user_disliked: !wasDisliked,
        user_liked: wasLiked ? false : wasLiked,
        dislike_count: wasDisliked 
          ? Math.max(0, selectedPost.dislike_count - 1) 
          : selectedPost.dislike_count + 1,
        like_count: wasLiked && !wasDisliked
          ? Math.max(0, selectedPost.like_count - 1)
          : selectedPost.like_count
      };
      
      // Update UI immediately
      setSelectedPost(updatedPost);
      
      // Also update in the posts list
      setPosts(prevPosts => 
        prevPosts.map(post => 
          post.post_id === selectedPost.post_id ? updatedPost : post
        )
      );
      
      // Make API call
      try {
        await handleLikeDislike(selectedPost.post_id, 'dislike');
      } catch (error) {
        // If API call fails, revert to original state
        setSelectedPost(selectedPost);
        setPosts(prevPosts => 
          prevPosts.map(post => 
            post.post_id === selectedPost.post_id ? selectedPost : post
          )
        );
        console.error('Error toggling post dislike:', error);
      }
    };

    const commentInputRef = useRef<HTMLInputElement>(null);

    return (
      <Modal isOpen={showPostModal} onClose={closePostModal} title="Post Details">
        <div className="flex flex-col md:flex-row h-full max-w-7xl w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl overflow-hidden shadow-xl border border-gray-100 dark:border-gray-700">
          {/* Left side - Post Image */}
          <div className="w-full md:w-3/5 bg-gray-900 flex items-center justify-center relative overflow-hidden">            {/* Background pattern/decoration */}
            <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
            
            {selectedPost?.image_path ? (
              <Image
                src={`${BASE_URL}/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="object-contain w-full h-full z-10"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white p-8 z-10 bg-gradient-to-r from-blue-600 to-indigo-700 dark:from-blue-800 dark:to-indigo-900">
                <p className="text-xl font-light">{selectedPost?.post_content}</p>
              </div>
            )}
          </div>

          {/* Right side - Comments and Interactions */}
          <div className="w-full md:w-2/5 flex flex-col max-h-[80vh]">            {/* Post Header */}
            <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex items-center space-x-3">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarUrl(selectedPost?.avatar || '')}
                    alt={selectedPost?.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                  />
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold text-gray-900 dark:text-gray-100">
                    {selectedPost?.nickname || 'User'}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {selectedPost?.post_created_at && new Date(selectedPost.post_created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
            
            {/* Comments Section */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-gray-50 dark:bg-gray-900">
              {/* Original Post */}
              <div className="flex space-x-4 pb-5 border-b border-gray-200 dark:border-gray-700">
                <div className="relative w-10 h-10 flex-shrink-0">
                  <Image
                    src={getAvatarUrl(selectedPost?.avatar || '')}
                    alt={selectedPost?.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                  />
                </div>
                <div className="flex-1">
                  <span className="font-semibold text-gray-900 dark:text-gray-100">{selectedPost?.nickname || 'User'}</span>
                  <p className="mt-2 text-gray-800 dark:text-gray-200 leading-relaxed">{selectedPost?.post_content}</p>
                </div>
              </div>
              
              {/* Comments */}
              <h3 className="font-medium text-gray-700 dark:text-gray-300 px-1">Comments</h3>
              {postComments.length > 0 ? (
                <div className="space-y-5">
                  {postComments.map((comment) => (
                    <div 
                      key={comment.comment_id} 
                      className="flex space-x-3 pt-2 group"
                    >
                      <div className="relative h-9 w-9 flex-shrink-0">
                        <Image
                          src={getCommentAvatarUrlForDisplay(comment.username)}
                          alt={comment.username}
                          width={36}
                          height={36}
                          className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                        />
                      </div>
                      <div className="flex-1 bg-white dark:bg-gray-800 p-3 rounded-lg shadow-sm">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="font-semibold text-sm text-gray-900 dark:text-gray-100">@{comment.username}</span>
                            <p className="mt-1 text-sm text-gray-800 dark:text-gray-200">{comment.comment_content}</p>
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                              {new Date(comment.created_at).toLocaleDateString()}
                            </div>
                          </div>
                          <div className="flex space-x-2 opacity-80 group-hover:opacity-100">
                            <button
                              onClick={() => toggleCommentLike(comment.comment_id)}
                              className={`p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full ${comment.user_liked ? 'text-red-500 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}
                              aria-label={comment.user_liked ? "Unlike comment" : "Like comment"}
                            >
                              <svg className="w-4 h-4" fill={comment.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" clipRule="evenodd" />
                              </svg>
                              <span className="text-xs">{comment.like_count ?? 0}</span>
                            </button>
                            <button
                              onClick={() => toggleCommentDislike(comment.comment_id)}
                              className={`p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full ${comment.user_disliked ? 'text-blue-500 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
                              aria-label={comment.user_disliked ? "Remove dislike" : "Dislike comment"}
                            >
                              <svg className="w-4 h-4" fill={comment.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                              </svg>
                              <span className="text-xs">{comment.dislike_count ?? 0}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-10 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
                  <svg className="w-12 h-12 mx-auto text-gray-300 dark:text-gray-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <p>No comments yet</p>
                  <p className="text-sm mt-1">Be the first to comment on this post</p>
                </div>
              )}
            </div>

            {/* Post Actions */}
            <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex space-x-6">
                <button
                  onClick={togglePostLike}
                  className={`flex items-center space-x-1 hover:text-red-500 dark:hover:text-red-400 ${selectedPost?.user_liked ? 'text-red-500 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'}`}
                  aria-label={selectedPost?.user_liked ? "Unlike post" : "Like post"}
                >
                  <svg className="w-6 h-6" fill={selectedPost?.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                  </svg>
                  <span>{selectedPost?.like_count}</span>
                </button>
                <button
                  onClick={togglePostDislike}
                  className={`flex items-center space-x-1 hover:text-blue-500 dark:hover:text-blue-400 ${selectedPost?.user_disliked ? 'text-blue-500 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}`}
                  aria-label={selectedPost?.user_disliked ? "Remove dislike" : "Dislike post"}
                >
                  <svg className="w-6 h-6" fill={selectedPost?.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                  </svg>
                  <span>{selectedPost?.dislike_count}</span>
                </button>
              </div>
              <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                <span className="font-medium">{selectedPost?.like_count} likes</span>
                <span className="mx-2">·</span>
                <span className="font-medium">{selectedPost?.dislike_count} dislikes</span>
              </div>
            </div>

            {/* Comment Input */}
            <form onSubmit={handleCommentSubmit} className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex items-center space-x-3">
                <div className="relative h-8 w-8 flex-shrink-0">
                  <Image
                    src={userProfile?.avatar ? `${BASE_URL}/${userProfile.avatar}` : DEFAULT_AVATAR}
                    alt="Your avatar"
                    width={32}
                    height={32}
                    className="rounded-full border-2 border-white dark:border-gray-900 shadow-sm"
                  />
                </div>
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => {
                    // Limit comment to 150 characters
                    if (e.target.value.length <= 150) {
                      setNewComment(e.target.value);
                      // Ensure focus is maintained after state update
                      setTimeout(() => {
                        commentInputRef.current?.focus();
                      }, 0);
                    }
                  }}
                  placeholder="Add a comment..."
                  className="flex-1 border dark:border-gray-600 rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  maxLength={150}
                  ref={commentInputRef}
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || isSubmittingComment || newComment.length > 150}
                  className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white px-4 py-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
                >
                  {isSubmittingComment ? 'Posting...' : 'Post'}
                </button>
              </div>
              {newComment.length > 0 && (
                <div className="text-xs text-right mt-1 text-gray-500 dark:text-gray-400">
                  {newComment.length}/150 characters
                </div>
              )}
            </form>
          </div>
        </div>
      </Modal>
    );
  };

  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<GroupNotification | null>(null);

  // Define the handleAccept and handleReject functions
  const handleAccept = async (notification: GroupNotification) => {
    if (!notification) return;
    
    try {
      setIsProcessingNotification(true);
      // Extract invitation ID if needed
      const invitationIdMatch = notification.notification_text.match(/invitationId:(\d+)/);
      const invitationId = invitationIdMatch ? parseInt(invitationIdMatch[1]) : notification.id;
      
      // Immediately remove notification from UI
      setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          invitationId: invitationId,
          response: 'accept',
          groupId: notification.group_id
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to accept invitation');
      }
      
      const data = await response.json();
      if (data.success) {
        showSuccess('Group invitation accepted');
        
        // Delete the notification from the database
        await fetch(`${BASE_URL}/api/notifications/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            notificationId: notification.id
          }),
        });
        
        // Update notifications and close modal
        setShowNotificationModal(false);
        setSelectedNotification(null);
      } else {
        throw new Error(data.error || 'Failed to accept invitation');
      }
    } catch (error) {
      console.error('Error accepting invitation:', error);
      showError('Failed to accept invitation');
      // Restore notifications if there was an error
      fetchGroupNotifications();
    } finally {
      setIsProcessingNotification(false);
    }
  };
  
  const handleReject = async (notification: GroupNotification) => {
    if (!notification) return;
    
    try {
      setIsProcessingNotification(true);
      // Extract invitation ID if needed
      const invitationIdMatch = notification.notification_text.match(/invitationId:(\d+)/);
      const invitationId = invitationIdMatch ? parseInt(invitationIdMatch[1]) : notification.id;
      
      // Immediately remove notification from UI
      setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          invitationId: invitationId,
          response: 'reject',
          groupId: notification.group_id
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to reject invitation');
      }
      
      const data = await response.json();
      if (data.success) {
        showSuccess('Group invitation rejected');
        
        // Delete the notification from the database
        await fetch(`${BASE_URL}/api/notifications/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            notificationId: notification.id
          }),
        });
        
        // Update notifications and close modal
        setShowNotificationModal(false);
        setSelectedNotification(null);
      } else {
        throw new Error(data.error || 'Failed to reject invitation');
      }
    } catch (error) {
      console.error('Error rejecting invitation:', error);
      showError('Failed to reject invitation');
      // Restore notifications if there was an error
      fetchGroupNotifications();
    } finally {
      setIsProcessingNotification(false);
    }
  };

  // Handle click on follow notification
  const handleFollowNotificationClick = async (notification: FollowNotification) => {
    try {
      // Remove notification from UI immediately for better UX
      setFollowNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      // Update unread count if needed
      if (!notification.read) {
        setUnreadFollowNotificationsCount(prev => Math.max(0, prev - 1));
      }
      
      // Delete the notification from the database
      const response = await fetch(`${BASE_URL}/api/notifications/delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          notificationId: notification.id
        }),
      });

      if (response.ok) {
        // Navigate to the follower's profile
        if (notification.senderUsername) {
          router.push(`/${notification.senderUsername}`);
        }
      } else {
        // If deletion fails, at least mark as read
        const readResponse = await fetch(`${BASE_URL}/api/notifications/mark-as-read`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            notificationId: notification.id
          }),
        });
        
        if (!readResponse.ok) {
          console.error('Error marking notification as read');
          // If marking as read also fails, restore the notification in UI
          fetchFollowNotifications();
        }
      }
    } catch (error) {
      console.error('Error handling follow notification:', error);
      // Restore notifications if there's an error
      fetchFollowNotifications();
    }
  };

  const handleAcceptGroupInvitation = async (notification: any) => {
    try {
      // Extract invitation ID from notification data
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);
      
      if (!invitationIdMatch) {
        showError('Could not extract invitation information');
        return;
      }
      
      const invitationId = parseInt(invitationIdMatch[1]);
      
      // Immediately remove the notification from UI for better UX
      setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      // Call the API to accept the invitation
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          invitationId: invitationId,
          response: 'accept'
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        showSuccess('Group invitation accepted');
        
        // Delete the notification from the database
        await fetch(`${BASE_URL}/api/notifications/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            notificationId: notification.id
          }),
        });
      } else {
        showError(data.error || 'Failed to accept invitation');
        // If the API call fails, refresh notifications to restore the original state
        fetchGroupNotifications();
      }
    } catch (error) {
      console.error('Error accepting invitation:', error);
      showError('Failed to accept invitation');
      // If there's an error, refresh notifications to restore the original state
      fetchGroupNotifications();
    }
  };

  const handleRejectGroupInvitation = async (notification: any) => {
    try {
      // Extract invitation ID from notification data
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);
      
      if (!invitationIdMatch) {
        showError('Could not extract invitation information');
        return;
      }
      
      const invitationId = parseInt(invitationIdMatch[1]);
      
      // Immediately remove the notification from UI for better UX
      setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      // Call the API to reject the invitation
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          invitationId: invitationId,
          response: 'reject'
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        showSuccess('Group invitation rejected');
        
        // Delete the notification from the database
        await fetch(`${BASE_URL}/api/notifications/delete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            notificationId: notification.id
          }),
        });
      } else {
        showError(data.error || 'Failed to reject invitation');
        // If the API call fails, refresh notifications to restore the original state
        fetchGroupNotifications();
      }
    } catch (error) {
      console.error('Error rejecting invitation:', error);
      showError('Failed to reject invitation');
      // If there's an error, refresh notifications to restore the original state
      fetchGroupNotifications();
    }
  };

  const handleViewGroupEvent = (notification: any) => {
    // Extract group ID from notification
    const groupIdMatch = notification.message.match(/groupId:(\d+)/);
    
    if (groupIdMatch) {
      const groupId = parseInt(groupIdMatch[1]);
      
      // Remove notification from UI immediately
      setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
      
      // Delete the notification from the database
      fetch(`${BASE_URL}/api/notifications/delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          notificationId: notification.id
        }),
      }).catch(error => {
        console.error('Error deleting notification:', error);
        // If deletion fails, we still continue with navigation
      });
      
      // Navigate to the group page
      router.push(`/group?id=${groupId}`);
      showSuccess('Navigating to group page');
    } else {
      console.error('Could not extract group ID from notification message:', notification.message);
      showError('Could not extract group information');
      // Fallback to groups page
      router.push('/group');
    }
  };

  const renderContent = () => {
    if (!userProfile) return null;

    // If it's the current user's profile or they're a follower, show everything
    if (userProfile.isCurrentUser || followStatus === 'accepted') {
      return (
        <>
          {activeTab === 'posts' && (
            <div className={styles.contentArea}>
              <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
                {posts.map((post) => (
                  <div 
                    key={post.post_id} 
                    className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer"
                    onClick={() => handlePostClick(post)}
                  >
                    {/* Background pattern/decoration */}
                    <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
                    
                    <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                      <div className="relative h-10 w-10">
                        <Image
                          src={getAvatarUrl(post.avatar)}
                          alt={post.nickname}
                          width={40}
                          height={40}
                          className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                        />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                          {post.nickname || 'User'}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {new Date(post.post_created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    
                    <div className="p-4 text-gray-800 dark:text-gray-200">
                      {post.post_content}
                    </div>
                    
                    {post.image_path && (
                      <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                        <Image
                          src={`http://localhost:8080/${post.image_path}`}
                          alt="Post"
                          width={1080}
                          height={1080}
                          className="w-full h-auto object-cover"
                        />
                      </div>
                    )}
                    
                    <div className="flex justify-between items-center p-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm">
                      <div className="flex space-x-4">
                        <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                          </svg>
                          <span>{post.like_count}</span>
                        </span>
                        <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z" />
                          </svg>
                          <span>{post.dislike_count}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                {posts.length === 0 && (
                  <div className="text-center text-gray-500 py-8 w-full">
                    No posts yet
                  </div>
                )}
              </div>
            </div>
          )}
          {activeTab === 'liked' && (
            <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
              {likedPosts.map((post) => (
                <div 
                  key={post.post_id} 
                  className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer"
                  onClick={() => handlePostClick(post)}
                >
                  {/* Background pattern/decoration */}
                  <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
                  
                  <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                    <div className="relative h-10 w-10">
                      <Image
                        src={getAvatarUrl(post.avatar)}
                        alt={post.nickname}
                        width={40}
                        height={40}
                        className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {post.nickname || 'User'}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {new Date(post.post_created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  
                  <div className="p-4 text-gray-800 dark:text-gray-200">
                    {post.post_content}
                  </div>
                  
                  {post.image_path && (
                    <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                      <Image
                        src={`http://localhost:8080/${post.image_path}`}
                        alt="Post"
                        width={1080}
                        height={1080}
                        className="w-full h-auto object-cover"
                      />
                    </div>
                  )}
                  
                  <div className="flex justify-between items-center p-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm">
                    <div className="flex space-x-4">
                      <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                        <span>{post.like_count}</span>
                      </span>
                      <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                          <path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z" />
                        </svg>
                        <span>{post.dislike_count}</span>
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              {likedPosts.length === 0 && (
                <div className="text-center text-gray-500 py-8 w-full">
                  No liked posts yet
                </div>
              )}
            </div>
          )}
        </>
      );
    }

    // If the profile is private and the user is not a follower
    if (userProfile.profileVisibility === 'private' && (followStatus === 'rejected')) {
      return (
        <div className={styles.privateProfile}>
          <h3>This Account is Private</h3>
          <p>Follow this account to see their photos and posts.</p>
        </div>
      );
    }

    // For public profiles or other cases, show the content
    return (
      <>
        {activeTab === 'posts' && (
          <div className={styles.contentArea}>
            <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
              {posts.map((post) => (
                <div 
                  key={post.post_id} 
                  className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer"
                >
                  {/* Background pattern/decoration */}
                  <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
                  
                  <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                    <div className="relative h-10 w-10">
                      <Image
                        src={getAvatarUrl(post.avatar)}
                        alt={post.nickname}
                        width={40}
                        height={40}
                        className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                      />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {post.nickname || 'User'}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {new Date(post.post_created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  
                  <div className="p-4 text-gray-800 dark:text-gray-200">
                    {post.post_content}
                  </div>
                  
                  {post.image_path && (
                    <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                      <Image
                        src={`http://localhost:8080/${post.image_path}`}
                        alt="Post"
                        width={1080}
                        height={1080}
                        className="w-full h-auto object-cover"
                      />
                    </div>
                  )}
                  
                  <div className="flex justify-between items-center p-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm">
                    <div className="flex space-x-4">
                      <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                        <span>{post.like_count}</span>
                      </span>
                      <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                          <path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z" />
                        </svg>
                        <span>{post.dislike_count}</span>
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              {posts.length === 0 && (
                <div className="text-center text-gray-500 py-8 w-full">
                  No posts yet
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === 'liked' && (
          <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
            {likedPosts.map((post) => (
              <div 
                key={post.post_id} 
                className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer"
                onClick={() => handlePostClick(post)}
              >
                {/* Background pattern/decoration */}
                <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
                
                <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                  <div className="relative h-10 w-10">
                    <Image
                      src={getAvatarUrl(post.avatar)}
                      alt={post.nickname}
                      width={40}
                      height={40}
                      className="rounded-full border-2 border-white dark:border-gray-800 object-cover shadow-sm"
                    />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">
                      {post.nickname || 'User'}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {new Date(post.post_created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                
                <div className="p-4 text-gray-800 dark:text-gray-200">
                  {post.post_content}
                </div>
                
                {post.image_path && (
                  <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                    <Image
                      src={`http://localhost:8080/${post.image_path}`}
                      alt="Post"
                      width={1080}
                      height={1080}
                      className="w-full h-auto object-cover"
                    />
                  </div>
                )}
                
                <div className="flex justify-between items-center p-4 bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm">
                  <div className="flex space-x-4">
                    <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                      <span>{post.like_count}</span>
                    </span>
                    <span className="flex items-center space-x-1 text-gray-700 dark:text-gray-300">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M18 9.5a1.5 1.5 0 11-3 0v-6a1.5 1.5 0 013 0v6zM14 9.667v-5.43a2 2 0 00-1.105-1.79l-.05-.025A4 4 0 0011.055 2H5.64a2 2 0 00-1.962 1.608l-1.2 6A2 2 0 004.44 12H8v4a2 2 0 002 2 1 1 0 001-1v-.667a4 4 0 01.8-2.4l1.4-1.866a4 4 0 00.8-2.4z" />
                      </svg>
                      <span>{post.dislike_count}</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {likedPosts.length === 0 && (
              <div className="text-center text-gray-500 py-8 w-full">
                No liked posts yet
              </div>
            )}
          </div>
        )}
      </>
    );
  };

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  if (!userProfile) {
    return <div className={styles.error}>Profile not found</div>;
  }

  // Add a test button to send a follow event for debugging
  const testFollowEvent = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      console.log('Testing follow event...');
      // Send a test follow event
      const testEvent = {
        type: 'follow',
        content: {
          followerUserId: parseInt(currentUserId),
          followerUsername: 'Current User',
          targetUserId: parseInt(currentUserId) + 1, // Some other user ID
          targetUsername: 'Test User',
          status: 'pending',
          timestamp: Date.now()
        }
      };
      
      socketRef.current.send(JSON.stringify(testEvent));
      console.log('Sent test event:', testEvent);
    } else {
      console.log('WebSocket not connected, cannot send test event');
      showError('WebSocket not connected');
    }
  };

  const handleNotificationClose = () => {
    setShowNotification(false);
    
    // Mark all notifications as read when closing the notification panel
    if (followNotifications.length > 0) {
      setFollowNotifications(prev => prev.map(n => ({ ...n, read: true })));
    }
    
    if (chatNotifications.length > 0) {
      setChatNotifications(prev => prev.map(n => ({ ...n, read: true })));
    }
    
    if (groupNotifications.length > 0) {
      setGroupNotifications(prev => prev.map(n => ({ ...n, read: true })));
    }
    
    // Update notification counts
    setNotificationCounts(prev => ({
      ...prev,
      followRequests: 0,
      chatNotifications: 0,
      groupNotifications: 0
    }));
    
    // Reset unread count
    setTotalUnreadCount(0);
    
    // Send a request to mark notifications as read on the server
    markNotificationsAsRead();
  };
  
  const markNotificationsAsRead = async () => {
    try {
      const response = await fetch(`${BASE_URL}/api/notifications/mark-read`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        console.error('Failed to mark notifications as read:', response.status);
      }
    } catch (error) {
      console.error('Error marking notifications as read:', error);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedPost) {
      showError('No post selected');
      return;
    }
    
    // Check if comment is empty or exceeds character limit
    if (!newComment.trim() || isSubmittingComment || newComment.length > 150) {
      if (newComment.length > 150) {
        showError('Comment cannot exceed 150 characters');
      }
      return;
    }
    
    setIsSubmittingComment(true);
    
    try {
      const response = await fetch(`${BASE_URL}/api/comments/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          postId: selectedPost.post_id,
          content: newComment,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        // Clear comment input
        setNewComment('');
        
        // Create a new comment object
        const newCommentObj: Comment = {
          comment_id: data.comment.id,
          username: userProfile?.username || '',
          user_id: parseInt(currentUserId),
          created_at: new Date().toISOString(),
          comment_content: newComment,
          like_count: 0,
          dislike_count: 0,
          user_liked: false,
          user_disliked: false,
        };
        
        // Add new comment to the list
        setPostComments(prevComments => [newCommentObj, ...prevComments]);
        
        showSuccess('Comment posted successfully');
      } else {
        throw new Error(data.error || 'Failed to post comment');
      }
    } catch (error) {
      console.error('Error creating comment:', error);
      // Only show error toast if we're not just missing comments
      if (error instanceof Error && error.message !== 'Failed to post comment') {
        showError('Failed to create comment');
      }
    } finally {
      setIsSubmittingComment(false);
    }
  };

  return (
    <div className={`${theme === 'dark' ? 'dark' : ''} w-full`}>
      {/* Bell Notification */}
      <div className="relative">
        <button 
          onClick={() => setShowNotification(!showNotification)}
          className="fixed top-4 right-4 bg-white dark:bg-gray-800 rounded-full p-3 shadow-lg hover:bg-gray-100 dark:hover:bg-gray-700 z-50 transition-all duration-200"
        >
          <BellIcon className="h-6 w-6 text-gray-600 dark:text-gray-300" />
          {/* Notification badge - show total count of follow requests and group notifications */}
          {(() => {
            // Calculate total notifications
            const totalNotifications = followRequests.length;
            
            // Debug log
            console.log('Notification counts:', {
              followRequests: followRequests.length,
              unreadGroupNotifications: groupNotifications.filter(n => !n.read).length,
              unreadChatNotifications: chatNotifications.filter(n => !n.read).length,
              unreadFollowNotifications: followNotifications.filter(n => !n.read).length,
              totalNotifications
            });
            
            // Only show badge if there are notifications
            return totalNotifications > 0 ? (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
                {totalNotifications}
              </span>
            ) : null;
          })()}
        </button>
      </div>

      {showNotification && (
        <div className="fixed top-28 right-4 bg-white dark:bg-gray-800 rounded-lg shadow-xl p-4 w-80 z-50 border border-gray-100 dark:border-gray-700">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-white">Notifications</h3>
            <button 
              onClick={handleNotificationClose}
              className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="space-y-3 max-h-[300px] overflow-y-auto">

            {/* Follow Requests Section */}
            {followRequests.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">Follow Requests ({followRequests.length})</h4>
                {followRequests.map((request) => (
                  <div 
                    key={request.id} 
                    className="flex items-center space-x-4 p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg transition-colors bg-yellow-50 dark:bg-yellow-900"
                  >
                    <div className="relative w-12 h-12 flex-shrink-0">
                      <Image
                        src={request.avatar ? getAvatarUrl(request.avatar) : DEFAULT_AVATAR}
                        alt={request.username || request.followerUsername || "User"}
                        fill
                        className="rounded-full border-2 border-gray-200"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {request.username || request.followerUsername} wants to follow you
                      </p>
                      <div className="mt-2 flex space-x-2">
                        <button
                          onClick={() => handleFollowRequestResponse(request.id, true)}
                          className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white text-xs rounded hover:bg-blue-600 dark:hover:bg-blue-700 transition-colors"
                          disabled={followRequestLoading === request.id}
                        >
                          {followRequestLoading === request.id ? 'Loading...' : 'Accept'}
                        </button>
                        <button
                          onClick={() => handleFollowRequestResponse(request.id, false)}
                          className="px-3 py-1 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs rounded hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                          disabled={followRequestLoading === request.id}
                        >
                          {followRequestLoading === request.id ? 'Loading...' : 'Decline'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Group Invitations Section */}
            {groupInvitations.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">Group Invitations</h4>
                {groupInvitations.map((invitation) => {
                  // Extract group name from the message
                  const groupNameMatch = invitation.message.match(/join the group '([^']+)'/);
                  const groupName = groupNameMatch ? groupNameMatch[1] : 'a group';
                  
                  return (
                    <div 
                      key={invitation.id} 
                      className={`flex flex-col p-3 bg-blue-50 dark:bg-blue-900 rounded-lg mb-2`}
                    >
                      <p className="text-sm font-medium mb-1">
                        {invitation.sender} has invited you to join the group '{groupName}'
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                        {new Date(invitation.createdAt).toLocaleString()}
                      </p>
                      <div className="flex space-x-2">
                        <button 
                          onClick={() => handleAcceptGroupInvitation(invitation)}
                          className="px-3 py-1 bg-green-500 dark:bg-green-600 text-white text-xs rounded hover:bg-green-600 dark:hover:bg-green-700 transition-colors"
                        >
                          Accept
                        </button>
                        <button 
                          onClick={() => handleRejectGroupInvitation(invitation)}
                          className="px-3 py-1 bg-red-200 dark:bg-red-700 text-red-700 dark:text-red-300 text-xs rounded hover:bg-red-300 dark:hover:bg-red-600 transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Group Events Section */}
            {groupEvents.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">Group Events</h4>
                {groupEvents.map((event) => {
                  // Extract event and group details from the message
                  const eventNameMatch = event.message.match(/event '([^']+)'/);
                  const groupNameMatch = event.message.match(/group '([^']+)'/);
                  const dateMatch = event.message.match(/on ([^']+) at/);
                  
                  const eventName = eventNameMatch ? eventNameMatch[1] : 'an event';
                  const groupName = groupNameMatch ? groupNameMatch[1] : 'a group';
                  const eventDate = dateMatch ? dateMatch[1] : '';
                  
                  return (
                    <div 
                      key={event.id} 
                      className={`flex flex-col p-3 bg-yellow-50 dark:bg-yellow-900 rounded-lg mb-2`}
                    >
                      <p className="text-sm font-medium mb-1">
                        {event.sender} created a new event '{eventName}' in group '{groupName}' {eventDate && `on ${eventDate}`}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
                        {new Date(event.createdAt).toLocaleString()}
                      </p>
                      <div>
                        <button 
                          onClick={() => handleViewGroupEvent(event)}
                          className="px-3 py-1 bg-blue-500 dark:bg-blue-600 text-white text-xs rounded hover:bg-blue-600 dark:hover:bg-blue-700 transition-colors"
                        >
                          View Event
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Accepted/Rejected Requests Section */}
            {(acceptedRequests.length > 0 || rejectedRequests.length > 0) && (
              <div className="mb-4">
                <h4 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">Recent Follow Activity</h4>
                {[...acceptedRequests, ...rejectedRequests].map((request) => (
                  <div 
                    key={request.id} 
                    className={`flex items-center space-x-4 p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg transition-colors ${
                      request.status === 'accepted' ? 'bg-green-50 dark:bg-green-900' : 'bg-red-50 dark:bg-red-900'
                    }`}
                  >
                    <div className="relative w-12 h-12 flex-shrink-0">
                      <Image
                        src={request.avatar ? getAvatarUrl(request.avatar) : DEFAULT_AVATAR}
                        alt={request.username || "User"}
                        fill
                        className="rounded-full border-2 border-gray-200"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                        {request.username}'s follow request was {request.status}
                      </p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {request.status === 'accepted' ? 'You are now connected!' : 'Maybe next time'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* No Notifications Message */}
            {followRequests.length === 0 && 
             acceptedRequests.length === 0 && 
             rejectedRequests.length === 0 && 
             groupInvitations.length === 0 && 
             groupEvents.length === 0 && (
              <div className="text-center py-4 text-gray-500 dark:text-gray-400">
                No notifications to display
              </div>
            )}
          </div>
        </div>
      )}
      
      <main className={`${styles.main} dark:bg-gray-900`}>
        {error ? (
          <div className={styles.error}>{error}</div>
        ) : isLoading ? (
          <div className="flex justify-center items-center h-64 dark:text-gray-200">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
          </div>
        ) : userProfile ? (
          <div className="dark:bg-gray-900">
            {/* Profile Header with styling copied from [username]/page.tsx */}
            <div className={`w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40`}>
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              {/* Profile banner */}
              <div className="h-40 bg-gradient-to-r from-blue-400 to-indigo-500 dark:from-blue-700 dark:to-indigo-900 relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
              </div>
              
              <div className="flex flex-col md:flex-row p-6 gap-6 relative">
                {/* Avatar section - positioned to overlap the banner */}
                <div className="flex justify-center md:justify-start -mt-16 md:-mt-20 z-10 relative">
                  <div className="relative w-32 h-32 rounded-full border-4 border-white dark:border-gray-900 overflow-hidden shadow-lg group">
                    <Image
                      src={getAvatarUrl(userProfile?.avatar)} 
                      alt={`${userProfile?.firstName} ${userProfile?.lastName}`} 
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    {userProfile?.verified && (
                      <div className="absolute bottom-0 right-0 bg-blue-500 dark:bg-blue-600 p-1 rounded-full border-2 border-white dark:border-gray-900">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Profile info section */}
                <div className="flex-1 flex flex-col mt-4 md:mt-0">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                    <div className="flex flex-col">
                      <div className="flex items-center space-x-2">
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">
                          {userProfile?.firstName} {userProfile?.lastName}
                          {userProfile?.verified && (
                            <span className="ml-1 text-blue-500 dark:text-blue-400">
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 inline" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                              </svg>
                            </span>
                          )}
                        </h1>
                      </div>
                      <p className="text-gray-500 dark:text-gray-300 mt-1">@{userProfile?.username}</p>
                      {/* {userProfile?.bio && (
                        <p className="text-gray-700 dark:text-gray-200 text-sm mt-1">{userProfile?.bio}</p>
                      )} */}
                    </div>
                    
                    {/* Edit Profile Button */}
                    {userProfile?.isCurrentUser && (
                      <button 
                        onClick={() => router.push('/profile/edit')}
                        className="mt-3 md:mt-0 px-6 py-2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white shadow-md hover:shadow-lg transition-all duration-200 transform hover:scale-105 font-medium dark:from-blue-600 dark:to-indigo-700 dark:hover:from-blue-700 dark:hover:to-indigo-800"
                      >
                        Edit Profile
                      </button>
                    )}
                  </div>
                  
                  {userProfile?.bio && (
                    <div className="mb-4 text-gray-700 dark:text-gray-200 bg-white bg-opacity-50 dark:bg-gray-800 dark:bg-opacity-70 p-3 rounded-lg">
                      {userProfile?.bio}
                    </div>
                  )}
                  
                  {/* Stats section with interactive hover effects */}
                  <div className="flex justify-around p-3 bg-white dark:bg-gray-800 rounded-lg shadow-sm dark:shadow-black/20">
                    <div 
                      className="flex flex-col items-center transition-transform duration-200 hover:scale-110 cursor-pointer"
                      onClick={() => setActiveTab('posts')}
                    >
                      <span className="font-semibold text-gray-900 dark:text-gray-100 text-xl">{posts.length}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-300">Posts</span>
                    </div>
                    
                    <div 
                      className="flex flex-col items-center transition-transform duration-200 hover:scale-110 cursor-pointer"
                      onClick={() => {
                        setActiveTab('followers');
                        setShowModal(true);
                      }}
                    >
                      <span className="font-semibold text-gray-900 dark:text-gray-100 text-xl">{userProfile?.followersCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-300">Followers</span>
                    </div>
                    
                    <div 
                      className="flex flex-col items-center transition-transform duration-200 hover:scale-110 cursor-pointer"
                      onClick={() => {
                        setActiveTab('following');
                        setShowModal(true);
                      }}
                    >
                      <span className="font-semibold text-gray-900 dark:text-gray-100 text-xl">{userProfile?.followingCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-300">Following</span>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Tabs */}
              <div className="w-full bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
                <div className="flex">
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setActiveTab('posts');
                      fetchPosts(); // Refresh posts when tab changes
                    }}
                    className="flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative cursor-pointer"
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" />
                      </svg>
                      <span className={activeTab === 'posts' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}>Posts</span>
                    </div>
                    {activeTab === 'posts' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      setActiveTab('liked');
                      fetchLikedPosts(); // Refresh liked posts when tab changes
                    }}
                    className="flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative cursor-pointer"
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                      <span className={activeTab === 'liked' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}>Liked</span>
                    </div>
                    {activeTab === 'liked' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                </div>
              </div>
            </div>

            <div className={styles.contentArea}>
              {showModal && (activeTab === 'followers' || activeTab === 'following') && (
                <Modal
                  isOpen={showModal}
                  onClose={() => {
                    setShowModal(false);
                    setActiveTab('posts');
                  }}
                  title={activeTab === 'followers' ? 'Followers' : 'Following'}
                >
                  {renderModalContent()}
                </Modal>
              )}
              {renderContent()}
            </div>
          </div>
        ) : null}
      </main>
      
      {/* Post Modal */}
      <PostModal />
      
      {/* Group Notification Modal */}
      <GroupNotificationModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
        notification={selectedNotification}
        onAccept={(notification) => handleAccept(notification)}
        onReject={(notification) => handleReject(notification)}
      />
      
      {/* WebSocket Connection Indicator */}
      <div className="fixed bottom-4 right-4 z-50 p-2 bg-gray-800 text-white text-xs rounded-md flex items-center space-x-2">
        <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
        <span>{isConnected ? 'WebSocket Connected' : 'WebSocket Disconnected'}</span>
      </div>
      
      {/* Test Follow Event Button */}
      <button 
        onClick={testFollowEvent}
        className="fixed bottom-4 left-4 z-50 p-2 bg-gray-800 text-white text-xs rounded-md flex items-center space-x-2"
      >
        <span>Test Follow Event</span>
      </button>
    </div>
  );
}

const togglePostLike = () => {
  if (!selectedPost) return;
  handleLikeDislike(selectedPost.post_id, 'like');
};

const togglePostDislike = () => {
  if (!selectedPost) return;
  handleLikeDislike(selectedPost.post_id, 'dislike');
};

// Function to handle like/dislike actions for posts
const handleLikeDislike = async (postId: number, action: 'like' | 'dislike') => {
  try {
    const response = await fetch(`${BASE_URL}/api/posts/${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        postId
      }),
    });

    if (!response.ok) {
      if (response.status === 401) {
        router.replace('/login');
        return;
      }
      throw new Error('Failed to update like/dislike');
    }

    // Update the selected post if it matches the one being liked/disliked
    if (selectedPost && selectedPost.post_id === postId) {
      if (action === 'like') {
        setSelectedPost({
          ...selectedPost,
          user_liked: !selectedPost.user_liked,
          user_disliked: false,
          like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count + 1,
          dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count
        });
      } else {
        setSelectedPost({
          ...selectedPost,
          user_disliked: !selectedPost.user_disliked,
          user_liked: false,
          dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count + 1,
          like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count
        });
      }
    }

    // Refresh posts after like/dislike
    const fetchPosts = async () => {
      if (!userProfile?.userID) return;

      try {
        const endpoint = activeTab === 'posts' 
          ? `${BASE_URL}/api/posts/user/${userProfile.userID}` 
          : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;

        const response = await fetch(endpoint, {
          credentials: 'include'
        });

        if (!response.ok) {
          if (response.status === 401) {
            router.replace('/login');
            return;
          }
          throw new Error(`Failed to fetch ${activeTab}`);
        }

        const data = await response.json();

        if (data.success) {
          const posts = data.posts || [];
          if (activeTab === 'posts') {
            setPosts(posts);
            setPostsError(posts.length === 0 ? "No posts made yet" : '');
          } else {
            setLikedPosts(posts);
          }
        } else {
          throw new Error(data.error || `Failed to fetch ${activeTab}`);
        }
      } catch (error) {
        console.error(`Error fetching ${activeTab}:`, error);
        setPostsError((error as Error).message);
        if (activeTab === 'posts') {
          setPosts([]);
        } else {
          setLikedPosts([]);
        }
      }
    };

    fetchPosts();
  } catch (error) {
    console.error('Error updating like/dislike:', error);
  }
};
