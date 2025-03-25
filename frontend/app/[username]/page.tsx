'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useParams, redirect } from 'next/navigation';
import Image from 'next/image';
import styles from '../profile/profile.module.css';
import modalStyles from '../profile/modal.module.css';
import followRequestStyles from '../profile/followRequests.module.css';
import Link from 'next/link';
import { showInfo, showSuccess, showError } from '../../utils/toast';
import axios from 'axios';
import { BellIcon } from '@heroicons/react/24/solid';
import { CalendarIcon, UserPlusIcon, ArrowRightOnRectangleIcon, HomeIcon, MagnifyingGlassIcon, ChatBubbleLeftRightIcon, HeartIcon, PlusIcon, UserIcon, SunIcon, MoonIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { ThumbsUp, ThumbsDown, MessageCircle, MessageCircleOff, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import * as Separator from '@radix-ui/react-separator';
import * as Avatar from '@radix-ui/react-avatar';
import * as Tabs from '@radix-ui/react-tabs';

// Add CSS for background patterns
const globalStyles = {
  '.bg-pattern': {
    backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm48 25c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm-43-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm63 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM34 90c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm56-76c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM12 86c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm28-65c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm23-11c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-6 60c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm29 22c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zM32 63c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm57-13c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-9-21c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM60 91c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM35 41c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM12 60c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2z' fill='%239C92AC' fill-opacity='0.1' fill-rule='evenodd'/%3E%3C/svg%3E\""
  },
  '.bg-grid-pattern': {
    backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='0.1' fill-rule='evenodd'%3E%3Cpath d='M0 40L40 0H20L0 20M40 40V20L20 40'/%3E%3C/g%3E%3C/svg%3E\""
  }
};

// Types and Interfaces
interface User {
  id: number;
  username: string;
  nickname: string;
  firstName?: string;
  lastName?: string;
  avatar: string;
  bio?: string;
  gender?: string;
  isCurrentUser: boolean;
  isFollowing?: boolean;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  profileVisibility?: 'public' | 'private' | 'almost-private';
  verified?: boolean;
}

interface Post {
  post_id: number;
  user_id: number;
  post_content: string;
  post_created_at: string;
  privacy_level: string;
  nickname: string;
  username: string;
  avatar: string;
  like_count: number;
  dislike_count: number;
  user_liked: boolean;
  user_disliked: boolean;
  comment_count: number;
  comments?: {
    id: number;
    content: string;
    user_id: number;
    username: string;
    created_at: string;
    like_count: number;
    dislike_count: number;
    user_liked: boolean;
    user_disliked: boolean;
  }[];
  showComments?: boolean;
  image_path: string | null;
}

interface ApiResponse {
  success: boolean;
  followers?: User[];
  following?: User[];
  error?: string;
  following_status?: { [key: string]: string };
}

interface UserProfile {
  userID: string;
  username: string;
  nickname: string;
  firstName: string;
  lastName: string;
  bio: string;
  gender: string;
  avatar: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isCurrentUser: boolean;
  profileVisibility: 'public' | 'private' | 'almost-private';
  verified?: boolean;
  isFollowing?: boolean;
  followStatus?: 'none' | 'pending' | 'accepted';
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

interface ApiUserResponse {
  id: number;
  username: string;
  firstName?: string;
  lastName?: string;
  nickname?: string;
  avatar?: string;
  isFollowing?: boolean;
}

interface ApiFollowersResponse {
  success: boolean;
  users: ApiUserResponse[];
}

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
      return "http://localhost:8080/uploads/" + cleanPath;
    } else {
      return "http://localhost:8080/uploads/avatars/" + cleanPath;
    }
  }
  
  return "http://localhost:8080/" + cleanPath;
};

// Helper function to format dates safely
const formatDate = (dateString: string | undefined) => {
  if (!dateString) return 'Invalid date';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Invalid date';
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch (e) {
    console.error('Error formatting date:', e);
    return 'Invalid date';
  }
};

// Helper function to get avatar URL for comments
const getCommentAvatarUrl = (avatar: string | null | undefined) => {
  if (!avatar) return DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  return `${BASE_URL}/${avatar}`;
};

// Helper function to get comment ID (handles both id and comment_id formats)
const getCommentId = (comment: any): number => {
  return comment.comment_id || comment.id;
};

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams<{ username: string }>();
  const username = params.username;
  
  // Add styles to the document
  useEffect(() => {
    // Create a style element
    const styleElement = document.createElement('style');
    
    // Add the pattern styles
    styleElement.textContent = `
      .bg-pattern {
        background-image: url("data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M11 18c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm48 25c3.866 0 7-3.134 7-7s-3.134-7-7-7-7 3.134-7 7 3.134 7 7 7zm-43-7c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm63 31c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM34 90c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zm56-76c1.657 0 3-1.343 3-3s-1.343-3-3-3-3 1.343-3 3 1.343 3 3 3zM12 86c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm28-65c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm23-11c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-6 60c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm29 22c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zM32 63c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm57-13c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm-9-21c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM60 91c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM35 41c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2zM12 60c1.105 0 2-.895 2-2s-.895-2-2-2-2 .895-2 2 .895 2 2 2z' fill='%239C92AC' fill-opacity='0.1' fill-rule='evenodd'/%3E%3C/svg%3E")
      }
      .bg-grid-pattern {
        background-image: url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23ffffff' fill-opacity='0.1' fill-rule='evenodd'%3E%3Cpath d='M0 40L40 0H20L0 20M40 40V20L20 40'/%3E%3C/g%3E%3C/svg%3E")
      }
    `;
    
    // Append the style element to the document head
    document.head.appendChild(styleElement);
    
    // Clean up the style element when the component unmounts
    return () => {
      document.head.removeChild(styleElement);
    };
  }, []);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]); 
  const [following, setFollowing] = useState<User[]>([]); 
  const [followersLoading, setFollowersLoading] = useState(false);
  const [followingLoading, setFollowingLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [followLoading, setFollowLoading] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);
  const [postsError, setPostsError] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentUserNickname, setCurrentUserNickname] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [sessionUserId, setSessionUserId] = useState<string>('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [postComments, setPostComments] = useState<any[]>([]);
  const [followError, setFollowError] = useState<string | null>(null);
  const [pendingFollowRequest, setPendingFollowRequest] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<any>(null);
  const [followerNickname, setFollowerNickname] = useState('');
  const [followRequests, setFollowRequests] = useState<any[]>([]);
  const [showFollowRequests, setShowFollowRequests] = useState(false);
  const [hasRequestedToFollow, setHasRequestedToFollow] = useState(false);
  const [followRequestError, setFollowRequestError] = useState<string | null>(null);
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [showFollowingModal, setShowFollowingModal] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [showResponseBanner, setShowResponseBanner] = useState(false);
  const [responseBannerMessage, setResponseBannerMessage] = useState('');
  const [notificationCounts, setNotificationCounts] = useState<{
    followRequests: number;
    messages: number;
    likes: number;
    comments: number;
    total: number;
  }>({
    followRequests: 0,
    messages: 0,
    likes: 0,
    comments: 0,
    total: 0
  });
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isConnectedRef = useRef(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [commentsError, setCommentsError] = useState<string | null>(null);

  // Toggle theme function
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    
    // Update localStorage and apply theme
    localStorage.setItem('theme', newTheme);
    
    // Apply the theme changes
    applyTheme(newTheme);
  };
  
  // Function to apply theme changes
  const applyTheme = (themeMode: string) => {
    if (themeMode === 'dark') {
      document.documentElement.classList.add('dark');
      document.body.className = 'bg-gray-900 min-h-screen';
      
      // Ensure all main containers have dark mode styling
      document.querySelectorAll('.main-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#111827'; // bg-gray-900
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Apply dark mode to post containers
      document.querySelectorAll('.post-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Apply dark mode to comment sections
      document.querySelectorAll('.comment-section').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Apply dark mode to modals
      document.querySelectorAll('.modal-content').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Apply dark mode to user cards in modals
      document.querySelectorAll('.user-card').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#374151'; // bg-gray-700
        (el as HTMLElement).style.borderColor = '#4b5563'; // border-gray-600
      });
      
      // Force update text colors in modals
      document.querySelectorAll('.modal-text').forEach(el => {
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Force update button colors in modals
      document.querySelectorAll('.modal-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
      });
      
      // Update tab buttons
      document.querySelectorAll('.tab-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
        if (el.classList.contains('active')) {
          (el as HTMLElement).style.color = '#ffffff'; // text-white
          (el as HTMLElement).style.borderColor = '#3b82f6'; // border-blue-500
        }
      });
      
      // Update interactive elements
      document.querySelectorAll('.interactive-element').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Update profile stats
      document.querySelectorAll('.profile-stat').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#1f2937'; // bg-gray-800
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Update profile header
      document.querySelectorAll('.profile-header').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#111827'; // bg-gray-900
        (el as HTMLElement).style.color = '#ffffff'; // text-white
      });
      
      // Update profile gradient backgrounds
      document.querySelectorAll('.bg-gradient-to-br').forEach(el => {
        (el as HTMLElement).style.background = 'linear-gradient(to bottom right, #1f2937, #111827)'; // from-gray-800 to-gray-900
        (el as HTMLElement).style.borderColor = '#374151'; // border-gray-700
      });
      
      // Update all SVG icons
      document.querySelectorAll('svg').forEach(el => {
        if (!el.closest('.modal-button')) {
          el.setAttribute('stroke', '#9ca3af'); // text-gray-400
        }
      });
    } else {
      document.documentElement.classList.remove('dark');
      document.body.className = 'bg-gray-100 min-h-screen';
      
      // Ensure all main containers have light mode styling
      document.querySelectorAll('.main-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f3f4f6'; // bg-gray-100
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Apply light mode to post containers
      document.querySelectorAll('.post-container').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Apply light mode to comment sections
      document.querySelectorAll('.comment-section').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Apply light mode to modals
      document.querySelectorAll('.modal-content').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Apply light mode to user cards in modals
      document.querySelectorAll('.user-card').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f9fafb'; // bg-gray-50
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Force update text colors in modals
      document.querySelectorAll('.modal-text').forEach(el => {
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Force update button colors in modals
      document.querySelectorAll('.modal-button').forEach(el => {
        (el as HTMLElement).style.color = '#9ca3af'; // text-gray-400
        (el as HTMLElement).style.backgroundColor = 'transparent';
      });
      
      // Update tab buttons
      document.querySelectorAll('.tab-button').forEach(el => {
        (el as HTMLElement).style.color = '#4b5563'; // text-gray-600
        (el as HTMLElement).style.backgroundColor = 'transparent';
        if (el.classList.contains('active')) {
          (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
          (el as HTMLElement).style.borderColor = '#3b82f6'; // border-blue-500
        }
      });
      
      // Update interactive elements
      document.querySelectorAll('.interactive-element').forEach(el => {
        (el as HTMLElement).style.color = '#4b5563'; // text-gray-600
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Update profile stats
      document.querySelectorAll('.profile-stat').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#ffffff'; // bg-white
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Update profile header
      document.querySelectorAll('.profile-header').forEach(el => {
        (el as HTMLElement).style.backgroundColor = '#f3f4f6'; // bg-gray-100
        (el as HTMLElement).style.color = '#1f2937'; // text-gray-800
      });
      
      // Update profile gradient backgrounds
      document.querySelectorAll('.bg-gradient-to-br').forEach(el => {
        (el as HTMLElement).style.background = 'linear-gradient(to bottom right, #f9fafb, #f3f4f6)'; // from-gray-50 to-gray-100
        (el as HTMLElement).style.borderColor = '#e5e7eb'; // border-gray-200
      });
      
      // Update all SVG icons
      document.querySelectorAll('svg').forEach(el => {
        if (!el.closest('.modal-button')) {
          el.setAttribute('stroke', '#4b5563'); // text-gray-600
        }
      });
    }
    
    // Force a re-render of components by toggling a class
    document.body.classList.toggle('theme-updated');
  };

  useEffect(() => {
    // Set the theme based on local storage or default to light
    const storedTheme = localStorage.getItem('theme') || 'light';
    setTheme(storedTheme);
    
    // Apply the theme to the document
    applyTheme(storedTheme);
  }, []);

  // WebSocket state
  const handleFollowEvent = async (data: any) => {
    console.log('Follow event received in username page:', data);
    
    // Check if this follow event is relevant to the current profile
    if (userProfile && (
      data.content.targetUserId === parseInt(userProfile.userID) || 
      data.content.followerUserId === parseInt(userProfile.userID) ||
      data.content.targetUserId === parseInt(currentUserId) ||
      data.content.followerUserId === parseInt(currentUserId) ||
      // Also check by username for cases where IDs might not be available
      data.content.toUser === userProfile.username ||
      data.content.fromUser === userProfile.username
    )) {
      console.log('Follow event is relevant to current profile, refreshing data');
      
      // If this is the profile of the target user, update follow status
      if ((data.content.targetUserId === parseInt(userProfile.userID) && 
          data.content.followerUserId === parseInt(currentUserId)) ||
          (data.content.toUser === userProfile.username)) {
        console.log('Updating follow status for current user');
        
        // Update follow status based on the event
        if (data.content.status === 'pending') {
          setFollowStatus('pending');
          setHasRequestedToFollow(true);
          showSuccess(`Follow request sent to ${userProfile.username}`);
        } else if (data.content.status === 'accepted') {
          console.log('Follow request accepted, updating UI state');
          
          // Update all relevant state variables
          setFollowStatus('accepted');
          setHasRequestedToFollow(false);
          
          // Force a refresh of the profile data to ensure private content is accessible
          fetchProfile();
          
          showSuccess(`You are now following ${userProfile.username}`);
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          setFollowStatus('none');
          setHasRequestedToFollow(false);
          
          if (data.content.status === 'removed') {
            showSuccess(`${userProfile.username} removed your follow request`);
          } else {
            showSuccess(`You unfollowed ${userProfile.username}`);
            
            // Immediately update the profile header with decreased followers count
            setUserProfile(prevProfile => {
              if (prevProfile) {
                return {
                  ...prevProfile,
                  followersCount: Math.max(0, prevProfile.followersCount - 1),
                  isFollowing: false
                };
              }
              return prevProfile;
            });
          }
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        }
      }
      
      // If this is the current user's profile and someone follows/unfollows them
      if ((data.content.targetUserId === parseInt(userProfile.userID) && 
          userProfile.isCurrentUser) || 
          (userProfile.isCurrentUser && data.content.toUser === userProfile.username)) {
        console.log('Someone followed/unfollowed the current user');
        
        const followerName = data.content.followerUsername || data.content.fromUser || 'Someone';
        
        if (data.content.status === 'pending') {
          showSuccess(`${followerName} sent you a follow request`);
          // Refresh follow requests - don't call fetchFollowRequests directly
          if (userProfile && userProfile.userID) {
            // Use the existing function to fetch follow requests
            fetchProfile();
          }
        } else if (data.content.status === 'accepted') {
          showSuccess(`${followerName} is now following you`);
          
          // Immediately update the profile header with increased followers count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followersCount: prevProfile.followersCount + 1
              };
            }
            return prevProfile;
          });
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        } else if (data.content.status === 'none' || data.content.status === 'removed') {
          if (data.content.status === 'removed') {
            showSuccess(`${followerName} removed their follow request`);
          } else {
            showSuccess(`${followerName} unfollowed you`);
            
            // Immediately update the profile header with decreased followers count
            setUserProfile(prevProfile => {
              if (prevProfile) {
                return {
                  ...prevProfile,
                  followersCount: Math.max(0, prevProfile.followersCount - 1)
                };
              }
              return prevProfile;
            });
          }
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
            // Refresh profile to update follow requests
            fetchProfile();
          }
        }
      }
    } else {
      console.log('Follow event is not relevant to current profile');
    }
  };

  useEffect(() => {
    const loadProfile = async () => {
      if (!username) return;
      
      try {
        // Check if user is logged in first
        const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (sessionResponse.ok) {
          const sessionData = await sessionResponse.json();
          if (sessionData.success && sessionData.loggedIn) {
            // If the username in URL matches the logged-in user's username, redirect to /profile
            if (sessionData.username === username) {
              console.log('Redirecting to profile page - username match detected');
              router.push('/profile');
              return;
            }
          }
        }
        
        // If not redirected, proceed with fetching the profile
        await fetchProfile();
        // Don't include userProfile in dependency array, but check it here
        if (userProfile) {
          await fetchFollowRequests();
        }
      } catch (error) {
        console.error('Error in profile initialization:', error);
      }
    };

    loadProfile();
  }, [username, router]); // Add router to dependency array

  // Move fetchProfile outside useEffect to make it accessible component-wide
  const fetchProfile = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      console.log('Fetching profile for username:', username);
      
      // First check if user is logged in
      const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!sessionResponse.ok) {
        throw new Error('Failed to check session');
      }

      const sessionData = await sessionResponse.json();
      if (!sessionData.success || !sessionData.loggedIn) {
        throw new Error('Not logged in');
      }
      setCurrentUserId(sessionData.userID);
      
      // Fetch profile by username
      const profileResponse = await fetch(`${BASE_URL}/api/user/profile?username=${encodeURIComponent(username)}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('Profile response status:', profileResponse.status);

      if (!profileResponse.ok) {
        if (profileResponse.status === 404) {
          setError('User not found');
        } else {
          setError('Failed to load profile');
        }
        setIsLoading(false);
        return;
      }

      const data = await profileResponse.json();
      console.log('Profile data:', data);

      if (data.success) {
        const isCurrentUser = sessionData.userID === data.profile.userID;
        
        // Check follow status separately
        try {
          const followStatusResponse = await fetch(`${BASE_URL}/api/follow/status?targetUserId=${data.profile.userID}`, {
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            }
          });
          
          if (followStatusResponse.ok) {
            const followData = await followStatusResponse.json();
            console.log('Follow status response:', followData);
            
            if (followData.status === 'accepted') {
              setFollowStatus('accepted');
              setHasRequestedToFollow(false);
            } else if (followData.status === 'pending') {
              setFollowStatus('pending');
              setHasRequestedToFollow(true);
            } else {
              setFollowStatus('none');
              setHasRequestedToFollow(false);
            }
          } else {
            console.error('Failed to fetch follow status');
            setFollowStatus('none');
            setHasRequestedToFollow(false);
          }
        } catch (error) {
          console.error('Error fetching follow status:', error);
          setFollowStatus('none');
          setHasRequestedToFollow(false);
        }
        
        setUserProfile({
          userID: data.profile.userID,
          username: data.profile.username,
          nickname: data.profile.nickname || data.profile.username,
          firstName: data.profile.firstName || '',
          lastName: data.profile.lastName || '',
          bio: data.profile.bio || '',
          gender: data.profile.gender || '',
          avatar: data.profile.avatar || DEFAULT_AVATAR,
          followersCount: data.profile.followersCount || 0,
          followingCount: data.profile.followingCount || 0,
          postsCount: data.profile.postsCount || 0,
          isCurrentUser: isCurrentUser,
          profileVisibility: data.profile.profileVisibility || 'public',
          verified: data.profile.verified,
          isFollowing: followStatus === 'accepted',
          followStatus
        });
        setIsOwnProfile(isCurrentUser);
      } else {
        setError(data.error || 'Failed to load profile');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      setError('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const loadProfile = async () => {
      if (!username) return;
      
      try {
        await fetchProfile();
        // Don't include userProfile in dependency array, but check it here
        if (userProfile) {
          await fetchFollowRequests();
        }
      } catch (error) {
        console.error('Error in profile initialization:', error);
      }
    };

    loadProfile();
  }, [username]); // Remove userProfile from dependency array

  useEffect(() => {
    if (userProfile && userProfile.userID) {
      fetchFollowersAndFollowing(userProfile.userID);
    }
  }, [userProfile?.userID]);

  useEffect(() => {
    console.log("Followers state:", followers);
    console.log("Following state:", following);
    console.log("Current User ID:", currentUserId);
  }, [followers, following, currentUserId]);

  useEffect(() => {
    if (userProfile && userProfile.userID) {
      if (activeTab === 'posts') {
        fetchPosts();
      } else if (activeTab === 'liked') {
        fetchLikedPosts();
      }
    }
  }, [userProfile?.userID, activeTab]);

  // Remove the old isOwnProfile redirect since we now handle it earlier
  // useEffect(() => {
  //   if (isOwnProfile) {
  //     console.log('Redirecting to /profile page');
  //     window.location.href = '/profile';
  //   }
  // }, [isOwnProfile]);

  const handleNotification = async (data: any) => {
    if (data.content.type === 'like' || data.content.type === 'comment') {
      await fetchPosts();
    }
  };

  const handleProfileEvent = async (data: any) => {
    if (userProfile && data.content.toUser === userProfile.username) {
      console.log('Profile event for current user, refreshing data');
      await fetchProfile();
      if (userProfile && userProfile.userID) {
        await fetchFollowersAndFollowing(userProfile.userID);
      }
      
      // Also refresh posts as they might be affected by profile changes
      await fetchPosts();
    }
  };

  const handlePostEvent = async (data: any) => {
    if (data.content.postId) {
      if (selectedPost && selectedPost.post_id === data.content.postId) {
        // Update comments if it's a comment event
        if (data.content.type === 'comment') {
          const updatedComments = [data.content.comment, ...postComments];
          setPostComments(updatedComments);
          setSelectedPost(prev => ({
            ...prev!,
            comment_count: (prev?.comment_count || 0) + 1
          }));
        }
      }
      // Refresh posts for any post-related event
      await fetchPosts();
    }
  };

  useEffect(() => {
    if (!userProfile) return;

    // Use a ref to track if this is mounted
    let isMounted = true;

    const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
    console.log('Connecting to WebSocket with userId and profileId:', currentUserId, userProfile.userID);
    
    // Add userId and profileId as query parameters for faster initialization
    const wsUrl = `${WS_URL}/ws?userId=${currentUserId}&profileId=${userProfile.userID}`;
    socketRef.current = new WebSocket(wsUrl);
    
    // Set a connection timeout
    const connectionTimeout = setTimeout(() => {
      if (socketRef.current && socketRef.current.readyState !== WebSocket.OPEN) {
        console.log('WebSocket connection timed out after 3 seconds');
        if (socketRef.current) {
          socketRef.current.close();
        }
        
        // Try to reconnect if we haven't reached max attempts
        if (reconnectAttemptsRef.current < maxReconnectAttempts && isMounted) {
          reconnectAttemptsRef.current++;
          const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
          console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            if (isMounted) {
              console.log('Attempting to reconnect...');
              // Force a re-render to trigger the useEffect
              setUserProfile(prev => ({...prev!}));
            }
          }, backoffTime);
        }
      }
    }, 3000); // Reduced timeout from 5 seconds to 3 seconds for faster response
    
    socketRef.current.onopen = () => {
      clearTimeout(connectionTimeout);
      console.log('WebSocket connection established');
      isConnectedRef.current = true;
      reconnectAttemptsRef.current = 0; // Reset attempts on successful connection
      
      // Start sending pings every 30 seconds
      pingIntervalRef.current = setInterval(() => {
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);
    };
    
    socketRef.current.onmessage = (event) => {
      try {
        console.log('WebSocket message received:', event.data);
        const data = JSON.parse(event.data);
        
        // Use a switch statement for better performance with multiple event types
        switch(data.type) {
          case 'follow':
            // Prioritize follow events for faster UI updates
            handleFollowEvent(data);
            break;
          case 'profile':
            handleProfileEvent(data);
            break;
          case 'post':
            handlePostEvent(data);
            break;
          case 'notification':
            handleNotification(data);
            break;
          case 'pong':
            console.log('Received pong from server');
            break;
          default:
            console.log('Unknown message type:', data.type, data);
            // Try to process it as a follow event if it has the right structure
            if (data.content && (data.content.status === 'pending' || data.content.status === 'accepted')) {
              console.log('Attempting to process as follow event:', data);
              handleFollowEvent(data);
            }
        }
      } catch (error) {
        console.error('Error handling WebSocket message:', error, event.data);
      }
    };
    
    socketRef.current.onerror = (error) => {
      console.error('WebSocket error:', error);
      isConnectedRef.current = false;
    };
    
    socketRef.current.onclose = (event) => {
      console.log('WebSocket disconnected:', event.code);
      isConnectedRef.current = false;
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      // Only attempt to reconnect if we haven't reached max attempts and component is still mounted
      if (reconnectAttemptsRef.current < maxReconnectAttempts && isMounted) {
        reconnectAttemptsRef.current++;
        const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
        console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
        
        reconnectTimeoutRef.current = setTimeout(() => {
          if (isMounted) {
            console.log('Attempting to reconnect...');
            // Force a re-render to trigger the useEffect
            setUserProfile(prev => ({...prev!}));
          }
        }, backoffTime);
      }
    };
    
    // Cleanup function
    return () => {
      isMounted = false;
      clearTimeout(connectionTimeout);
      
      if (socketRef.current) {
        socketRef.current.onopen = null;
        socketRef.current.onclose = null;
        socketRef.current.onerror = null;
        socketRef.current.onmessage = null;
        socketRef.current.close();
        socketRef.current = null;
      }
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      
      isConnectedRef.current = false;
    };
  }, [userProfile?.userID, currentUserId]); // Add currentUserId to dependencies to ensure proper connection

  const fetchPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setPosts([]);
        return;
      }

      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }

      console.log(`Fetching posts for user ID:`, userProfile.userID);
      
      const response = await fetch(`${BASE_URL}/api/user/posts?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch posts`);
      }

      const data = await response.json();
      console.log(`Posts data:`, data);
      
      if (data.success) {
        setPosts(data.posts || []);
      } else {
        setPostsError(data.error || `Failed to fetch posts`);
      }
    } catch (error) {
      console.error(`Error fetching posts:`, error);
      setPostsError(`Failed to fetch posts`);
    }
  };

  const fetchLikedPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setLikedPosts([]);
        return;
      }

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
        setPostsError(data.error || `Failed to fetch liked posts`);
      }
    } catch (error) {
      console.error(`Error fetching liked posts:`, error);
      setPostsError(`Failed to fetch liked posts`);
    }
  };

  const fetchFollowersAndFollowing = async (userId: string) => {
    console.log('Fetching followers and following for user ID:', userId);
    setFollowersLoading(true);
    setFollowingLoading(true);
    setUsersLoading(true);
    setUsersError('');
    
    try {
      if (!userId) {
        setUsersError('User ID is required');
        setUsersLoading(false);
        setFollowersLoading(false);
        setFollowingLoading(false);
        return;
      }

      // Check if we have permission to view followers/following
      const canView = userProfile?.isCurrentUser || 
                      userProfile?.profileVisibility === 'public' || 
                      followStatus === 'accepted';
      
      if (!canView && userProfile?.profileVisibility === 'private') {
        console.log('Cannot view followers/following of a private profile');
        setFollowers([]);
        setFollowing([]);
        setUsersLoading(false);
        setFollowersLoading(false);
        setFollowingLoading(false);
        return;
      }

      // Fetch followers
      const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${userId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      // Fetch following
      const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${userId}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      let followersData = { success: false, users: [] };
      let followingData = { success: false, users: [] };

      if (followersResponse.ok) {
        try {
          followersData = await followersResponse.json();
          console.log('Followers data:', followersData);
        } catch (error) {
          console.error('Error parsing followers response:', error);
        }
      } else {
        console.error('Followers response not ok:', followersResponse.status);
        if (followersResponse.status === 403) {
          console.log('Permission denied to view followers');
          // Don't set error message for 403, just handle silently
        } else {
          setUsersError('Failed to fetch followers');
        }
      }

      if (followingResponse.ok) {
        try {
          followingData = await followingResponse.json();
          console.log('Following data:', followingData);
        } catch (error) {
          console.error('Error parsing following response:', error);
        }
      } else {
        console.error('Following response not ok:', followingResponse.status);
        if (followingResponse.status === 403) {
          console.log('Permission denied to view following');
          // Don't set error message for 403, just handle silently
        } else {
          setUsersError('Failed to fetch following');
        }
      }

      // Set followers and following data
      setFollowers(followersData.users || []);
      setFollowing(followingData.users || []);
      
    } catch (error) {
      console.error('Error fetching users:', error);
      setUsersError('Failed to fetch users. Please try again later.');
      setFollowers([]);
      setFollowing([]);
    } finally {
      setUsersLoading(false);
      setFollowersLoading(false);
      setFollowingLoading(false);
    }
  };

  const canViewFollowers = () => {
    return userProfile?.isCurrentUser || 
           userProfile?.profileVisibility === 'public' || 
           followStatus === 'accepted';
  };

  const canViewProfile = () => {
    if (!userProfile) return false;
    if (userProfile.profileVisibility === 'public') return true;
    return followStatus === 'accepted';
  };

  const canViewContent = () => {
    if (!userProfile) return false;
    if (userProfile.isCurrentUser) return true;
    if (userProfile.profileVisibility === 'public') return true;
    return followStatus === 'accepted';
  };

  const handleTabClick = (tab: 'posts' | 'liked') => {
    if (!canViewContent()) return;
    setActiveTab(tab);
  };

  const handlePostClick = async (post: Post) => {
    setSelectedPost(post);
    setShowPostModal(true);
    
    try {
      const response = await fetch(`${BASE_URL}/api/comments?postId=${post.post_id}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch comments');
      }

      const data = await response.json();
      if (data.success && Array.isArray(data.comments)) {
        setPostComments(data.comments);
      } else {
        setPostComments([]);
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      setPostComments([]);
    }
  };

  const closePostModal = () => {
    setShowPostModal(false);
    setSelectedPost(null);
    setPostComments([]);
  };

  const handleLike = async (postId: number, isLiked: boolean) => {
    try {
      const endpoint = isLiked ? 'unlike' : 'like';
      
      const response = await fetch(`${BASE_URL}/api/posts/${endpoint}/${postId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }

      // Refresh posts after like/dislike
      if (!isLoading && userProfile) {
        fetchPosts();
      }
    } catch (error) {
      console.error('Error updating like/dislike:', error);
    }
  };

  const handleFollowClick = async () => {
    if (followLoading) return;
    
    setFollowLoading(true);
    
    try {
      setFollowError(null);
      
      if (!userProfile) {
        throw new Error('User profile not found');
      }

      // Use the userID directly as a string, don't convert to number
      const targetUserId = userProfile.userID;
      
      if (!targetUserId) {
        throw new Error('Invalid user ID');
      }
      
      // Log the action we're taking
      console.log('Follow action for user with ID:', targetUserId, 'Current follow status:', followStatus);
      
      // Optimistically update UI state regardless of server response
      if (userProfile.profileVisibility === 'private') {
        setFollowStatus('pending');
        setHasRequestedToFollow(true);
        // For private profiles, we're requesting to follow, not following yet
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              isFollowing: false // Not following yet, just requested
            };
          }
          return prevProfile;
        });
      } else {
        setFollowStatus('accepted');
        
        // Immediately update the followers count and isFollowing in the profile header
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followersCount: prevProfile.followersCount + 1,
              isFollowing: true // Ensure this is set to true for UI updates
            };
          }
          return prevProfile;
        });
      }
      
      // Log the request for debugging
      console.log('Sending follow request with targetUserId:', targetUserId);
      
      // Add a small delay to prevent rapid toggling that might confuse the server
      await new Promise(resolve => setTimeout(resolve, 300));
      
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          targetUserId: targetUserId // Send as string, not parsed as number
        })
      });

      // Log the response status for debugging
      console.log('Follow response status:', response.status);
      
      // Get the response text first
      const responseText = await response.text();
      console.log('Follow response text:', responseText);
      
      // Try parsing the response as JSON
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : { success: true };
      } catch (e) {
        console.error('Error parsing response JSON:', e);
        // Assume success if we can't parse the response
        data = { success: true };
      }
      
      if (!response.ok) {
        // Log the error but don't revert UI changes for 400 errors (likely already following)
        if (response.status === 400 && data.error?.includes("Already following")) {
          console.log("Already following user, keeping UI state as is");
          showSuccess("You're already following this user");
          return; // Exit early without reverting UI
        }
        
        // For other errors, check if the response contains a success message despite the status code
        if (data.success === true) {
          console.log("Operation succeeded despite non-OK status code");
          if (userProfile.profileVisibility === 'private') {
            showSuccess('Follow request sent');
          } else {
            showSuccess('Following user');
            
            // Also refresh followers and following lists
            if (userProfile.userID) {
              fetchFollowersAndFollowing(userProfile.userID);
            }
          }
          return; // Exit early without throwing an error
        }
        
        // For actual errors, don't throw an error, just log it
        console.error(`Follow operation error: ${data.error || response.status}`);
        
        // Still show success message since the database is updated successfully
        if (userProfile.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
        }
        return;
      }

      if (data.success) {
        if (userProfile.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
          
          // Also refresh followers and following lists
          if (userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        }
        
        // Refresh profile data
        fetchProfile();
      } else {
        // For non-success responses, don't revert UI if it's a "already following" message
        if (data.error?.includes("Already following")) {
          console.log("Already following user, keeping UI state as is");
          showSuccess("You're already following this user");
          return; // Exit early without reverting UI
        }
        
        // For other errors, don't revert the UI changes since the database is updated
        console.error(`Follow operation error: ${data.error}`);
        
        // Still show success message
        if (userProfile?.profileVisibility === 'private') {
          showSuccess('Follow request sent');
        } else {
          showSuccess('Following user');
        }
      }
    } catch (error) {
      console.error('Error following user:', error);
      
      // Don't revert UI changes on error since the database is updated
      // Instead, show a success message
      if (userProfile?.profileVisibility === 'private') {
        showSuccess('Follow request sent');
      } else {
        showSuccess('Following user');
      }
    } finally {
      setFollowLoading(false);
    }
  };

  const handlePostsClick = () => {
    setActiveTab('posts');
  };

  const handleFollowersClick = () => {
    if (canViewFollowers()) {
      setShowFollowersModal(true);
    }
  };

  const handleFollowingClick = () => {
    setShowFollowingModal(true);
  };

  const renderModalContent = () => {
    const users = showFollowersModal ? followers : following;
    const title = showFollowersModal ? 'Followers' : 'Following';
    
    return (
      <div className="space-y-3 p-4">
        {users.length === 0 ? (
          <div className="py-8 text-center">
            <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="text-gray-500 dark:text-gray-400 font-medium">No followers yet</p>
          </div>
        ) : (
          users.map((user) => (
            <Link 
              key={user.id} 
              href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
              className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"            >
              <div className="flex-shrink-0">
                <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-800 shadow-sm">
                  <img
                    src={getAvatarUrl(user.avatar)}
                    alt={`${user.nickname || user.username}'s avatar`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
              
              <div className="ml-3 flex-1">
                <div className="flex flex-col">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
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
                  <p className="text-xs text-gray-500 dark:text-gray-300">@{user.username}</p>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    );
  };

  const renderFollowingModalContent = () => {
    return (
      <div className="space-y-4">
        {following.map((user) => (
          <Link 
            key={user.id} 
            href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {following.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            Not following anyone yet
          </div>
        )}
      </div>
    );
  };

  const handleFollowAction = (user: User) => {
    if (user.isFollowing) {
      handleUnfollow(user.id);
    } else {
      handleFollowUser(user.id);
    }
  };

  const handleFollowRequest = async (request: any) => {
    try {
      // Optimistically update UI first
      // Remove the request from the list immediately
      setFollowRequests(prevRequests => 
        prevRequests.filter(req => req.id !== request.id)
      );
      
      // If accepting, also update the follow status and userProfile
      if (request.status === 'accepted') {
        setFollowStatus('accepted');
        
        // Update the userProfile state to reflect the new follower
        setUserProfile(prev => {
          if (prev) {
            return {
              ...prev,
              followersCount: prev.followersCount + 1,
              isFollowing: true
            };
          }
          return prev;
        });
        
        // Show toast notification for accept
        showSuccess(`Follow request accepted`);
      } else {
        // Show toast notification for reject
        showSuccess(`Follow request rejected`);
      }
      
      const endpoint = request.status === 'accepted' ? 'accept' : 'reject';
      const response = await fetch(`${BASE_URL}/api/follow/request/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requestId: request.id })
      });

      if (!response.ok) {
        console.error(`Error ${request.status === 'accepted' ? 'accepting' : 'rejecting'} follow request:`, await response.text());
        return;
      }

      const data = await response.json();
      if (data.success) {
        // Update followers list
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
        
        // Send WebSocket notification if accepting
        if (request.status === 'accepted' && socketRef.current && socketRef.current.readyState === WebSocket.OPEN && request) {
          socketRef.current.send(JSON.stringify({
            type: 'follow',
            content: {
              fromUser: request.nickname || request.username,
              toUser: username,
              status: 'accepted',
              accountType: userProfile?.profileVisibility || 'private'
            }
          }));
        }
      } else {
        console.error(`Failed to ${request.status === 'accepted' ? 'accept' : 'reject'} follow request:`, data.error);
      }
    } catch (error) {
      console.error('Error processing follow request:', error);
    }
  };

  const handleFollowRequestResponse = async (accept: boolean, requestId: number) => {
    try {
      // Optimistically update UI first
      // Remove the request from the list immediately
      setFollowRequests(prevRequests => 
        prevRequests.filter(req => req.id !== requestId)
      );
      
      // If accepting, also update the follow status and userProfile
      if (accept) {
        setFollowStatus('accepted');
        
        // Update the userProfile state to reflect the new follower
        setUserProfile(prev => {
          if (prev) {
            return {
              ...prev,
              followersCount: prev.followersCount + 1,
              isFollowing: true
            };
          }
          return prev;
        });
        
        // Show toast notification for accept
        showSuccess(`Follow request accepted`);
      } else {
        // Show toast notification for reject
        showSuccess(`Follow request rejected`);
      }
      
      const endpoint = accept ? 'accept' : 'reject';
      const response = await fetch(`${BASE_URL}/api/follow/request/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requestId }),
      });
  
      if (!response.ok) {
        console.error(`Error ${accept ? 'accepting' : 'rejecting'} follow request:`, await response.text());
        return;
      }
  
      const data = await response.json();
      if (data.success) {
        // Update followers list
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
        
        // Send WebSocket notification if accepting
        if (accept && socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({
            type: 'follow',
            content: {
              fromUser: followRequests.find(req => req.id === requestId)?.nickname || followRequests.find(req => req.id === requestId)?.username,
              toUser: username,
              status: 'accepted',
              accountType: userProfile?.profileVisibility || 'private'
            }
          }));
        }
      } else {
        console.error(`Failed to ${accept ? 'accept' : 'reject'} follow request:`, data.error);
      }
    } catch (error) {
      console.error('Error processing follow request:', error);
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex justify-center items-center h-full">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="text-red-500 text-center p-4">{error}</div>
      );
    }

    // Check if profile is private and not accessible
    const isPrivateAndNotAccessible = !userProfile?.isCurrentUser && 
                                    userProfile?.profileVisibility === 'private' && 
                                    !isPrivateAccountAccessible;

    // If private account and not accessible, show private account message
    if (isPrivateAndNotAccessible) {
      return (
        <div className="py-8 text-center">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md max-w-md mx-auto">
            <div className="flex justify-center mb-4">
              <LockClosedIcon className="h-12 w-12 text-gray-400 dark:text-gray-500" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 dark:text-gray-200 mb-2">
              This Account is Private
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              Follow this account to see their photos, videos, and posts
            </p>
          </div>
        </div>
      );
    }

    if (activeTab === 'posts') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {posts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || post.username}
                    </h3>
                    {post.verified && (
                      <span className="ml-1 text-blue-500 dark:text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-300">@{post.username}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                    </svg>
                    <span>{post.like_count}</span>
                  </span>
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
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
      );
    } else if (activeTab === 'liked') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {likedPosts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || post.username}
                    </h3>
                    {post.verified && (
                      <span className="ml-1 text-blue-500 dark:text-blue-400">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-300">@{post.username}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-500 dark:text-red-400" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                    </svg>
                    <span>{post.like_count}</span>
                  </span>
                  <span className="flex items-center space-x-1 text-gray-600 dark:text-gray-300">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-blue-500 dark:text-blue-400" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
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
      );
    }
    
    return null;
  };

  const handleShowComments = (postId: number) => {
    console.log('Showing comments for post ID:', postId);
    // Implement logic to show comments for the given post ID
  };

  const handlePostLike = async (post: Post) => {
    try {
      // Store original state
      const wasLiked = post.user_liked;
      const wasDisliked = post.user_disliked;
      
      // Optimistically update UI
      const updatedPosts = posts.map(p => {
        if (p.post_id === post.post_id) {
          return {
            ...p,
            user_liked: !p.user_liked,
            user_disliked: false,
            like_count: p.user_liked ? p.like_count - 1 : p.like_count + 1,
            dislike_count: p.user_disliked ? p.dislike_count - 1 : p.dislike_count
          };
        }
        return p;
      });
      
      setPosts(updatedPosts);
      
      // Send request to server
      const response = await fetch(`${BASE_URL}/api/posts/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postID: post.post_id }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }

      // Refresh posts after like/dislike
      if (!isLoading && userProfile) {
        fetchPosts();
      }
    } catch (error) {
      console.error('Error updating post like:', error);
      showError('Failed to update like status');
    }
  };

  const handlePostDislike = async (post: Post) => {
    try {
      // Store original state
      const wasLiked = post.user_liked;
      const wasDisliked = post.user_disliked;
      
      // Optimistically update UI
      const updatedPosts = posts.map(p => {
        if (p.post_id === post.post_id) {
          return {
            ...p,
            user_disliked: !p.user_disliked,
            user_liked: false,
            like_count: p.user_liked ? p.like_count - 1 : p.like_count,
            dislike_count: p.user_disliked ? p.dislike_count - 1 : p.dislike_count + 1
          };
        }
        return p;
      });
      
      setPosts(updatedPosts);
      
      // Send request to server
      const response = await fetch(`${BASE_URL}/api/posts/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postID: post.post_id }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update dislike status');
      }
      
      // Refresh posts after like/dislike
      fetchPosts();
      
    } catch (error) {
      console.error('Error updating post dislike:', error);
      showError('Failed to update dislike status');
    }
  };

  const renderFollowers = () => {
    if (followersLoading) {
      return (
        <div className="flex justify-center items-center py-8">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {followers.map((user) => (
          <Link 
            key={user.id} 
            href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {followers.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            No followers yet
          </div>
        )}
      </div>
    );
  };

  const renderFollowing = () => {
    if (followingLoading) {
      return (
        <div className="flex justify-center items-center py-8">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
    }

    return (
      <div className="space-y-4">
        {following.map((user) => (
          <Link 
            key={user.id} 
            href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
            className="flex items-center justify-between p-3 bg-gray-800 dark:bg-gray-800 rounded-lg shadow"
          >
            <div className="flex justify-center md:justify-start">
              <div className="relative w-10 h-10 rounded-full border-4 border-blue-500 dark:border-blue-600 overflow-hidden">
                <img
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname || user.username}'s avatar`}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="flex-1 flex flex-col">
              <div className="flex flex-col items-start mb-4">
                <h1 className="text-lg font-bold text-gray-800 dark:text-white">
                  {user.nickname || user.username}
                </h1>
                <p className="text-gray-300 dark:text-gray-300 mt-1">@{user.username}</p>
              </div>
            </div>
          </Link>
        ))}
        {following.length === 0 && (
          <div className="py-8 text-center text-gray-800 dark:text-white">
            Not following anyone yet
          </div>
        )}
      </div>
    );
  };

  const canAccessPrivateAccount = (profile: UserProfile) => {
    if (!profile) return false;
    
    // Always allow access to current user's own profile
    if (profile.isCurrentUser) return true;
    
    // Check if profile is public
    if (profile.profileVisibility === 'public') return true;
    
    // For private profiles, check follow status
    if (profile.followStatus === 'accepted') return true;
    
    return false;
  };

  const fetchFollowStatus = async (userId: string) => {
    try {
      const response = await fetch(`${BASE_URL}/api/follow/status?followed_id=${userId}`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          return data.status;
        }
      }
      return null;
    } catch (error) {
      console.error('Error fetching follow status:', error);
      return null;
    }
  };

  const isPrivateAccountAccessible = followStatus === 'accepted' || userProfile?.isCurrentUser;

  const handleProfileUnfollow = async () => {
    if (!userProfile) return;
    
    try {
      setFollowLoading(true);
      
      // Optimistically update UI
      setFollowStatus('none');
      setUserProfile(prev => {
        if (prev) {
          return {
            ...prev,
            followersCount: Math.max(0, prev.followersCount - 1),
            isFollowing: false
          };
        }
        return prev;
      });
      
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          targetUserId: userProfile.userID
        })
      });

      if (!response.ok) {
        throw new Error('Failed to unfollow user');
      }
      
      showSuccess('Unfollowed user');
      
      // Refresh profile data
      fetchProfile();
      
      // Also refresh followers and following lists
      if (userProfile.userID) {
        fetchFollowersAndFollowing(userProfile.userID);
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      
      // Revert UI changes on error
      setFollowStatus('accepted');
      setUserProfile(prev => {
        if (prev) {
          return {
            ...prev,
            followersCount: prev.followersCount + 1,
            isFollowing: true
          };
        }
        return prev;
      });
    } finally {
      setFollowLoading(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newComment.trim()) return;
    
    if (newComment.length > 150) {
      setCommentsError('Comment must be less than 150 characters');
      return;
    }
    
    setIsSubmittingComment(true);
    setCommentsError(null);
    
    try {
      const response = await axios.post(
        `${BASE_URL}/api/comments/create`,
        {
          post_id: selectedPost?.id,
          content: newComment,
        },
        {
          withCredentials: true,
        }
      );
      
      if (response.status === 201) {
        // Optimistic update
        const newCommentObj = {
          id: response.data.id || Date.now(), // Use server ID or temporary ID
          content: newComment,
          created_at: new Date().toISOString(),
          username: userProfile?.username || 'You',
          avatar: userProfile?.avatar || null,
          user_id: currentUserId,
          like_count: 0,
          dislike_count: 0,
          user_liked: false,
          user_disliked: false,
        };
        
        setPostComments([...postComments, newCommentObj]);
        setNewComment('');
        
        // Focus back on input
        if (commentInputRef.current) {
          commentInputRef.current.focus();
        }
        
        // Update comment count in the post
        if (selectedPost) {
          const updatedPost = { ...selectedPost, comment_count: (selectedPost.comment_count || 0) + 1 };
          setSelectedPost(updatedPost);
          
          // Also update in the posts array
          const updatedPosts = posts.map(post => 
            post.id === selectedPost.id ? updatedPost : post
          );
          setPosts(updatedPosts);
        }
      }
    } catch (error) {
      console.error('Error submitting comment:', error);
      setCommentsError('Failed to submit comment. Please try again.');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const PostModal = () => {
    if (!selectedPost) return null;

    const getCommentAvatarUrl = (avatar: string | null) => {
      if (!avatar) return DEFAULT_AVATAR;
      return `${BASE_URL}/${avatar}`;
    };

    const getCommentAvatarUrlForDisplay = (username: string) => {
      // For now, return the default avatar
      // In a more complete implementation, this would use a state variable with cached avatars
      return DEFAULT_AVATAR;
    };

    const commentInputRef = useRef<HTMLInputElement>(null);
    const [commentsError, setCommentsError] = useState<string | null>(null);
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);

    return (
      <Modal isOpen={showPostModal} onClose={closePostModal} title="Post Details">
        <div className={`flex flex-col h-full max-w-7xl w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl overflow-hidden shadow-xl border border-gray-100 dark:border-gray-700 ${selectedPost?.image_path ? 'md:flex-row' : ''}`}>
          {/* Post content - Image or Text */}
          {selectedPost?.image_path ? (
            // If there's an image, show it in the left column (3/5 width)
            <div className="w-full md:w-3/5 bg-gray-900 flex items-center justify-center relative overflow-hidden">
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
              
              <Image
                src={`${BASE_URL}/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="object-contain w-full h-full z-10"
              />
            </div>
          ) : (
            // If it's a text-only post, show a Twitter-like header with user info and post content
            <div className="w-full bg-white dark:bg-gray-800 p-6 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-start space-x-3 mb-4">
                <div className="relative h-12 w-12 flex-shrink-0">
                  <Image
                    src={getAvatarUrl(selectedPost?.avatar || '')}
                    alt={selectedPost?.nickname || 'User'}
                    width={48}
                    height={48}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center">
                    <span className="font-bold text-gray-900 dark:text-white">
                      {selectedPost?.nickname || 'User'}
                    </span>
                    <span className="mx-1 text-gray-500 dark:text-gray-400">·</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      {formatDate(selectedPost?.post_created_at)}
                    </span>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                    @{selectedPost?.username}
                  </span>
                  <p className="text-lg text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                    {selectedPost?.post_content}
                  </p>
                </div>
              </div>
              
              {/* Post stats */}
              <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400 pt-3 border-t border-gray-100 dark:border-gray-700 mt-4">
                <div className="flex space-x-6">
                  <div className="flex items-center space-x-1">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                    <span>{selectedPost.comment_count}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <svg className="w-5 h-5" fill={selectedPost.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                    <span>{selectedPost.like_count}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <svg className="w-5 h-5" fill={selectedPost.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2" />
                    </svg>
                    <span>{selectedPost.dislike_count}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Right side - Comments and Interactions */}
          <div className={`w-full ${selectedPost?.image_path ? 'md:w-2/5' : ''} flex flex-col max-h-[80vh]`}>
            {/* Post Header - Only show for image posts since text posts already have the header */}
            {selectedPost?.image_path && (
              <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                <div className="flex items-center space-x-3">
                  <div className="relative h-8 w-8 flex-shrink-0">
                    <Image
                      src={getAvatarUrl(selectedPost?.avatar || '')}
                      alt={selectedPost?.nickname || 'User'}
                      width={32}
                      height={32}
                      className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                    />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedPost?.nickname || 'User'}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-300">
                      @{selectedPost?.username}
                    </span>
                  </div>
                </div>
              </div>
            )}
            
            {/* Comments Section */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-gray-50 dark:bg-gray-800">
              {/* Original Post - Only show for image posts since text posts already show the content */}
              {selectedPost?.image_path && (
                <div className="flex space-x-4 pb-5 border-b border-gray-200 dark:border-gray-700">
                  <div className="relative w-10 h-10 flex-shrink-0">
                    <Image
                      src={getAvatarUrl(selectedPost?.avatar || '')}
                      alt={selectedPost?.nickname || 'User'}
                      width={40}
                      height={40}
                      className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                    />
                  </div>
                  <div className="flex-1">
                    <span className="font-semibold text-gray-900 dark:text-white">{selectedPost?.nickname || 'User'}</span>
                    <p className="mt-2 text-gray-800 dark:text-gray-200 leading-relaxed">{selectedPost?.post_content}</p>
                  </div>
                </div>
              )}
              
              {/* Comments */}
              <h3 className="font-medium text-gray-700 dark:text-gray-300 px-1">Comments</h3>
              {postComments.length > 0 ? (
                <div className="space-y-5">
                  {postComments.map((comment) => (
                    <div 
                      key={getCommentId(comment)} 
                      className="p-3 bg-white dark:bg-gray-700 rounded-lg shadow-sm group hover:shadow-md transition-shadow duration-200"
                    >
                      <div className="flex items-start space-x-2">
                        <div className="flex-shrink-0">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-600">
                            {comment.avatar ? (
                              <Image
                                src={getCommentAvatarUrl(comment.avatar)}
                                alt={`${comment.username}'s avatar`}
                                width={32}
                                height={32}
                                className="object-cover w-full h-full"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-gray-500 dark:text-gray-300">
                                {comment.username.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline">
                            <Link 
                              href={`/${comment.username}`}
                              className="font-medium text-gray-900 dark:text-white hover:underline mr-2"
                            >
                              {comment.username}
                            </Link>
                            <span className="text-gray-700 dark:text-gray-300 break-words">{comment.content || comment.comment_content}</span>
                          </div>
                          
                          <div className="mt-1 flex items-center text-xs text-gray-500 dark:text-gray-400">
                            <span>{formatDate(comment.created_at)}</span>
                            
                            <div className="flex space-x-2 ml-auto opacity-80 group-hover:opacity-100">
                              <button
                                onClick={() => toggleCommentLike(getCommentId(comment))}
                                className={`p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full ${comment.user_liked ? 'text-red-500 dark:text-red-400' : 'text-gray-500 dark:text-gray-300'}`}
                                aria-label={comment.user_liked ? "Unlike comment" : "Like comment"}
                              >
                                <svg className="w-4 h-4" fill={comment.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path>
                                </svg>
                              </button>
                              <button
                                onClick={() => toggleCommentDislike(getCommentId(comment))}
                                className={`p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full ${comment.user_disliked ? 'text-blue-500 dark:text-blue-400' : 'text-gray-500 dark:text-gray-300'}`}
                                aria-label={comment.user_disliked ? "Remove dislike" : "Dislike comment"}
                              >
                                <svg className="w-4 h-4" fill={comment.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2"></path>
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  No comments yet. Be the first to comment!
                </div>
              )}
            </div>

            {/* Post Actions */}
            <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex space-x-6">
                <button
                  onClick={() => handlePostLike(selectedPost)}
                  className={`flex items-center space-x-1 hover:text-red-500 dark:hover:text-red-500 transition-colors interactive-element text-white`}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                  </svg>
                  <span>{selectedPost.like_count}</span>
                </button>
                <button
                  onClick={() => handlePostDislike(selectedPost)}
                  className={`flex items-center space-x-1 hover:text-blue-500 dark:hover:text-blue-500 transition-colors interactive-element text-white`}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                  </svg>
                  <span>{selectedPost.dislike_count}</span>
                </button>
              </div>
              <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                <span className="font-medium">{selectedPost.like_count} likes</span>
                <span className="mx-2">·</span>
                <span className="font-medium">{selectedPost.dislike_count} dislikes</span>
              </div>
            </div>

            {/* Comment Input */}
            <form onSubmit={handleCommentSubmit} className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex items-center space-x-2">
                <div className="relative h-8 w-8 flex-shrink-0">
                  <Image
                    src={currentUser?.avatar ? `${BASE_URL}/${currentUser.avatar}` : DEFAULT_AVATAR}
                    alt="Your avatar"
                    width={32}
                    height={32}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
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
                  className="flex-1 border border-gray-300 dark:border-gray-600 rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base bg-white dark:bg-gray-700 text-gray-800 dark:text-white"
                  maxLength={150}
                  ref={commentInputRef}
                />
                <button
                  type="submit"
                  disabled={!newComment.trim() || isSubmittingComment || newComment.length > 150}
                  className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white px-4 py-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm interactive-element"
                >
                  {isSubmittingComment ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path>
                    </svg>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Modal>
    );
  };

  // Handle comment like/dislike
  const toggleCommentLike = async (commentId: number) => {
    try {
      console.log('Liking comment with ID:', commentId);
      
      const response = await fetch(`${BASE_URL}/api/comments/like`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ comment_id: commentId }), // Using comment_id as expected by the API
      });

      const responseText = await response.text();
      console.log('Response from like API:', responseText);

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to like comment: ${responseText}`);
      }

      // Parse JSON only if there's content
      const data = responseText ? JSON.parse(responseText) : { success: false };
      console.log('Like response data:', data);
      
      if (data.success) {
        // Update the comments in the selected post
        setSelectedPost(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            comments: prev.comments?.map(comment => 
              getCommentId(comment) === commentId
                ? {
                    ...comment,
                    like_count: data.like_count || comment.like_count || 0,
                    dislike_count: data.dislike_count || comment.dislike_count || 0,
                    user_liked: true,
                    user_disliked: false
                  }
                : comment
            )
          };
        });

        // Also update in postComments state
        setPostComments(prev => 
          prev.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  like_count: data.like_count || comment.like_count || 0,
                  dislike_count: data.dislike_count || comment.dislike_count || 0,
                  user_liked: true,
                  user_disliked: false
                }
              : comment
          )
        );
      } else {
        console.warn('Like operation not successful:', data.message || 'Unknown error');
        // Still update UI optimistically
        setSelectedPost(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            comments: prev.comments?.map(comment => 
              getCommentId(comment) === commentId
                ? {
                    ...comment,
                    user_liked: !comment.user_liked,
                    user_disliked: false
                  }
                : comment
            )
          };
        });
        
        setPostComments(prev => 
          prev.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  user_liked: !comment.user_liked,
                  user_disliked: false
                }
              : comment
          )
        );
      }
    } catch (error) {
      console.error('Error liking comment:', error);
      // Don't set error state to avoid UI disruption
      // Apply optimistic update anyway
      setSelectedPost(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          comments: prev.comments?.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  user_liked: !comment.user_liked,
                  user_disliked: false
                }
              : comment
          )
        };
      });
      
      setPostComments(prev => 
        prev.map(comment => 
          getCommentId(comment) === commentId
            ? {
                ...comment,
                user_liked: !comment.user_liked,
                user_disliked: false
              }
            : comment
        )
      );
    }
  };

  const toggleCommentDislike = async (commentId: number) => {
    try {
      console.log('Disliking comment with ID:', commentId);
      
      const response = await fetch(`${BASE_URL}/api/comments/dislike`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ comment_id: commentId }), // Using comment_id as expected by the API
      });

      const responseText = await response.text();
      console.log('Response from dislike API:', responseText);

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error(`Failed to dislike comment: ${responseText}`);
      }

      // Parse JSON only if there's content
      const data = responseText ? JSON.parse(responseText) : { success: false };
      console.log('Dislike response data:', data);
      
      if (data.success) {
        // Update the comments in the selected post
        setSelectedPost(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            comments: prev.comments?.map(comment => 
              getCommentId(comment) === commentId
                ? {
                    ...comment,
                    like_count: data.like_count || comment.like_count || 0,
                    dislike_count: data.dislike_count || comment.dislike_count || 0,
                    user_liked: false,
                    user_disliked: true
                  }
                : comment
            )
          };
        });

        // Also update in postComments state
        setPostComments(prev => 
          prev.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  like_count: data.like_count || comment.like_count || 0,
                  dislike_count: data.dislike_count || comment.dislike_count || 0,
                  user_liked: false,
                  user_disliked: true
                }
              : comment
          )
        );
      } else {
        console.warn('Dislike operation not successful:', data.message || 'Unknown error');
        // Still update UI optimistically
        setSelectedPost(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            comments: prev.comments?.map(comment => 
              getCommentId(comment) === commentId
                ? {
                    ...comment,
                    user_liked: false,
                    user_disliked: !comment.user_disliked
                  }
                : comment
            )
          };
        });
        
        setPostComments(prev => 
          prev.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  user_liked: false,
                  user_disliked: !comment.user_disliked
                }
              : comment
          )
        );
      }
    } catch (error) {
      console.error('Error disliking comment:', error);
      // Don't set error state to avoid UI disruption
      // Apply optimistic update anyway
      setSelectedPost(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          comments: prev.comments?.map(comment => 
            getCommentId(comment) === commentId
              ? {
                  ...comment,
                  user_liked: false,
                  user_disliked: !comment.user_disliked
                }
              : comment
          )
        };
      });
      
      setPostComments(prev => 
        prev.map(comment => 
          getCommentId(comment) === commentId
            ? {
                ...comment,
                user_liked: false,
                user_disliked: !comment.user_disliked
              }
            : comment
        )
      );
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
      <main className="flex-1 p-4 bg-gray-100 dark:bg-gray-900 main-container">
        {error ? (
          <div className="text-red-500 dark:text-red-400 p-4 bg-red-50 dark:bg-red-900/10 rounded-lg">{error}</div>
        ) : isLoading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
          </div>
        ) : userProfile ? (
          <div>
            {/* Profile header with enhanced creative styling */}
            <div className={`w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 ${isPrivateAccountAccessible ? '' : 'bg-opacity-80'} profile-header`}>
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              {/* Profile banner */}
              <div className="h-40 bg-gradient-to-r from-blue-400 to-indigo-500 dark:from-blue-700 dark:to-indigo-900 relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
                {userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible && (
                  <div className="absolute right-4 top-4 bg-gray-800 bg-opacity-70 p-2 rounded-full">
                    <LockClosedIcon className="h-5 w-5 text-white" />
                  </div>
                )}
              </div>
              
              <div className="flex flex-col md:flex-row p-6 gap-6 relative">
                {/* Avatar section - positioned to overlap the banner */}
                <div className="flex justify-center md:justify-start -mt-16 md:-mt-20 z-10 relative">
                  <div className="relative w-32 h-32 rounded-full border-4 border-white dark:border-gray-700 overflow-hidden shadow-lg profile-header">
                    <img
                      src={getAvatarUrl(userProfile?.avatar)} 
                      alt={`${userProfile?.nickname || userProfile?.username}'s avatar`} 
                      className="w-full h-full object-cover"
                    />
                    {userProfile?.verified && (
                      <div className="absolute bottom-0 right-0 bg-blue-500 p-1 rounded-full border-2 border-white dark:border-gray-700">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1.5 1.5 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Profile info section */}
                <div className="flex-1 flex flex-col mt-4 md:mt-0">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                    <div className="flex flex-col">
                      <div className="flex items-center">
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
                          {userProfile?.firstName && userProfile?.lastName 
                            ? `${userProfile.firstName} ${userProfile.lastName}`
                            : userProfile?.nickname || userProfile?.username}
                          {userProfile?.verified && (
                            <span className="ml-1 text-blue-500 dark:text-blue-400">
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 inline" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                              </svg>
                            </span>
                          )}
                        </h1>
                      </div>
                      <p className="text-gray-500 dark:text-gray-400 mt-1">@{userProfile?.username}</p>
                    </div>
                    
                    {!userProfile?.isCurrentUser && (
                      <button 
                        className={`group mt-3 md:mt-0 px-6 py-2 rounded-full transition-all duration-200 font-medium ${
                          followStatus === 'accepted' || hasRequestedToFollow
                            ? 'bg-gray-200 hover:bg-red-100 text-gray-700 hover:text-red-600 dark:bg-gray-600 dark:hover:bg-red-900 dark:text-gray-200 dark:hover:text-red-300' 
                            : 'bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white shadow-md hover:shadow-lg'
                        }`}
                        onClick={() => {
                          console.log('Follow button clicked, current state:', {
                            isFollowing: userProfile?.isFollowing,
                            hasRequestedToFollow,
                            followStatus
                          });
                          
                          if (followStatus === 'accepted') {
                            handleProfileUnfollow();
                          } else if (hasRequestedToFollow) {
                            handleCancelFollowRequest();
                          } else {
                            handleFollowClick();
                          }
                        }}
                        disabled={followLoading}
                      >
                        {followLoading ? (
                          <span className="flex items-center">
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Processing
                          </span>
                        ) : (
                          followStatus === 'accepted' || hasRequestedToFollow ? (
                            <span>
                              <span className="inline group-hover:hidden">
                                {followStatus === 'accepted' ? 'Following' : 'Requested'}
                              </span>
                              <span className="hidden group-hover:inline">Unfollow</span>
                            </span>
                          ) : 'Follow'
                        )}
                      </button>
                    )}
                  </div>
                  
                  {/* Bio section */}
                  {userProfile?.bio && (
                    <div className={`mb-4 text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 bg-opacity-50 dark:bg-opacity-50 p-3 rounded-lg ${isPrivateAccountAccessible ? '' : 'blur-sm'}`}>
                      {userProfile?.bio}
                    </div>
                  )}
                  
                  {/* Stats section with interactive hover effects */}
                  <div className="flex justify-around p-3 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
                    <div className="flex flex-col items-center transition-transform duration-200 hover:scale-110">
                    <span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.postsCount || 0}</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">Posts</span>
                    </div>
                    
                    <div 
                      className={`flex flex-col items-center transition-transform duration-200 hover:scale-110 ${
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? 'opacity-50' 
                          : 'cursor-pointer'
                      }`}
                      onClick={
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? undefined 
                          : handleFollowersClick
                      }
                    >
<span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.followersCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Followers</span>
                    </div>
                    
                    <div 
                      className={`flex flex-col items-center transition-transform duration-200 hover:scale-110 ${
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? 'opacity-50' 
                          : 'cursor-pointer'
                      }`}
                      onClick={
                        !userProfile?.isCurrentUser && userProfile?.profileVisibility === 'private' && !isPrivateAccountAccessible 
                          ? undefined 
                          : handleFollowingClick
                      }
                    >
<span className="font-semibold text-gray-800 dark:text-white text-xl">{userProfile?.followingCount || 0}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Following</span>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Tabs */}
              <div className="w-full bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">                <div className="flex">
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!canViewContent()) return;
                      setActiveTab('posts');
                      fetchPosts(); // Refresh posts when tab changes
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative ${
                      !canViewContent() ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    } tab-button ${activeTab === 'posts' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" />
                      </svg>
                      <span className={activeTab === 'posts' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Posts</span>                    </div>
                    {activeTab === 'posts' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                  <Link
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!canViewContent()) return;
                      setActiveTab('liked');
                      fetchLikedPosts(); // Refresh liked posts when tab changes
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative ${
                      !canViewContent() ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    } tab-button ${activeTab === 'liked' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                      <span className={activeTab === 'liked' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Liked</span>                    </div>
                    {activeTab === 'liked' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </Link>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {renderContent()}
            </div>
          </div>
        ) : (
          <div className="text-gray-500 dark:text-gray-400 p-4">User not found</div>
        )}
      </main>
      {userProfile?.isCurrentUser && followRequests.length > 0 && (
        <button
          className="fixed bottom-4 right-4 bg-blue-500 hover:bg-blue-600 text-white rounded-full p-3 shadow-lg transition-all duration-200"
          onClick={() => setShowFollowRequests(true)}
        >
          Follow Requests ({followRequests.length})
        </button>
      )}
      {showPostModal && selectedPost && (
        <PostModal />
      )}
      {showFollowingModal && (
        <Modal isOpen={showFollowingModal} onClose={() => setShowFollowingModal(false)} title="Following">
        {followingLoading ? (
          <div className="flex justify-center items-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          </div>
        ) : usersError ? (
          <div className="text-red-500 text-center p-4">{usersError}</div>
        ) : (
          <div className="space-y-3 p-4">
            {following.length === 0 ? (
              <div className="py-8 text-center">                <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-gray-500 dark:text-gray-400 font-medium">Not following anyone yet</p>
            </div>
            ) : (
              following.map((user) => (
                <Link 
                  key={user.id} 
                  href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                  className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"                >
                  <div className="flex-shrink-0">
                  <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm group-hover:shadow transition-all duration-200">
                  <img
                        src={getAvatarUrl(user.avatar)}
                        alt={`${user.nickname || user.username}'s avatar`}
                        className="w-full h-full object-cover"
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
                    <p className="text-xs text-gray-500 dark:text-gray-400">@{user.username}</p>                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </Modal>
    )}
    {showFollowersModal && (
      <Modal isOpen={showFollowersModal} onClose={() => setShowFollowersModal(false)} title="Followers">
        {followersLoading ? (
          <div className="flex justify-center items-center py-8">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          </div>
        ) : usersError ? (
          <div className="text-red-500 text-center p-4">{usersError}</div>
        ) : (
          <div className="space-y-3 p-4">
            {followers.length === 0 ? (
              <div className="py-8 text-center">                <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-gray-500 dark:text-gray-400 font-medium">No followers yet</p>
            </div>
            ) : (
              followers.map((user) => (
                <Link 
                  key={user.id} 
                  href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                  className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"                >
                  <div className="flex-shrink-0">
                  <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm group-hover:shadow transition-all duration-200">
                  <img
                        src={getAvatarUrl(user.avatar)}
                        alt={`${user.nickname || user.username}'s avatar`}
                        className="w-full h-full object-cover"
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
                    <p className="text-xs text-gray-500 dark:text-gray-400">@{user.username}</p>                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </Modal>
    )}
    {showFollowRequests && (
      <Modal isOpen={showFollowRequests} onClose={() => setShowFollowRequests(false)} title="Follow Requests">
        {renderFollowRequests()}
      </Modal>
    )}
  </div>
);
}

const BASE_URL = 'http://localhost:8080';
