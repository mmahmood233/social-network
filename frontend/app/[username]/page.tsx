'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams, notFound } from 'next/navigation';
import Image from 'next/image';
import styles from './username.module.css';
import Link from 'next/link';
import toast from 'react-hot-toast';
import axios from 'axios';
// import Modal from '@/components/Modal';
// import { BASE_URL } from '@/config';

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
  
  // Always check for invalid usernames first and trigger not-found page
  // This ensures we show the 404 page for any invalid username format
  if (!username || username === 'not-found' || username.includes('/') || username.includes('\\')) {
    notFound();
    return; // Important to return after notFound()
  }
  
  console.log('URL params:', params); // Debug log
  console.log('Username from URL:', username); // Debug log
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]); // Fix initialization of followers state variable
  const [following, setFollowing] = useState<User[]>([]); // Fix initialization of following state variable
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
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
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
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isConnectedRef = useRef(false);

  // WebSocket state
  const handleFollowEvent = async (data: any) => {
    console.log('Follow event received:', data);
    
    // Check if this follow event is relevant to the current profile
    if (userProfile && (data.content.targetUserId === userProfile.userID || 
                        data.content.followerUserId === userProfile.userID)) {
      console.log('Follow event is relevant to current profile, refreshing data');
      
      // If this is the profile of the target user, update follow status
      if (data.content.targetUserId === userProfile.userID && data.content.followerUserId === currentUserId) {
        console.log('Updating follow status for current user');
        setFollowStatus(data.content.status);
        if (data.content.status === 'pending') {
          setHasRequestedToFollow(true);
        }
      }
      
      // Refresh profile data to get updated follower/following counts
      await fetchProfile();
      
      // Refresh followers/following lists if they're open
      if (showFollowersModal || showFollowingModal) {
        await fetchFollowersAndFollowing(userProfile.userID);
      }
    }
  };

  useEffect(() => {
    if (!userProfile) return;

    // Create a single WebSocket connection for the profile
    const connectWebSocket = () => {
      // Clean up any existing connection
      if (socketRef.current) {
        socketRef.current.onopen = null;
        socketRef.current.onclose = null;
        socketRef.current.onerror = null;
        socketRef.current.onmessage = null;
        socketRef.current.close();
      }

      // Clear any existing timeouts/intervals
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }

      // Don't try to reconnect if we've reached max attempts
      if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
        console.log('Max reconnection attempts reached');
        isConnectedRef.current = false;
        return;
      }

      // Calculate backoff time for reconnection attempts
      const backoffTime = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 16000);
      
      try {
        console.log(`Connecting to WebSocket for profile ${userProfile.username}...`);
        const ws = new WebSocket(`ws://localhost:8080/ws/profile?username=${userProfile.username}`);
        socketRef.current = ws;

        ws.onopen = () => {
          console.log('WebSocket connection established');
          isConnectedRef.current = true;
          reconnectAttemptsRef.current = 0; // Reset attempts on successful connection
          
          // Start sending pings every 30 seconds
          pingIntervalRef.current = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 30000);
        };

        ws.onmessage = (event) => {
          try {
            console.log('WebSocket message received:', event.data);
            const data = JSON.parse(event.data);
            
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
            }
          } catch (error) {
            console.error('Error handling WebSocket message:', error);
          }
        };

        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          isConnectedRef.current = false;
        };

        ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event.code);
          isConnectedRef.current = false;
          
          if (pingIntervalRef.current) {
            clearInterval(pingIntervalRef.current);
            pingIntervalRef.current = null;
          }
          
          // Only attempt to reconnect if we haven't reached max attempts
          if (reconnectAttemptsRef.current < maxReconnectAttempts) {
            reconnectAttemptsRef.current++;
            console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
            
            reconnectTimeoutRef.current = setTimeout(() => {
              connectWebSocket();
            }, backoffTime);
          }
        };

        // setSocket(ws);
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        isConnectedRef.current = false;
        
        // Try to reconnect after backoff
        reconnectAttemptsRef.current++;
        console.log(`Attempting to reconnect (${reconnectAttemptsRef.current}/${maxReconnectAttempts}) in ${backoffTime}ms...`);
        
        reconnectTimeoutRef.current = setTimeout(() => {
          connectWebSocket();
        }, backoffTime);
      }
    };

    // Initial connection
    connectWebSocket();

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
    // setError(null);
    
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
        // Use notFound for any session errors to show the 404 page
        notFound();
        return;
      }

      const sessionData = await sessionResponse.json();
      if (!sessionData.success || !sessionData.loggedIn) {
        // Use notFound for any session errors to show the 404 page
        notFound();
        return;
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
        console.error('Profile not found or error:', profileResponse.status);
        // Always trigger the not-found page for any profile fetch error
        notFound();
        return;
      }

      const data = await profileResponse.json();
      console.log('Profile data:', data);

      if (!data.success || !data.profile) {
        console.error('Profile data invalid:', data);
        notFound();
        return;
      }
      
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
          verified: data.profile.verified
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
              } else if (followData.status === 'pending') {
                setFollowStatus('pending');
                setHasRequestedToFollow(true);
              } else {
                setFollowStatus('none');
              }
            } else {
              console.error('Failed to fetch follow status');
              setFollowStatus('none');
            }
          } catch (error) {
            console.error('Error fetching follow status:', error);
            setFollowStatus('none');
          }
        }
      } else {
        console.error('Failed to load profile:', data.error);
        notFound();
        return;
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      // Use notFound for any errors to show the 404 page
      notFound();
      return;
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
      setFollowRequests(data.requests || []);
    } catch (error) {
      console.error('Error fetching follow requests:', error);
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        toast.error('Unable to connect to server. Please check if the server is running.');
      } else {
        toast.error('Failed to fetch follow requests');
      }
    }
  };

  const fetchPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setPosts([]);
        return;
      }

      console.log('Fetching posts for username:', username);
      const response = await fetch(`${BASE_URL}/api/user/posts?username=${username}`, {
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

  useEffect(() => {
    const loadProfile = async () => {
      if (!username) return;
      
      try {
        await fetchProfile();
        // Don't include userProfile in dependency array, but check it here
        if (userProfile) {
          await Promise.all([
            fetchFollowRequests(),
            fetchPosts()
          ]);
        }
      } catch (error) {
        console.error('Error in profile initialization:', error);
        // Don't call notFound() in the catch block as it causes runtime errors
        // Instead, we'll rely on the notFound() calls in the fetchProfile function
      }
    };

    loadProfile();
  }, [username]); // Remove userProfile from dependency array

  useEffect(() => {
    if (userProfile?.userID) {
      fetchFollowersAndFollowing(userProfile.userID);
    }
  }, [userProfile?.userID]);

  useEffect(() => {
    console.log("Followers state:", followers);
    console.log("Following state:", following);
    console.log("Current User ID:", currentUserId);
  }, [followers, following, currentUserId]);

  useEffect(() => {
    // Only fetch posts if we have a userProfile
    if (userProfile) {
      console.log('Fetching posts for user profile:', userProfile.username);
      fetchPosts();
    }
  }, [userProfile]);

  const handleNotification = async (data: any) => {
    if (data.content.type === 'like' || data.content.type === 'comment') {
      await fetchPosts();
    }
  };

  const handleProfileEvent = async (data: any) => {
    if (userProfile && data.content.toUser === userProfile.username) {
      console.log('Profile event for current user, refreshing data');
      await fetchProfile();
      await fetchFollowersAndFollowing(userProfile.userID);
      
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
        // Use a single WebSocket connection with the username parameter
        ws = new WebSocket(`ws://localhost:8080/ws/profile?username=${userProfile.username}`);

        ws.onopen = () => {
          console.log('WebSocket connection established');
          if (isMounted) {
            isConnectedRef.current = true;
          }
          reconnectAttempts = 0; // Reset attempts on successful connection
          
          // Start sending pings every 30 seconds
          pingInterval = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 30000);
        };

        ws.onmessage = (event) => {
          try {
            console.log('WebSocket message received:', event.data);
            const data = JSON.parse(event.data);
            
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
            }
          } catch (error) {
            console.error('Error handling WebSocket message:', error);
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

  const fetchFollowersAndFollowing = async (userId: string) => {
    try {
      console.log('Fetching followers and following for user ID:', userId);
      
      // Fetch followers
      const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${userId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      // Fetch following
      const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${userId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (!followersResponse.ok || !followingResponse.ok) {
        throw new Error('Failed to fetch followers or following');
      }
      
      // Process followers data
      let followersData: ApiFollowersResponse = { success: false, users: [] };
      try {
        followersData = await followersResponse.json();
        console.log('Raw followers data:', followersData);
      } catch (error) {
        console.error('Error parsing followers response:', error);
      }
      
      // Process following data
      let followingData: ApiFollowersResponse = { success: false, users: [] };
      try {
        followingData = await followingResponse.json();
        console.log('Raw following data:', followingData);
      } catch (error) {
        console.error('Error parsing following response:', error);
      }
      
      // Process followers data to ensure it has the right format
      const processedFollowers = (followersData.users || []).map((user: ApiUserResponse) => {
        // Convert IDs to strings for consistent comparison
        const userId = String(user.id);
        const currentId = String(currentUserId);
        console.log(`Comparing follower ID: ${userId} with currentUserId: ${currentId}, Equal: ${userId === currentId}`);
        
        return {
          id: user.id,
          username: user.username || '',
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          nickname: user.nickname || user.username || '',
          avatar: user.avatar || '',
          isCurrentUser: userId === currentId,
          isFollowing: Boolean(user.isFollowing) // Convert to boolean to handle undefined
        };
      });
      
      // Process following data to ensure it has the right format
      const processedFollowing = (followingData.users || []).map((user: ApiUserResponse) => {
        // Convert IDs to strings for consistent comparison
        const userId = String(user.id);
        const currentId = String(currentUserId);
        console.log(`Comparing following ID: ${userId} with currentUserId: ${currentId}, Equal: ${userId === currentId}`);
        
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
      
      console.log('Processed followers:', processedFollowers);
      console.log('Processed following:', processedFollowing);
      
      setFollowers(processedFollowers);
      setFollowing(processedFollowing);
      
    } catch (error) {
      console.error('Error fetching followers and following:', error);
      toast.error('Failed to fetch followers and following');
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
    try {
      console.log('Following user with ID:', userProfile?.userID);
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userProfile?.userID })
      });

      if (!response.ok) {
        throw new Error('Failed to follow user');
      }

      const data = await response.json();
      if (data.success) {
        if (userProfile?.profileVisibility === 'private') {
          setFollowStatus('pending');
          setHasRequestedToFollow(true);
          toast.success('Follow request sent');
        } else {
          setFollowStatus('accepted');
          toast.success('Following user');
        }
        
        // Refresh profile data
        fetchProfile();
      } else {
        toast.error(data.error || 'Failed to follow user');
      }
    } catch (error) {
      console.error('Error following user:', error);
      toast.error('Failed to follow user');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleProfileUnfollow = async () => {
    if (followLoading) return;
    
    setFollowLoading(true);
    try {
      console.log('Unfollowing user with ID:', userProfile?.userID);
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userProfile?.userID })
      });

      if (!response.ok) {
        throw new Error('Failed to unfollow user');
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus('none');
        toast.success('Unfollowed user');
        
        // Refresh profile data
        fetchProfile();
      } else {
        toast.error(data.error || 'Failed to unfollow user');
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      toast.error('Failed to unfollow user');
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
              href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
              className={styles.userItem}
              onClick={() => {
                console.log("User clicked:", user);
                console.log("User ID:", String(user.id), "Current User ID:", currentUserId);
                console.log("Equal?", String(user.id) === currentUserId);
                console.log("Navigating to:", String(user.id) === currentUserId ? '/profile' : `/${user.username}`);
                showFollowersModal ? setShowFollowersModal(false) : setShowFollowingModal(false);
              }}
            >
              <div className={styles.userInfo}>
                <Image
                  src={getAvatarUrl(user.avatar)}
                  alt={`${user.nickname}'s avatar`}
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
      setSelectedPost(prev => {
        if (!prev) return null;
        return {
          ...prev,
          comments: prev.comments?.map(comment => 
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
        };
      });

      // Update the comments in the main posts list
      setPosts(prevPosts => 
        prevPosts.map(post => 
          post.post_id === postId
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
      toast.error('Failed to update like/dislike');
    }
  };

  const renderContent = () => {
    if (isLoading) {
      return <div className="flex justify-center p-8">Loading...</div>;
    }
    

    
    if (error) {
      return <div className="flex justify-center p-8 text-red-500">{error}</div>;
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
      <div className={styles.contentArea}>
        <div className={styles.postsGrid}>
          {postsToDisplay.map((post) => (
            <div 
              key={post.post_id} 
              className={styles.postCard}
              onClick={() => handlePostClick(post)}
              role="button"
              tabIndex={0}
            >
              <div className={styles.postHeader}>
                <Link 
                  href={`/${post.username}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname}
                    width={40}
                    height={40}
                    className={styles.postAvatar}
                  />
                </Link>
                <div className={styles.postUserInfo}>
                  <Link 
                    href={`/${post.username}`}
                    onClick={(e) => e.stopPropagation()}
                    className={styles.postUsername}
                  >
                    @{post.username}
                  </Link>
                  <span className={styles.postNickname}>{post.nickname}</span>
                </div>
              </div>
              <div className={styles.postContent}>
                {post.post_content}
              </div>
              {post.image_path && (
                <div className={styles.postImageContainer}>
                  <Image
                    src={`http://localhost:8080/${post.image_path}`}
                    alt="Post image"
                    width={1080}
                    height={1080}
                    className={styles.postImage}
                  />
                </div>
              )}
              <div className={styles.postStats}>
                <div className={styles.postActions}>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostLike(post);
                    }}
                    className={`${styles.actionButton} ${post.user_liked ? styles.liked : ''}`}
                  >
                    <svg className="w-6 h-6" fill={post.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                    <span>{post.like_count}</span>
                  </button>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostDislike(post);
                    }}
                    className={`${styles.actionButton} ${post.user_disliked ? styles.disliked : ''}`}
                  >
                    <svg className="w-6 h-6" fill={post.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                    </svg>
                    <span>{post.dislike_count}</span>
                  </button>
                </div>
                <div className={styles.postComments}>
                  <span>{post.comment_count || 0} comments</span>
                </div>
              </div>
            </div>
          ))}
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
    // Use notFound() to trigger the 404 page instead of showing an inline error
    notFound();
  }

  const renderFollowButton = () => {
    if (isOwnProfile) return null;

    console.log('Current follow status:', followStatus);
    const isFollowing = followStatus === 'accepted';
    const isPending = followStatus === 'pending';

    return (
      <button
        className={`${styles.followButton} ${isFollowing ? styles.following : ''} ${isPending ? styles.pending : ''}`}
        onClick={isFollowing ? handleProfileUnfollow : handleFollowClick}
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
          'Requested'
        ) : (
          'Follow'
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
        <div className="flex h-[80vh] max-w-5xl bg-white rounded-lg overflow-hidden">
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
                <Link href={`/${selectedPost.username}`} className="font-semibold hover:underline">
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
        setPostComments(prev => [data.comment, ...prev]);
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
      toast.error('Failed to create comment');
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
      
      // Optimistically update UI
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
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId: userProfile.userID
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Revert optimistic update on error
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
      const response = await fetch(`${BASE_URL}/api/follow/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          requestId,
          accept
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to respond to follow request');
      }

      // Update UI optimistically
      setPendingRequest(null);
      
      if (accept) {
        // Update follower count if accepted
        setUserProfile(prev => {
          if (!prev) return null;
          return {
            ...prev,
            followersCount: prev.followersCount + 1
          };
        });
        toast.success('Follow request accepted');
      } else {
        toast.success('Follow request rejected');
      }

      // Refresh followers list
      await fetchFollowersAndFollowing(userProfile.userID); // Fix: Always include userId

    } catch (error) {
      console.error('Error responding to follow request:', error);
      toast.error('Failed to respond to follow request');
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
          const response = await fetch(`${BASE_URL}/api/follow/request`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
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
            toast.success('Follow request sent');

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
            headers: {
              'Content-Type': 'application/json',
            },
            credentials: 'include',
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
            setUserProfile(prev => ({
              ...prev!,
              followersCount: prev!.followersCount + 1
            }));
            toast.success('Successfully followed user');
            
            // Update followers list
            if (userProfile.userID) {
              await fetchFollowersAndFollowing(userProfile.userID); // Fix: Always include userId
            }
          }
        } catch (error) {
          console.error('Error following user:', error);
          // Reset states on error
          setFollowStatus('none');
          setHasRequestedToFollow(false);
          
          if (error instanceof Error) {
            if (!error.message.toLowerCase().includes('already following')) {
              toast.error(error.message);
            } else {
              // If already following, just set the status
              setFollowStatus('accepted');
            }
          } else {
            toast.error('Failed to follow user. Please try again.');
          }
        } finally {
          setFollowLoading(false);
        }
      }
    } catch (error) {
      console.error('Error in handleFollow:', error);
      // Reset states on error
      setFollowStatus('none');
      setHasRequestedToFollow(false);
      
      if (error instanceof Error) {
        if (!error.message.toLowerCase().includes('already following')) {
          toast.error(error.message);
        } else {
          // If already following, just set the status
          setFollowStatus('accepted');
        }
      } else {
        toast.error('Failed to follow user. Please try again.');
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
        throw new Error('Failed to update comment like/dislike');
      }

      const data = await response.json();

      // Update the comments in the selected post
      setSelectedPost(prev => {
        if (!prev) return null;
        return {
          ...prev,
          comments: prev.comments?.map(comment => 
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
        };
      });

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
      toast.error('Failed to update comment like/dislike');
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
                href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                key={user.id} 
                className={styles.userItem}
                onClick={() => {
                  console.log("User clicked:", user);
                  console.log("Is current user?", user.isCurrentUser);
                  console.log("Navigating to:", user.isCurrentUser ? '/profile' : `/${user.username}`);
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
                href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                key={user.id} 
                className={styles.userItem}
                onClick={() => {
                  console.log("User clicked:", user);
                  console.log("Is current user?", user.isCurrentUser);
                  console.log("Navigating to:", user.isCurrentUser ? '/profile' : `/${user.username}`);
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
                  href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                  className={styles.userInfo}
                  onClick={() => {
                    console.log("User clicked:", user);
                    console.log("Is current user?", user.isCurrentUser);
                    console.log("Navigating to:", user.isCurrentUser ? '/profile' : `/${user.username}`);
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
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userId })
      });

      if (!response.ok) {
        throw new Error('Failed to unfollow user');
      }

      const data = await response.json();
      if (data.success) {
        toast.success('Unfollowed successfully');
        
        // Refresh followers/following lists
        if (userProfile?.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
      } else {
        toast.error(data.error || 'Failed to unfollow user');
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      toast.error('Failed to unfollow user');
    }
  };

  const handleFollowAction = (user: User) => {
    if (user.isFollowing) {
      handleUnfollow(user.id);
    } else {
      handleFollowUser(user.id);
    }
  };

  const handleFollowUser = async (userId: number) => {
    try {
      console.log('Following user with ID:', userId);
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ targetUserId: userId })
      });

      if (!response.ok) {
        throw new Error('Failed to follow user');
      }

      const data = await response.json();
      if (data.success) {
        toast.success('Following user');
        
        // Refresh followers/following lists
        if (userProfile?.userID) {
          fetchFollowersAndFollowing(userProfile.userID);
        }
      } else {
        toast.error(data.error || 'Failed to follow user');
      }
    } catch (error) {
      console.error('Error following user:', error);
      toast.error('Failed to follow user');
    }
  };

  return (
    <div className={styles.container}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarTitle}>Social Network</div>
        <nav className={styles.nav}>
          <Link href="/home" className={styles.navItem}><span className={styles.icon}>🏠</span> Home</Link>
          <Link href="/search" className={styles.navItem}><span className={styles.icon}>🔍</span> Search</Link>
          <Link href="/chat" className={styles.navItem}><span className={styles.icon}>💬</span> Messages</Link>
          <Link href="/notifications" className={styles.navItem}><span className={styles.icon}>❤️</span> Notifications</Link>
          <Link href="/create" className={styles.navItem}><span className={styles.icon}>➕</span> Create</Link>
          <Link href="/profile" className={styles.navItem}><span className={styles.icon}>👤</span> Profile</Link>
          <Link href="/login" className={styles.navItem}><span className={styles.icon}>🚪</span> Logout</Link>
        </nav>
      </aside>

      <main className={styles.main}>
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
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
                <button
                  onClick={() => pendingRequest && handleFollowRequestResponse(true, pendingRequest.id)} // for accepting
                  className="p-1 rounded-full hover:bg-green-50 text-green-500 transition-colors"
                  aria-label="Accept follow request"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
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
          <div className={styles.profileHeader}>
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
                  <div className={styles.profileUsername}>@{userProfile?.username}
                    {userProfile?.verified && (
                      <span className={styles.verifiedBadge} title="Verified Account">✓</span>
                    )}
                  </div>
                  {renderFollowButton()}
                </div>
              </div>

              <div className={styles.profileStats}>
                <div className={styles.profileStat} onClick={handlePostsClick}>
                  <span className={styles.statCount}>{userProfile?.postsCount || 0}</span>
                  <span className={styles.statLabel}>Posts</span>
                </div>
                <div className={styles.profileStat} onClick={handleFollowersClick}>
                  <span className={styles.statCount}>{userProfile?.followersCount || 0}</span>
                  <span className={styles.statLabel}>Followers</span>
                </div>
                <div className={styles.profileStat} onClick={handleFollowingClick}>
                  <span className={styles.statCount}>{userProfile?.followingCount || 0}</span>
                  <span className={styles.statLabel}>Following</span>
                </div>
              </div>

              <div className={styles.profileBio}>{userProfile?.bio}</div>
            </div>
          </div>

          <div className={styles.tabs}>
            <div
              className={`${styles.tab} ${activeTab === 'posts' ? styles.activeTab : ''}`}
              onClick={() => setActiveTab('posts')}
            >
              <span>Posts</span>
            </div>
            <div
              className={`${styles.tab} ${activeTab === 'liked' ? styles.activeTab : ''}`}
              onClick={() => setActiveTab('liked')}
            >
              <span>Liked</span>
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
        <div className={styles.modalOverlay} onClick={() => setShowFollowingModal(false)}>
          <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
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
        <div className={styles.modalOverlay} onClick={() => setShowFollowersModal(false)}>
          <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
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
      <PostModal />
    </div>
  );
}

const BASE_URL = 'http://localhost:8080';
