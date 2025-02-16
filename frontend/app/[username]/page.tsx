'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from '../profile/profile.module.css';

interface User {
  id: number;
  nickname: string;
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

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams();
  const username = params.username as string;
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked' | 'followers' | 'following'>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [postsError, setPostsError] = useState('');
  const [isFollowing, setIsFollowing] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [currentUserNickname, setCurrentUserNickname] = useState<string | null>(null);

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

        // Check if this is the current user's profile
        if (user.userId === sessionData.userId) {
          router.replace('/profile');  
          return;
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
          setUserProfile({
            userID: data.profile.userID,
            username: data.profile.username,
            firstName: data.profile.firstName,
            lastName: data.profile.lastName,
            bio: data.profile.bio,
            gender: data.profile.gender,
            avatar: data.profile.avatar || '',
            followersCount: data.profile.followersCount,
            followingCount: data.profile.followingCount,
            isCurrentUser: data.profile.userID === sessionData.userId,
            profileVisibility: data.profile.profileVisibility || 'public'
          });

          // Check if the current user is following this user
          const followResponse = await fetch(`http://localhost:8080/api/follow/check?id=${data.profile.userID}`, {
            credentials: 'include',
          });

          if (followResponse.ok) {
            const followData = await followResponse.json();
            setIsFollowing(followData.success && followData.isFollowing);
          }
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

  useEffect(() => {
    const fetchPosts = async () => {
      if (!userProfile?.userID) return;

      try {
        const endpoint = activeTab === 'posts' 
          ? `/api/posts/user/${userProfile.userID}`
          : `/api/posts/liked/${userProfile.userID}`;

        const response = await fetch(endpoint, {
          credentials: 'include',
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success && data.posts) {
            if (activeTab === 'posts') {
              setPosts(data.posts);
            } else {
              setLikedPosts(data.posts);
            }
          } else {
            if (activeTab === 'posts') {
              setPosts([]);
            } else {
              setLikedPosts([]);
            }
          }
        } else {
          if (activeTab === 'posts') {
            setPosts([]);
          } else {
            setLikedPosts([]);
          }
        }
      } catch (error) {
        console.error(`Error fetching ${activeTab}:`, error);
        if (activeTab === 'posts') {
          setPosts([]);
        } else {
          setLikedPosts([]);
        }
      }
    };

    if (userProfile && (activeTab === 'posts' || activeTab === 'liked')) {
      fetchPosts();
    }
  }, [userProfile?.userID, activeTab]);

  useEffect(() => {
    const fetchUsers = async (type: 'followers' | 'following') => {
      if (!userProfile?.userID) return;
      
      setUsersLoading(true);
      setUsersError('');
      try {
        const endpoint = type === 'followers' ? '/api/followers' : '/api/following';
        const response = await fetch(`http://localhost:8080${endpoint}?userId=${encodeURIComponent(userProfile.userID)}`, {
          credentials: 'include'
        });
        
        if (!response.ok) throw new Error('Failed to fetch users');
        const data: ApiResponse = await response.json();
        
        if (!data.success) {
          throw new Error(data.error || 'Failed to load users');
        }

        if (type === 'followers') {
          setFollowers(data.followers || []);
        } else {
          setFollowing(data.following || []);
        }
      } catch (error) {
        console.error('Error fetching users:', error);
        setUsersError('Failed to load users');
      } finally {
        setUsersLoading(false);
      }
    };

    if (userProfile?.userID && (activeTab === 'followers' || activeTab === 'following')) {
      fetchUsers(activeTab);
    }
  }, [userProfile?.userID, activeTab]);

  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/session', {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          console.log('Session data:', data);  // Debug log
          
          if (data.success && data.loggedIn) {
            // Try to get the user data
            const userId = data.userId || data.user?.id;
            console.log('User ID from session:', userId);  // Debug log
            
            if (!userId) {
              console.log('No user ID found in session');  // Debug log
              return;
            }

            // Fetch user profile to get nickname
            const profileResponse = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
              credentials: 'include',
            });
            
            if (profileResponse.ok) {
              const profileData = await profileResponse.json();
              console.log('Profile data:', profileData);  // Debug log
              
              if (profileData.success && profileData.profile) {
                console.log('Setting current user nickname to:', profileData.profile.username);  // Debug log
                setCurrentUserNickname(profileData.profile.username);
              }
            }
          }
        }
      } catch (error) {
        console.error('Error fetching session:', error);
      }
    };
    fetchCurrentUser();
  }, []);

  useEffect(() => {
    console.log('Current user nickname updated:', currentUserNickname);  // Debug log
  }, [currentUserNickname]);

  const handleFollowToggle = async () => {
    if (!userProfile) return;

    try {
      const endpoint = isFollowing
        ? `http://localhost:8080/api/users/unfollow?id=${userProfile.userID}`
        : `http://localhost:8080/api/users/follow?id=${userProfile.userID}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to update follow status');
      }

      const data = await response.json();
      if (data.success) {
        setIsFollowing(!isFollowing);
        // Update followers count
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + (isFollowing ? -1 : 1)
        } : null);
      }
    } catch (error) {
      console.error('Error updating follow status:', error);
    }
  };

  const renderUserList = (users: User[]) => {
    if (usersLoading) return <div className={styles.message}>Loading...</div>;
    if (usersError) return <div className={styles.message}>{usersError}</div>;
    if (!users.length) return <div className={styles.message}>No users found</div>;

    return (
      <div className={styles.userList}>
        {users.map((user) => {
          console.log('Comparing user:', user.nickname, 'with current user:', currentUserNickname);  // Debug log
          const isCurrentUser = user.nickname === currentUserNickname;
          return (
            <div key={user.id} className={styles.userItem}>
              <div className={styles.userAvatar}>
                <Image
                  src="http://localhost:8080/uploads/avatars/avatar.png"
                  alt={`${user.nickname}'s avatar`}
                  width={44}
                  height={44}
                  className={styles.avatar}
                />
              </div>
              <div className={styles.userInfo}>
                {isCurrentUser ? (
                  <Link href="/profile" className={styles.username}>
                    {user.nickname}
                  </Link>
                ) : (
                  <Link href={`/${user.nickname}`} className={styles.username}>
                    {user.nickname}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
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
        <div className={styles.profileContainer}>
          <div className={styles.profileHeader}>
            <div className={styles.avatarSection}>
              <Image
                src={userProfile.avatar && userProfile.avatar !== '/profile/avatar.png'
                  ? userProfile.avatar.replace('http://localhost:8800/', 'http://localhost:8080/')
                  : `http://localhost:8080/uploads/avatars/avatar.png`
                }
                alt="Profile Picture"
                width={150}
                height={150}
                className={styles.profilePicture}
                priority
                onError={(e) => {
                  console.log('Avatar load error, falling back to default');
                  // @ts-ignore
                  e.target.src = 'http://localhost:8080/uploads/avatars/avatar.png';
                }}
              />
            </div>

            <div className={styles.profileInfo}>
              <div className={styles.usernameSection}>
                <h2 className={styles.username}>
                  {userProfile.username}
                </h2>
                {!userProfile.isCurrentUser && (
                  <button 
                    className={`${styles.followButton} ${isFollowing ? styles.following : ''}`}
                    onClick={handleFollowToggle}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>

              <div className={styles.stats}>
                <button 
                  className={styles.statButton} 
                  onClick={() => {
                    setActiveTab('posts');
                    setShowModal(false);
                  }}
                >
                  <strong>{posts.length}</strong> posts
                </button>
                <button 
                  className={styles.statButton} 
                  onClick={() => {
                    setActiveTab('followers');
                    setShowModal(true);
                  }}
                >
                  <strong>{userProfile.followersCount}</strong> followers
                </button>
                <button 
                  className={styles.statButton} 
                  onClick={() => {
                    setActiveTab('following');
                    setShowModal(true);
                  }}
                >
                  <strong>{userProfile.followingCount}</strong> following
                </button>
              </div>

              <div className={styles.bioSection}>
                <div className={styles.fullName}>
                  {userProfile.firstName} {userProfile.lastName}
                </div>
                <div className={styles.bio}>
                  {userProfile.bio || 'No bio yet'}
                </div>
              </div>

              {userProfile.profileVisibility === 'private' && (
                <div className={styles.private}>🔒 Private Account</div>
              )}
            </div>
          </div>

          <div className={styles.profileTabs}>
            <button 
              className={`${styles.tabButton} ${activeTab === 'posts' ? styles.active : ''}`}
              onClick={() => setActiveTab('posts')}
            >
              <span className={styles.tabIcon}>□</span> POSTS
            </button>
            <button 
              className={`${styles.tabButton} ${activeTab === 'liked' ? styles.active : ''}`}
              onClick={() => setActiveTab('liked')}
            >
              <span className={styles.tabIcon}>❤️</span> LIKED
            </button>
          </div>

          <div className={styles.contentArea}>
            {activeTab === 'followers' || activeTab === 'following' ? (
              <Modal
                isOpen={showModal}
                onClose={() => setShowModal(false)}
                title={activeTab === 'followers' ? 'Followers' : 'Following'}
              >
                <div className={styles.modalBody}>
                  {renderUserList(activeTab === 'followers' ? followers : following)}
                </div>
              </Modal>
            ) : (
              <div className={styles.postsGrid}>
                {postsError ? (
                  <div className={styles.error}>{postsError}</div>
                ) : (activeTab === 'posts' ? posts : likedPosts).length === 0 ? (
                  <div className={styles.noPosts}>
                    {activeTab === 'posts' ? 'No posts made yet' : 'No liked posts yet'}
                  </div>
                ) : (
                  (activeTab === 'posts' ? posts : likedPosts).map((post) => (
                    <div key={post.post_id} className={styles.postCard}>
                      <div className={styles.postContent}>
                        {post.post_content}
                      </div>
                      <div className={styles.postMeta}>
                        <span className={styles.postDate}>
                          {new Date(post.post_created_at).toLocaleDateString()}
                        </span>
                        <span className={styles.postPrivacy}>
                          {post.privacy_level === 'private' ? '🔒' : '🌍'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
