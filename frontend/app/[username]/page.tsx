'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import styles from './username.module.css';
import Link from 'next/link';
import axios from 'axios';
import toast from 'react-hot-toast';

interface User {
  id: number;
  nickname: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  isFollowing?: boolean;
  isCurrentUser?: boolean;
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
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [postsError, setPostsError] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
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
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [followLoading, setFollowLoading] = useState(false);
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const ws = useRef<WebSocket | null>(null);

  const setupWebSocket = () => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.close();
    }

    const wsUrl = `ws://${BASE_URL.replace('http://', '')}`;
    ws.current = new WebSocket(`${wsUrl}/ws?username=${username}`);

    ws.current.onopen = () => {
      console.log('WebSocket connection established');
    };

    ws.current.onmessage = (event) => {
      try {
        const update = JSON.parse(event.data);
        console.log('WebSocket message received:', update);

        // Handle different types of updates
        switch (update.type) {
          case 'like':
          case 'dislike':
            if (update.postId) {
              setPosts(prev => prev.map(post => 
                post.post_id === parseInt(update.postId)
                  ? { ...post, like_count: update.likes, dislike_count: update.dislikes }
                  : post
              ));
            }
            break;
          case 'comment':
            if (update.postId) {
              setPosts(prev => prev.map(post =>
                post.post_id === parseInt(update.postId)
                  ? { 
                      ...post, 
                      comments: post.comments ? [...post.comments, update.comment] : [update.comment],
                      comment_count: (post.comment_count || 0) + 1
                    }
                  : post
              ));
            }
            break;
          case 'follow':
          case 'unfollow':
            // Refresh followers and following lists
            fetchFollowersAndFollowing();
            // Update follow status if this update is for the current profile
            if (userProfile && (update.fromUser === userProfile.username || update.toUser === userProfile.username)) {
              checkFollowStatus();
            }
            break;
          case 'follow_request':
            // Refresh follow requests list
            fetchFollowRequests();
            break;
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    };

    ws.current.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.current.onclose = (event) => {
      console.log('WebSocket connection closed:', event.code, event.reason);
      // Attempt to reconnect after a delay, unless it was intentionally closed
      if (!event.wasClean) {
        setTimeout(() => setupWebSocket(), 3000);
      }
    };
  };

  useEffect(() => {
    setupWebSocket();
    return () => {
      if (ws.current) {
        // Indicate intentional closure
        const socket = ws.current;
        socket.onclose = null; // Remove reconnection logic
        socket.close();
      }
    };
  }, [username]);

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
        if (response.status === 404) {
          setPosts([]);
          setPostsError("No posts made yet");
          return;
        }
        throw new Error(`Failed to fetch ${activeTab}`);
      }

      const data = await response.json();
      console.log('Posts response:', data);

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

  useEffect(() => {
    if (!isLoading && userProfile) {
      fetchPosts();
    }
  }, [userProfile, activeTab, isLoading, router]);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!username) return;

      try {
        console.log('Fetching profile for username:', username);
        
        // First check if user is logged in
        const sessionResponse = await fetch(`${BASE_URL}/api/session`, {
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
        const profileResponse = await fetch(`${BASE_URL}/api/user/profile?username=${encodeURIComponent(username)}`, {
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
          const isCurrentUser = sessionData.userID === data.profile.userID;
          
          // If this is the current user's profile, redirect to /profile
          if (isCurrentUser) {
            router.replace('/profile');
            return;
          }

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
            isCurrentUser: isCurrentUser,
            profileVisibility: data.profile.profileVisibility || 'public',
            verified: data.profile.verified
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
      const response = await fetch(`${BASE_URL}/api/follow/status?targetUserId=${userProfile.userID}`, {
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

  const fetchFollowersAndFollowing = async () => {
    if (!userProfile?.userID) return;

    setUsersLoading(true);
    setUsersError('');
    try {
      const followersResponse = await fetch(`${BASE_URL}/api/followers?userId=${userProfile.userID}`, {
        credentials: 'include'
      });
      const followingResponse = await fetch(`${BASE_URL}/api/following?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!followersResponse.ok || !followingResponse.ok) {
        throw new Error('Failed to fetch users');
      }

      const followersData = await followersResponse.json();
      const followingData = await followingResponse.json();

      setFollowers(followersData.users || []);
      setFollowing(followingData.users || []);
    } catch (error) {
      setUsersError('Failed to load users');
      console.error('Error fetching followers/following:', error);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (userProfile?.userID) {
      fetchFollowersAndFollowing();
    }
  }, [userProfile?.userID]);

  const renderModalContent = () => {
    const users = showFollowersModal ? followers : following;
    const title = showFollowersModal ? 'Followers' : 'Following';
    
    return (
      <div className={styles.userListContainer}>
        <h2 className={styles.modalTitle}>{title}</h2>
        <div className={styles.userList}>
          {users.map((user) => (
            <div key={user.id} className={styles.userItem}>
              <div className={styles.userInfo} onClick={() => handleUserClick(user)}>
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
              {currentUser && currentUser.id !== user.id && (
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    user.isFollowing ? handleUnfollow(user.id.toString()) : handleFollow(user.id.toString());
                  }}
                  className={`${styles.followButton} ${user.isFollowing ? styles.following : ''}`}
                  disabled={followLoading}
                >
                  {user.isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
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

  const handleUserClick = (user: User) => {
    if (currentUser && user.id === currentUser.id) {
      router.push('/profile');
    } else {
      router.push(`/${user.username}`);
    }
  };

  const handleFollow = async (targetUserId: string) => {
    if (!currentUser) return;
    
    try {
      setFollowLoading(true);
      setFollowError(null);
      
      // Optimistically update UI
      const targetUser = [...followers, ...following].find(u => String(u.id) === targetUserId);
      if (targetUser) {
        setFollowers(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: true } : user
        ));
        setFollowing(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: true } : user
        ));
      }

      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Revert optimistic update
        setFollowers(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: false } : user
        ));
        setFollowing(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: false } : user
        ));
        
        throw new Error(data.error || 'Failed to follow user');
      }

      // Don't need to refresh immediately as WebSocket will handle it
      // The server will send a follow notification that will trigger the refresh
    } catch (error) {
      setFollowError(error instanceof Error ? error.message : 'Failed to follow user');
      console.error('Error following user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleUnfollow = async (targetUserId: string) => {
    if (!currentUser) return;

    try {
      setFollowLoading(true);
      setFollowError(null);
      
      // Optimistically update UI
      const targetUser = [...followers, ...following].find(u => String(u.id) === targetUserId);
      if (targetUser) {
        setFollowers(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: false } : user
        ));
        setFollowing(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: false } : user
        ));
      }

      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Revert optimistic update
        setFollowers(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: true } : user
        ));
        setFollowing(prev => prev.map(user => 
          user.id === parseInt(targetUserId) ? { ...user, isFollowing: true } : user
        ));
        
        throw new Error(data.error || 'Failed to unfollow user');
      }

      // Don't need to refresh immediately as WebSocket will handle it
      // The server will send an unfollow notification that will trigger the refresh
    } catch (error) {
      setFollowError(error instanceof Error ? error.message : 'Failed to unfollow user');
      console.error('Error unfollowing user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handlePostsClick = () => {
    setActiveTab('posts');
  };

  const handleFollowersClick = () => {
    setShowFollowersModal(true);
  };

  const handleFollowingClick = () => {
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
      if (data.success) {
        setPostComments(data.comments || []);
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

  const handleLikeDislike = async (postId: number, action: 'like' | 'dislike') => {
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

      // Refresh the posts to get updated like/dislike counts
      await fetchPosts();

      // If we're in the modal view, update the selected post
      if (selectedPost && selectedPost.post_id === postId) {
        const updatedPosts = activeTab === 'liked' ? likedPosts : posts;
        const updatedPost = updatedPosts.find(p => p.post_id === postId);
        if (updatedPost) {
          setSelectedPost(updatedPost);
        }
      }
    } catch (error) {
      console.error('Error updating like/dislike:', error);
      toast.error('Failed to update like/dislike');
    }
  };

  const handleComment = async (postId: number, comment: string) => {
    try {
      const response = await fetch('http://localhost:8080/api/comments/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          postId,
          content: comment,
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to add comment');
      }

      // Refresh comments for the selected post
      await fetchPostComments(postId);
      
      // Clear the comment input
      setNewComment('');
      
      toast.success('Comment added successfully');
    } catch (error) {
      console.error('Error adding comment:', error);
      toast.error('Failed to add comment');
    }
  };

  const fetchPostComments = async (postId: number) => {
    try {
      const response = await fetch(`http://localhost:8080/api/comments?postId=${postId}`, {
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
      if (data.success) {
        setPostComments(data.comments || []);
      } else {
        setPostComments([]);
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      setPostComments([]);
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
      const response = await fetch(`${BASE_URL}/api/follow-request/${endpoint}`, {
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
      const response = await fetch(`${BASE_URL}/api/follow/reject`, {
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
      const response = await fetch(`${BASE_URL}/api/follow-requests`, {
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
      const response = await fetch(`${BASE_URL}/api/follow-request/${action}`, {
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
      const response = await fetch(`${BASE_URL}/api/follow-request/accept`, {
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
      const response = await fetch(`${BASE_URL}/api/follow-request/reject`, {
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
        const response = await fetch(`${BASE_URL}/api/follow-requests`, {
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
    fetchFollowRequests();
  }, [userProfile]);

  const handlePostLike = async (post: Post) => {
    if (!post) return;
    
    try {
      const action = post.user_liked ? 'unlike' : 'like';
      const response = await fetch(`${BASE_URL}/api/posts/${action}/${post.post_id}`, {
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
        throw new Error('Failed to update like');
      }

      // Update local state optimistically
      setSelectedPost(prev => {
        if (!prev) return null;
        return {
          ...prev,
          like_count: prev.like_count + (action === 'like' ? 1 : -1),
          user_liked: !prev.user_liked,
          // If the post was disliked and user clicks like, remove the dislike
          user_disliked: prev.user_disliked && action === 'like' ? false : prev.user_disliked,
          dislike_count: prev.user_disliked && action === 'like' ? prev.dislike_count - 1 : prev.dislike_count
        };
      });

      // Refresh posts to update the grid view
      fetchPosts();
    } catch (error) {
      console.error('Error updating like:', error);
      toast.error('Failed to update like');
    }
  };

  const handlePostDislike = async (post: Post) => {
    if (!post) return;
    
    try {
      const action = post.user_disliked ? 'undislike' : 'dislike';
      const response = await fetch(`${BASE_URL}/api/posts/${action}/${post.post_id}`, {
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
        throw new Error('Failed to update dislike');
      }

      // Update local state optimistically
      setSelectedPost(prev => {
        if (!prev) return null;
        return {
          ...prev,
          dislike_count: prev.dislike_count + (action === 'dislike' ? 1 : -1),
          user_disliked: !prev.user_disliked,
          // If the post was liked and user clicks dislike, remove the like
          user_liked: prev.user_liked && action === 'dislike' ? false : prev.user_liked,
          like_count: prev.user_liked && action === 'dislike' ? prev.like_count - 1 : prev.like_count
        };
      });

      // Refresh posts to update the grid view
      fetchPosts();
    } catch (error) {
      console.error('Error updating dislike:', error);
      toast.error('Failed to update dislike');
    }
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
        setSelectedPost(prev => prev ? {
          ...prev,
          comment_count: prev.comment_count + 1
        } : null);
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

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to follow user');
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus('accepted');
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + 1
        } : null);
      }
    } catch (error) {
      setFollowError(error instanceof Error ? error.message : 'Failed to follow user');
      console.error('Error following user:', error);
    } finally {
      setFollowLoading(false);
    }
  };

  const handleProfileUnfollow = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!userProfile?.userID) return;

    try {
      setFollowLoading(true);
      setFollowError(null);
      
      const response = await fetch(`${BASE_URL}/api/unfollow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId: userProfile.userID
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to unfollow user');
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus('none');
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: Math.max(0, prev.followersCount - 1)
        } : null);
      }
    } catch (error) {
      setFollowError(error instanceof Error ? error.message : 'Failed to unfollow user');
      console.error('Error unfollowing user:', error);
    } finally {
      setFollowLoading(false);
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
      <div className={styles.contentArea}>
        <div className={styles.postsGrid}>
          {postsToDisplay.map((post) => (
            <div key={post.post_id} className={styles.postCard}>
              <div className={styles.postHeader}>
                <Link href={`/${post.nickname}`}>
                  <Image
                    src={getAvatarUrl(post.avatar)}
                    alt={post.nickname}
                    width={40}
                    height={40}
                    className={styles.postAvatar}
                  />
                </Link>
                <div className={styles.postUserInfo}>
                  <Link href={`/${post.nickname}`} className={styles.postUsername}>@{post.username}</Link>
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
                <button 
                  className={`${styles.statButton} ${post.user_liked ? styles.liked : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLike(post.post_id, post.user_liked);
                  }}
                >
                  <span className={styles.statIcon}>❤️</span>
                  <span className={styles.statCount}>{post.like_count}</span>
                </button>
                <button 
                  className={`${styles.statButton} ${post.user_disliked ? styles.disliked : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleLikeDislike(post.post_id, 'dislike');
                  }}
                >
                  <span className={styles.statIcon}>👎</span>
                  <span className={styles.statCount}>{post.dislike_count}</span>
                </button>
                <button className={styles.commentButton}>
                  <span className={styles.statIcon}>💬</span>
                  <span className={styles.statCount}>{post.comment_count || 0}</span>
                </button>
              </div>
              <div className={styles.postDate}>
                {new Date(post.post_created_at).toLocaleDateString()}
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
                <div 
                  className={`${styles.statItem} ${canViewFollowers() ? styles.clickable : ''}`}
                  onClick={() => canViewFollowers() && setShowFollowersModal(true)}
                >
                  <span className={styles.statValue}>{userProfile?.followersCount || 0}</span>
                  <span className={styles.statLabel}>Followers</span>
                </div>
                <div 
                  className={styles.statItem}
                  onClick={() => setShowFollowingModal(true)}
                >
                  <span className={styles.statValue}>{userProfile?.followingCount || 0}</span>
                  <span className={styles.statLabel}>Following</span>
                </div>
              </div>
              {!userProfile?.isCurrentUser && (
                <button
                  onClick={followStatus === 'accepted' ? handleProfileUnfollow : handleProfileFollow}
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
                <div className={styles.userList}>
                  {following.map(user => (
                    <Link 
                      href={user.isCurrentUser ? '/profile' : `/${user.username}`}
                      key={user.id} 
                      className={styles.userItem}
                      onClick={() => setShowFollowingModal(false)}
                    >
                      <div className={styles.userInfo}>
                        <Image
                          src={getAvatarUrl(user.avatar)}
                          alt={`${user.nickname}'s avatar`}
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
                          <span className={styles.userName}>{user.nickname}</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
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
                <div className={styles.userList}>
                  {followers.map(user => (
                    <Link 
                      href={user.isCurrentUser ? '/profile' : `/${user.username}`}
                      key={user.id} 
                      className={styles.userItem}
                      onClick={() => setShowFollowersModal(false)}
                    >
                      <div className={styles.userInfo}>
                        <Image
                          src={getAvatarUrl(user.avatar)}
                          alt={`${user.nickname}'s avatar`}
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
                          <span className={styles.userName}>{user.nickname}</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <Modal
        isOpen={showPostModal}
        onClose={() => {
          setShowPostModal(false);
          setSelectedPost(null);
          setPostComments([]);
          setNewComment('');
        }}
        post={selectedPost}
      >
        {selectedPost && (
          <div className={styles.modalPostSection}>
            <div className={styles.modalImageContainer}>
              {selectedPost.image_path && (
                <Image
                  src={`${BASE_URL}/${selectedPost.image_path}`}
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
                  src={getAvatarUrl(selectedPost.avatar)}
                  alt={selectedPost.nickname}
                  width={32}
                  height={32}
                  className={styles.modalAvatar}
                />
                <span className={styles.modalUsername}>@{selectedPost.username}</span>
                <span className={styles.modalNickname}>{selectedPost.nickname}</span>
              </div>

              <div className={styles.modalPostText}>
                {selectedPost.post_content}
              </div>

              <div className={styles.modalPostStats}>
                <button 
                  className={`${styles.modalStatButton} ${selectedPost.user_liked ? styles.liked : ''}`}
                  onClick={() => handlePostLike(selectedPost)}
                >
                  <span>❤️</span>
                  {selectedPost.like_count}
                </button>
                <button 
                  className={`${styles.modalStatButton} ${selectedPost.user_disliked ? styles.disliked : ''}`}
                  onClick={() => handlePostDislike(selectedPost)}
                >
                  <span>👎</span>
                  {selectedPost.dislike_count}
                </button>
              </div>

              <div className={styles.modalCommentSection}>
                <div className={styles.modalComments}>
                  {postComments.map((comment) => (
                    <div key={comment.id} className={styles.modalComment}>
                      <Image
                        src={getAvatarUrl(comment.avatar)}
                        alt={comment.username}
                        width={32}
                        height={32}
                        className={styles.modalCommentAvatar}
                      />
                      <div className={styles.modalCommentContent}>
                        <span className={styles.modalCommentUsername}>@{comment.username}</span>
                        <p className={styles.modalCommentText}>{comment.content}</p>
                      </div>
                    </div>
                  ))}
                  {postComments.length === 0 && (
                    <div className={styles.noComments}>No comments yet</div>
                  )}
                </div>

                <form onSubmit={handleCommentSubmit} className={styles.modalCommentForm}>
                  <input
                    type="text"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Add a comment..."
                    className={styles.modalCommentInput}
                    maxLength={500}
                  />
                  <button
                    type="submit"
                    disabled={!newComment.trim() || isSubmittingComment}
                    className={styles.modalCommentButton}
                  >
                    {isSubmittingComment ? 'Posting...' : 'Post'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

const BASE_URL = 'http://localhost:8080';
