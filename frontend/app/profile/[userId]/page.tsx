'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from '../profile.module.css';

interface UserProfile {
  userID: number;
  username: string;
  firstName: string;
  lastName: string;
  bio?: string;
  gender?: string;
  avatar: string;
  followersCount?: number;
  followingCount?: number;
  isPrivate: boolean;
  isFollowing: boolean;
  canViewDetails: boolean;
}

export default function UserProfilePage() {
  const router = useRouter();
  const params = useParams();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        // First get the current user's session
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

        const currentUserId = sessionData.user?.id;
        if (!currentUserId) {
          router.push('/login');
          return;
        }

        setCurrentUserId(currentUserId);

        // Then fetch the target user's profile
        const response = await fetch(
          `http://localhost:8080/api/profile?userId=${params.userId}&currentUserId=${currentUserId}`,
          {
            credentials: 'include',
          }
        );

        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (!data.success) {
          throw new Error(data.error || 'Failed to fetch profile');
        }

        setUserProfile(data.profile);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setIsLoading(false);
      }
    };

    if (params.userId) {
      fetchProfile();
    }
  }, [params.userId, router]);

  const handleFollowToggle = async () => {
    if (!userProfile || !currentUserId) return;

    try {
      const endpoint = userProfile.isFollowing ? 'unfollow' : 'follow';
      const response = await fetch(`http://localhost:8080/api/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          followerId: currentUserId,
          followingId: userProfile.userID,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update follow status');
      }

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to update follow status');
      }

      // Refresh the profile to get updated follow status
      const profileResponse = await fetch(
        `http://localhost:8080/api/profile?userId=${params.userId}&currentUserId=${currentUserId}`,
        {
          credentials: 'include',
        }
      );

      if (!profileResponse.ok) {
        throw new Error('Failed to refresh profile');
      }

      const profileData = await profileResponse.json();
      if (!profileData.success) {
        throw new Error(profileData.error || 'Failed to refresh profile');
      }

      setUserProfile(profileData.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    }
  };

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  if (!userProfile) {
    return <div className={styles.error}>User not found</div>;
  }

  return (
    <div className={styles.profileContainer}>
      <div className={styles.profileHeader}>
        <div className={styles.avatarContainer}>
          <Image
            src={userProfile.avatar || '/default-avatar.png'}
            alt="Profile"
            width={150}
            height={150}
            className={styles.avatar}
          />
        </div>
        <div className={styles.profileInfo}>
          <h1>{`${userProfile.firstName} ${userProfile.lastName}`}</h1>
          <p className={styles.username}>@{userProfile.username}</p>
          
          {userProfile.userID !== currentUserId && (
            <button
              onClick={handleFollowToggle}
              className={`${styles.followButton} ${
                userProfile.isFollowing ? styles.following : ''
              }`}
            >
              {userProfile.isFollowing ? 'Following' : 'Follow'}
            </button>
          )}
        </div>
      </div>

      {userProfile.isPrivate && !userProfile.canViewDetails ? (
        <div className={styles.privateProfile}>
          <p>This account is private</p>
          <p>Follow this account to see their posts and details</p>
        </div>
      ) : (
        <div className={styles.profileContent}>
          {userProfile.bio && (
            <div className={styles.bioSection}>
              <p>{userProfile.bio}</p>
            </div>
          )}

          <div className={styles.statsSection}>
            <div className={styles.stat}>
              <span className={styles.statValue}>{userProfile.followersCount || 0}</span>
              <span className={styles.statLabel}>Followers</span>
            </div>
            <div className={styles.stat}>
              <span className={styles.statValue}>{userProfile.followingCount || 0}</span>
              <span className={styles.statLabel}>Following</span>
            </div>
          </div>

          {userProfile.gender && (
            <div className={styles.detailSection}>
              <p>
                <strong>Gender:</strong> {userProfile.gender}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
