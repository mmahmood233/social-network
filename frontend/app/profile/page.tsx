'use client';

import React, { useState, useEffect } from 'react';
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

interface FollowRequest {
  id: number;
  follower_id: number;
  nickname: string;
  avatar?: string;
  username: string;
  first_name: string;
  last_name: string;
  status: string;
  created_at: string;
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

const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h2>{title}</h2>
          <button className={styles.closeButton} onClick={onClose}>&times;</button>
        </div>
        <div className={styles.modalBody}>
          {children}
        </div>
      </div>
    </div>
  );
};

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

  // Theme initialization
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
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
        setTheme('light');
      }
    }
  }, []);

  // Handle follow events from WebSocket
  const handleFollowEvent = (data: any) => {
    console.log('Processing follow event:', data);
    
    // The backend sends follow events with specific structure
    // Check if this is a follow request (status is 'pending')
    if (data.content && data.content.status === 'pending') {
      // If we are the target user, show a notification
      if (data.content.targetUserId === parseInt(currentUserId)) {
        console.log('Received follow request:', data.content);
        showInfo(`${data.content.followerUsername} requested to follow you`);
        
        // Refresh follow requests
        fetchFollowRequests();
      }
      // If we are the follower, update our following count
      else if (data.content.followerUserId === parseInt(currentUserId)) {
        console.log('We sent a follow request:', data.content);
        showInfo(`Follow request sent to ${data.content.targetUsername}`);
        
        // Update userProfile to reflect the new following count
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: prevProfile.followingCount + 1
            };
          }
          return prevProfile;
        });
      }
    }
    // If this is a follow request being accepted (status is 'accepted')
    else if (data.content && data.content.status === 'accepted') {
      // If we are the follower, update our following count
      if (data.content.followerUserId === parseInt(currentUserId)) {
        console.log('Our follow request was accepted:', data.content);
        showSuccess(`You are now following ${data.content.targetUsername}`);
        
        // Update userProfile to reflect the new following count
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: prevProfile.followingCount + 1
            };
          }
          return prevProfile;
        });
      }
      // If we are the target user, update our followers list
      else if (data.content.targetUserId === parseInt(currentUserId)) {
        showSuccess(`You accepted ${data.content.followerUsername}'s follow request`);
        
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
        
        // Refresh follow requests to remove the accepted request
        fetchFollowRequests();
      }
    }
    // If this is a follow request being removed or declined (status is 'none', 'declined', or 'removed')
    else if (data.content && (data.content.status === 'none' || data.content.status === 'declined' || data.content.status === 'removed')) {
      // If we are the target user, remove the follow request from our list
      if (data.content.targetUserId === parseInt(currentUserId)) {
        console.log('Follow request removed or declined:', data.content);
        
        // Update the follow notifications state to remove the request
        setFollowNotifications(prev => 
          prev.filter(req => 
            !(req.senderId === parseInt(data.content.followerUserId) && req.status === 'pending')
          )
        );
        
        // Also update the followRequests array to remove the request
        setFollowRequests(prev => 
          prev.filter(req => req.id === data.content.followerUserId)
        );
        
        // If the status is 'none', it means the user unfollowed us
        if (data.content.status === 'none') {
          showInfo(`${data.content.followerUsername} unfollowed you`);
          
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
          
          // Remove from followers list if we're displaying it
          setFollowers(prev => prev.filter(follower => follower.id !== parseInt(data.content.followerUserId)));
        } else if (data.content.status === 'declined') {
          showInfo(`You declined ${data.content.followerUsername}'s follow request`);
        } else if (data.content.status === 'removed') {
          showInfo(`${data.content.followerUsername} canceled their follow request`);
        }
        
        // Refresh follow requests to ensure UI is in sync with database
        fetchFollowRequests();
      }
      // If we are the follower and we unfollowed someone
      else if (data.content.followerUserId === parseInt(currentUserId) && data.content.status === 'none') {
        showInfo(`You unfollowed ${data.content.targetUsername}`);
        
        // Update userProfile to reflect the new following count
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: Math.max(0, prevProfile.followingCount - 1)
            };
          }
          return prevProfile;
        });
        
        // Remove from following list if we're displaying it
        setFollowing(prev => prev.filter(following => following.id !== parseInt(data.content.targetUserId)));
      }
      // If we are the follower and our request was declined
      else if (data.content.followerUserId === parseInt(currentUserId) && data.content.status === 'declined') {
        showInfo(`${data.content.targetUsername} declined your follow request`);
        
        // Update userProfile to reflect the new following count
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: Math.max(0, prevProfile.followingCount - 1)
            };
          }
          return prevProfile;
        });
        
        // Remove from following list if we're displaying it
        setFollowing(prev => prev.filter(following => following.id !== parseInt(data.content.targetUserId)));
      }
      // If we are the follower and we canceled our request
      else if (data.content.followerUserId === parseInt(currentUserId) && data.content.status === 'removed') {
        showInfo(`You canceled your follow request to ${data.content.targetUsername}`);
        
        // Update userProfile to reflect the new following count
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: Math.max(0, prevProfile.followingCount - 1)
            };
          }
          return prevProfile;
        });
        
        // Remove from following list if we're displaying it
        setFollowing(prev => prev.filter(following => following.id !== parseInt(data.content.targetUserId)));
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
        // Refresh follow notifications
        fetchFollowNotifications();
        fetchFollowRequests();
        
        // Show a toast notification
        if (data.content.message) {
          showSuccess(data.content.message);
        }
        
        // Update the follow notifications state in real-time
        if (data.content.type === 'follow_request') {
          setFollowNotifications(prev => [...prev, {
            id: data.content.id,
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
        
        // Show a toast notification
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
  const handleFollowRequestResponse = async (notificationId: number, accept: boolean) => {
    // Find the notification
    const notification = followNotifications.find(n => n.id === notificationId);
    
    if (!notification) {
      console.error('Notification not found:', notificationId);
      
      // Try to find a matching follow request directly
      const pendingRequests = followRequests || [];
      console.log('Looking for matching follow request in pending requests:', pendingRequests);
      
      // If we can't find the notification, let's try to find a matching follow request
      // This is a fallback mechanism to handle cases where notification data might be inconsistent
      if (pendingRequests.length > 0) {
        // Get the first pending request as a fallback
        const fallbackRequest = pendingRequests[0];
        console.log('Using fallback request:', fallbackRequest);
        
        try {
          // Use the fallback request ID
          const requestId = fallbackRequest.id;
          
          // Optimistically update UI
          showInfo(`Processing ${accept ? 'accept' : 'reject'} request using fallback method...`);
          
          // Remove from follow requests immediately
          setFollowRequests(prev => prev.filter(req => req.id !== requestId));
          
          // Use the correct endpoint based on accept/reject
          const endpoint = accept 
            ? `${BASE_URL}/api/follow/accept` 
            : `${BASE_URL}/api/follow/reject`;
            
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({
              requestId: requestId
            }),
          });

          if (!response.ok) {
            throw new Error('Failed to process follow request');
          }

          const data = await response.json();
          console.log('Follow request response data:', data);
          
          if (data.success) {
            showSuccess(accept 
              ? `Follow request accepted!` 
              : `Follow request rejected!`
            );
            
            // Refresh follow requests and notifications
            fetchFollowRequests();
            fetchFollowNotifications();
            
            return;
          } else {
            throw new Error(data.error || 'Failed to process follow request');
          }
        } catch (error) {
          console.error('Error processing follow request with fallback:', error);
          showError('Failed to process follow request');
          return;
        }
      }
      
      showError('Notification not found');
      return;
    }
    
    console.log('Handling follow request response for notification:', notification);
    
    // Extract request ID from notification
    let requestId = notification.requestId;
    
    // If requestId is not available in the notification object, try to extract it from the message
    if (!requestId && notification.message) {
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      if (requestIdMatch && requestIdMatch[1]) {
        requestId = parseInt(requestIdMatch[1]);
      }
    }
    
    // If still no requestId, try to find a matching follow request by sender ID
    if (!requestId) {
      console.log('Request ID not found in notification, trying to find matching follow request by sender ID');
      const matchingRequest = followRequests.find(req => req.follower_id === notification.senderId);
      
      if (matchingRequest) {
        console.log('Found matching follow request by sender ID:', matchingRequest);
        requestId = matchingRequest.id;
      }
    }
    
    if (!requestId) {
      console.error('Request ID not found in notification:', notification);
      showError('Request ID not found in notification');
      return;
    }
    
    console.log('Extracted request ID:', requestId);
    
    // Optimistically update the notification
    setFollowNotifications(prev => prev.map(n => {
      if (n.id === notificationId) {
        return { 
          ...n, 
          status: accept ? 'accepted' : 'rejected',
          read: true 
        };
      }
      return n;
    }));
    
    // Remove from follow requests if present
    setFollowRequests(prev => 
      prev.filter(req => req.id !== requestId)
    );

    // Also remove the notification from the list completely
    setFollowNotifications(prev => 
      prev.filter(n => n.id !== notificationId)
    );

    // Update unread count
    setUnreadRequestsCount(prev => Math.max(0, prev - 1));
    setUnreadFollowNotificationsCount(prev => Math.max(0, prev - 1));

    // Show optimistic toast message
    showSuccess(accept 
      ? `Accepting follow request from ${notification.senderUsername}...` 
      : `Declining follow request from ${notification.senderUsername}...`
    );

    console.log('Sending follow request response:', {
      requestId: requestId,
      accept
    });

    // Use the correct endpoint based on accept/reject
    const endpoint = accept 
      ? `${BASE_URL}/api/follow/accept` 
      : `${BASE_URL}/api/follow/reject`;
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        requestId: requestId
      }),
    });

    const data = await response.json();
    console.log('Follow request response data:', data);
    
    if (response.ok && data.success) {
      showSuccess(accept 
        ? `You are now being followed by ${notification.senderUsername}` 
        : `You declined ${notification.senderUsername}'s follow request`
      );
      
      // Refresh notifications and follow requests
      fetchFollowNotifications();
      fetchFollowRequests();
      
      // Dispatch event to notify other components about the follow status change
      window.dispatchEvent(new CustomEvent('followRequestUpdated'));
    } else {
      // Revert the optimistic update if the API call fails
      setFollowNotifications(prev => prev.map(n => {
        if (n.id === notificationId) {
          return { 
            ...n, 
            status: 'pending',
            read: false 
          };
        }
        return n;
      }));
      
      // Refresh to get the correct state
      fetchFollowRequests();
      
      throw new Error(data.error || `Failed to ${accept ? 'accept' : 'decline'} follow request`);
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
        credentials: 'include',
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
    if (!userProfile) return;
    
    try {
      const postsEndpoint = `${BASE_URL}/api/user/posts?userId=${userProfile.userID}`;
      const postsResponse = await fetch(postsEndpoint, {
        credentials: 'include',
      });

      if (!postsResponse.ok) {
        if (postsResponse.status === 401) {
          router.replace('/login');
          return;
        }
        if (postsResponse.status === 404) {
          setPosts([]);
          setPostsError("No posts made yet");
          return;
        }
        throw new Error('Failed to fetch posts');
      }

      const postsData = await postsResponse.json();
      if (postsData.success) {
        setPosts(postsData.posts || []);
        setPostsError('');
      } else {
        setPosts([]);
        setPostsError(postsData.error || 'Failed to fetch posts');
      }
    } catch (error) {
      console.error('Error fetching posts:', error);
      setPostsError(error instanceof Error ? error.message : 'Failed to fetch posts');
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
          ? `${BASE_URL}/api/user/posts?userId=${userProfile.userID}`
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
      if (!userProfile?.userID) return;
      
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
        const formattedComments = data.comments.map((comment: any) => ({
          comment_id: comment.id,
          username: comment.username,
          created_at: comment.created_at,
          comment_content: comment.content,
          like_count: comment.like_count || 0,
          dislike_count: comment.dislike_count || 0,
          user_liked: comment.user_liked || false,
          user_disliked: comment.user_disliked || false,
          user_id: comment.user_id
        }));
        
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
  const handleCommentLike = async (commentId: number) => {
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
  const handleCommentDislike = async (commentId: number) => {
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

  // Function to handle comment like/dislike
  const handleCommentLikeDislike = async (commentId: number, action: 'like' | 'dislike') => {
    try {
      const response = await fetch(`${BASE_URL}/api/comments/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          commentId
        }),
      });
      
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to ${action} comment`);
      }
      
      const data = await response.json();
      
      if (data.success) {
        // Update the comment in the state
        setPostComments(prevComments => 
          prevComments.map(comment => {
            if (comment.comment_id === commentId) {
              // If the user already liked/disliked, toggle it off
              if (action === 'like' && comment.user_liked) {
                return {
                  ...comment,
                  user_liked: false,
                  like_count: Math.max(0, comment.like_count - 1)
                };
              } 
              // If the user already disliked and is now liking, remove the dislike
              else if (action === 'like' && comment.user_disliked) {
                return {
                  ...comment,
                  user_liked: true,
                  user_disliked: false,
                  like_count: (comment.like_count ?? 0) + 1,
                  dislike_count: Math.max(0, (comment.dislike_count ?? 0) - 1)
                };
              }
              // If the user already disliked and is clicking dislike again, toggle it off
              else if (action === 'dislike' && comment.user_disliked) {
                return {
                  ...comment,
                  user_disliked: false,
                  dislike_count: Math.max(0, (comment.dislike_count ?? 0) - 1)
                };
              }
              // If the user already liked and is now disliking, remove the like
              else if (action === 'dislike' && comment.user_liked) {
                return {
                  ...comment,
                  user_liked: false,
                  user_disliked: true,
                  like_count: Math.max(0, (comment.like_count ?? 0) - 1),
                  dislike_count: (comment.dislike_count ?? 0) + 1
                };
              }
              // Normal case: user is liking/disliking for the first time
              else {
                return {
                  ...comment,
                  user_liked: action === 'like',
                  user_disliked: action === 'dislike',
                  like_count: action === 'like' ? (comment.like_count ?? 0) + 1 : (comment.like_count ?? 0),
                  dislike_count: action === 'dislike' ? (comment.dislike_count ?? 0) + 1 : (comment.dislike_count ?? 0)
                };
              }
            }
            return comment;
          })
        );
        
        showSuccess(`Comment ${action === 'like' ? 'liked' : 'disliked'} successfully`);
      } else {
        throw new Error(data.error || `Failed to ${action} comment`);
      }
    } catch (error) {
      console.error(`Error ${action}ing comment:`, error);
      showError(`Failed to ${action} comment`);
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
    return (
      <div className={styles.userList}>
        {users.map((user) => (
          <div key={user.id} className={styles.userItem} onClick={() => handleUserClick(user)}>
            <div className={styles.userInfo}>
              <Image
                src={getAvatarUrl(user.avatar)}
                alt={`${user.nickname}'s avatar`}
                width={40}
                height={40}
                className="rounded-full border-2 border-gray-200 object-cover"
              />
              <div className={styles.userTextInfo}>
                <span className={styles.userName}>@{user.username}</span>
                <span className={styles.fullName}>{user.firstName} {user.lastName}</span>
              </div>
            </div>
          </div>
        ))}
        {users.length === 0 && (
          <div className={styles.noUsers}>
            No {activeTab === 'followers' ? 'followers' : 'following'} yet
          </div>
        )}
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
        await handlePostLike(selectedPost);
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
        await handlePostDislike(selectedPost);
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

    return (
      <Modal isOpen={showPostModal} onClose={closePostModal} title="Post Details">
        <div className="flex flex-col md:flex-row h-full max-w-6xl bg-white rounded-lg overflow-hidden shadow-xl">
          {/* Left side - Post Image */}
          <div className="w-full md:w-[55%] bg-gray-900 flex items-center justify-center">
            {selectedPost.image_path ? (
              <Image
                src={`${BASE_URL}/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="object-contain w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white p-8">
                <p className="text-xl font-light">{selectedPost.post_content}</p>
              </div>
            )}
          </div>

          {/* Right side - Comments and Interactions */}
          <div className="w-full md:w-[45%] flex flex-col max-h-[80vh]">
            {/* Post Header */}
            <div className="p-5 border-b flex items-center space-x-4 bg-white">
              <div className="relative h-12 w-12">
                <Image
                  src={getAvatarUrl(selectedPost.avatar)}
                  alt={selectedPost.nickname || 'User'}
                  width={48}
                  height={48}
                  className="rounded-full border-2 border-gray-200 object-cover absolute inset-0 h-full w-full"
                />
              </div>
              <div>
                <span className="font-semibold text-base">
                  {selectedPost.nickname || 'User'}
                </span>
                <div className="text-sm text-gray-500">
                  {new Date(selectedPost.post_created_at).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  })}
                </div>
              </div>
            </div>

            {/* Comments Section */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-gray-50">
              {/* Original Post */}
              <div className="flex space-x-4 pb-5 border-b border-gray-200">
                <div className="relative h-10 w-10 flex-shrink-0">
                  <Image
                    src={getAvatarUrl(selectedPost.avatar)}
                    alt={selectedPost.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-gray-200 object-cover absolute inset-0 h-full w-full"
                  />
                </div>
                <div className="flex-1">
                  <span className="font-semibold">{selectedPost.nickname || 'User'}</span>
                  <p className="mt-2 text-gray-800 leading-relaxed">{selectedPost.post_content}</p>
                </div>
              </div>
              
              {/* Comments */}
              <h3 className="font-medium text-gray-700 px-1">Comments</h3>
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
                          className="rounded-full border-2 border-gray-200 object-cover absolute inset-0 h-full w-full"
                        />
                      </div>
                      <div className="flex-1 bg-white p-3 rounded-lg shadow-sm">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="font-semibold text-sm">{comment.username}</span>
                            <p className="mt-1 text-sm text-gray-800">{comment.comment_content}</p>
                            <div className="text-xs text-gray-500 mt-2">
                              {new Date(comment.created_at).toLocaleDateString(undefined, {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric'
                              })}
                            </div>
                          </div>
                          <div className="flex space-x-2 opacity-80 group-hover:opacity-100">
                            <button
                              onClick={() => toggleCommentLike(comment.comment_id)}
                              className={`p-1 hover:bg-gray-100 rounded-full ${comment.user_liked ? 'text-red-500' : 'text-gray-500'}`}
                              aria-label={comment.user_liked ? "Unlike comment" : "Like comment"}
                            >
                              <svg className="w-4 h-4" fill={comment.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                              </svg>
                              <span className="text-xs">{comment.like_count ?? 0}</span>
                            </button>
                            <button
                              onClick={() => toggleCommentDislike(comment.comment_id)}
                              className={`p-1 hover:bg-gray-100 rounded-full ${comment.user_disliked ? 'text-blue-500' : 'text-gray-500'}`}
                              aria-label={comment.user_disliked ? "Remove dislike" : "Dislike comment"}
                            >
                              <svg className="w-4 h-4" fill={comment.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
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
                <div className="text-center py-10 text-gray-500 bg-white rounded-lg shadow-sm">
                  <svg className="w-12 h-12 mx-auto text-gray-300 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <p>No comments yet</p>
                  <p className="text-sm mt-1">Be the first to comment on this post</p>
                </div>
              )}
            </div>

            {/* Post Actions */}
            <div className="p-4 border-t bg-white">
              <div className="flex space-x-6">
                <button
                  onClick={togglePostLike}
                  className={`flex items-center space-x-1 hover:text-red-500 ${selectedPost.user_liked ? 'text-red-500' : 'text-gray-700'}`}
                  aria-label={selectedPost.user_liked ? "Unlike post" : "Like post"}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                  <span>{selectedPost.like_count}</span>
                </button>
                <button
                  onClick={togglePostDislike}
                  className={`flex items-center space-x-1 hover:text-blue-500 ${selectedPost.user_disliked ? 'text-blue-500' : 'text-gray-700'}`}
                  aria-label={selectedPost.user_disliked ? "Remove dislike" : "Dislike post"}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                  </svg>
                  <span>{selectedPost.dislike_count}</span>
                </button>
              </div>
              <div className="mt-2 text-sm text-gray-600">
                <span className="font-medium">{selectedPost.like_count} likes</span>
                <span className="mx-2">·</span>
                <span className="font-medium">{selectedPost.dislike_count} dislikes</span>
              </div>
            </div>

            {/* Comment Input */}
            <form onSubmit={handleCommentSubmit} className="p-4 border-t">
              <div className="flex items-center space-x-3">
                <div className="relative h-8 w-8 flex-shrink-0">
                  <Image
                    src={userProfile?.avatar ? `${BASE_URL}/${userProfile.avatar}` : DEFAULT_AVATAR}
                    alt="Your avatar"
                    width={32}
                    height={32}
                    className="rounded-full border-2 border-gray-200"
                  />
                </div>
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => {
                    // Limit comment to 150 characters
                    if (e.target.value.length <= 150) {
                      setNewComment(e.target.value);
                    }
                  }}
                  placeholder="Add a comment..."
                  className="flex-1 border rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base"
                  maxLength={150}
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || isSubmittingComment || newComment.length > 150}
                  className="bg-blue-500 text-white px-4 py-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-600 transition-colors"
                >
                  {isSubmittingComment ? 'Posting...' : 'Post'}
                </button>
              </div>
              {newComment.length > 0 && (
                <div className="text-xs text-right mt-1 text-gray-500">
                  {newComment.length}/150 characters
                </div>
              )}
            </form>
          </div>
        </div>
      </Modal>
    );
  };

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

      // Refresh posts after like/dislike
      const fetchPosts = async () => {
        if (!userProfile?.userID) return;

        try {
          const endpoint = activeTab === 'posts' 
            ? `${BASE_URL}/api/user/posts?userId=${userProfile.userID}`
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

  // Function to handle comment submission
  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Check if comment is empty or exceeds character limit
    if (!newComment.trim() || isSubmittingComment || newComment.length > 150) {
      if (newComment.length > 150) {
        showError('Comment cannot exceed 150 characters');
      }
      return;
    }
    
    setIsSubmittingComment(true);
    
    try {
      const response = await fetch(`${BASE_URL}/api/comments`, {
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
      
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to post comment');
      }
      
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
      showError('Failed to create comment');
    } finally {
      setIsSubmittingComment(false);
    }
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
      
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          invitationId,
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
        
        // Update notifications and close modal
        setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
        setShowNotificationModal(false);
        setSelectedNotification(null);
      } else {
        throw new Error(data.error || 'Failed to accept invitation');
      }
    } catch (error) {
      console.error('Error accepting invitation:', error);
      showError('Failed to accept invitation');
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
      
      const response = await fetch(`${BASE_URL}/api/groups/invitations/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          invitationId,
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
        
        // Update notifications and close modal
        setGroupNotifications(prev => prev.filter(n => n.id !== notification.id));
        setShowNotificationModal(false);
        setSelectedNotification(null);
      } else {
        throw new Error(data.error || 'Failed to reject invitation');
      }
    } catch (error) {
      console.error('Error rejecting invitation:', error);
      showError('Failed to reject invitation');
    } finally {
      setIsProcessingNotification(false);
    }
  };

  // Handle click on follow notification
  const handleFollowNotificationClick = async (notification: FollowNotification) => {
    try {
      // Mark the notification as read
      const response = await fetch(`${BASE_URL}/api/notifications/mark-as-read`, {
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
        // Update the notification in state to mark it as read
        setFollowNotifications(prevNotifications => 
          prevNotifications.map(n => 
            n.id === notification.id ? { ...n, read: true } : n
          )
        );
        
        // Update unread count
        setUnreadFollowNotificationsCount(prev => Math.max(0, prev - 1));
        
        // Navigate to the follower's profile
        if (notification.senderUsername) {
          router.push(`/${notification.senderUsername}`);
        }
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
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
        
        // Refresh notifications
        fetchGroupNotifications();
      } else {
        showError(data.error || 'Failed to accept invitation');
      }
    } catch (error) {
      console.error('Error accepting invitation:', error);
      showError('Failed to accept invitation');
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
        
        // Refresh notifications
        fetchGroupNotifications();
      } else {
        showError(data.error || 'Failed to reject invitation');
      }
    } catch (error) {
      console.error('Error rejecting invitation:', error);
      showError('Failed to reject invitation');
    }
  };

  const handleViewGroupEvent = (notification: any) => {
    // Extract group ID from notification
    const groupIdMatch = notification.message.match(/groupId:(\d+)/);
    
    if (groupIdMatch) {
      const groupId = parseInt(groupIdMatch[1]);
      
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
              <div className={styles.postsGrid}>
                {posts.map((post) => (
                  <div key={post.post_id} className={styles.postCard} onClick={() => handlePostClick(post)}>
                    <div className={styles.postHeader}>
                      <Image
                        src={getAvatarUrl(post.avatar)}
                        alt={post.nickname}
                        width={40}
                        height={40}
                        className="rounded-full border-2 border-gray-200 object-cover"
                      />
                      <div className={styles.postUserInfo}>
                        <span className={styles.postUsername}>{post.nickname}</span>
                      </div>
                    </div>
                    <div className={styles.postContent}>
                      {post.post_content}
                    </div>
                    {post.image_path && (
                      <div className={styles.postImageContainer}>
                        <Image
                          src={`http://localhost:8080/${post.image_path}`}
                          alt="Post"
                          width={1080}
                          height={1080}
                          className={styles.postImage}
                        />
                      </div>
                    )}
                    <div className={styles.postStats}>
                      <span className={styles.postStat}>
                        <span>❤️</span> {post.like_count}
                      </span>
                      <span className={styles.postStat}>
                        <span>👎</span> {post.dislike_count}
                      </span>
                    </div>
                    <div className={styles.postDate}>
                      {new Date(post.post_created_at).toLocaleDateString()}
                    </div>
                  </div>
                ))}
                {posts.length === 0 && (
                  <div className={styles.noPosts}>
                    No posts yet
                  </div>
                )}
              </div>
            </div>
          )}
          {activeTab === 'liked' && (
            <div className={styles.postsGrid}>
              {likedPosts.map((post) => (
                <div key={post.post_id} className={styles.postCard} onClick={() => handlePostClick(post)}>
                  <div className={styles.postContent}>{post.post_content}</div>
                  <div className={styles.postDate}>{post.post_created_at}</div>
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
            <div className={styles.postsGrid}>
              {posts.map((post) => (
                <div key={post.post_id} className={styles.postCard}>
                  <div className={styles.postHeader}>
                    <Link href={`/${post.nickname}`}>
                      <Image
                        src={getAvatarUrl(post.avatar)}
                        alt={post.nickname}
                        width={40}
                        height={40}
                        className="rounded-full border-2 border-gray-200 object-cover"
                      />
                    </Link>
                    <div className={styles.postUserInfo}>
                      <Link href={`/${post.nickname}`} className={styles.postUsername}>{post.nickname}</Link>
                    </div>
                  </div>
                  <div className={styles.postContent}>
                    {post.post_content}
                  </div>
                  {post.image_path && (
                    <div className={styles.postImageContainer}>
                      <Image
                        src={`http://localhost:8080/${post.image_path}`}
                        alt="Post"
                        width={1080}
                        height={1080}
                        className={styles.postImage}
                      />
                    </div>
                  )}
                  <div className={styles.postStats}>
                    <span className={styles.postStat}>
                      <span>❤️</span> {post.like_count}
                    </span>
                    <span className={styles.postStat}>
                      <span>👎</span> {post.dislike_count}
                    </span>
                  </div>
                  <div className={styles.postDate}>
                    {new Date(post.post_created_at).toLocaleDateString()}
                  </div>
                </div>
              ))}
              {posts.length === 0 && (
                <div className={styles.noPosts}>
                  No posts yet
                </div>
              )}
            </div>
          </div>
        )}
        {activeTab === 'liked' && (
          <div className={styles.postsGrid}>
            {likedPosts.map((post) => (
              <div key={post.post_id} className={styles.postCard} onClick={() => handlePostClick(post)}>
                <div className={styles.postContent}>{post.post_content}</div>
                <div className={styles.postDate}>{post.post_created_at}</div>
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
      console.log('Sending test event:', testEvent);
      socketRef.current.send(JSON.stringify(testEvent));
    } else {
      console.log('WebSocket not connected, cannot send test event');
      showError('WebSocket not connected');
    }
  };

  return (
    <div className={styles.container}>
      {/* Bell Notification */}
      <div className="relative">
        <button 
          onClick={() => setShowNotification(!showNotification)}
          className="fixed top-4 right-4 bg-white rounded-full p-3 shadow-lg hover:bg-gray-100 z-50 transition-all duration-200"
        >
          <BellIcon className="h-6 w-6 text-gray-600" />
          {/* Notification badge - show total count of follow requests and group notifications */}
          {(() => {
            // Calculate total notifications
            const totalNotifications = 
              followRequests.length + 
              acceptedRequests.length + 
              rejectedRequests.length + 
              groupNotifications.filter(n => !n.read).length + 
              chatNotifications.filter(n => !n.read).length + 
              followNotifications.filter(n => !n.read).length;
            
            // Debug log
            console.log('Notification counts:', {
              followRequests: followRequests.length,
              acceptedRequests: acceptedRequests.length,
              rejectedRequests: rejectedRequests.length,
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

        {showNotification && (
          <div className="fixed top-16 right-4 bg-white rounded-lg shadow-xl p-4 w-80 z-50 border border-gray-100">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-lg font-semibold text-gray-800">Notifications</h3>
              <button 
                onClick={() => setShowNotification(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="space-y-3 max-h-[300px] overflow-y-auto">

              {/* Follow Requests Section */}
              {followRequests.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Follow Requests ({followRequests.length})</h4>
                  {followRequests.map((request) => (
                    <div 
                      key={request.id} 
                      className="flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors bg-yellow-50"
                    >
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={request.avatar ? getAvatarUrl(request.avatar) : DEFAULT_AVATAR}
                          alt={request.username || "User"}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">
                          {request.username} wants to follow you
                        </p>
                        <div className="mt-2 flex space-x-2">
                          <button 
                            onClick={() => handleFollowRequestResponse(request.id, true)}
                            className="px-3 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600 transition-colors"
                          >
                            Accept
                          </button>
                          <button 
                            onClick={() => handleFollowRequestResponse(request.id, false)}
                            className="px-3 py-1 bg-gray-200 text-gray-700 text-xs rounded hover:bg-gray-300 transition-colors"
                          >
                            Decline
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
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Group Invitations</h4>
                  {groupInvitations.map((invitation) => {
                    // Extract group name from the message
                    const groupNameMatch = invitation.message.match(/join the group '([^']+)'/);
                    const groupName = groupNameMatch ? groupNameMatch[1] : 'a group';
                    
                    return (
                      <div 
                        key={invitation.id} 
                        className="flex flex-col p-3 bg-blue-50 rounded-lg mb-2"
                      >
                        <p className="text-sm font-medium mb-1">
                          {invitation.sender} has invited you to join the group '{groupName}'
                        </p>
                        <p className="text-xs text-gray-500 mb-2">
                          {new Date(invitation.createdAt).toLocaleString()}
                        </p>
                        <div className="flex space-x-2">
                          <button 
                            onClick={() => handleAcceptGroupInvitation(invitation)}
                            className="px-3 py-1 bg-green-500 text-white text-xs rounded hover:bg-green-600 transition-colors"
                          >
                            Accept
                          </button>
                          <button 
                            onClick={() => handleRejectGroupInvitation(invitation)}
                            className="px-3 py-1 bg-red-200 text-red-700 text-xs rounded hover:bg-red-300 transition-colors"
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
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Group Events</h4>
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
                        className="flex flex-col p-3 bg-yellow-50 rounded-lg mb-2"
                      >
                        <p className="text-sm font-medium mb-1">
                          {event.sender} created a new event '{eventName}' in group '{groupName}' {eventDate && `on ${eventDate}`}
                        </p>
                        <p className="text-xs text-gray-500 mb-2">
                          {new Date(event.createdAt).toLocaleString()}
                        </p>
                        <div>
                          <button 
                            onClick={() => handleViewGroupEvent(event)}
                            className="px-3 py-1 bg-blue-500 text-white text-xs rounded hover:bg-blue-600 transition-colors"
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
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Recent Follow Activity</h4>
                  {[...acceptedRequests, ...rejectedRequests].map((request) => (
                    <div 
                      key={request.id} 
                      className={`flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors ${
                        request.status === 'accepted' ? 'bg-green-50' : 'bg-red-50'
                      }`}
                    >
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={request.avatar ? getAvatarUrl(request.avatar) : DEFAULT_AVATAR}
                          alt={request.username || "User"}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">
                          {request.username}'s follow request was {request.status}
                        </p>
                        <p className="text-sm text-gray-500">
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
                <div className="text-center py-4 text-gray-500">
                  No notifications to display
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <aside className={styles.sidebar}>
        <div className={styles.sidebarTitle}>Social Network</div>
        <nav className={styles.nav}>
          <Link href="/home" className={styles.navItem}>
            <span className={styles.icon}>
              <HomeIcon width={24} height={24} />
            </span> Home
          </Link>
          <Link href="/search" className={styles.navItem}>
            <span className={styles.icon}>
              <MagnifyingGlassIcon width={24} height={24} />
            </span> Search
          </Link>
          <Link href="/chat" className={styles.navItem}>
            <span className={styles.icon}>
              <ChatBubbleLeftRightIcon width={24} height={24} />
            </span> Messages
          </Link>
          <Link href="/profile" className={styles.navItem}>
            <span className={styles.icon}>
              <UserIcon width={24} height={24} />
            </span> Profile
          </Link>
          <Link href="/login" className={styles.navItem}>
            <span className={styles.icon}>
              <ArrowRightOnRectangleIcon width={24} height={24} />
            </span> Logout
          </Link>
          <button 
            className={styles.themeToggle} 
            onClick={() => {
              const theme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
              if (theme === 'dark') {
                document.documentElement.classList.add('dark');
              } else {
                document.documentElement.classList.remove('dark');
              }
              localStorage.setItem('theme', theme);
              setTheme(theme);
            }}
          >
            <span className={styles.icon}>
              {typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark' ? 
                <SunIcon width={24} height={24} /> : 
                <MoonIcon width={24} height={24} />
              }
            </span>
            {typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </nav>
      </aside>

      <main className={styles.main}>
        {error ? (
          <div className={styles.error}>{error}</div>
        ) : isLoading ? (
          <div>Loading...</div>
        ) : userProfile ? (
          <div>
            <div className={styles.profileHeader}>
              <div className={styles.avatarSection}>
                <Image
                  src={getAvatarUrl(userProfile?.avatar)}
                  alt="Profile Avatar"
                  width={150}
                  height={150}
                  className="rounded-full border-2 border-gray-200 object-cover"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.src = DEFAULT_AVATAR;
                  }}
                />
              </div>

              <div className={styles.profileInfo}>
                <div className={styles.nameSection}>
                  <h1 className={styles.profileName}>
                    {userProfile.firstName} {userProfile.lastName}
                  </h1>
                  <div className={styles.usernameSection}>
                    <div className={styles.profileUsername}>@{userProfile.username}</div>
                    {userProfile.isCurrentUser && (
                      <button className={styles.editButton} onClick={() => router.push('/profile/edit')}>
                        Edit Profile
                      </button>
                    )}
                  </div>
                </div>

                <div className={styles.profileStats}>
                  <div className={styles.statItem} onClick={() => handleTabChange('posts')}>
                    <span className={styles.statValue}>{posts.length}</span>
                    <span className={styles.statLabel}> Posts</span>
                  </div>
                  <div 
                    className={styles.statItem} 
                    onClick={() => {
                      setActiveTab('followers');
                      setShowModal(true);
                    }}
                  >
                    <span className={styles.statValue}>{userProfile.followersCount}</span>
                    <span className={styles.statLabel}> Followers</span>
                  </div>
                  <div 
                    className={styles.statItem}
                    onClick={() => {
                      setActiveTab('following');
                      setShowModal(true);
                    }}
                  >
                    <span className={styles.statValue}>{userProfile.followingCount}</span>
                    <span className={styles.statLabel}> Following</span>
                  </div>
                </div>

                <div className={styles.profileBio}>{userProfile.bio}</div>
              </div>
            </div>

            <div className={styles.tabsContainer}>
              <div className={styles.tabs}>
                <button 
                  className={`${styles.tab} ${activeTab === 'posts' ? styles.active : ''}`}
                  onClick={() => setActiveTab('posts')}
                >
                  <span className={styles.tabIcon}>□</span> POSTS
                </button>
                <button 
                  className={`${styles.tab} ${activeTab === 'liked' ? styles.active : ''}`}
                  onClick={() => setActiveTab('liked')}
                >
                  <span className={styles.tabIcon}>❤️</span> LIKED
                </button>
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
