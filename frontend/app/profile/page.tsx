'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './profile.module.css';
import followRequestStyles from './followRequests.module.css';
import { BellIcon } from '@heroicons/react/24/solid';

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
  
  // Remove any leading slashes
  const cleanPath = avatarPath.replace(/^\/+/, '');
  
  // If it's already a full URL, return it (after fixing port if needed)
  if (cleanPath.startsWith('http://')) {
    return cleanPath.replace('8800', '8080');
  }
  
  // Construct the proper URL with a single uploads/avatars path
  return `http://localhost:8080/${cleanPath}`;
};

export default function ProfilePage() {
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
  const [postComments, setPostComments] = useState<any[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [currentUserNickname, setCurrentUserNickname] = useState('');
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
  const [showFollowRequests, setShowFollowRequests] = useState(false);
  const [followStatus, setFollowStatus] = useState<'pending' | 'accepted' | 'rejected'>('rejected');

  const handleBellClick = () => {
    setShowFollowRequests(!showFollowRequests);
  };

  const handleAcceptRequest = async (requestId: number) => {
    try {
      const response = await fetch('http://localhost:8080/api/follow-request/accept', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ requestId }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to accept follow request');
      }

      // Remove the accepted request from the list
      setFollowRequests(prevRequests => 
        prevRequests.filter(request => request.id !== requestId)
      );
    } catch (error) {
      console.error('Error accepting follow request:', error);
    }
  };

  const handleRejectRequest = async (requestId: number) => {
    try {
      const response = await fetch('http://localhost:8080/api/follow-request/reject', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ requestId }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to reject follow request');
      }

      // Remove the rejected request from the list
      setFollowRequests(prevRequests => 
        prevRequests.filter(request => request.id !== requestId)
      );
    } catch (error) {
      console.error('Error rejecting follow request:', error);
    }
  };

  const fetchFollowRequests = async () => {
    try {
      console.log('Fetching follow requests...');
      const response = await fetch('http://localhost:8080/api/follow-requests', {
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to fetch follow requests');
      }

      const data = await response.json();
      console.log('Follow requests response:', data);
      if (data.success && Array.isArray(data.requests)) {
        setFollowRequests(data.requests);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
    }
  };

  const handleFollowRequest = async (requestId: number, action: 'accept' | 'reject') => {
    try {
      console.log(`Handling follow request ${requestId} with action: ${action}`);
      const response = await fetch(`http://localhost:8080/api/follow-request/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ requestId }),
      });

      if (!response.ok) {
        throw new Error(`Failed to ${action} follow request`);
      }

      const data = await response.json();
      console.log(`Follow request ${action} response:`, data);
      if (data.success) {
        // Remove the request from the list
        setFollowRequests(prev => prev.filter(req => req.id !== requestId));
        // Refresh the follow requests list
        fetchFollowRequests();
      }
    } catch (error) {
      console.error(`Error ${action}ing follow request:`, error);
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
        const sessionResponse = await fetch('http://localhost:8080/api/session', {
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
        const profileResponse = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });
        
        if (profileResponse.ok) {
          const profileData = await profileResponse.json();
          if (profileData.success && profileData.profile) {
            setCurrentUserNickname(profileData.profile.username);
          }
        }

        const response = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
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
          const postsEndpoint = `http://localhost:8080/api/posts?requesterId=${userId}&userId=${profileData.userID}`;
          const postsResponse = await fetch(postsEndpoint, {
            credentials: 'include',
          });

          if (postsResponse.ok) {
            const postsData = await postsResponse.json();
            if (postsData.success && Array.isArray(postsData.posts)) {
              const userPosts = postsData.posts.filter((post: Post) => post.user_id === Number(profileData.userID));
              setPosts(userPosts);
              if (userPosts.length === 0) {
                setPostsError("No posts made yet");
              }
            } else {
              setPosts([]);
              setPostsError("No posts made yet");
            }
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
        if (activeTab === 'posts') {
          try {
            const sessionResponse = await fetch('http://localhost:8080/api/session', {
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

            const userId = sessionData.user?.id || sessionData.userId;
            if (!userId) {
              router.replace('/login');
              return;
            }

            const endpoint = `http://localhost:8080/api/posts?requesterId=${userId}&userId=${userProfile.userID}`;
            const postsResponse = await fetch(endpoint, {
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
              setPosts([]);
              return;
            }

            const data = await postsResponse.json();
            if (data.success && Array.isArray(data.posts)) {
              const userPosts = data.posts.filter((post: Post) => post.user_id === Number(userProfile.userID));
              setPosts(userPosts);
              if (userPosts.length === 0) {
                setPostsError("No posts made yet");
              }
            } else {
              setPosts([]);
              setPostsError("No posts made yet");
            }
          } catch (error) {
            console.error('Error fetching posts:', error);
            setPosts([]);
            setPostsError("No posts made yet");
          }
        } else if (activeTab === 'liked') {
          try {
            const response = await fetch(`http://localhost:8080/api/posts/liked?userId=${userProfile.userID}`, {
              credentials: 'include'
            });

            if (response.ok) {
              const data = await response.json();
              if (data.success && Array.isArray(data.posts)) {
                setLikedPosts(data.posts);
              } else {
                setLikedPosts([]);
              }
            } else {
              setLikedPosts([]);
            }
          } catch (error) {
            console.error('Error fetching liked posts:', error);
            setLikedPosts([]);
          }
        }
      } catch (error) {
        console.error('Error in fetchPosts:', error);
      }
    };

    if (!isLoading && userProfile) {
      fetchPosts();
    }
  }, [userProfile, activeTab, isLoading, router]);

  useEffect(() => {
    const fetchUsers = async (type: 'followers' | 'following') => {
      if (!userProfile?.userID) return;
      
      setUsersLoading(true);
      setUsersError('');
      try {
          // Convert userID to string to ensure it's handled correctly
          const userId = String(userProfile.userID);
          console.log('Fetching users for ID:', userId);

          const endpoint = type === 'followers' 
            ? `http://localhost:8080/api/followers?userId=${userId}`
            : `http://localhost:8080/api/following?userId=${userId}`;

          console.log('Fetching users from:', endpoint);

          const response = await fetch(endpoint, {
              credentials: 'include'
          });
          
          if (!response.ok) {
            console.error('Response not ok:', response.status, response.statusText);
            const errorText = await response.text();
            console.error('Error response:', errorText);
            
            if (response.status === 401) {
              router.replace('/login');
              return;
            }
            throw new Error(`Failed to fetch users: ${response.status} ${response.statusText}`);
          }

          const data = await response.json();
          console.log('Response data:', data);
          
          if (data.success) {
              const users = type === 'followers' ? data.followers : data.following;
              const processedUsers = (users || []).map((user: any) => ({
                  id: user.id,
                  nickname: user.username || user.nickname,
                  username: user.username,
                  firstName: user.firstName || '',
                  lastName: user.lastName || '',
                  avatar: user.avatar || null
              }));
              
              if (type === 'followers') {
                  setFollowers(processedUsers);
              } else {
                  setFollowing(processedUsers);
              }
          } else {
              throw new Error(data.error || 'Failed to fetch users');
          }
      } catch (error) {
          console.error('Error in fetchUsers:', error);
          setUsersError('Failed to fetch users');
      } finally {
          setUsersLoading(false);
      }
    };

    if (activeTab === 'followers' || activeTab === 'following') {
      fetchUsers(activeTab);
    }
  }, [userProfile?.userID, activeTab, router]);

  useEffect(() => {
    const checkFollowStatus = async () => {
      if (!userProfile?.userID) return;

      try {
        const response = await fetch(`http://localhost:8080/api/follow/status?followed_id=${userProfile.userID}`, {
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
      const fetchPosts = async () => {
        if (!userProfile?.userID) return;

        try {
          const endpoint = activeTab === 'posts' 
            ? 'http://localhost:8080/api/posts/user'
            : 'http://localhost:8080/api/posts/liked';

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

  const handleUserClick = (user: User) => {
    router.push(`/${user.nickname}`);
  };

  const renderUserList = (users: User[]) => {
    if (usersLoading) return <div className={styles.message}>Loading...</div>;
    if (usersError) return <div className={styles.message}>{usersError}</div>;
    if (!users.length) return <div className={styles.message}>No users found</div>;

    return (
      <div className={styles.userList}>
        {users.map((user) => (
          <div 
            key={user.id} 
            className={styles.userItem}
            onClick={() => handleUserClick(user)}
            style={{ cursor: 'pointer' }}
          >
            <Image
              src={getAvatarUrl(user.avatar)}
              alt={`${user.username}'s avatar`}
              width={44}
              height={44}
              className={styles.userAvatar}
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                target.src = DEFAULT_AVATAR;
              }}
            />
            <div className={styles.userInfo}>
              <div className={styles.userName}>
                {user.firstName && user.lastName 
                  ? `${user.firstName} ${user.lastName}`
                  : user.nickname}
              </div>
              <div className={styles.userUsername}>
                @{user.nickname} • {user.username}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const handleTabChange = (tab: 'posts' | 'liked') => {
    setActiveTab(tab);
    setShowModal(false);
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
                  <div key={post.post_id} className={styles.postCard}>
                    <div className={styles.postHeader}>
                      <Image
                        src={post.avatar || DEFAULT_AVATAR}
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
                    <Image
                      src={post.avatar || DEFAULT_AVATAR}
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
      {userProfile?.isCurrentUser && (
        <div className="relative inline-block">
          <button
            onClick={() => setShowFollowRequests(true)}
            className="fixed top-4 right-4 p-2 bg-white rounded-full shadow-lg hover:bg-gray-100 transition-colors"
          >
            <div className="relative">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6 text-gray-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
              {followRequests.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
                  {followRequests.length}
                </span>
              )}
            </div>
          </button>
        </div>
      )}

      {/* Follow Requests Modal */}
      <Modal
        isOpen={showFollowRequests}
        onClose={() => setShowFollowRequests(false)}
        title="Follow Requests"
      >
        <div className="space-y-4 max-h-[70vh] overflow-y-auto">
          {followRequests.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No pending follow requests</p>
          ) : (
            followRequests.map((request) => (
              <div
                key={request.id}
                className="flex items-center justify-between p-4 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
              >
                <div className="flex items-center space-x-3">
                  <div className="relative w-12 h-12">
                    <Image
                      src={getAvatarUrl(request.avatar)}
                      alt={request.nickname}
                      width={48}
                      height={48}
                      className="rounded-full object-cover"
                    />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">{request.nickname}</h3>
                    <p className="text-sm text-gray-500">
                      {request.first_name} {request.last_name}
                    </p>
                  </div>
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => handleFollowRequest(request.id, 'accept')}
                    className="p-2 bg-green-500 text-white rounded-full hover:bg-green-600 transition-colors"
                    title="Accept"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleFollowRequest(request.id, 'reject')}
                    className="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                    title="Reject"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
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
                  {renderUserList(activeTab === 'followers' ? followers : following)}
                </Modal>
              )}

              {renderContent()}
            </div>
          </div>
        ) : null}
      </main>

      {showPostModal && selectedPost && (
        <div className={styles.modalOverlay} onClick={closePostModal}>
          <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
            <div className={styles.modalPost}>
              <div className={styles.modalHeader}>
                <div className={styles.modalUser}>
                  <Image
                    src={getAvatarUrl(selectedPost.avatar)}
                    alt={`${selectedPost.nickname}'s avatar`}
                    width={40}
                    height={40}
                    className={styles.modalAvatar}
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.src = DEFAULT_AVATAR;
                    }}
                  />
                  <span className={styles.modalUsername}>{selectedPost.nickname}</span>
                </div>
                <button className={styles.closeButton} onClick={closePostModal}>×</button>
              </div>
              
              <div className={styles.modalBody}>
                <div className={styles.modalImageContainer}>
                  {selectedPost.image_path && (
                    <Image
                      src={`http://localhost:8080/${selectedPost.image_path}`}
                      alt="Post image"
                      width={500}
                      height={500}
                      className={styles.modalImage}
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.src = "http://localhost:8080/uploads/posts/default-post.png";
                      }}
                    />
                  )}
                </div>
                
                <div className={styles.modalInfo}>
                  <p className={styles.modalText}>{selectedPost.post_content}</p>
                  <div className={styles.modalStats}>
                    <span>❤️ {selectedPost.like_count}</span>
                    <span>👎 {selectedPost.dislike_count}</span>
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
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.noComments}>No comments yet</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
