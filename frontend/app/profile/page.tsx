'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface User {
  userId: number
  nickName: string
  date_of_birth: string
  gender: string
  firstName: string
  lastName: string
  email: string
  avatar: string
  aboutMe: string
  status: string
  lastMessageTimestamp: string
  profileVisibility: string
}

export default function ProfilePage() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [error, setError] = useState('')
  const [isOwnProfile, setIsOwnProfile] = useState(false)
  const [canViewProfile, setCanViewProfile] = useState(true)

  useEffect(() => {
    const fetchProfile = async () => {
      const response = await fetch('http://localhost:8800/api/user/profile', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      })
      
      const data = await response.json()
      console.log('Profile data:', data)
      
      if (data.success) {
        setUser(data.profile)
        setCanViewProfile(true)
        setIsOwnProfile(true)
      }
    }
  
    fetchProfile()
  }, [])
  

  return (
    <div className="profile-container">
      {user && (
        <div className="profile-content">
          <div className="profile-main">
            <div className="profile-header">
              <div className="profile-avatar">
                <img src={user.avatar} alt="Profile" className="avatar" />
              </div>
              <div className="profile-info">
                <h1 className="profile-name">{user.nickName}</h1>
                <div className="profile-details">
                  <div className="detail-item">
                    <span className="label">Full Name:</span>
                    <span>{user.firstName} {user.lastName}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Email:</span>
                    <span>{user.email}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Birth Date:</span>
                    <span>{user.date_of_birth}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Gender:</span>
                    <span>{user.gender}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">About:</span>
                    <span>{user.aboutMe}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Status:</span>
                    <span>{user.status}</span>
                  </div>
                </div>
              </div>
            </div>
  
            {isOwnProfile && (
              <div className="profile-controls">
                 {/* <button className="visibility-toggle" onClick={toggleProfileVisibility}>
                  Make Profile {user.profileVisibility === 'public' ? 'Private' : 'Public'}
                </button>   */}
                <button className="edit-profile" onClick={() => router.push('/profile/edit')}>
                  Edit Profile
                </button>
              </div>
            )}
          </div>
  
          <div className="profile-social">
            <div className="posts-section">
              <h2>Posts</h2>
              <div className="posts-grid">
                {/* {posts.map(post => (
                  <div key={post.PostID} className="post-card">
                    <p>{post.PostContent}</p>
                    <div className="post-metadata">
                      <span className="post-date">
                        {new Date(post.CreatedAt).toLocaleDateString()}
                      </span>
                      <div className="post-stats">
                        <span>👍 {post.LikeCount}</span>
                        <span>👎 {post.DislikeCount}</span>
                      </div>
                      <div className="privacy-level">
                        {post.PrivacyLevel}
                      </div>
                    </div>
                  </div>
                ))} */}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
  
}
