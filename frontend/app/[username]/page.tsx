'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import styles from './username.module.css';
import Link from 'next/link';
import axios from 'axios';
import toast from 'react-hot-toast';

interface User {
  id: number;
  nickname: string;
  username: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  status?: string;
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
  comment_count: number;
  comments?: {
    id: number;
    content: string;
    user_id: number;
    username: string;
    created_at: string;
  }[];
  showComments?: boolean;
  image_url: string | null;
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
  comment_count: number;
  comments?: {
    id: number;
    content: string;
    user_id: number;
    username: string;
    created_at: string;
  }[];
  showComments?: boolean;
  image_url: string | null;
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

const Modal = ({ isOpen, onClose, post, children, title }: { 
  isOpen: boolean; 
  onClose: () => void; 
  post?: Post;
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
            <>
              <div className={styles.modalImageSection}>
                {post.image_url && (
                  <Image
                    src={post.image_url}
                    alt="Post"
                    width={600}
                    height={600}
                    className={styles.modalImage}
                  />
                )}
              </div>
              <div className={styles.modalContentSection}>
                <div className={styles.modalPostHeader}>
                  <Image
                    src={post.avatar || "http://localhost:8080/uploads/avatars/avatar.png"}
                    alt={post.nickname}
                    width={32}
                    height={32}
                    className={styles.modalPostAvatar}
                  />
                  <span>{post.nickname}</span>
                </div>
                <div className={styles.modalPostContent}>
                  <p>{post.post_content}</p>
                  <div className={styles.modalPostStats}>
                    <span className={styles.modalPostStat}>
                      <span>❤️</span> {post.like_count}
                    </span>
                    <span className={styles.modalPostStat}>
                      <span>👎</span> {post.dislike_count}
                    </span>
                  </div>
                  <div className={styles.modalPostDate}>
                    {new Date(post.post_created_at).toLocaleDateString()}
                  </div>
                  <div className={styles.commentsSection}>
                    <div className={styles.noComments}>No comments yet</div>
                  </div>
                </div>
              </div>
            </>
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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [postsError, setPostsError] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [currentUserNickname, setCurrentUserNickname] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [sessionUserId, setSessionUserId] = useState<string>('');
  const [showPostModal, setShowPostModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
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
  const [followLoading, setFollowLoading] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);

  const canViewFollowers = () => {
    return userProfile?.isCurrentUser || 
           userProfile?.profileVisibility === 'public' || 
           followStatus === 'accepted';
  };

  const fetchPosts = async () => {
    if (!userProfile?.userID) return;

    try {
      const endpoint = activeTab === 'posts' 
        ? `http://localhost:8080/api/user/posts?userId=${userProfile.userID}`
        : `http://localhost:8080/api/posts/liked/${userProfile.userID}`;

      console.log('Fetching posts from:', endpoint);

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
      console.log('Posts response:', data);

      if (data.success) {
        if (activeTab === 'posts') {
          setPosts(data.posts || []);
          setPostsError('');
        } else {
          setLikedPosts(data.posts || []);
          setPostsError('');
        }
      } else {
        if (activeTab === 'posts') {
          setPosts([]);
          setPostsError(data.error || 'Failed to fetch posts');
        } else {
          setLikedPosts([]);
          setPostsError(data.error || 'Failed to fetch posts');
        }
      }
    } catch (error) {
      console.error('Error fetching posts:', error);
      if (activeTab === 'posts') {
        setPosts([]);
        setPostsError('Failed to fetch posts');
      } else {
        setLikedPosts([]);
        setPostsError('Failed to fetch posts');
      }
    }
  };

  useEffect(() => {
    if (!isLoading && userProfile) {
      fetchPosts();
    }
  }, [userProfile, isLoading, activeTab]);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!username) return;

      try {
        console.log('Fetching profile for username:', username);
        
        // First check if user is logged in
        const sessionResponse = await fetch('http://localhost:8080/api/session', {
          credentials: 'include',
        });

        if (!sessionResponse.ok) {
          router.push('/login');
          return;
        }

        const sessionData = await sessionResponse.json();
        if (!sessionData.success || !sessionData.loggedIn) {
          router.push('/login');
          return;
        }
        setCurrentUserId(sessionData.userID);

        // Fetch profile by username
        const profileResponse = await fetch(`http://localhost:8080/api/user/profile?username=${encodeURIComponent(username)}`, {
          credentials: 'include',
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
          setUserProfile({
            userID: data.profile.userID,
            username: data.profile.username,
            nickname: data.profile.nickname,
            firstName: data.profile.firstName || '',
            lastName: data.profile.lastName || '',
            bio: data.profile.bio || '',
            gender: data.profile.gender || '',
            avatar: data.profile.avatar || DEFAULT_AVATAR,
            followersCount: data.profile.followersCount || 0,
            followingCount: data.profile.followingCount || 0,
            postsCount: data.profile.postsCount || 0,
            isCurrentUser: sessionData.userID === data.profile.userID,
            profileVisibility: data.profile.profileVisibility || 'public'
          });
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

    fetchProfile();
  }, [username, router]);

  useEffect(() => {
    if (userProfile?.userID) {
      checkFollowStatus();
    }
  }, [userProfile?.userID]);

  const checkFollowStatus = async () => {
    if (!userProfile?.userID) return;
    
    try {
      const response = await fetch(`http://localhost:8080/api/follow/status?targetUserId=${userProfile.userID}`, {
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch follow status');
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus(data.status || 'none');
      }
    } catch (error) {
      console.error('Error checking follow status:', error);
    }
  };

  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/session', {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          if (data.userID) {
            setCurrentUserId(data.userID);
          }
        } else {
          router.push('/login');
        }
      } catch (error) {
        console.error('Error fetching current user:', error);
        router.push('/login');
      }
    };

    fetchCurrentUser();
  }, []);

  useEffect(() => {
    const checkPendingFollowRequest = async () => {
      if (!userProfile?.userID || !userProfile.isCurrentUser) {
        console.log('Not current user profile or no userID');
        return;
      }
      console.log('Checking follow requests for current user:', userProfile.userID);

      try {
        const response = await fetch(`http://localhost:8080/api/follow-requests`, {
          credentials: 'include'
        });

        if (!response.ok) {
          console.error('Error fetching follow requests:', response.status);
          return;
        }

        const data = await response.json();
        console.log('Follow requests response:', data);
        
        if (data.success && data.requests && data.requests.length > 0) {
          // Get the first pending request
          const request = data.requests[0]; // Already filtered to pending on backend
          console.log('Found pending request:', request);
          setPendingFollowRequest(true);
          setFollowerNickname(request.nickname);
          setPendingRequest(request);
        } else {
          console.log('No pending requests found');
          setPendingFollowRequest(false);
          setPendingRequest(null);
        }
      } catch (error) {
        console.error('Error checking pending follow requests:', error);
      }
    };

    checkPendingFollowRequest();
  }, [userProfile?.userID, userProfile?.isCurrentUser]);

  useEffect(() => {
    const fetchSession = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/session', {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.user?.id) {
            setSessionUserId(data.user.id.toString());
            sessionStorage.setItem('userId', data.user.id.toString());
          }
        }
      } catch (error) {
        console.error('Error fetching session:', error);
      }
    };
    fetchSession();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        if (!userProfile?.userID) return;

        // Fetch followers count
        const followersResponse = await fetch(`http://localhost:8080/api/followers?userId=${userProfile.userID}`, {
          credentials: 'include'
        });

        // Fetch following count
        const followingResponse = await fetch(`http://localhost:8080/api/following?userId=${userProfile.userID}`, {
          credentials: 'include'
        });

        // Handle 403 or other errors gracefully
        if (!followersResponse.ok || !followingResponse.ok) {
          if (followersResponse.status === 403 || followingResponse.status === 403) {
            // Private account, just return without error
            return;
          }
          // For other errors, throw normally
          throw new Error('Failed to fetch user data');
        }

        const followersData = await followersResponse.json();
        const followingData = await followingResponse.json();

        if (followersData.success) {
          setFollowers(followersData.users || []);
        }
        if (followingData.success) {
          setFollowing(followingData.users || []);
        }
      } catch (error) {
        console.error('Error fetching users:', error);
        // Don't set error state for 403
        if (error instanceof Error) {
          if (error.message !== 'Failed to fetch user data') {
            setError('Failed to load user data');
          }
        } else {
          setError('An unexpected error occurred');
        }
      }
    };

    fetchUsers();
  }, [userProfile?.userID]);

  const handleUserClick = (user: User) => {
    const sessionUserId = sessionStorage.getItem('userId');
    // If the clicked user is the current logged-in user, go to /profile
    if (user.id.toString() === sessionUserId) {
      router.push('/profile');
    } else {
      // Otherwise go to their username page
      router.push(`/${user.username || user.nickname}`);
    }
  };

  const handleFollow = async () => {
    if (!userProfile?.userID) return;
    
    try {
      setFollowLoading(true);
      setFollowError(null);
      
      // Optimistically update UI
      const isPrivate = userProfile.profileVisibility === 'private';
      const newStatus = isPrivate ? 'pending' : 'accepted';
      setFollowStatus(newStatus);
      
      if (newStatus === 'accepted') {
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + 1
        } : null);
      }

      const response = await fetch('http://localhost:8080/api/follow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId: String(userProfile.userID),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        // Revert optimistic update
        setFollowStatus('none');
        if (newStatus === 'accepted') {
          setUserProfile(prev => prev ? {
            ...prev,
            followersCount: prev.followersCount - 1
          } : null);
        }
        
        if (errorData.error && !errorData.error.includes('Already following')) {
          throw new Error(errorData.error);
        }
        // Update status if already following/requested
        await checkFollowStatus();
        return;
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus(data.status);
      }
    } catch (error: any) {
      setFollowError(error.message || 'Failed to follow user');
      console.error('Error following user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleUnfollow = async () => {
    if (!userProfile?.userID) return;

    try {
      setFollowLoading(true);
      setFollowError(null);
      
      // Optimistically update UI
      setFollowStatus('none');
      setUserProfile(prev => prev ? {
        ...prev,
        followersCount: Math.max(0, prev.followersCount - 1)
      } : null);

      const response = await fetch('http://localhost:8080/api/unfollow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId: String(userProfile.userID),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        // Revert optimistic update
        setFollowStatus('accepted');
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + 1
        } : null);
        throw new Error(errorData.error || 'Failed to unfollow user');
      }

      const data = await response.json();
      if (!data.success) {
        // Revert optimistic update if server indicates failure
        setFollowStatus('accepted');
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + 1
        } : null);
      }
    } catch (error: any) {
      setFollowError(error.message || 'Failed to unfollow user');
      console.error('Error unfollowing user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handlePostsClick = () => {
    setActiveTab('posts');
  };

  const handleFollowersClick = () => {
    if (!canViewFollowers()) return;
    setShowFollowersModal(true);
  };

  const handleFollowingClick = () => {
    if (!canViewFollowers()) return;
    setShowFollowingModal(true);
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
      const response = await fetch(`http://localhost:8080/api/comments?postId=${post.post_id}`, {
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
      
      const response = await fetch(`http://localhost:8080/api/posts/${action}/${postId}`, {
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

  const handleLikeDislike = async (postId: number, action: 'like' | 'dislike') => {
    try {
      const response = await fetch(`http://localhost:8080/api/posts/${action}`, {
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

      // Refresh posts after like/dislike
      if (!isLoading && userProfile) {
        fetchPosts();
      }
    } catch (error) {
      console.error('Error updating like/dislike:', error);
    }
  };

  const getFollowButtonText = () => {
    if (followLoading) {
      return '...';
    }
    switch (followStatus) {
      case 'pending':
        return 'Requested';
      case 'accepted':
        return 'Following';
      default:
        return 'Follow';
    }
  };

  const handleFollowRequestResponse = async (accept: boolean, requestId: number) => {
    try {
      setFollowRequestLoading(requestId);
      setFollowRequestError(null);
      
      // Optimistically update UI
      setFollowRequests(prev => prev.filter(request => request.id !== requestId));
      if (accept) {
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + 1
        } : null);
      }

      const endpoint = accept ? 'accept' : 'reject';
      const response = await fetch(`http://localhost:8080/api/follow-request/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          requestId
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        // Revert optimistic updates
        setFollowRequests(prev => [...prev, followRequests.find(r => r.id === requestId)!]);
        if (accept) {
          setUserProfile(prev => prev ? {
            ...prev,
            followersCount: prev.followersCount - 1
          } : null);
        }
        throw new Error(data.error || `Failed to ${accept ? 'accept' : 'reject'} follow request`);
      }

      if (data.success) {
        setShowFollowRequests(prev => {
          const updatedRequests = prev && followRequests.length > 1;
          return updatedRequests;
        });
        setPendingFollowRequest(false);
        setFollowStatus(accept ? 'accepted' : 'none');
      }
    } catch (error) {
      setFollowRequestError(error instanceof Error ? error.message : 'Failed to process request');
      console.error('Error handling follow request:', error);
    } finally {
      setFollowRequestLoading(null);
    }
  };

  const handleRejectFollowRequest = async (requestId: number) => {
    try {
      const response = await fetch('http://localhost:8080/api/follow/reject', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ requestId }),
      });

      if (!response.ok) {
        throw new Error('Failed to reject follow request');
      }

      const data = await response.json();
      if (data.success) {
        // Update local state immediately
        setFollowRequests(prev => prev.filter(request => request.id !== requestId));
        setShowFollowRequests(prev => {
          const updatedRequests = prev && followRequests.length > 1;
          return updatedRequests;
        });
        setPendingFollowRequest(false);
        setPendingRequest(null);
        setFollowStatus('none');
        
        if (userProfile) {
          const updatedProfile = {
            ...userProfile,
            followersCount: Math.max(0, userProfile.followersCount)
          };
          setUserProfile(updatedProfile);
        }
      }
    } catch (error) {
      console.error('Error rejecting follow request:', error);
      setFollowStatus('none');
    }
  };

  const fetchFollowRequests = async () => {
    if (!userProfile?.isCurrentUser) return;

    try {
      const response = await fetch('http://localhost:8080/api/follow-requests', {
        credentials: 'include'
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
      if (data.success && Array.isArray(data.requests)) {
        setFollowRequests(data.requests);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
    }
  };

  const handleFollowRequest = async (requestId: number, action: 'accept' | 'reject') => {
    try {
      const response = await fetch(`http://localhost:8080/api/follow-request/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          requestId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to process follow request');
      }

      const data = await response.json();
      if (data.success) {
        // Refresh the follow requests list
        fetchFollowRequests();
        // Update followers count if accepted
        if (action === 'accept' && userProfile) {
          setUserProfile({
            ...userProfile,
            followersCount: userProfile.followersCount + 1
          });
        }
      }
    } catch (error) {
      console.error('Error handling follow request:', error);
    }
  };

  const handleAcceptFollow = async (requestId: number) => {
    try {
      const response = await fetch(`http://localhost:8080/api/follow-request/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ requestId })
      });

      if (!response.ok) {
        throw new Error('Failed to accept follow request');
      }

      const data = await response.json();
      if (data.success) {
        // Remove this request from the list
        setFollowRequests(prev => prev.filter(r => r.id !== requestId));
        setHasRequestedToFollow(false);
        // Update followers count
        if (userProfile) {
          const updatedProfile = { ...userProfile };
          updatedProfile.followersCount += 1;
          setUserProfile(updatedProfile);
        }
      }
    } catch (error) {
      console.error('Error accepting follow request:', error);
    }
  };

  const handleRejectFollow = async (requestId: number) => {
    try {
      const response = await fetch(`http://localhost:8080/api/follow-request/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ requestId })
      });

      if (!response.ok) {
        throw new Error('Failed to reject follow request');
      }

      const data = await response.json();
      if (data.success) {
        // Remove this request from the list
        setFollowRequests(prev => prev.filter(r => r.id !== requestId));
        setHasRequestedToFollow(false);
      }
    } catch (error) {
      console.error('Error rejecting follow request:', error);
    }
  };

  useEffect(() => {
    const fetchFollowRequests = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/follow-requests', {
          credentials: 'include'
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
      if (data.success && Array.isArray(data.requests)) {
        setFollowRequests(data.requests);
        setShowFollowRequests(data.requests.length > 0);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
    }
  };

  if (userProfile?.isCurrentUser) {
    fetchFollowRequests();
  }
  }, [userProfile]);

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
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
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
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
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
      <div className={styles.postsGrid}>
        {postsToDisplay.map((post) => (
          <div key={post.post_id} className={styles.postCard}>
            <div className={styles.postHeader}>
              <Image
                src={getAvatarUrl(post.avatar)}
                alt={`${post.nickname}'s avatar`}
                width={40}
                height={40}
                className={styles.postAvatar}
              />
              <span className={styles.postUsername}>{post.nickname}</span>
            </div>
            
            <div className={styles.postContent}>{post.post_content}</div>
            
            {post.image_url && (
              <div className={styles.postImageContainer}>
                <Image
                  src={post.image_url}
                  alt="Post image"
                  fill
                  className={styles.postImage}
                />
              </div>
            )}
            
            <div className={styles.postStats}>
              <div 
                className={`${styles.likeCount} ${post.user_liked ? styles.liked : ''}`}
                onClick={() => handleLike(post.post_id, post.user_liked)}
              >
                ❤️ {post.like_count}
              </div>
              <div className={styles.dislikeCount}>
                👎 {post.dislike_count}
              </div>
            </div>
            
            <div className={styles.postDate}>
              {new Date(post.post_created_at).toLocaleDateString()}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderModalContent = () => {
    const users = showFollowersModal ? followers : following;
    return (
      <div className={styles.userList}>
        {users.map((user) => (
          <div key={user.id} className={styles.userItem} onClick={() => handleUserClick(user)}>
            <div className={styles.userInfo}>
              <Image
                src={getAvatarUrl(user.avatar)}
                alt={`${user.nickname}'s avatar`}
                width={44}
                height={44}
                className={styles.avatar}
              />
              <div className={styles.userTextInfo}>
                <span className={styles.userName}>{user.nickname}</span>
                <span className={styles.userHandle}>@{user.username}</span>
                <span className={styles.fullName}>{user.firstName} {user.lastName}</span>
              </div>
            </div>
          </div>
        ))}
        {users.length === 0 && (
          <div className={styles.noUsers}>
            No {showFollowersModal ? 'followers' : 'following'} yet
          </div>
        )}
      </div>
    );
  };

  const renderFollowRequestActions = (request: FollowRequest) => {
    const isLoading = followRequestLoading === request.id;
    return (
      <div className={styles.followRequestActions}>
        <button
          onClick={() => handleFollowRequestResponse(true, request.id)}
          className={`${styles.acceptButton} ${isLoading ? styles.loading : ''}`}
          disabled={isLoading}
        >
          {isLoading ? '...' : 'Accept'}
        </button>
        <button
          onClick={() => handleFollowRequestResponse(false, request.id)}
          className={`${styles.rejectButton} ${isLoading ? styles.loading : ''}`}
          disabled={isLoading}
        >
          {isLoading ? '...' : 'Reject'}
        </button>
      </div>
    );
  };

  const fetchComments = async (postId: number) => {
    try {
      const response = await axios.get(`${BASE_URL}/api/comments`, {
        params: { postId },
        withCredentials: true
      });

      if (response.data.success) {
        setPosts(prevPosts => prevPosts.map(p => 
          p.post_id === postId
            ? { 
                ...p, 
                comments: response.data.comments,
                comment_count: response.data.comments.length 
              }
            : p
        ));
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
      toast.error('Failed to load comments');
    }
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

        <div className={styles.profileContainer}>
          <div className={styles.profileHeader}>
            <div className={styles.avatarSection}>
              <Image
                src={getAvatarUrl(userProfile?.avatar)}
                alt={`${userProfile?.nickname}'s avatar`}
                width={150}
                height={150}
                className={styles.profilePicture}
              />
            </div>
            <div className={styles.profileInfo}>
              <div className={styles.nameSection}>
                <h1 className={styles.profileName}>
                  {userProfile?.nickname}
                  {userProfile?.verified && (
                    <span title="Verified" className="text-blue-500">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-6 h-6"
                      >
                        <path
                          fillRule="evenodd"
                          d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </span>
                  )}
                </h1>
              </div>
              <div className={styles.usernameSection}>
                <span className={styles.username}>@{userProfile?.username}</span>
              </div>
              <div className={styles.bio}>{userProfile?.bio}</div>
              <div className={styles.statsSection}>
                <div className={styles.statItem}>
                  <span className={styles.statValue}>{userProfile?.postsCount || 0}</span>
                  <span className={styles.statLabel}>Posts</span>
                </div>
                <div className={styles.statItem}>
                  <span className={styles.statValue}>{userProfile?.followersCount || 0}</span>
                  <span className={styles.statLabel}>Followers</span>
                </div>
                <div className={styles.statItem}>
                  <span className={styles.statValue}>{userProfile?.followingCount || 0}</span>
                  <span className={styles.statLabel}>Following</span>
                </div>
              </div>
              {!userProfile?.isCurrentUser && (
                <button
                  onClick={handleFollow}
                  disabled={followLoading}
                  className={`${styles.actionButton} ${
                    followStatus === 'accepted' ? styles.followingButton : styles.followButton
                  }`}
                >
                  {followLoading ? (
                    <span className="flex items-center justify-center">
                      <svg
                        className="animate-spin -ml-1 mr-2 h-4 w-4 text-white"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Loading...
                    </span>
                  ) : followStatus === 'accepted' ? (
                    'Following'
                  ) : followStatus === 'pending' ? (
                    'Requested'
                  ) : (
                    'Follow'
                  )}
                </button>
              )}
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
      <Modal
        isOpen={showFollowRequests}
        onClose={() => setShowFollowRequests(false)}
        title="Follow Requests"
      >
        <div className={styles.followRequestsContainer}>
          {followRequests.map((request) => (
            <div key={request.id} className={styles.followRequestItem}>
              <div className={styles.requestUserInfo}>
                <Image
                  src={request.avatar || DEFAULT_AVATAR}
                  alt={request.nickname}
                  width={40}
                  height={40}
                  className={styles.requestAvatar}
                />
                <div className={styles.requestUserDetails}>
                  <span className={styles.requestUsername}>{request.nickname}</span>
                  <span className={styles.requestName}>
                    {request.first_name} {request.last_name}
                  </span>
                </div>
              </div>
              <div className={styles.requestActions}>
                {renderFollowRequestActions(request)}
              </div>
            </div>
          ))}
          {followRequests.length === 0 && (
            <p className={styles.noRequests}>No follow requests</p>
          )}
        </div>
      </Modal>
    </div>
  );
}

const BASE_URL = 'http://localhost:8080';
