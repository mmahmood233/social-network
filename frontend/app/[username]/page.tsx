'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams, redirect } from 'next/navigation';
import Image from 'next/image';
import styles from './username.module.css';
import Link from 'next/link';
import { showInfo, showSuccess, showError } from '../../utils/toast';
import axios from 'axios';
import { HomeIcon, MagnifyingGlassIcon, ChatBubbleLeftRightIcon, HeartIcon, PlusIcon, UserIcon, ArrowRightOnRectangleIcon, SunIcon, MoonIcon } from '@heroicons/react/24/outline';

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
  isFollowing?: boolean; // Add this property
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

const Modal = ({ isOpen, onClose, post, children, title }: { 
  isOpen: boolean; 
  onClose: () => void; 
  post?: Post | null;
  children: React.ReactNode;
  title?: string;
}) => {
  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          {title && <h2 className={styles.modalTitle}>{title}</h2>}
          <button className={styles.closeButton} onClick={onClose}>&times;</button>
        </div>
        <div className={styles.modalBody}>
          {post ? (
            <div className={styles.modalPostSection}>
              <div className={styles.modalImageContainer}>
                {post.image_path && (
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={600}
                    height={600}
                    className={styles.modalImage}
                  />
                )}
              </div>
              <div className={styles.modalPostContent}>
                <div className={styles.modalPostHeader}>
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname}
                    width={32}
                    height={32}
                    className={styles.modalAvatar}
                  />
                  <span className={styles.modalUsername}>{post.nickname}</span>
                </div>
                <div className={styles.modalPostText}>
                  {post.post_content}
                </div>
              </div>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
};

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";
  
const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it as is
  if (avatarPath.startsWith('http://') || avatarPath.startsWith('https://')) {
    return avatarPath;
  }
  
  // Remove any leading slash
  const cleanPath = avatarPath.startsWith('/') ? avatarPath.slice(1) : avatarPath;
  
  // If the path already includes 'uploads/avatars', don't add it again
  if (cleanPath.includes('uploads/avatars')) {
    return `http://localhost:8080/${cleanPath}`;
  }
  
  // Otherwise, add the full path
  return `http://localhost:8080/uploads/avatars/${cleanPath}`;
};

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams();
  const username = params.username as string;
  console.log('URL params:', params); // Debug log
  console.log('Username from URL:', username); // Debug log
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]); // Fix initialization of followers state variable
  const [following, setFollowing] = useState<User[]>([]); // Fix initialization of following state variable
  const [postsError, setPostsError] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentUserNickname, setCurrentUserNickname] = useState<string | null>(null);
  const [currentUserUsername, setCurrentUserUsername] = useState<string>('');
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
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [followLoading, setFollowLoading] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);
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
          setFollowStatus('accepted');
          setHasRequestedToFollow(false);
          showSuccess(`You are now following ${userProfile.username}`);
          
          // Immediately update the profile header with increased followers count
          setUserProfile(prevProfile => {
            if (prevProfile) {
              return {
                ...prevProfile,
                followersCount: prevProfile.followersCount + 1,
                isFollowing: true
              };
            }
            return prevProfile;
          });
          
          // Also refresh followers and following lists
          if (userProfile && userProfile.userID) {
            fetchFollowersAndFollowing(userProfile.userID);
          }
        } else if (data.content.status === 'none' || data.content.status === 'declined' || data.content.status === 'removed') {
          setFollowStatus('none');
          setHasRequestedToFollow(false);
          
          if (data.content.status === 'declined') {
            showSuccess(`${userProfile.username} declined your follow request`);
          } else if (data.content.status === 'removed') {
            showSuccess(`Your follow request to ${userProfile.username} was removed`);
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
          // Refresh follow requests
          fetchFollowRequests();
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
          }
          // Also refresh follow requests to remove any pending requests
          fetchFollowRequests();
        }
      }
      
      // If the current user accepted a follow request from the viewed profile
      if ((data.content.targetUserId === parseInt(currentUserId) && 
          data.content.followerUserId === parseInt(userProfile.userID) &&
          data.content.status === 'accepted') ||
          (data.content.toUser === currentUserUsername && 
           data.content.fromUser === userProfile.username &&
           data.content.status === 'accepted')) {
        showSuccess(`You accepted ${userProfile.username}'s follow request`);
        
        // Immediately update the following count for the viewed profile
        setUserProfile(prevProfile => {
          if (prevProfile) {
            return {
              ...prevProfile,
              followingCount: prevProfile.followingCount + 1
            };
          }
          return prevProfile;
        });
        
        // Also refresh followers and following lists
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
      }
    } else {
      console.log('Follow event is not relevant to current profile');
    }
  };

  useEffect(() => {
    const checkIfOwnProfile = async () => {
      try {
        // Check if user is logged in
        const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (!sessionResponse.ok) {
          console.error('Failed to check session');
          fetchProfile(); // Fall back to normal profile view
          return;
        }

        const sessionData = await sessionResponse.json();
        if (!sessionData.success || !sessionData.loggedIn) {
          console.error('Not logged in');
          fetchProfile(); // Fall back to normal profile view
          return;
        }
        
        setCurrentUserId(sessionData.userID);
        setCurrentUserUsername(sessionData.username); // Set the current user's username
        
        // Fetch profile by username to get the userID
        const profileResponse = await fetch(`${BASE_URL}/api/user/profile?username=${encodeURIComponent(username)}`, {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (!profileResponse.ok) {
          console.error('Failed to fetch profile');
          fetchProfile(); // Fall back to normal profile view
          return;
        }

        const profileData = await profileResponse.json();
        
        // Compare user IDs for more reliable identity verification
        if (profileData.success && String(profileData.profile.userID) === String(sessionData.userID)) {
          console.log('Current user is viewing their own profile, redirecting to /profile');
          setIsOwnProfile(true);
        } else {
          // Continue with normal profile view
          fetchProfile();
        }
      } catch (error) {
        console.error('Error checking if own profile:', error);
        // Continue with normal profile view on error
        fetchProfile();
      }
    };

    checkIfOwnProfile();
  }, [username, router]);

  useEffect(() => {
    if (!userProfile) return;

    // Use a ref to track if this is mounted
    let isMounted = true;
    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout;
    let pingInterval: NodeJS.Timeout;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;

    const cleanup = () => {
      clearTimeout(reconnectTimeout);
      clearInterval(pingInterval);
      if (ws) {
        // Remove all listeners to prevent memory leaks
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
        ws = null;
      }
    };

    const connect = () => {
      // Clean up any existing connection first
      cleanup();

      // Don't try to reconnect if component is unmounted
      if (!isMounted) return;

      // Implement exponential backoff
      const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
      
      if (reconnectAttempts >= maxReconnectAttempts) {
        console.log('Max reconnection attempts reached');
        if (isMounted) {
          isConnectedRef.current = false;
        }
        return;
      }

      try {
        // Track connection start time
        const connectionStartTime = Date.now();
        console.log('Starting WebSocket connection...');
        
        // Use the general WebSocket endpoint that works in the profile page
        const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
        ws = new WebSocket(`${WS_URL}/ws`);
        
        // Add connection timeout
        const connectionTimeout = setTimeout(() => {
          if (ws && ws.readyState !== WebSocket.OPEN) {
            console.log('WebSocket connection attempt timed out after 5 seconds');
            ws.close();
            
            // Try to reconnect
            if (reconnectAttempts < maxReconnectAttempts && isMounted) {
              reconnectAttempts++;
              reconnectTimeout = setTimeout(() => {
                connect();
              }, backoffTime);
            }
          }
        }, 5000); // 5 second timeout

        ws.onopen = () => {
          // Clear the connection timeout
          clearTimeout(connectionTimeout);
          
          console.log(`WebSocket connection established in ${Date.now() - connectionStartTime}ms`);
          if (isMounted) {
            isConnectedRef.current = true;
          }
          reconnectAttempts = 0; // Reset attempts on successful connection
          // let ws: WebSocket

          // Send user identification to help server route messages correctly
          if (ws && ws.readyState === WebSocket.OPEN && currentUserId) {
            const payload = {
              type: 'identify',
              content: {
                userId: currentUserId,
                page: 'userProfile'
              } as any
            };
            
            // Only add these properties if userProfile exists
            if (userProfile) {
              payload.content.viewedProfileId = userProfile.userID;
              payload.content.username = userProfile.username;
            }
            
            ws.send(JSON.stringify(payload));
          }
          
          // Start sending pings every 30 seconds
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'heartbeat' }));
            }
          }, 30000);
        };

        ws.onmessage = (event) => {
          try {
            console.log('WebSocket message received:', event.data);
            const data = JSON.parse(event.data);
            
            // Skip processing if it's a pong message (already handled in the connection effect)
            if (event.data === 'pong' || (typeof event.data === 'string' && event.data.includes('pong'))) {
              console.log('Received pong from server');
              return;
            }
            
            if (data.type === 'notification') {
              handleNotification(data);
            } else if (data.type === 'profile') {
              handleProfileEvent(data);
            } else if (data.type === 'post') {
              handlePostEvent(data);
            } else if (data.type === 'follow') {
              handleFollowEvent(data);
            } else if (data.type === 'pong') {
              console.log('Received pong from server');
            } else {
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

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          if (isMounted) {
            isConnectedRef.current = false;
          }
        };

        ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event.code);
          if (isMounted) {
            isConnectedRef.current = false;
          }
          clearInterval(pingInterval);
          
          // Only attempt to reconnect if we haven't reached max attempts and component is still mounted
          if (reconnectAttempts < maxReconnectAttempts && isMounted) {
            reconnectAttempts++;
            console.log(`Attempting to reconnect (${reconnectAttempts}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
            
            reconnectTimeout = setTimeout(() => {
              connect();
            }, backoffTime);
          }
        };

        // setSocket(ws);
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        if (reconnectAttempts < maxReconnectAttempts && isMounted) {
          reconnectAttempts++;
          reconnectTimeout = setTimeout(() => {
            connect();
          }, backoffTime);
        }
      }
    };

    // Connect to WebSocket
    connect();

    // Clean up on unmount
    return () => {
      isMounted = false;
      cleanup();
    };
  }, [userProfile?.username]);

  useEffect(() => {
    if (!userProfile) return;

    // Use a ref to track if this is mounted
    let isMounted = true;
    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout;
    let pingInterval: NodeJS.Timeout;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;

    const cleanup = () => {
      clearTimeout(reconnectTimeout);
      clearInterval(pingInterval);
      if (ws) {
        // Remove all listeners to prevent memory leaks
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
        ws = null;
      }
    };

    const connect = () => {
      // Clean up any existing connection first
      cleanup();

      // Don't try to reconnect if component is unmounted
      if (!isMounted) return;

      // Implement exponential backoff
      const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
      
      if (reconnectAttempts >= maxReconnectAttempts) {
        console.log('Max reconnection attempts reached');
        if (isMounted) {
          isConnectedRef.current = false;
        }
        return;
      }

      try {
        // Track connection start time
        const connectionStartTime = Date.now();
        console.log('Starting WebSocket connection...');
        
        // Use the general WebSocket endpoint that works in the profile page
        const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
        ws = new WebSocket(`${WS_URL}/ws`);
        
        // Add connection timeout
        const connectionTimeout = setTimeout(() => {
          if (ws && ws.readyState !== WebSocket.OPEN) {
            console.log('WebSocket connection attempt timed out after 5 seconds');
            ws.close();
            
            // Try to reconnect
            if (reconnectAttempts < maxReconnectAttempts && isMounted) {
              reconnectAttempts++;
              reconnectTimeout = setTimeout(() => {
                connect();
              }, backoffTime);
            }
          }
        }, 5000); // 5 second timeout

        ws.onopen = () => {
          // Clear the connection timeout
          clearTimeout(connectionTimeout);
          
          console.log(`WebSocket connection established in ${Date.now() - connectionStartTime}ms`);
          if (isMounted) {
            isConnectedRef.current = true;
          }
          reconnectAttempts = 0; // Reset attempts on successful connection
          
          // Send user identification to help server route messages correctly
          if (ws && ws.readyState === WebSocket.OPEN && currentUserId) {
            const payload = {
              type: 'identify',
              content: {
                userId: currentUserId,
                page: 'userProfile'
              } as any
            };
            
            // Only add these properties if userProfile exists
            if (userProfile) {
              payload.content.viewedProfileId = userProfile.userID;
              payload.content.username = userProfile.username;
            }
            
            ws.send(JSON.stringify(payload));
          }
          
          // Start sending pings every 30 seconds
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'heartbeat' }));
            }
          }, 30000);
        };

        ws.onmessage = (event) => {
          try {
            console.log('WebSocket message received:', event.data);
            const data = JSON.parse(event.data);
            
            // Skip processing if it's a pong message (already handled in the connection effect)
            if (event.data === 'pong' || (typeof event.data === 'string' && event.data.includes('pong'))) {
              console.log('Received pong from server');
              return;
            }
            
            if (data.type === 'notification') {
              handleNotification(data);
            } else if (data.type === 'profile') {
              handleProfileEvent(data);
            } else if (data.type === 'post') {
              handlePostEvent(data);
            } else if (data.type === 'follow') {
              handleFollowEvent(data);
            } else if (data.type === 'pong') {
              console.log('Received pong from server');
            } else {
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

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          if (isMounted) {
            isConnectedRef.current = false;
          }
        };

        ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event.code);
          if (isMounted) {
            isConnectedRef.current = false;
          }
          clearInterval(pingInterval);
          
          // Only attempt to reconnect if we haven't reached max attempts and component is still mounted
          if (reconnectAttempts < maxReconnectAttempts && isMounted) {
            reconnectAttempts++;
            console.log(`Attempting to reconnect (${reconnectAttempts}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
            
            reconnectTimeout = setTimeout(() => {
              connect();
            }, backoffTime);
          }
        };

        // setSocket(ws);
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        if (reconnectAttempts < maxReconnectAttempts && isMounted) {
          reconnectAttempts++;
          reconnectTimeout = setTimeout(() => {
            connect();
          }, backoffTime);
        }
      }
    };

    // Initial connection
    connect();

    // Cleanup function
    return () => {
      console.log('Cleaning up WebSocket connection');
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
  }, [userProfile?.username]); // Only reconnect if the username changes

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
      setCurrentUserUsername(sessionData.username); // Set the current user's username
      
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
          isFollowing: data.profile.isFollowing || false // Ensure this has a default value
        });
        setIsOwnProfile(isCurrentUser);
        
        // Check if the current user is following this profile
        if (!isCurrentUser) {
          try {
            // Check follow status separately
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
                setUserProfile(prev => ({
                  ...prev!,
                  isFollowing: true
                }));
              } else if (followData.status === 'pending') {
                setFollowStatus('pending');
                setHasRequestedToFollow(true);
                setUserProfile(prev => ({
                  ...prev!,
                  isFollowing: false
                }));
              } else {
                setFollowStatus('none');
                setUserProfile(prev => ({
                  ...prev!,
                  isFollowing: false
                }));
              }
            } else {
              console.error('Failed to fetch follow status');
              setFollowStatus('none');
              setUserProfile(prev => ({
                ...prev!,
                isFollowing: false
              }));
            }
          } catch (error) {
            console.error('Error fetching follow status:', error);
            setFollowStatus('none');
            setUserProfile(prev => ({
              ...prev!,
              isFollowing: false
            }));
          }
        }
        
        // If this is the current user's profile, redirect to /profile
        if (isCurrentUser) {
          console.log('Current user is viewing their own profile');
          setIsOwnProfile(true);
          // We don't need to redirect here since we're already handling it in the useEffect
        }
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

  const fetchFollowRequests = async () => {
    if (!userProfile) return;
    
    try {
      const response = await fetch(`${BASE_URL}/api/follow-requests?userId=${userProfile.userID}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch follow requests');
      }
      
      const data = await response.json();
      
      if (data.success && Array.isArray(data.requests)) {
        console.log('Follow requests fetched:', data.requests);
        
        // Create notification objects from follow requests if they don't exist
        const followRequestNotifications = data.requests.map((request: any) => ({
          id: request.id,
          type: 'follow_request',
          sender_id: request.follower_id,
          user_id: userProfile.userID,
          message: `${request.nickname} wants to follow you`,
          created_at: request.created_at,
          read: false,
          sender: {
            username: request.nickname,
            avatar: request.avatar
          }
        }));
        
        // Update the notifications state with these follow requests
        setFollowRequests(data.requests || []);
        
        // If we have follow requests but no notifications for them, update the UI
        if (followRequestNotifications.length > 0) {
          // Add these to the notification counts
          setNotificationCounts((prev) => ({
            ...prev,
            followRequests: followRequestNotifications.length
          }));
        }
      } else {
        console.error('Invalid response format for follow requests:', data);
        setFollowRequests([]);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        showError('Unable to connect to server. Please check if the server is running.');
      } else {
        showError('Failed to fetch follow requests');
      }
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
      fetchPosts();
    }
  }, [userProfile?.userID]);

  useEffect(() => {
    if (isOwnProfile) {
      console.log('Redirecting to /profile page');
      window.location.href = '/profile';
    }
  }, [isOwnProfile]);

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
    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout;
    let pingInterval: NodeJS.Timeout;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;

    const cleanup = () => {
      clearTimeout(reconnectTimeout);
      clearInterval(pingInterval);
      if (ws) {
        // Remove all listeners to prevent memory leaks
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
        ws = null;
      }
    };

    const connect = () => {
      // Clean up any existing connection first
      cleanup();

      // Don't try to reconnect if component is unmounted
      if (!isMounted) return;

      // Implement exponential backoff
      const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
      
      if (reconnectAttempts >= maxReconnectAttempts) {
        console.log('Max reconnection attempts reached');
        if (isMounted) {
          isConnectedRef.current = false;
        }
        return;
      }

      try {
        // Track connection start time
        const connectionStartTime = Date.now();
        console.log('Starting WebSocket connection...');
        
        // Use the general WebSocket endpoint that works in the profile page
        const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';
        ws = new WebSocket(`${WS_URL}/ws`);
        
        // Add connection timeout
        const connectionTimeout = setTimeout(() => {
          if (ws && ws.readyState !== WebSocket.OPEN) {
            console.log('WebSocket connection attempt timed out after 5 seconds');
            ws.close();
            
            // Try to reconnect
            if (reconnectAttempts < maxReconnectAttempts && isMounted) {
              reconnectAttempts++;
              reconnectTimeout = setTimeout(() => {
                connect();
              }, backoffTime);
            }
          }
        }, 5000); // 5 second timeout

        ws.onopen = () => {
          // Clear the connection timeout
          clearTimeout(connectionTimeout);
          
          console.log(`WebSocket connection established in ${Date.now() - connectionStartTime}ms`);
          if (isMounted) {
            isConnectedRef.current = true;
          }
          reconnectAttempts = 0; // Reset attempts on successful connection
          
          // Send user identification to help server route messages correctly
          if (ws && ws.readyState === WebSocket.OPEN && currentUserId) {
            const payload = {
              type: 'identify',
              content: {
                userId: currentUserId,
                page: 'userProfile'
              } as any
            };
            
            // Only add these properties if userProfile exists
            if (userProfile) {
              payload.content.viewedProfileId = userProfile.userID;
              payload.content.username = userProfile.username;
            }
            
            ws.send(JSON.stringify(payload));
          }
          
          // Start sending pings every 30 seconds
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'heartbeat' }));
            }
          }, 30000);
        };

        ws.onmessage = (event) => {
          try {
            console.log('WebSocket message received:', event.data);
            const data = JSON.parse(event.data);
            
            // Skip processing if it's a pong message (already handled in the connection effect)
            if (event.data === 'pong' || (typeof event.data === 'string' && event.data.includes('pong'))) {
              console.log('Received pong from server');
              return;
            }
            
            if (data.type === 'notification') {
              handleNotification(data);
            } else if (data.type === 'profile') {
              handleProfileEvent(data);
            } else if (data.type === 'post') {
              handlePostEvent(data);
            } else if (data.type === 'follow') {
              handleFollowEvent(data);
            } else if (data.type === 'pong') {
              console.log('Received pong from server');
            } else {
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

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          if (isMounted) {
            isConnectedRef.current = false;
          }
        };

        ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event.code);
          if (isMounted) {
            isConnectedRef.current = false;
          }
          clearInterval(pingInterval);
          
          // Only attempt to reconnect if we haven't reached max attempts and component is still mounted
          if (reconnectAttempts < maxReconnectAttempts && isMounted) {
            reconnectAttempts++;
            console.log(`Attempting to reconnect (${reconnectAttempts}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
            
            reconnectTimeout = setTimeout(() => {
              connect();
            }, backoffTime);
          }
        };

        // setSocket(ws);
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        if (reconnectAttempts < maxReconnectAttempts && isMounted) {
          reconnectAttempts++;
          reconnectTimeout = setTimeout(() => {
            connect();
          }, backoffTime);
        }
      }
    };

    // Connect to WebSocket
    connect();

    // Clean up on unmount
    return () => {
      isMounted = false;
      cleanup();
    };
  }, [userProfile?.username]); // Only reconnect if the username changes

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

      console.log('Fetching posts for user ID:', userProfile.userID);
      const response = await fetch(`${BASE_URL}/api/user/posts?userId=${userProfile.userID}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch posts');
      }

      const data = await response.json();
      console.log('Posts data:', data);
      
      if (data.success) {
        setPosts(data.posts || []);
      } else {
        setPostsError(data.error || 'Failed to fetch posts');
      }
    } catch (error) {
      console.error('Error fetching posts:', error);
      setPostsError('Failed to fetch posts');
    }
  };

  const fetchFollowersAndFollowing = async (userId: string) => {
    try {
      console.log('Fetching followers and following for user ID:', userId);
      
      // Check if this is a private profile and we're not following
      if (userProfile && 
          userProfile.profileVisibility === 'private' && 
          !userProfile.isCurrentUser && 
          followStatus !== 'accepted') {
        console.log('Cannot fetch followers/following for private profile');
        // Remove the error message that was causing issues
        // setError('Cannot view followers and following for private profiles');
        setFollowers([]);
        setFollowing([]);
        return;
      }
      
      // Ensure userId is a number for the API
      const numericUserId = parseInt(userId, 10);
      if (isNaN(numericUserId)) {
        console.error('Invalid user ID format:', userId);
        setError('Invalid user ID format');
        return;
      }
      
      // Fetch followers
      const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${numericUserId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      // Fetch following
      const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${numericUserId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!followersResponse.ok) {
        console.error('Failed to fetch followers:', followersResponse.status, followersResponse.statusText);
        
        // Handle 403 Forbidden specifically
        if (followersResponse.status === 403) {
          setError('You do not have permission to view followers');
          setFollowers([]);
        } else {
          setError('Failed to fetch followers');
        }
        return;
      }
      
      if (!followingResponse.ok) {
        console.error('Failed to fetch following:', followingResponse.status, followingResponse.statusText);
        
        // Handle 403 Forbidden specifically
        if (followingResponse.status === 403) {
          setError('You do not have permission to view following');
          setFollowing([]);
        } else {
          setError('Failed to fetch following');
        }
        return;
      }
      
      // Process followers data
      let followersData: ApiFollowersResponse = { success: false, users: [] };
      try {
        followersData = await followersResponse.json();
        console.log('Raw followers data:', followersData);
      } catch (error) {
        console.error('Error parsing followers response:', error);
        setError('Error processing followers data');
        return;
      }
      
      // Process following data
      let followingData: ApiFollowersResponse = { success: false, users: [] };
      try {
        followingData = await followingResponse.json();
        console.log('Raw following data:', followingData);
      } catch (error) {
        console.error('Error parsing following response:', error);
        setError('Error processing following data');
        return;
      }
      
      // Clear error message if successful
      setError('');
      
      // Process followers data to ensure it has the right format
      const processedFollowers = (followersData.users || []).map((user: ApiUserResponse) => {
        // Convert IDs to strings for consistent comparison
        const userId = String(user.id);
        const currentId = String(currentUserId);
        
        return {
          id: user.id,
          username: user.username || '',
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          nickname: user.nickname || user.username || '',
          avatar: user.avatar || '',
          isCurrentUser: userId === currentId,
          isFollowing: Boolean(user.isFollowing)
        };
      });
      
      // Process following data to ensure it has the right format
      const processedFollowing = (followingData.users || []).map((user: ApiUserResponse) => {
        // Convert IDs to strings for consistent comparison
        const userId = String(user.id);
        const currentId = String(currentUserId);
        
        return {
          id: user.id,
          username: user.username || '',
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          nickname: user.nickname || user.username || '',
          avatar: user.avatar || '',
          isCurrentUser: userId === currentId,
          isFollowing: true // Users in the following list are being followed by definition
        };
      });
      
      setFollowers(processedFollowers);
      setFollowing(processedFollowing);
      
    } catch (error) {
      console.error('Error fetching followers and following:', error);
      setError('Failed to fetch followers and following');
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
      const action = isLiked ? 'unlike' : 'like';
      
      const response = await fetch(`${BASE_URL}/api/posts/${action}/${postId}`, {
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
    
    // Store the original state to revert if needed
    const originalFollowStatus = followStatus;
    const originalIsFollowing = userProfile?.isFollowing || false;
    
    try {
      console.log('Following user with ID:', userProfile?.userID);
      
      // Optimistically update UI state regardless of server response
      if (userProfile?.profileVisibility === 'private') {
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
      
      try {
        const response = await fetch(`${BASE_URL}/api/follow`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ targetUserId: userProfile?.userID })
        });

        const data = await response.json();
        
        if (!response.ok) {
          // Log the error but don't revert UI changes for 400 errors (likely already following)
          if (response.status === 400 && data.error?.includes("Already following")) {
            console.log("Already following user, keeping UI state as is");
            showSuccess("You're already following this user");
            return; // Exit early without reverting UI
          }
          
          // For other errors, revert the UI changes
          throw new Error(data.error || 'Failed to follow user');
        }

        if (data.success) {
          if (userProfile?.profileVisibility === 'private') {
            showSuccess('Follow request sent');
          } else {
            showSuccess('Following user');
            
            // Also refresh followers and following lists
            if (userProfile && userProfile.userID) {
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
          
          // For other errors, revert the UI changes
          throw new Error(data.error || 'Failed to follow user');
        }
      } catch (error) {
        // For server errors, don't revert UI - keep the optimistic update
        console.error('Server error following user:', error);
        
        // Don't show error toast for server errors - keep the UI updated as if it succeeded
        showSuccess("Follow action processed locally");
      }
    } catch (error) {
      console.error('Error following user:', error);
      // Don't revert UI changes or show error toast - keep the optimistic update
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
      <div className={styles.userListContainer}>
        <h2 className={styles.modalTitle}>{title}</h2>
        <div className={styles.userList}>
          {users.map((user: User) => (
            <Link 
              key={user.id} 
              href="/profile"
              className={styles.userItem}
              onClick={() => {
                console.log("User clicked:", user);
                console.log("Is current user?", user.isCurrentUser);
                console.log("Navigating to:", '/profile');
                showFollowersModal ? setShowFollowersModal(false) : setShowFollowingModal(false);
              }}
            >
              <div className={styles.userInfo}>
                <Image
                  src={getAvatarUrl(user.avatar)}
                  alt={user.nickname}
                  width={44}
                  height={44}
                  className={styles.avatar}
                />
                <div className={styles.userTextInfo}>
                  {(user.firstName || user.lastName) && (
                    <span className={styles.userFullName}>
                      {[user.firstName, user.lastName].filter(Boolean).join(' ')}
                    </span>
                  )}
                  <span className={styles.userNickname}>@{user.username}</span>
                  <span className={styles.userName}>{user.nickname}</span>
                </div>
              </div>
            </Link>
          ))}
          {users.length === 0 && (
            <div className={styles.noUsers}>
              No {showFollowersModal ? 'followers' : 'following'} yet
            </div>
          )}
        </div>
      </div>
    );
  };

  const handlePostLike = async (post: Post) => {
    if (!post) return;
    await handleLike(post.post_id, post.user_liked);
  };

  const handlePostDislike = async (post: Post) => {
    if (!post) return;
    await handleLike(post.post_id, post.user_disliked);
  };

  const handleLikeDislike = async (postId: number, action: string) => {
    try {
      const response = await fetch(`${BASE_URL}/api/posts/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ postId }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }

      const data = await response.json();

      // Update the comments in the selected post
      setSelectedPost(prev => ({
        ...prev!,
        comments: prev!.comments?.map(comment => 
          comment.id === postId
            ? {
                ...comment,
                like_count: data.like_count,
                dislike_count: data.dislike_count,
                user_liked: action === 'like',
                user_disliked: action === 'dislike'
              }
            : comment
        )
      }));

      // Update the comments in the main posts list
      setPosts(prevPosts => 
        prevPosts.map(post => 
          post.post_id === selectedPost?.post_id
            ? {
                ...post,
                comments: post.comments?.map(comment =>
                  comment.id === postId
                    ? {
                        ...comment,
                        like_count: data.like_count,
                        dislike_count: data.dislike_count,
                        user_liked: action === 'like',
                        user_disliked: action === 'dislike'
                      }
                    : comment
                )
              }
            : post
        )
      );

    } catch (error) {
      console.error('Error updating like/dislike:', error);
      showError('Failed to update like/dislike');
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return <div className="flex justify-center p-8">Loading...</div>;
    }

    if (userProfile?.profileVisibility === 'private' && !isOwnProfile && followStatus !== 'accepted') {
      return (
        <div className="flex flex-col items-center justify-center p-8">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-12 w-12 text-gray-400 mb-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2m0-2h2a2 2 0 012 2v-6a2 2 0 00-2-2h-2m0 0l4-4m4 4l-4 4"
            />
          </svg>
          <h3 className="text-xl font-semibold mb-2">This Account is Private</h3>
          <p className="text-gray-500 text-center">
            Follow this account to see their photos and videos.
          </p>
        </div>
      );
    }

    const postsToDisplay = activeTab === 'liked' ? likedPosts : posts;

    if (postsToDisplay.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center p-8">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-12 w-12 text-gray-400 mb-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L12 20.364l7.682-7.682a2 2 0 00-6.364-6.364L12 7.636l-1.318-1.318a2 2 0 00-6.364 0z" />
          </svg>
          <h3 className="text-xl font-semibold mb-2">No Posts Yet</h3>
          <p className="text-gray-500">
            {activeTab === 'liked'
              ? "This user hasn't liked any posts yet."
              : isOwnProfile
              ? "When you share photos, they'll appear here."
              : "This user hasn't posted anything yet."}
          </p>
        </div>
      );
    }

    return (
      <div className={`${styles.contentArea} dark:bg-[var(--color-bg-secondary)] bg-white rounded-lg p-6`}>
        <div className={`${styles.postsGrid} max-w-4xl mx-auto flex flex-col gap-5 p-4`}>
          {postsToDisplay.map((post) => (
            <div 
              key={post.post_id} 
              className={`${styles.postCard} dark:bg-[var(--color-card-bg)] bg-white rounded-lg p-5 shadow-md hover:shadow-lg transition-all duration-300 hover:-translate-y-1 border border-[rgba(0,149,246,0.05)] relative overflow-hidden before:content-[''] before:absolute before:top-0 before:left-0 before:w-1 before:h-full before:bg-gradient-to-b before:from-[#0095f6] before:to-[#5851DB] before:opacity-0 hover:before:opacity-100 before:transition-opacity before:duration-300`}
              onClick={() => handlePostClick(post)}
            >
              <div className={styles.postHeader}>
                <Image
                  src={getAvatarUrl(post.avatar)}
                  alt={post.nickname}
                  width={40}
                  height={40}
                  className={styles.postAvatar}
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
          {postsToDisplay.length === 0 && (
            <div className={styles.noPosts}>
              No posts yet
            </div>
          )}
        </div>
      </div>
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

  const renderFollowButton = () => {
    if (isOwnProfile) return null;

    // Use both followStatus and userProfile.isFollowing to determine button state
    const isFollowing = followStatus === 'accepted' || userProfile?.isFollowing === true;
    const isPending = followStatus === 'pending';

    console.log('Current follow status:', { followStatus, isFollowing: userProfile?.isFollowing, combinedStatus: isFollowing });

    return (
      <button
        className={`${styles.followButton} ${isFollowing ? styles.following : ''} ${isPending ? styles.pending : ''}`}
        onClick={isFollowing ? handleProfileUnfollow : isPending ? handleCancelFollowRequest : handleFollowClick}
        disabled={followLoading}
      >
        {followLoading ? (
          <span>Loading...</span>
        ) : isFollowing ? (
          <>
            <span className={styles.followText}>Following</span>
            <span className={styles.unfollowText}>Unfollow</span>
          </>
        ) : isPending ? (
          <span>Requested</span>
        ) : (
          <span>Follow</span>
        )}
      </button>
    );
  };

  const handleClosePostModal = () => {
    setSelectedPost(null);
    setShowPostModal(false);
    setNewComment('');
  };

  const PostModal = () => {
    if (!selectedPost) return null;

    return (
      <Modal isOpen={showPostModal} onClose={handleClosePostModal}>
        <div className="flex h-[80vh] max-w-5xl bg-white rounded-lg overflow-hidden dark:bg-[var(--color-card-bg)]">
          {/* Left side - Post Image */}
          <div className="w-[60%] bg-black flex items-center justify-center">
            {selectedPost.image_path ? (
              <Image
                src={`http://localhost:8080/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="object-contain w-full h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white">
                {selectedPost.post_content}
              </div>
            )}
          </div>

          {/* Right side - Comments and Interactions */}
          <div className="w-[40%] flex flex-col">
            {/* Post Header */}
            <div className="p-4 border-b flex items-center space-x-3">
              <Image
                src={getAvatarUrl(selectedPost.avatar)}
                alt={selectedPost.nickname}
                width={32}
                height={32}
                className="rounded-full"
              />
              <div>
                <Link href="/profile" className="font-semibold hover:underline">
                  {selectedPost.username}
                </Link>
                <div className="text-sm text-gray-500">
                  {selectedPost.nickname}
                </div>
              </div>
            </div>

            {/* Comments Section */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Original Post */}
              <div className="flex space-x-3">
                <Image
                  src={getAvatarUrl(selectedPost.avatar)}
                  alt={selectedPost.nickname}
                  width={32}
                  height={32}
                  className="rounded-full"
                />
                <div className="flex-1">
                  <span className="font-semibold">{selectedPost.username}</span>
                  <span className="ml-2">{selectedPost.post_content}</span>
                  <div className="text-xs text-gray-500 mt-1">
                    {new Date(selectedPost.post_created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
              {/* Comments */}
              {selectedPost.comments?.map((comment) => (
                <div key={comment.id} className="flex space-x-3">
                  <Image
                    src={getAvatarUrl('')}
                    alt={comment.username}
                    width={32}
                    height={32}
                    className="rounded-full"
                  />
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-semibold">{comment.username}</span>
                        <span className="ml-2">{comment.content}</span>
                        <div className="text-xs text-gray-500 mt-1">
                          {new Date(comment.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleCommentLike(comment.id, !comment.user_liked)}
                          className={`p-1 hover:bg-gray-100 rounded ${comment.user_liked ? 'text-red-500' : 'text-gray-500'}`}
                        >
                          <svg className="w-4 h-4" fill={comment.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                          </svg>
                          <span className="text-xs">{comment.like_count || 0}</span>
                        </button>
                        <button
                          onClick={() => handleCommentLike(comment.id, false)}
                          className={`p-1 hover:bg-gray-100 rounded ${comment.user_disliked ? 'text-blue-500' : 'text-gray-500'}`}
                        >
                          <svg className="w-4 h-4" fill={comment.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                          </svg>
                          <span className="text-xs">{comment.dislike_count || 0}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Post Actions */}
            <div className="p-4 border-t border-b">
              <div className="flex space-x-4">
                <button
                  onClick={() => handlePostLike(selectedPost)}
                  className={`hover:text-red-500 ${selectedPost.user_liked ? 'text-red-500' : ''}`}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </button>
                <button
                  onClick={() => handlePostDislike(selectedPost)}
                  className={`hover:text-blue-500 ${selectedPost.user_disliked ? 'text-blue-500' : ''}`}
                >
                  <svg className="w-6 h-6" fill={selectedPost.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                  </svg>
                </button>
              </div>
              <div className="mt-2">
                <span className="font-semibold">{selectedPost.like_count} likes</span>
                <span className="mx-2">·</span>
                <span className="font-semibold">{selectedPost.dislike_count} dislikes</span>
                <span className="mx-2">·</span>
                <span className="font-semibold">{selectedPost.comment_count || 0} comments</span>
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {new Date(selectedPost.post_created_at).toLocaleDateString()}
              </div>
            </div>

            {/* Comment Input */}
            <form onSubmit={handleCommentSubmit} className="p-4">
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 border rounded-full px-4 py-2 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={!newComment.trim()}
                  className="text-blue-500 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Post
                </button>
              </div>
            </form>
          </div>
        </div>
      </Modal>
    );
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !newComment.trim() || isSubmittingComment) return;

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
          content: newComment.trim()
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to create comment');
      }

      const data = await response.json();
      if (data.success) {
        // Add the new comment to the list
        setPostComments([data.comment, ...postComments]);
        // Clear the input
        setNewComment('');
        // Update comment count in the selected post
        setSelectedPost(prev => {
          if (!prev) return null;
          return {
            ...prev,
            comment_count: prev.comment_count + 1
          };
        });
        // Refresh posts to update the grid view
        fetchPosts();
      }
    } catch (error) {
      console.error('Error creating comment:', error);
      showError('Failed to create comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleProfileFollow = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!userProfile?.userID) return;
    
    try {
      setFollowLoading(true);
      setFollowError(null);
      
      // Optimistically update UI state
      setUserProfile(prev => {
        if (!prev) return null;
        return {
          ...prev,
          isFollowing: true,
          followersCount: prev.followersCount + 1
        };
      });

      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          targetUserId: userProfile.userID
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Revert optimistic update on failure
        setUserProfile(prev => {
          if (!prev) return null;
          return {
            ...prev,
            isFollowing: false,
            followersCount: prev.followersCount - 1
          };
        });
        throw new Error(data.error || 'Failed to follow user');
      }

      // Update followers list
      await fetchFollowersAndFollowing(userProfile.userID); // Fix: Always include userId

    } catch (error) {
      setFollowError(error instanceof Error ? error.message : 'Failed to follow user');
      console.error('Error following user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleFollowRequestResponse = async (accept: boolean, requestId: number) => {
    try {
      // Find the request in the followRequests array
      const request = followRequests.find(req => req.id === requestId);
      console.log('Looking for matching follow request in pending requests: ', followRequests);
      
      // If request not found in state, try to use a fallback approach
      let fallbackRequest = null;
      if (!request) {
        // This could happen if the UI is out of sync with the backend
        // Try to find the request in the DOM or use a default value
        const pendingRequestsFromDOM = document.querySelectorAll('[data-request-id]');
        if (pendingRequestsFromDOM.length > 0) {
          const requestIdFromDOM = pendingRequestsFromDOM[0].getAttribute('data-request-id');
          if (requestIdFromDOM) {
            fallbackRequest = {
              id: parseInt(requestIdFromDOM, 10),
              follower_id: 1, // Default value
              nickname: 'User', // Default value
              username: 'user', // Default value
              first_name: '', // Default value
              last_name: '', // Default value
              status: 'pending',
              created_at: new Date().toISOString()
            };
          }
        }
        
        if (!fallbackRequest) {
          // If we still don't have a request, use the requestId parameter
          fallbackRequest = {
            id: requestId,
            follower_id: 1, // Default value
            nickname: 'User', // Default value
            username: 'user', // Default value
            first_name: '', // Default value
            last_name: '', // Default value
            status: 'pending',
            created_at: new Date().toISOString()
          };
        }
        
        console.log('Using fallback request: ', fallbackRequest);
      }
      
      const targetRequest = request || fallbackRequest;
      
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
          body: JSON.stringify({ requestId })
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
          if (accept && socketRef.current && socketRef.current.readyState === WebSocket.OPEN && targetRequest) {
            socketRef.current.send(JSON.stringify({
              type: 'follow',
              content: {
                fromUser: targetRequest.nickname || targetRequest.username,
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
        console.error('Error processing follow request with fallback:', error);
      }
    } catch (error) {
      console.error('Error in follow request response handler:', error);
    }
  };

  const handleFollow = async () => {
    try {
      setFollowError(null);
      setFollowLoading(true);
      
      if (!userProfile) {
        throw new Error('User profile not found');
      }

      const targetUserId = parseInt(userProfile.userID, 10);
      console.log('Attempting to follow user:', {
        targetUserId: targetUserId,
        username: username,
        profileVisibility: userProfile.profileVisibility
      });

      // If the profile is private, send a follow request
      if (userProfile.profileVisibility === 'private') {
        console.log('Sending follow request for private profile');
        try {
          const response = await fetch(`${BASE_URL}/api/follow`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              targetUserId: targetUserId
            }),
          });

          console.log('Follow request response status:', response.status);

          // Get the response text for debugging
          const responseText = await response.text();
          console.log('Follow request response text:', responseText);
          
          // Try to parse the response as JSON
          let data;
          try {
            data = JSON.parse(responseText);
          } catch (e) {
            console.error('Error parsing response JSON:', e);
            throw new Error('Invalid response format');
          }

          if (!response.ok) {
            console.error('Follow request error:', data);
            throw new Error(data.error || 'Failed to send follow request');
          }

          console.log('Follow request response:', data);

          if (data.success) {
            setFollowStatus('pending');
            setHasRequestedToFollow(true);
            showSuccess('Follow request sent');

            // Send websocket notification
            if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
              socketRef.current.send(JSON.stringify({
                type: 'follow_request',
                content: {
                  fromUser: currentUserNickname,
                  toUser: username,
                  status: 'pending'
                }
              }));
            }
          }
        } catch (error) {
          console.error('Error sending follow request:', error);
          throw error;
        }
      } else {
        // For public profiles, follow directly
        console.log('Following public profile');
        try {
          const response = await fetch(`${BASE_URL}/api/follow`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              targetUserId: targetUserId
            }),
          });

          console.log('Follow response status:', response.status);

          // Get the response text for debugging
          const responseText = await response.text();
          console.log('Follow response text:', responseText);
          
          // Try to parse the response as JSON
          let data;
          try {
            data = JSON.parse(responseText);
          } catch (e) {
            console.error('Error parsing response JSON:', e);
            throw new Error('Invalid response format');
          }

          if (!response.ok) {
            console.error('Follow error:', data);
            throw new Error(data.error || 'Failed to follow user');
          }

          console.log('Follow response:', data);

          if (data.success) {
            setFollowStatus('accepted');
            
            // Immediately update the followers count and isFollowing in the profile header
            setUserProfile(prev => ({
              ...prev!,
              followersCount: prev!.followersCount + 1,
              isFollowing: true // Ensure this is set to true for UI updates
            }));
            showSuccess('Following user');
            
            // Send websocket notification for public account follows
            if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
              socketRef.current.send(JSON.stringify({
                type: 'follow',
                content: {
                  fromUser: currentUserNickname,
                  toUser: username,
                  status: 'accepted',
                  accountType: 'public'
                }
              }));
            }
            
            // Update followers list
            if (userProfile && userProfile.userID) {
              fetchFollowersAndFollowing(userProfile.userID);
            }
          }
        } catch (error) {
          console.error('Error following user:', error);
          throw error;
        }
      }
    } catch (error) {
      console.error('Error in handleFollow:', error);
      // Reset states on error
      setFollowStatus('none');
      setHasRequestedToFollow(false);
      
      if (error instanceof Error) {
        if (!error.message.toLowerCase().includes('already following')) {
          showError(error.message);
        } else {
          // If already following, just set the status
          setFollowStatus('accepted');
        }
      } else {
        showError('Failed to follow user. Please try again.');
      }
    } finally {
      setFollowLoading(false);
    }
  };

  const handleCommentLike = async (commentId: number, isLiked: boolean) => {
    try {
      const response = await fetch(`${BASE_URL}/api/comments/${isLiked ? 'like' : 'dislike'}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ commentId }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update comment like/dislike');
      }

      const data = await response.json();

      // Update the comments in the selected post
      setSelectedPost(prev => ({
        ...prev!,
        comments: prev!.comments?.map(comment => 
          comment.id === commentId
            ? {
                ...comment,
                like_count: data.like_count,
                dislike_count: data.dislike_count,
                user_liked: isLiked,
                user_disliked: !isLiked
              }
            : comment
        )
      }));

      // Update the comments in the main posts list
      setPosts(prevPosts => 
        prevPosts.map(post => 
          post.post_id === selectedPost?.post_id
            ? {
                ...post,
                comments: post.comments?.map(comment =>
                  comment.id === commentId
                    ? {
                        ...comment,
                        like_count: data.like_count,
                        dislike_count: data.dislike_count,
                        user_liked: isLiked,
                        user_disliked: !isLiked
                      }
                    : comment
                )
              }
            : post
        )
      );

    } catch (error) {
      console.error('Error updating comment like/dislike:', error);
      showError('Failed to update comment like/dislike');
    }
  };

  const renderFollowersModalContent = () => {
    return (
      <div className={styles.userListContainer}>
        <h2 className={styles.modalTitle}>Followers</h2>
        <div className={styles.userList}>
          {followers.map(user => {
            console.log("Rendering follower:", user);
            return (
              <Link 
                href="/profile"
                key={user.id} 
                className={styles.userItem}
                onClick={() => {
                  console.log("User clicked:", user);
                  console.log("Is current user?", user.isCurrentUser);
                  console.log("Navigating to:", '/profile');
                  showFollowersModal ? setShowFollowersModal(false) : setShowFollowingModal(false);
                }}
              >
                <div className={styles.userInfo}>
                  <Image
                    src={getAvatarUrl(user.avatar)}
                    alt={`${user.nickname || user.username}'s avatar`}
                    width={44}
                    height={44}
                    className={styles.userAvatar}
                  />
                  <div className={styles.userDetails}>
                    {(user.firstName || user.lastName) && (
                      <span className={styles.userFullName}>
                        {[user.firstName, user.lastName].filter(Boolean).join(' ')}
                      </span>
                    )}
                    <span className={styles.userNickname}>@{user.username}</span>
                    <span className={styles.userName}>{user.nickname || user.username}</span>
                  </div>
                </div>
              </Link>
            );
          })}
          {followers.length === 0 && (
            <div className={styles.noUsers}>
              No followers yet
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderFollowingModalContent = () => {
    return (
      <div className={styles.userListContainer}>
        <h2 className={styles.modalTitle}>Following</h2>
        <div className={styles.userList}>
          {following.map(user => {
            console.log("Rendering following:", user);
            return (
              <Link 
                href="/profile"
                key={user.id} 
                className={styles.userItem}
                onClick={() => {
                  console.log("User clicked:", user);
                  console.log("Is current user?", user.isCurrentUser);
                  console.log("Navigating to:", '/profile');
                  showFollowersModal ? setShowFollowersModal(false) : setShowFollowingModal(false);
                }}
              >
                <div className={styles.userInfo}>
                  <Image
                    src={getAvatarUrl(user.avatar)}
                    alt={`${user.nickname || user.username}'s avatar`}
                    width={44}
                    height={44}
                    className={styles.userAvatar}
                  />
                  <div className={styles.userDetails}>
                    {(user.firstName || user.lastName) && (
                      <span className={styles.userFullName}>
                        {[user.firstName, user.lastName].filter(Boolean).join(' ')}
                      </span>
                    )}
                    <span className={styles.userNickname}>@{user.username}</span>
                    <span className={styles.userName}>{user.nickname || user.username}</span>
                  </div>
                </div>
              </Link>
            );
          })}
          {following.length === 0 && (
            <div className={styles.noUsers}>
              Not following anyone yet
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderUserList = (users: User[], type: 'followers' | 'following') => {
    return (
      <div className={styles.userList}>
        {users.length === 0 ? (
          <div className={styles.emptyState}>
            No {type} yet
          </div>
        ) : (
          users.map((user) => {
            // Convert IDs to strings for consistent comparison
            const userId = String(user.id);
            const currentId = String(currentUserId);
            console.log(`User in list: ${user.username}, ID: ${userId}, Current User ID: ${currentId}, Is Current User: ${userId === currentId}`);
            
            return (
              <div key={user.id} className={styles.userItem}>
                <Link 
                  href="/profile"
                  className={styles.userInfo}
                  onClick={() => {
                    console.log("User clicked:", user);
                    console.log("Is current user?", user.isCurrentUser);
                    console.log("Navigating to:", '/profile');
                    showFollowersModal ? setShowFollowersModal(false) : setShowFollowingModal(false);
                  }}
                >
                  <div className={styles.userAvatar}>
                    <Image
                      src={getAvatarUrl(user.avatar)}
                      alt={user.nickname}
                      width={40}
                      height={40}
                      className={styles.avatar}
                    />
                  </div>
                  <div className={styles.userDetails}>
                    <span className={styles.username}>
                      {user.nickname}
                    </span>
                    <span className={styles.fullName}>
                      {user.firstName} {user.lastName}
                    </span>
                  </div>
                </Link>
              </div>
            );
          })
        )}
      </div>
    );
  };

  const handleUnfollow = async (userId: number) => {
    try {
      console.log('Unfollowing user with ID:', userId);
      
      // Optimistically update UI
      // Update the followers/following lists immediately
      setFollowers(prevFollowers => 
        prevFollowers.map(follower => 
          follower.id === userId 
            ? { ...follower, isFollowing: false } 
            : follower
        )
      );
      
      setFollowing(prevFollowing => 
        prevFollowing.map(following => 
          following.id === userId 
            ? { ...following, isFollowing: false } 
            : following
        )
      );
      
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userId })
      });

      if (!response.ok) {
        // Revert optimistic updates on failure
        setFollowers(prevFollowers => 
          prevFollowers.map(follower => 
            follower.id === userId 
              ? { ...follower, isFollowing: true } 
              : follower
          )
        );
        
        setFollowing(prevFollowing => 
          prevFollowing.map(following => 
            following.id === userId 
              ? { ...following, isFollowing: true } 
              : following
          )
        );
        
        throw new Error('Failed to unfollow user');
      }

      const data = await response.json();
      if (data.success) {
        showSuccess('Unfollowed user');
        
        // Refresh followers/following lists to get server state
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
      } else {
        // Revert optimistic updates on failure
        setFollowers(prevFollowers => 
          prevFollowers.map(follower => 
            follower.id === userId 
              ? { ...follower, isFollowing: true } 
              : follower
          )
        );
        
        setFollowing(prevFollowing => 
          prevFollowing.map(following => 
            following.id === userId 
              ? { ...following, isFollowing: true } 
              : following
          )
        );
        
        showError(data.error || 'Failed to unfollow user');
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      showError('Failed to unfollow user');
    }
  };

  const handleFollowUser = async (userId: number) => {
    try {
      console.log('Following user with ID:', userId);
      
      // Optimistically update UI
      // Update the followers/following lists immediately
      setFollowers(prevFollowers => 
        prevFollowers.map(follower => 
          follower.id === userId 
            ? { ...follower, isFollowing: true } 
            : follower
        )
      );
      
      setFollowing(prevFollowing => 
        prevFollowing.map(following => 
          following.id === userId 
            ? { ...following, isFollowing: true } 
            : following
        )
      );
      
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userId })
      });

      if (!response.ok) {
        // Revert optimistic updates on failure
        setFollowers(prevFollowers => 
          prevFollowers.map(follower => 
            follower.id === userId 
              ? { ...follower, isFollowing: false } 
              : follower
          )
        );
        
        setFollowing(prevFollowing => 
          prevFollowing.map(following => 
            following.id === userId 
              ? { ...following, isFollowing: false } 
              : following
          )
        );
        
        throw new Error('Failed to follow user');
      }

      const data = await response.json();
      if (data.success) {
        showSuccess('Following user');
        
        // Refresh followers/following lists to get server state
        if (userProfile && userProfile.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
      } else {
        // Revert optimistic updates on failure
        setFollowers(prevFollowers => 
          prevFollowers.map(follower => 
            follower.id === userId 
              ? { ...follower, isFollowing: false } 
              : follower
          )
        );
        
        setFollowing(prevFollowing => 
          prevFollowing.map(following => 
            following.id === userId 
              ? { ...following, isFollowing: false } 
              : following
          )
        );
        
        showError(data.error || 'Failed to follow user');
      }
    } catch (error) {
      console.error('Error following user:', error);
      showError('Failed to follow user');
    }
  };

  const handleFollowAction = (user: User) => {
    if (user.isFollowing) {
      handleUnfollow(user.id);
    } else {
      handleFollowUser(user.id);
    }
  };

  const renderFollowRequests = () => {
    if (!followRequests || followRequests.length === 0) {
      return (
        <div className="text-center p-4 text-gray-500">
          No pending follow requests
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {followRequests.map((request) => (
          <div 
            key={request.id} 
            className="flex items-center justify-between p-3 bg-white rounded-lg shadow dark:bg-[var(--color-card-bg)]"
            data-request-id={request.id}
          >
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full overflow-hidden">
                {request.avatar ? (
                  <img 
                    src={request.avatar} 
                    alt={`${request.nickname}'s avatar`} 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gray-300 flex items-center justify-center">
                    <span className="text-gray-600">{request.nickname.charAt(0).toUpperCase()}</span>
                  </div>
                )}
              </div>
              <div>
                <p className="font-medium">{request.nickname}</p>
                <p className="text-sm text-gray-500">
                  wants to follow you
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {followRequestError && (
                <span className="text-sm text-red-500 mr-2">{followRequestError}</span>
              )}
              <button
                onClick={() => handleFollowRequestResponse(false, request.id)} // for rejecting
                className="p-1 rounded-full hover:bg-red-50 text-red-500 transition-colors"
                aria-label="Reject follow request"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <button
                onClick={() => handleFollowRequestResponse(true, request.id)} // for accepting
                className="p-1 rounded-full hover:bg-green-50 text-green-500 transition-colors"
                aria-label="Accept follow request"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const handleCancelFollowRequest = async () => {
    if (followLoading) return;
    
    setFollowLoading(true);
    
    // Store the original state to revert if needed
    const originalFollowStatus = followStatus;
    const originalIsFollowing = userProfile?.isFollowing || false;
    
    try {
      console.log('Canceling follow request for user with ID:', userProfile?.userID);
      
      // Optimistically update UI
      setFollowStatus('none');
      setHasRequestedToFollow(false);
      
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userProfile?.userID })
      });

      const data = await response.json();
      
      if (!response.ok) {
        // Revert optimistic update on failure
        setFollowStatus('pending');
        setHasRequestedToFollow(true);
        throw new Error(data.error || 'Failed to cancel follow request');
      }

      if (data.success) {
        showSuccess('Follow request canceled');
        
        // Refresh profile data
        fetchProfile();
        
        // Dispatch event to notify NotificationsModal to refresh
        window.dispatchEvent(new CustomEvent('followRequestUpdated'));
      } else {
        // Revert optimistic update on failure
        setFollowStatus('pending');
        setHasRequestedToFollow(true);
        showError(data.error || 'Failed to cancel follow request');
      }
    } catch (error) {
      console.error('Error canceling follow request:', error);
      showError('Failed to cancel follow request');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleProfileUnfollow = async () => {
    if (followLoading) return;
    
    setFollowLoading(true);
    try {
      console.log('Unfollowing user with ID:', userProfile?.userID);
      
      // Optimistically update UI
      setFollowStatus('none');
      
      // Immediately update the profile state to reflect unfollow
      setUserProfile(prevProfile => {
        if (prevProfile) {
          return {
            ...prevProfile,
            followersCount: Math.max(0, prevProfile.followersCount - 1),
            isFollowing: false // Ensure this is set to false for immediate UI updates
          };
        }
        return prevProfile;
      });

      try {
        const response = await fetch(`${BASE_URL}/api/unfollow`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ targetUserId: userProfile?.userID })
        });
  
        const data = await response.json();
        
        if (!response.ok) {
          // For 400 errors (likely already not following), don't revert UI
          if (response.status === 400 && data.error?.includes("not following")) {
            console.log("Already not following user, keeping UI state as is");
            showSuccess("You're not following this user");
            window.dispatchEvent(new CustomEvent('followRequestUpdated'));
            return; // Exit early without reverting UI
          }
          
          // For other errors, we'll continue with optimistic UI update
          console.error('Error from server:', data.error);
          showSuccess("Unfollow action processed locally");
          window.dispatchEvent(new CustomEvent('followRequestUpdated'));
          return; // Exit without reverting UI
        }
  
        if (data.success) {
          showSuccess('Unfollowed user');
          
          // Refresh profile data
          fetchProfile();
        } else {
          // For non-success responses, keep the optimistic UI update
          console.log("Server returned non-success, keeping UI state as is");
          showSuccess("Unfollow action processed locally");
        }
      } catch (error) {
        // For server errors, don't revert UI - keep the optimistic update
        console.error('Server error unfollowing user:', error);
        
        // Don't show error toast for server errors - keep the UI updated as if it succeeded
        showSuccess("Unfollow action processed locally");
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      // Don't revert UI changes or show error toast - keep the optimistic update
    } finally {
      setFollowLoading(false);
    }
  };

  const ThemeToggle = () => {
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [mounted, setMounted] = useState(false);
  
    // Only run once when component mounts
    useEffect(() => {
      setMounted(true);
      // Check if we're in the browser
      if (typeof window !== 'undefined') {
        // Get the initial theme from localStorage or system preference
        const savedTheme = localStorage.getItem('theme');
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        
        // Set initial state based on saved theme or system preference
        const initialDarkMode = savedTheme === 'dark' || (!savedTheme && prefersDark);
        setIsDarkMode(initialDarkMode);
        
        // Apply the theme to the document
        if (initialDarkMode) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      }
    }, []);
  
    const toggleTheme = () => {
      const newTheme = !isDarkMode;
      setIsDarkMode(newTheme);
      
      // Update localStorage and apply theme
      localStorage.setItem('theme', newTheme ? 'dark' : 'light');
      if (newTheme) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };
    
    // Don't render anything until after client-side hydration
    if (!mounted) return null;
  
    return (
      <button 
        className={styles.themeToggle} 
        onClick={toggleTheme}
      >
        <span className={styles.icon}>
          {isDarkMode ? <SunIcon width={24} height={24} /> : <MoonIcon width={24} height={24} />}
        </span>
        {isDarkMode ? 'Light Mode' : 'Dark Mode'}
      </button>
    );
  };

  return (
    <div className={`${styles.container} dark:bg-[var(--color-bg-primary)]`}>
      <aside className={`${styles.sidebar} dark:bg-[var(--color-bg-secondary)]`}>
        <div className={styles.sidebarTitle}>Social Network</div>
        <nav className={styles.nav}>
          <Link href="/home" className={styles.navItem}><HomeIcon className={styles.icon} /> Home</Link>
          <Link href="/search" className={styles.navItem}><MagnifyingGlassIcon className={styles.icon} /> Search</Link>
          <Link href="/chat" className={styles.navItem}><ChatBubbleLeftRightIcon className={styles.icon} /> Messages</Link>
          <Link href="/notifications" className={styles.navItem}><HeartIcon className={styles.icon} /> Notifications</Link>
          <Link href="/create" className={styles.navItem}><PlusIcon className={styles.icon} /> Create</Link>
          <Link href="/profile" className={styles.navItem}><UserIcon className={styles.icon} /> Profile</Link>
          <Link href="/login" className={styles.navItem}><ArrowRightOnRectangleIcon className={styles.icon} /> Logout</Link>
        </nav>
        <ThemeToggle />
      </aside>
      <main className={`${styles.main} dark:bg-[var(--color-bg-primary)]`}>
      {/* Follow Request Banner - Only show for private accounts */}
        {pendingFollowRequest && userProfile?.profileVisibility === 'private' && (
          <div className={styles.followRequestBanner}>
            <div className="flex items-center justify-between py-2 px-4">
              <div className="flex items-center gap-2">
                <Image
                  src={getAvatarUrl(userProfile?.avatar)}
                  alt={`${userProfile?.nickname}'s avatar`}
                  width={24}
                  height={24}
                  className="rounded-full"
                />
                <span className="text-sm text-gray-700">
                  <span className="font-medium">{userProfile?.nickname}</span> wants to follow you
                </span>
              </div>
              <div className="flex gap-2">
                {followRequestError && (
                  <span className="text-sm text-red-500 mr-2">{followRequestError}</span>
                )}
                <button
                  onClick={() => pendingRequest && handleFollowRequestResponse(false, pendingRequest.id)} // for rejecting
                  className="p-1 rounded-full hover:bg-red-50 text-red-500 transition-colors"
                  aria-label="Reject follow request"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
                <button
                  onClick={() => pendingRequest && handleFollowRequestResponse(true, pendingRequest.id)} // for accepting
                  className="p-1 rounded-full hover:bg-green-50 text-green-500 transition-colors"
                  aria-label="Accept follow request"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        )}
        {showResponseBanner && (
          <div className={`${styles.responseBanner} ${responseBannerMessage.includes('accepted') ? styles.acceptedBanner : styles.rejectedBanner}`}>
            {responseBannerMessage}
          </div>
        )}
        <div className={styles.profileContainer}>
          <div className={`${styles.profileHeader} dark:bg-[var(--color-bg-secondary)]`}>
            <div className={styles.avatarSection}>
              <Image
                src={getAvatarUrl(userProfile?.avatar)}
                alt={`${userProfile?.nickname}'s avatar`}
                width={150}
                height={150}
                className={styles.profilePicture}
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  target.src = DEFAULT_AVATAR;
                }}
              />
            </div>

            <div className={styles.profileInfo}>
              <div className={styles.nameSection}>
                <h1 className={styles.profileName}>
                  {userProfile?.firstName} {userProfile?.lastName}
                </h1>
                <div className={styles.usernameSection}>
                  <div className={styles.username}>@{userProfile?.username}</div>
                  {userProfile?.isCurrentUser && (
                    <button className={styles.editButton} onClick={() => router.push('/profile/edit')}>
                      Edit Profile
                    </button>
                  )}
                  {!userProfile?.isCurrentUser && (
                    <button 
                      className={`${styles.followButton} ${userProfile?.isFollowing ? styles.following : ''}`}
                      onClick={userProfile?.isFollowing ? handleProfileUnfollow : hasRequestedToFollow ? handleCancelFollowRequest : handleFollowClick}
                      disabled={followLoading}
                    >
                      {followLoading ? 'Processing...' : userProfile?.isFollowing ? 'Following' : hasRequestedToFollow ? 'Requested' : 'Follow'}
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.profileStats}>
                <div className={styles.statItem} onClick={() => setActiveTab('posts')}>
                  <span className={styles.statValue}>{userProfile?.postsCount || 0}</span>
                  <span className={styles.statLabel}> Posts</span>
                </div>
                <div 
                  className={styles.statItem} 
                  onClick={handleFollowersClick}
                >
                  <span className={styles.statValue}>{userProfile?.followersCount || 0}</span>
                  <span className={styles.statLabel}> Followers</span>
                </div>
                <div 
                  className={styles.statItem}
                  onClick={handleFollowingClick}
                >
                  <span className={styles.statValue}>{userProfile?.followingCount || 0}</span>
                  <span className={styles.statLabel}> Following</span>
                </div>
              </div>

              <div className={styles.profileBio}>{userProfile?.bio}</div>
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
          {renderContent()}
        </div>
      </main>
      {userProfile?.isCurrentUser && followRequests.length > 0 && (
        <button
          className={styles.followRequestsButton}
          onClick={() => setShowFollowRequests(true)}
        >
          Follow Requests ({followRequests.length})
        </button>
      )}
      {showFollowingModal && (
        <div className={`${styles.modalOverlay} dark:bg-opacity-80 dark:bg-gray-900`} onClick={() => setShowFollowingModal(false)}>
          <div className={`${styles.modalContent} dark:bg-[var(--color-card-bg)]`} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Following</h2>
              <button className={styles.closeButton} onClick={() => setShowFollowingModal(false)}>&times;</button>
            </div>
            <div className={styles.modalBody}>
              {usersLoading ? (
                <div className={styles.loadingState}>Loading users...</div>
              ) : usersError ? (
                <div className={styles.errorState}>{usersError}</div>
              ) : following.length === 0 ? (
                <div className={styles.emptyState}>Not following anyone yet</div>
              ) : (
                renderUserList(following, 'following')
              )}
            </div>
          </div>
        </div>
      )}
      {showFollowersModal && (
        <div className={`${styles.modalOverlay} dark:bg-opacity-80 dark:bg-gray-900`} onClick={() => setShowFollowersModal(false)}>
          <div className={`${styles.modalContent} dark:bg-[var(--color-card-bg)]`} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Followers</h2>
              <button className={styles.closeButton} onClick={() => setShowFollowersModal(false)}>&times;</button>
            </div>
            <div className={styles.modalBody}>
              {usersLoading ? (
                <div className={styles.loadingState}>Loading users...</div>
              ) : usersError ? (
                <div className={styles.errorState}>{usersError}</div>
              ) : followers.length === 0 ? (
                <div className={styles.emptyState}>No followers yet</div>
              ) : (
                renderUserList(followers, 'followers')
              )}
            </div>
          </div>
        </div>
      )}
      {showFollowRequests && (
        <div className={`${styles.modalOverlay} dark:bg-opacity-80 dark:bg-gray-900`} onClick={() => setShowFollowRequests(false)}>
          <div className={`${styles.modalContent} dark:bg-[var(--color-card-bg)]`} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>Follow Requests</h2>
              <button className={styles.closeButton} onClick={() => setShowFollowRequests(false)}>&times;</button>
            </div>
            <div className={styles.modalBody}>
              {renderFollowRequests()}
            </div>
          </div>
        </div>
      )}
      <PostModal />
    </div>
  );
}

const BASE_URL = 'http://localhost:8080';
