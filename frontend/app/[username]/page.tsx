'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './username.module.css';

interface User {
  id: number;
  nickname: string;
  username: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  status?: string;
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

const Modal = ({ isOpen, onClose, post, children }: { 
  isOpen: boolean; 
  onClose: () => void; 
  post: Post;
  children: React.ReactNode;
}) => {
  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalContent} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <button className={styles.closeButton} onClick={onClose}>&times;</button>
        </div>
        <div className={styles.modalBody}>
          <div className={styles.modalImageSection}>
            {post.image_path && (
              <Image
                src={post.image_path}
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
          {children}
        </div>
      </div>
    </div>
  );
};

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";
  
const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  // If the avatar path already contains http://, use it as is
  if (avatarPath.startsWith('http://')) {
    return avatarPath.replace('8800', '8080'); // Replace incorrect port if present
  }
  // Otherwise, construct the full URL
  return `http://localhost:8080/${avatarPath.startsWith('uploads') ? '' : 'uploads/avatars/'}${avatarPath}`;
};

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams();
  const username = params.username as string;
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
  const [showPostModal, setShowPostModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [postComments, setPostComments] = useState<any[]>([]);
  const [followError, setFollowError] = useState<string | null>(null);
  const [pendingFollowRequest, setPendingFollowRequest] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<any>(null);
  const [followerNickname, setFollowerNickname] = useState('');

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

          const userId = sessionData.user?.id || sessionData.userId || sessionData.userID;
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
            setPosts(data.posts);
            if (data.posts.length === 0) {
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

  useEffect(() => {
    const fetchProfile = async () => {
      try {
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

        // First search for the user
        const searchResponse = await fetch(`http://localhost:8080/api/users/search?query=${encodeURIComponent(username)}`, {
          credentials: 'include',
        });

        if (!searchResponse.ok) {
          throw new Error('Failed to find user');
        }

        const searchData = await searchResponse.json();
        if (!searchData.success || !searchData.users || searchData.users.length === 0) {
          throw new Error('User not found');
        }

        // Find the exact username match
        const user = searchData.users.find((u: any) => 
          u.nickName.toLowerCase() === username.toLowerCase()
        );

        if (!user) {
          throw new Error('User not found');
        }

        // Then fetch the full profile using the user ID
        const profileResponse = await fetch(`http://localhost:8080/api/user/profile?id=${user.userId}`, {
          credentials: 'include',
        });

        if (!profileResponse.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await profileResponse.json();
        if (data.success) {
          console.log('Profile data:', data.profile); // Debug log
          
          // Use the first and last name from the user search result if profile doesn't have them
          const firstName = data.profile.firstName || user.firstName || '';
          const lastName = data.profile.lastName || user.lastName || '';
          
          setUserProfile({
            userID: data.profile.userID,
            username: data.profile.username || user.nickName,
            nickname: data.profile.nickname || user.nickName,
            firstName: firstName,
            lastName: lastName,
            bio: data.profile.bio || '',
            gender: data.profile.gender || '',
            avatar: data.profile.avatar || '',
            followersCount: data.profile.followersCount || 0,
            followingCount: data.profile.followingCount || 0,
            postsCount: data.profile.postsCount || 0,
            isCurrentUser: data.profile.userID === sessionData.userID,
            profileVisibility: data.profile.profileVisibility || 'public'
          });
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        setError(error instanceof Error ? error.message : 'Failed to load profile');
      } finally {
        setIsLoading(false);
      }
    };

    if (username) {
      fetchProfile();
    }
  }, [username, router]);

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
      setFollowError('Failed to check follow status');
    }
  };

  useEffect(() => {
    checkFollowStatus();
  }, [userProfile?.userID]);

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
    if (!isLoading && userProfile) {
      fetchPosts();
    }
  }, [userProfile, isLoading]);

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

    fetchUsers();
  }, [userProfile?.userID]);

  const handleUserClick = (user: User) => {
    if (user.nickname === currentUserNickname) {
      router.push('/profile');
    } else {
      router.push(`/${user.nickname}`);
    }
  };

  const handleFollow = async () => {
    if (!userProfile?.userID) return;
    
    try {
      setFollowError(null);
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
        // Don't show error for already following/requested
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
        
        // Only update follower count if the follow was accepted (public account)
        if (data.status === 'accepted' && userProfile) {
          setUserProfile({
            ...userProfile,
            followersCount: userProfile.followersCount + 1
          });
        }
      }
    } catch (error: any) {
      setFollowError(error.message || 'Failed to follow user');
      console.error('Error following user:', error);
    }
  };

  const handleUnfollow = async () => {
    if (!userProfile?.userID) return;

    try {
      setFollowError(null);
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
        throw new Error(errorData.error || 'Failed to unfollow user');
      }

      const data = await response.json();
      if (data.success) {
        setFollowStatus('none');
        const updatedProfile = { ...userProfile };
        updatedProfile.followersCount = Math.max(0, updatedProfile.followersCount - 1);
        setUserProfile(updatedProfile);
      } else {
        setFollowError(data.error || 'Failed to unfollow user');
      }
    } catch (error) {
      console.error('Error unfollowing user:', error);
      setFollowError(error instanceof Error ? error.message : 'Failed to unfollow user');
    }
  };

  const canViewProfile = () => {
    if (!userProfile) return false;
    if (userProfile.profileVisibility === 'public') return true;
    return followStatus === 'accepted';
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
    switch (followStatus) {
      case 'pending':
        return 'Requested';
      case 'accepted':
        return 'Following';
      default:
        return 'Follow';
    }
  };

  const handleFollowRequestResponse = async (accept: boolean) => {
    if (!userProfile?.userID) return;

    try {
      const endpoint = accept ? 'accept' : 'reject';
      const response = await fetch(`http://localhost:8080/api/follow-request/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          requestId: parseInt(userProfile.userID),
        }),
      });

      if (!response.ok) {
        console.error(`Failed to ${accept ? 'accept' : 'reject'} follow request:`, response.status);
        return;
      }

      const data = await response.json();
      if (data.success) {
        setPendingFollowRequest(false);
        if (accept) {
          setFollowStatus('accepted');
        }
      }
    } catch (error) {
      console.error('Error handling follow request:', error);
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
      {userProfile.isCurrentUser && pendingFollowRequest && (
        <div className="mb-4 p-4 bg-blue-100 border border-blue-400 text-blue-700 rounded flex items-center justify-between">
          <span>
            <strong>{followerNickname}</strong> has requested to follow you
          </span>
          <div>
            <button
              onClick={async () => {
                if (!pendingRequest) return;
                try {
                  const response = await fetch(`http://localhost:8080/api/follow-request/accept`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      follower_id: pendingRequest.follower_id,
                    }),
                  });

                  if (response.ok) {
                    setPendingFollowRequest(false);
                    setPendingRequest(null);
                    await checkFollowStatus();
                  }
                } catch (error) {
                  console.error('Error accepting follow request:', error);
                }
              }}
              className="bg-blue-500 text-white px-4 py-2 rounded mr-2 hover:bg-blue-600"
            >
              Accept
            </button>
            <button
              onClick={async () => {
                if (!pendingRequest) return;
                try {
                  const response = await fetch(`http://localhost:8080/api/follow-request/reject`, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                      follower_id: pendingRequest.follower_id,
                    }),
                  });

                  if (response.ok) {
                    setPendingFollowRequest(false);
                    setPendingRequest(null);
                  }
                } catch (error) {
                  console.error('Error rejecting follow request:', error);
                }
              }}
              className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
            >
              Reject
            </button>
          </div>
        </div>
      )}
      {error ? (
        <div className={styles.error}>{error}</div>
      ) : isLoading ? (
        <div className={styles.loading}>Loading...</div>
      ) : userProfile ? (
        <>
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
            <div className={styles.profileContainer}>
              <div className={styles.profileHeader}>
                {userProfile?.isCurrentUser && (
                  <Link href="/profile/notifications" className={styles.notificationIcon}>
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
                    </svg>
                  </Link>
                )}
                
                <div className="flex">
                  <div className={styles.avatarSection}>
                    <Image
                      src={getAvatarUrl(userProfile?.avatar)}
                      alt="Profile Picture"
                      width={150}
                      height={150}
                      className={styles.profilePicture}
                      priority
                    />
                  </div>

                  <div className={styles.profileInfo}>
                    <div className={styles.nameSection}>
                      <h1 className={styles.profileName}>
                        {userProfile?.nickname}
                      </h1>
                      {!userProfile?.isCurrentUser && (
                        <div>
                          <button
                            className={`px-4 py-2 rounded-full font-semibold ${
                              followStatus === 'none'
                                ? 'bg-blue-500 text-white hover:bg-blue-600'
                                : followStatus === 'pending'
                                ? 'bg-gray-300 text-gray-600'
                                : 'bg-gray-300 text-gray-600'
                            }`}
                            onClick={followStatus === 'none' ? handleFollow : handleUnfollow}
                          >
                            {getFollowButtonText()}
                          </button>
                          {followError && followStatus === 'none' && (
                            <p className="text-sm text-gray-600 mt-2">{followError}</p>
                          )}
                        </div>
                      )}
                      {userProfile?.isCurrentUser && (
                        <Link href="/profile" className="text-gray-600 hover:text-gray-800 text-sm px-4 py-1 border rounded-md">
                          Edit Profile
                        </Link>
                      )}
                    </div>

                    <div className={styles.userStats}>
                      <div className={styles.stat}>
                        <span className={styles.statValue}>{userProfile?.postsCount || 0}</span>
                        <span className={styles.statLabel}>posts</span>
                      </div>
                      <div className={styles.stat}>
                        <span className={styles.statValue}>{userProfile?.followersCount || 0}</span>
                        <span className={styles.statLabel}>followers</span>
                      </div>
                      <div className={styles.stat}>
                        <span className={styles.statValue}>{userProfile?.followingCount || 0}</span>
                        <span className={styles.statLabel}>following</span>
                      </div>
                    </div>

                    <div className={styles.profileBio}>{userProfile?.bio}</div>
                  </div>
                </div>
              </div>

              <div className={styles.tabsContainer}>
                <div className={styles.tabs}>
                  <button 
                    className={`${styles.tab} ${activeTab === 'posts' ? styles.active : ''} ${!canViewProfile() ? styles.disabled : ''}`}
                    onClick={() => setActiveTab('posts')}
                    disabled={!canViewProfile()}
                  >
                    <span className={styles.tabIcon}>□</span> POSTS
                  </button>
                  <button 
                    className={`${styles.tab} ${activeTab === 'liked' ? styles.active : ''} ${!canViewProfile() ? styles.disabled : ''}`}
                    onClick={() => setActiveTab('liked')}
                    disabled={!canViewProfile()}
                  >
                    <span className={styles.tabIcon}>❤️</span> LIKED
                  </button>
                </div>
              </div>

              <div className={styles.contentArea}>
                {!canViewProfile() ? (
                  <div className={styles.privateAccountMessage}>
                    <h2>This Account is Private</h2>
                    <p>Follow this account to see their posts and activity.</p>
                  </div>
                ) : (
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
                              <div className={styles.postActions}>
                                <button
                                  className={`${styles.actionButton} ${post.user_liked ? styles.liked : ''}`}
                                  onClick={() => handleLikeDislike(post.post_id, 'like')}
                                >
                                  ❤️ {post.like_count}
                                </button>
                                <button
                                  className={`${styles.actionButton} ${post.user_disliked ? styles.disliked : ''}`}
                                  onClick={() => handleLikeDislike(post.post_id, 'dislike')}
                                >
                                  👎 {post.dislike_count}
                                </button>
                              </div>
                              <div className={styles.postDate}>
                                {new Date(post.post_created_at).toLocaleDateString()}
                              </div>
                            </div>
                          ))}
                          {posts.length === 0 && (
                            <div className={styles.noPostsMessage}>No posts made yet</div>
                          )}
                        </div>
                      </div>
                    )}
                    {activeTab === 'liked' && (
                      <div className={styles.contentArea}>
                        <div className={styles.postsGrid}>
                          {likedPosts.map((post) => (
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
                              <div className={styles.postActions}>
                                <button
                                  className={`${styles.actionButton} ${post.user_liked ? styles.liked : ''}`}
                                  onClick={() => handleLikeDislike(post.post_id, 'like')}
                                >
                                  ❤️ {post.like_count}
                                </button>
                                <button
                                  className={`${styles.actionButton} ${post.user_disliked ? styles.disliked : ''}`}
                                  onClick={() => handleLikeDislike(post.post_id, 'dislike')}
                                >
                                  👎 {post.dislike_count}
                                </button>
                              </div>
                              <div className={styles.postDate}>
                                {new Date(post.post_created_at).toLocaleDateString()}
                              </div>
                            </div>
                          ))}
                          {likedPosts.length === 0 && (
                            <div className={styles.noPostsMessage}>No liked posts yet</div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </main>
          {showPostModal && selectedPost && (
            <Modal
              isOpen={showPostModal}
              onClose={closePostModal}
              post={selectedPost}
            >
              <div className={styles.modalImageSection}>
                {selectedPost.image_path && (
                  <Image
                    src={selectedPost.image_path}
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
                    src={selectedPost.avatar || "http://localhost:8080/uploads/avatars/avatar.png"}
                    alt={selectedPost.nickname}
                    width={32}
                    height={32}
                    className={styles.modalPostAvatar}
                  />
                  <span>{selectedPost.nickname}</span>
                </div>
                <div className={styles.modalPostContent}>
                  <p>{selectedPost.post_content}</p>
                  <div className={styles.modalPostStats}>
                    <span className={styles.modalPostStat}>
                      <span>❤️</span> {selectedPost.like_count}
                    </span>
                    <span className={styles.modalPostStat}>
                      <span>👎</span> {selectedPost.dislike_count}
                    </span>
                  </div>
                  <div className={styles.modalPostDate}>
                    {new Date(selectedPost.post_created_at).toLocaleDateString()}
                  </div>
                  <div className={styles.commentsSection}>
                    <div className={styles.noComments}>No comments yet</div>
                  </div>
                </div>
              </div>
            </Modal>
          )}
        </>
      ) : (
        <div className={styles.error}>Profile not found</div>
      )}
    </div>
  );
}
