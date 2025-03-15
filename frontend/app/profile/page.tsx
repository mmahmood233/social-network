'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './profile.module.css';
import followRequestStyles from './followRequests.module.css';
import { BellIcon } from '@heroicons/react/24/solid';
import toast from 'react-hot-toast';
import axios from 'axios';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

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
  group_id: number;
  group_name: string;
  group_avatar: string;
  notification_type: string;
  notification_text: string;
  created_at: string;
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

function ProfilePage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked' | 'followers' | 'following'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [postsError, setPostsError] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [postComments, setPostComments] = useState<Comment[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserNickname, setCurrentUserNickname] = useState('');
  const [showFollowRequests, setShowFollowRequests] = useState(false);
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
  const [acceptedRequests, setAcceptedRequests] = useState<FollowRequest[]>([]);
  const [rejectedRequests, setRejectedRequests] = useState<FollowRequest[]>([]);
  const [unreadRequestsCount, setUnreadRequestsCount] = useState(0);
  const [showNotification, setShowNotification] = useState(false);
  const [groupNotifications, setGroupNotifications] = useState<GroupNotification[]>([]);
  const [unreadGroupNotificationsCount, setUnreadGroupNotificationsCount] = useState(0);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

  // Fetch follow requests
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
      console.log('Follow requests:', data);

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
      const response = await axios.get(`${BASE_URL}/api/notifications`, {
        withCredentials: true
      });
      
      if (response.data.success) {
        const allNotifications = response.data.notifications || [];
        setGroupNotifications(allNotifications);
        setUnreadGroupNotificationsCount(allNotifications.filter(n => !n.read).length);
      }
    } catch (error) {
      console.error('Error fetching group notifications:', error);
    }
  };

  // Clean notification messages by removing text inside brackets
  const cleanNotificationMessage = (message: string | undefined): string => {
    if (!message) return '';
    // Remove patterns like (variableName:value) or (variableName:value,anotherName:value)
    return message.replace(/\s*\([^)]*?\)/g, '');
  };

  // Function to mark group notification as read
  const handleMarkAsRead = async (notificationId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/notifications/mark-as-read`, {
        notificationId
      }, {
        withCredentials: true
      });

      if (response.data.success) {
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
        throw new Error(response.data.error || 'Failed to mark notification as read');
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Fetch follow requests when component mounts
  useEffect(() => {
    fetchFollowRequests();
    fetchGroupNotifications();
    
    // Set up polling for notifications
    const interval = setInterval(() => {
      fetchFollowRequests();
      fetchGroupNotifications();
    }, 30000); // Poll every 30 seconds
    
    return () => {
      clearInterval(interval);
    };
  }, []);

  // Handle accept/reject follow request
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
        throw new Error(errorData.message || 'Failed to process follow request');
      }

      const data = await response.json();
      if (data.success) {
        // Refresh the follow requests list
        fetchFollowRequests();
        // Show success message
        toast.success(`Follow request ${action}ed successfully`);
      }
    } catch (error) {
      console.error('Error handling follow request:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to process follow request');
    }
  };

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

  useEffect(() => {
    const fetchProfile = async () => {
      try {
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

        // Fetch user profile to get nickname
        const profileResponse = await fetch(`${BASE_URL}/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });
        
        if (profileResponse.ok) {
          const profileData = await profileResponse.json();
          if (profileData.success && profileData.profile) {
            setCurrentUserNickname(profileData.profile.username);
          }
        }

        const response = await fetch(`${BASE_URL}/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          if (response.status === 401) {
            router.replace('/login');
            return;
          }
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (data.success && data.profile) {
          const profileData = {
            userID: data.profile.userID || userId,
            username: data.profile.username,
            firstName: data.profile.firstName,
            lastName: data.profile.lastName,
            bio: data.profile.bio || '',
            gender: data.profile.gender || '',
            avatar: data.profile.avatar || '',
            followersCount: data.profile.followersCount || 0,
            followingCount: data.profile.followingCount || 0,
            isCurrentUser: String(data.profile.userID) === String(userId),
            profileVisibility: data.profile.profileVisibility || 'public'
          };
          setUserProfile(profileData);

          // Fetch posts immediately after setting profile
          const postsEndpoint = `${BASE_URL}/api/user/posts?userId=${profileData.userID}`;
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
        } else {
          throw new Error('Failed to load profile data');
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        setError('Failed to load profile');
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfile();
  }, [router]);

  useEffect(() => {
    const fetchPosts = async () => {
      if (!userProfile?.userID) return;

      try {
        const endpoint = activeTab === 'posts' 
          ? `${BASE_URL}/api/user/posts?userId=${userProfile.userID}`
          : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;

        console.log('Fetching posts from:', endpoint); // Add logging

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
        console.log('Posts response:', data); // Add logging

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

      try {
        const response = await fetch(`${BASE_URL}/api/follow/status?followed_id=${userProfile.userID}`, {
          credentials: 'include'
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setfollowStatus(data.status);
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
      console.log("Fetching comments for post:", post.id);
      // Clear existing comments before fetching new ones
      setPostComments([]);
      
      const response = await fetch(`${BASE_URL}/api/comments?postId=${post.id}`, {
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
      console.log("Comments data:", data);
      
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
        throw new Error(data.error || 'Failed to fetch comments');
      }
    } catch (error) {
      console.error('Error fetching comments:', error);
      toast.error('Failed to fetch comments');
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
                  like_count: Math.max(0, (comment.like_count || 0) - 1)
                };
              } 
              // If the user already disliked and is now liking, remove the dislike
              else if (action === 'like' && comment.user_disliked) {
                return {
                  ...comment,
                  user_liked: true,
                  user_disliked: false,
                  like_count: (comment.like_count || 0) + 1,
                  dislike_count: Math.max(0, (comment.dislike_count || 0) - 1)
                };
              }
              // If the user already disliked and is clicking dislike again, toggle it off
              else if (action === 'dislike' && comment.user_disliked) {
                return {
                  ...comment,
                  user_disliked: false,
                  dislike_count: Math.max(0, (comment.dislike_count || 0) - 1)
                };
              }
              // If the user already liked and is now disliking, remove the like
              else if (action === 'dislike' && comment.user_liked) {
                return {
                  ...comment,
                  user_liked: false,
                  user_disliked: true,
                  like_count: Math.max(0, (comment.like_count || 0) - 1),
                  dislike_count: (comment.dislike_count || 0) + 1
                };
              }
              // Normal case: user is liking/disliking for the first time
              else {
                return {
                  ...comment,
                  user_liked: action === 'like',
                  user_disliked: action === 'dislike',
                  like_count: action === 'like' ? (comment.like_count || 0) + 1 : (comment.like_count || 0),
                  dislike_count: action === 'dislike' ? (comment.dislike_count || 0) + 1 : (comment.dislike_count || 0)
                };
              }
            }
            return comment;
          })
        );
        
        toast.success(`Comment ${action === 'like' ? 'liked' : 'disliked'} successfully`);
      } else {
        throw new Error(data.error || `Failed to ${action} comment`);
      }
    } catch (error) {
      console.error(`Error ${action}ing comment:`, error);
      toast.error(`Failed to ${action} comment`);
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
                className={styles.avatar}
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
          if (data.success && Array.isArray(data.posts)) {
            if (activeTab === 'posts') {
              setPosts(data.posts);
            } else {
              setLikedPosts(data.posts);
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
                        className={styles.postAvatar}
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
    // Redirect to the 404 page instead of showing an inline error
    router.push('/404');
    return null;
  }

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
          {(followRequests.length + acceptedRequests.length + rejectedRequests.length + groupNotifications.filter(n => !n.read).length) > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">
              {followRequests.length + acceptedRequests.length + rejectedRequests.length + groupNotifications.filter(n => !n.read).length}
            </span>
          )}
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
              {/* Pending Follow Requests */}
              {followRequests.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Pending Follow Requests</h4>
                  {followRequests.map((request) => (
                    <div key={request.id} className="flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors">
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={getAvatarUrl(request.avatar)}
                          alt={`${request.nickname}'s avatar`}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link href={`/${request.username}`} className="hover:underline">
                          <p className="font-semibold text-gray-900 truncate">{request.nickname}</p>
                          <p className="text-sm text-gray-500 truncate">
                            {request.first_name} {request.last_name}
                          </p>
                        </Link>
                      </div>
                      <div className="flex space-x-2">
                        <button 
                          onClick={() => handleFollowRequest(request.id, 'reject')}
                          className="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                          title="Reject"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </button>
                        <button 
                          onClick={() => handleFollowRequest(request.id, 'accept')}
                          className="p-2 bg-green-500 text-white rounded-full hover:bg-green-600 transition-colors"
                          title="Accept"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Accepted Follow Requests */}
              {acceptedRequests.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Accepted Follow Requests</h4>
                  {acceptedRequests.map((request) => (
                    <div key={request.id} className="flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors">
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={getAvatarUrl(request.avatar)}
                          alt={`${request.nickname}'s avatar`}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link href={`/${request.username}`} className="hover:underline">
                          <p className="font-semibold text-gray-900 truncate">{request.nickname}</p>
                          <p className="text-sm text-gray-500 truncate">
                            {request.first_name} {request.last_name}
                          </p>
                        </Link>
                      </div>
                      <div className="flex space-x-2">
                        <p className="text-xs text-green-500">Accepted</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Rejected Follow Requests */}
              {rejectedRequests.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Rejected Follow Requests</h4>
                  {rejectedRequests.map((request) => (
                    <div key={request.id} className="flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors">
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={getAvatarUrl(request.avatar)}
                          alt={`${request.nickname}'s avatar`}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link href={`/${request.username}`} className="hover:underline">
                          <p className="font-semibold text-gray-900 truncate">{request.nickname}</p>
                          <p className="text-sm text-gray-500 truncate">
                            {request.first_name} {request.last_name}
                          </p>
                        </Link>
                      </div>
                      <div className="flex space-x-2">
                        <p className="text-xs text-red-500">Rejected</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Group Notifications */}
              {groupNotifications.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Group Notifications</h4>
                  {groupNotifications.map((notification) => (
                    <div key={notification.id} className="flex items-center space-x-4 p-2 hover:bg-gray-50 rounded-lg transition-colors">
                      <div className="relative w-12 h-12 flex-shrink-0">
                        <Image
                          src={getAvatarUrl(notification.group_avatar)}
                          alt={`${notification.group_name}'s avatar`}
                          fill
                          className="rounded-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <Link href={`/groups/${notification.group_id}`} className="hover:underline">
                          <p className="font-semibold text-gray-900 truncate">{notification.group_name}</p>
                          <p className="text-sm text-gray-600">
                            {cleanNotificationMessage(notification.notification_text)}
                          </p>
                        </Link>
                        <button 
                          onClick={() => handleMarkAsRead(notification.id)}
                          className="text-xs text-blue-500 hover:text-blue-700"
                        >
                          Mark as read
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* No notifications message */}
              {followRequests.length === 0 && acceptedRequests.length === 0 && rejectedRequests.length === 0 && groupNotifications.length === 0 && (
                <p className="text-gray-500 text-center py-4">No notifications</p>
              )}
            </div>
            
            <div className="mt-3 pt-3 border-t border-gray-100 text-center">
              <p className="text-xs text-gray-500">
                Stay updated with your social network activity
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Notifications Modal */}
      <Modal
        isOpen={showFollowRequests}
        onClose={() => setShowFollowRequests(false)}
        title="Notifications"
      >
        <div className={followRequestStyles.requestsContainer}>
          {followRequests.length === 0 ? (
            <p>No pending follow requests</p>
          ) : (
            followRequests.map((request) => (
              <div key={request.id} className={followRequestStyles.requestItem}>
                <div className={followRequestStyles.userInfo}>
                  <Link href={`/${request.nickname}`} className={followRequestStyles.userLink}>
                    <div className={followRequestStyles.userImageContainer}>
                      <Image
                        src={getAvatarUrl(request.avatar)}
                        alt={`${request.nickname}'s avatar`}
                        width={40}
                        height={40}
                        className={followRequestStyles.avatar}
                      />
                    </div>
                    <div className={followRequestStyles.userTextInfo}>
                      <span className={followRequestStyles.username}>{request.nickname}</span>
                      <span className={followRequestStyles.fullName}>
                        {request.first_name} {request.last_name}
                      </span>
                    </div>
                  </Link>
                </div>
                <div className={followRequestStyles.actions}>
                  <button
                    onClick={() => handleFollowRequest(request.id, 'reject')}
                    className={followRequestStyles.rejectButton}
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => handleFollowRequest(request.id, 'accept')}
                    className={followRequestStyles.acceptButton}
                  >
                    Accept
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarTitle}>Social Network</div>
        <nav className={styles.nav}>
          <Link href="/home" key="home" className={styles.navItem}><span className={styles.icon}>🏠</span> Home</Link>
          <Link href="/search" key="search" className={styles.navItem}><span className={styles.icon}>🔍</span> Search</Link>
          <Link href="/chat" key="chat" className={styles.navItem}><span className={styles.icon}>💬</span> Messages</Link>
          <Link href="/notifications" key="notifications" className={styles.navItem}><span className={styles.icon}>❤️</span> Notifications</Link>
          <Link href="/create" key="create" className={styles.navItem}><span className={styles.icon}>➕</span> Create</Link>
          <Link href="/profile" key="profile" className={styles.navItem}><span className={styles.icon}>👤</span> Profile</Link>
          <Link href="/login" key="logout" className={styles.navItem}><span className={styles.icon}>🚪</span> Logout</Link>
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
                  className={styles.profilePicture}
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.src = DEFAULT_AVATAR;
                  }}
                />
              </div>

              <div className={styles.profileInfo}>
                <div className={styles.profileHeader}>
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

      {showPostModal && selectedPost && (
        <div className={styles.modalOverlay}>
          <div className={styles.postModal}>
            <div className={styles.modalHeader}>
              <button className={styles.closeButton} onClick={closePostModal}>
                &times;
              </button>
            </div>
            <div className={styles.modalContent}>
              <div className={styles.modalPost}>
                <div className={styles.modalPostHeader}>
                  <div className={styles.modalUser}>
                    <img 
                      src={selectedPost.avatar || '/default-avatar.png'} 
                      alt={`${selectedPost.username}'s avatar`} 
                      className={styles.modalAvatar} 
                    />
                    <span className={styles.modalUsername}>{selectedPost.username}</span>
                  </div>
                </div>
                <div className={styles.modalPostContent}>
                  <p>{selectedPost.content}</p>
                  {selectedPost.image_url && (
                    <img 
                      src={selectedPost.image_url} 
                      alt="Post image" 
                      className={styles.modalImage} 
                    />
                  )}
                </div>
                <div className={styles.modalPostFooter}>
                  <div className={styles.modalActions}>
                    <button 
                      onClick={() => handleLikeDislike(selectedPost.id, 'like')}
                      className={`${styles.actionButton} ${selectedPost.user_liked ? styles.liked : ''}`}
                    >
                      <svg className="w-6 h-6" fill={selectedPost.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                      <span>{selectedPost.like_count}</span>
                    </button>
                    <button 
                      onClick={() => handleLikeDislike(selectedPost.id, 'dislike')}
                      className={`${styles.actionButton} ${selectedPost.user_disliked ? styles.disliked : ''}`}
                    >
                      <svg className="w-6 h-6" fill={selectedPost.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                      </svg>
                      <span>{selectedPost.dislike_count}</span>
                    </button>
                  </div>
                  <span className={styles.modalDate}>
                    {new Date(selectedPost.post_created_at).toLocaleDateString()}
                  </span>
                </div>
                
                <div className={styles.modalComments}>
                  <h3>Comments</h3>
                  {postComments.length > 0 ? (
                    <div className={styles.commentsList}>
                      {postComments.map((comment) => (
                        <div key={comment.comment_id} className={styles.comment}>
                          <div className={styles.commentHeader}>
                            <span className={styles.commentUsername}>{comment.username}</span>
                            <span className={styles.commentDate}>
                              {new Date(comment.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className={styles.commentText}>{comment.comment_content}</p>
                          <div className={styles.commentActions}>
                            <button 
                              onClick={() => handleCommentLikeDislike(comment.comment_id, 'like')}
                              className={`${styles.actionButton} ${comment.user_liked ? styles.liked : ''}`}
                            >
                              <svg className="w-6 h-6" fill={comment.user_liked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                              </svg>
                              <span>{comment.like_count || 0}</span>
                            </button>
                            <button 
                              onClick={() => handleCommentLikeDislike(comment.comment_id, 'dislike')}
                              className={`${styles.actionButton} ${comment.user_disliked ? styles.disliked : ''}`}
                            >
                              <svg className="w-6 h-6" fill={comment.user_disliked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
                              </svg>
                              <span>{comment.dislike_count || 0}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.noComments}>No comments yet</p>
                  )}
                  
                  {/* Add comment input */}
                  <form 
                    className={styles.commentForm}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const commentInput = e.currentTarget.elements.namedItem('comment') as HTMLInputElement;
                      const comment = commentInput.value.trim();
                      
                      if (!comment) return;
                      
                      try {
                        const response = await fetch(`${BASE_URL}/api/comments/create`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                          },
                          credentials: 'include',
                          body: JSON.stringify({
                            postId: selectedPost.id,
                            content: comment
                          }),
                        });
                        
                        if (!response.ok) {
                          if (response.status === 401) {
                            router.replace('/login');
                            return;
                          }
                          throw new Error('Failed to add comment');
                        }
                        
                        const data = await response.json();
                        
                        if (data.success) {
                          // Add the new comment to the list
                          const newComment = {
                            comment_id: data.comment.id || Date.now(), // Use the ID from response or fallback
                            username: data.comment.username || userProfile?.username || 'You',
                            created_at: data.comment.created_at || new Date().toISOString(),
                            comment_content: data.comment.content || comment,
                            like_count: 0,
                            dislike_count: 0,
                            user_liked: false,
                            user_disliked: false
                          };
                          
                          // Add the new comment to the list
                          setPostComments([...postComments, newComment]);
                          
                          // Clear the input
                          commentInput.value = '';
                          
                          // Update the comment count on the post if needed
                          if (selectedPost) {
                            const updatedPost = {
                              ...selectedPost,
                              comment_count: (selectedPost.comment_count || 0) + 1
                            };
                            setSelectedPost(updatedPost);
                          }
                          
                          toast.success('Comment added successfully');
                        } else {
                          throw new Error(data.error || 'Failed to add comment');
                        }
                      } catch (error) {
                        console.error('Error adding comment:', error);
                        toast.error('Failed to add comment');
                      }
                    }}
                  >
                    <input
                      type="text"
                      name="comment"
                      placeholder="Add a comment..."
                      className={styles.commentInput}
                    />
                    <button type="submit" className={styles.commentButton}>
                      Post
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={styles.container}>
      {/* ... */}
    </div>
  );
}

export default ProfilePage;