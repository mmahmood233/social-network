'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './profile.module.css';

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

export default function ProfilePage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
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

        const userId = sessionData.user?.id;
        if (!userId) {
          router.push('/login');
          return;
        }

        const response = await fetch(`http://localhost:8080/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (data.success) {
          setUserProfile({
            userID: data.profile.userID,
            username: data.profile.username,
            firstName: data.profile.firstName,
            lastName: data.profile.lastName,
            bio: data.profile.bio,
            gender: data.profile.gender,
            avatar: data.profile.avatar,
            followersCount: data.profile.followersCount,
            followingCount: data.profile.followingCount,
            isCurrentUser: true,
            profileVisibility: 'public'
          });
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
          <Link href="/homepage" className={styles.navItem}><span className={styles.icon}>🏠</span> Home</Link>
          <Link href="/search" className={styles.navItem}><span className={styles.icon}>🔍</span> Search</Link>
          <Link href="/chat" className={styles.navItem}><span className={styles.icon}>💬</span> Messages</Link>
          <Link href="/notifications" className={styles.navItem}><span className={styles.icon}>❤️</span> Notifications</Link>
          <Link href="/create" className={styles.navItem}><span className={styles.icon}>➕</span> Create</Link>
          <Link href="/profile" className={styles.navItem}><span className={styles.icon}>👤</span> Profile</Link>
          <Link href="/logout" className={styles.navItem}><span className={styles.icon}>🚪</span> Logout</Link>
        </nav>
      </aside>

      <main className={styles.main}>
        <div className={styles.profileHeader}>
          <div className={styles.avatarSection}>
            <Image
              src={'/avatar.png'}
              alt="Profile Picture"
              width={150}
              height={150}
              className={styles.profilePicture}
              priority
            />
          </div>

          <div className={styles.profileInfo}>
            <div className={styles.usernameSection}>
              <h2 className={styles.username}>
                {userProfile.username}
              </h2>
              {userProfile.isCurrentUser && (
                <button 
                  className={styles.editProfileButton}
                  onClick={() => router.push('/profile/edit')}
                >
                  Edit Profile
                </button>
              )}
            </div>

            <div className={styles.stats}>
              <div className={styles.statButton}>
                <span className={styles.statNumber}>0</span>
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
          <button className={`${styles.tabButton} ${styles.active}`}>
            <span className={styles.tabIcon}>□</span> POSTS
          </button>
          <button className={styles.tabButton}>
            <span className={styles.tabIcon}>❤️</span> LIKED
          </button>
        </div>
      </main>
    </div>
  );
}