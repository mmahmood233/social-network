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
  gender: string;
  avatar?: string;
  isPrivate: boolean;
}

export default function EditProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string>('');

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    username: '',
    bio: '',
    isPrivate: false,
  });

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
          const profileData = data.profile;
          setProfile(profileData);
          setFormData({
            firstName: profileData.firstName || '',
            lastName: profileData.lastName || '',
            username: profileData.username || '',
            bio: profileData.bio || '',
            isPrivate: typeof profileData.isPrivate === 'boolean' ? profileData.isPrivate : false,
          });
          
          // Set the avatar URL
          setAvatarUrl(profileData.avatar || 'http://localhost:8080/uploads/avatars/avatar.png');
        }
      } catch (err) {
        setError('Failed to load profile');
        setIsLoading(false);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProfile();
  }, [router]);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const formData = new FormData();
      formData.append('avatar', file);

      try {
        const response = await fetch('http://localhost:8080/api/upload-avatar', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setAvatarUrl(data.avatarUrl);
            setSelectedImage(URL.createObjectURL(file));
          }
        }
      } catch (error) {
        console.error('Error uploading avatar:', error);
      }
    }
  };

  const handleSave = async () => {
    if (!profile) return;

    try {
      console.log('Sending update with data:', {
        userId: parseInt(profile.userID),
        firstName: formData.firstName,
        lastName: formData.lastName,
        nickName: formData.username,
        aboutMe: formData.bio,
        gender: profile.gender,
        avatar: selectedImage || profile.avatar || '/profile/avatar.png',
        isPrivate: formData.isPrivate
      });

      const response = await fetch('http://localhost:8080/api/user/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          userId: parseInt(profile.userID),
          firstName: formData.firstName,
          lastName: formData.lastName,
          nickName: formData.username,
          aboutMe: formData.bio,
          gender: profile.gender,
          avatar: selectedImage || profile.avatar || '/profile/avatar.png',
          isPrivate: formData.isPrivate
        })
      });

      if (response.ok) {
        router.push('/profile');
      } else {
        const data = await response.json().catch(() => response.text());
        console.error('Server response:', data);
        setError(typeof data === 'string' ? data : data.error || 'Failed to save changes');
      }
    } catch (err) {
      console.error('Error saving profile:', err);
      setError('Failed to save changes');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  if (isLoading) {
    return <div className={styles.loading}>Loading...</div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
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
            src={selectedImage || avatarUrl}
            alt="Profile Picture"
            width={80}
            height={80}
            className={styles.avatar}
            priority
            onError={(e) => {
              console.log('Avatar load error, falling back to default');
              // @ts-ignore
              e.target.src = 'http://localhost:8080/uploads/avatars/avatar.png';
            }}
          />
          <button 
            className={styles.changePhotoButton}
            onClick={() => fileInputRef.current?.click()}
          >
            Change profile photo
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            style={{ display: 'none' }}
          />
        </div>

        <div className={styles.formSection}>
          <div className={styles.formGroup}>
            <label>First Name</label>
            <input
              type="text"
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              placeholder="First Name"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Last Name</label>
            <input
              type="text"
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              placeholder="Last Name"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Username</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleInputChange}
              placeholder="Username"
              className={styles.input}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Gender</label>
            <input
              type="text"
              value={profile?.gender || 'Not specified'}
              readOnly
              className={`${styles.input} ${styles.readonly}`}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Bio</label>
            <textarea
              name="bio"
              value={formData.bio}
              onChange={handleInputChange}
              placeholder="Write something about yourself..."
              className={styles.textarea}
              rows={3}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Privacy Setting</label>
            <div className={styles.toggleContainer}>
              <div className={styles.toggleWrapper}>
                <span className={`${styles.toggleOption} ${!formData.isPrivate ? styles.active : ''}`}>
                  Public
                </span>
                <input
                  type="checkbox"
                  name="isPrivate"
                  checked={formData.isPrivate}
                  onChange={(e) => setFormData(prev => ({ ...prev, isPrivate: e.target.checked }))}
                  className={styles.toggleInput}
                  id="privacyToggle"
                />
                <label htmlFor="privacyToggle" className={styles.toggleLabel} />
                <span className={`${styles.toggleOption} ${formData.isPrivate ? styles.active : ''}`}>
                  Private
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
