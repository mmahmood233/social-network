'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from '../profile/profile.module.css';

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
  const [postsError, setPostsError] = useState('');
  const [isFollowing, setIsFollowing] = useState(false);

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
            isCurrentUser: data.profile.userID === sessionData.user.id,
            profileVisibility: data.profile.profileVisibility || 'public'
          });
          
          // Check if the logged-in user is following this profile
          const followCheckResponse = await fetch(`http://localhost:8080/api/follow/check`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ targetUserId: data.profile.userID }),
          });
          
          if (followCheckResponse.ok) {
            const followData = await followCheckResponse.json();
            setIsFollowing(followData.isFollowing);
          }
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        setError('Failed to load profile');
      } finally {
        setIsLoading(false);
      }
    };

    if (username) {
      fetchProfile();
    }
  }, [router, username]);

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

    if (userProfile) {
      fetchPosts();
    }
  }, [userProfile?.userID, activeTab]);

  const handleFollowToggle = async () => {
    if (!userProfile) return;

    try {
      const endpoint = isFollowing 
        ? `http://localhost:8080/api/follow/unfollow/${userProfile.userID}`
        : `http://localhost:8080/api/follow/follow/${userProfile.userID}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
      });

      if (response.ok) {
        setIsFollowing(!isFollowing);
        setUserProfile(prev => prev ? {
          ...prev,
          followersCount: prev.followersCount + (isFollowing ? -1 : 1)
        } : null);
      }
    } catch (error) {
      console.error('Error toggling follow:', error);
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
              {userProfile.isCurrentUser ? (
                <button 
                  className={styles.editProfileButton}
                  onClick={() => router.push('/profile/edit')}
                >
                  Edit Profile
                </button>
              ) : (
                <button 
                  className={`${styles.followButton} ${isFollowing ? styles.following : ''}`}
                  onClick={handleFollowToggle}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>

            <div className={styles.stats}>
              <div className={styles.statButton}>
                <span className={styles.statNumber}>
                  {(activeTab === 'posts' ? posts : likedPosts).length}
                </span>
                <span className={styles.statLabel}>posts</span>
              </div>
              <div className={styles.statButton}>
                <span className={styles.statNumber}>{userProfile.followersCount}</span>
                <span className={styles.statLabel}>followers</span>
              </div>
              <div className={styles.statButton}>
                <span className={styles.statNumber}>{userProfile.followingCount}</span>
                <span className={styles.statLabel}>following</span>
              </div>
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
                  {post.privacy_level !== 'public' && (
                    <span className={styles.privacyBadge}>🔒</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
