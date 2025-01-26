'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import styles from './edit.module.css';

interface UserProfile {
  userID: string;
  username: string;
  firstName: string;
  lastName: string;
  bio: string;
  pronouns: string;
  avatar?: string;
}

export default function EditProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: '',
    username: '',
    pronouns: '',
    bio: '',
  });

  const [showDropdown, setShowDropdown] = useState(false);

  const handleRemoveAvatar = async () => {
    if (!profile) return;

    try {
      const response = await fetch('http://localhost:8800/api/user/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          userId: parseInt(profile.userID),
          avatar: '/profile/avatar.png'
        })
      });

      if (response.ok) {
        setProfile(prev => prev ? { ...prev, avatar: '/profile/avatar.png' } : null);
      }
    } catch (err) {
      console.error('Error removing avatar:', err);
    }
    setShowDropdown(false);
  };

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const sessionResponse = await fetch('http://localhost:8800/api/session', {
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

        const response = await fetch(`http://localhost:8800/api/user/profile?id=${userId}`, {
          credentials: 'include',
        });

        if (!response.ok) {
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        if (data.success) {
          setProfile(data.profile);
          setFormData({
            name: [data.profile.firstName, data.profile.lastName].filter(Boolean).join(' '),
            username: data.profile.username,
            pronouns: data.profile.pronouns || '',
            bio: data.profile.bio || '',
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

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleImageUpload(file);
    }
  };

  const handleImageUpload = async (file: File) => {
    if (!profile) return;

    const formData = new FormData();
    formData.append('avatar', file);

    try {
      const response = await fetch('http://localhost:8800/api/user/upload-avatar', {
        method: 'POST',
        credentials: 'include',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        setProfile(prev => prev ? { ...prev, avatar: data.avatarPath } : null);
      }
    } catch (err) {
      console.error('Error uploading avatar:', err);
    }
  };

  const handleSave = async () => {
    if (!profile) return;

    try {
      const [firstName, ...lastNameParts] = formData.name.split(' ');
      const lastName = lastNameParts.join(' ');

      const response = await fetch('http://localhost:8800/api/user/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          userId: parseInt(profile.userID),
          firstName,
          lastName,
          username: formData.username,
          pronouns: formData.pronouns,
          bio: formData.bio,
        })
      });

      if (response.ok) {
        router.push('/profile');
      }
    } catch (err) {
      console.error('Error saving profile:', err);
      setError('Failed to save changes');
    }
  };

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <button onClick={() => router.back()} className={styles.cancelButton}>
          Cancel
        </button>
        <h1 className={styles.title}>Edit profile</h1>
        <button onClick={handleSave} className={styles.doneButton}>
          Done
        </button>
      </header>

      <main className={styles.main}>
        <div className={styles.avatarSection}>
          <Image
            src={profile?.avatar || '/profile/avatar.png'}
            alt="Profile Picture"
            width={80}
            height={80}
            className={styles.avatar}
          />
          <div className={styles.photoOptions}>
            <button 
              className={styles.changePhotoButton}
              onClick={() => setShowDropdown(!showDropdown)}
            >
              Change profile photo
            </button>
            {showDropdown && (
              <div className={styles.dropdownMenu}>
                <label className={styles.dropdownItem}>
                  Change Picture
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    ref={fileInputRef}
                    className={styles.hiddenInput}
                  />
                </label>
                <button 
                  className={`${styles.dropdownItem} ${styles.removeOption}`}
                  onClick={handleRemoveAvatar}
                >
                  <div className={styles.removeContent}>
                    <svg 
                      className={styles.trashIcon}
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M19 6H5m14 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3-3h6M9 10v6m6-6v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                    <span>Remove Current Picture</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className={styles.formSection}>
          <div className={styles.formGroup}>
            <label>Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Name"
            />
          </div>

          <div className={styles.formGroup}>
            <label>Username</label>
            <input
              type="text"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              placeholder="Username"
            />
          </div>

          <div className={styles.formGroup}>
            <label>Pronouns</label>
            <input
              type="text"
              value={formData.pronouns}
              onChange={(e) => setFormData({ ...formData, pronouns: e.target.value })}
              placeholder="Pronouns"
            />
          </div>

          <div className={styles.formGroup}>
            <label>Bio</label>
            <textarea
              value={formData.bio}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              placeholder="Bio"
            />
          </div>
        </div>
      </main>
    </div>
  );
}
