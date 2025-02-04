'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'

const BASE_URL = 'http://localhost:8080'

export default function Home() {
  const [users, setUsers] = useState([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [postContent, setPostContent] = useState('')
  const [postType, setPostType] = useState<'post' | 'message'>('post')
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [privacy, setPrivacy] = useState<'public' | 'almost-private' | 'private'>('public')
  const [selectedFollowers, setSelectedFollowers] = useState<number[]>([])
  const [posts, setPosts] = useState<any[]>([])
  const router = useRouter()

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      if (response.data && response.data.users) {
        setUsers(response.data.users);
      }
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  const fetchPosts = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/posts?requesterId=${currentUserId}`, {
        withCredentials: true
      });
      if (response.data.success) {
        setPosts(response.data.posts);
      }
    } catch (err) {
      console.error('Error fetching posts:', err);
    }
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          setCurrentUserId(response.data.userId);
          fetchUsers();
          fetchPosts();
        } else {
          router.push('/login');
        }
      } catch (err) {
        console.error('Authentication error:', err);
        router.push('/login');
      }
    };

    checkAuth();
  }, [router]);

  const handleLogout = async () => {
    try {
      await axios.post(`${BASE_URL}/api/logout`, {}, { withCredentials: true });
      router.push('/login');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetForm = () => {
    setPostContent('');
    setSelectedImage(null);
    setImagePreview(null);
    setPrivacy('public');
    setSelectedFollowers([]);
    setIsCreateModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Left Sidebar */}
      <div className="w-64 bg-white shadow-sm">
        <div className="p-4">
          <h1 className="text-xl font-bold mb-8">Social Network</h1>
          <nav className="space-y-6">
            <Link href="/" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-orange-500">🏠</span>
              <span>Home</span>
            </Link>
            <Link href="/search" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-blue-500">🔍</span>
              <span>Search</span>
            </Link>
            <Link href="/chat" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span>💬</span>
              <span>Messages</span>
            </Link>
            <Link href="/notifications" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-red-500">❤️</span>
              <span>Notifications</span>
            </Link>
            <button 
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center space-x-3 text-gray-700 hover:text-orange-500 w-full text-left"
            >
              <span className="text-purple-500">➕</span>
              <span>Create</span>
            </button>
            <Link href="/profile" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-purple-900">👤</span>
              <span>Profile</span>
            </Link>
            <button 
              onClick={handleLogout}
              className="flex items-center space-x-3 text-gray-700 hover:text-orange-500 w-full text-left"
            >
              <span className="text-orange-900">📱</span>
              <span>Logout</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <main className="py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Content Area */}
            <div className="flex">
              {/* Feed Content */}
              <div className="flex-grow">
                <div className="bg-white rounded-lg p-6 shadow-sm">
                  <p className="text-gray-600">Your feed content will appear here</p>
                </div>
              </div>

              {/* Right Sidebar - User List */}
              <div className="ml-4 w-64">
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <h2 className="text-lg font-semibold mb-4">Users</h2>
                  <div className="space-y-4">
                    {users.map((user: any) => (
                      <div key={user.userId} className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-gray-200"></div>
                        <span className="text-sm font-medium text-gray-700">
                          {user.nickName || user.firstName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Posts Feed */}
        <div className="max-w-2xl mx-auto py-8 px-4">
          <div className="space-y-6">
            {posts.map((post) => (
              <div key={post.postId} className="bg-white rounded-lg shadow p-6">
                <div className="flex items-center space-x-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
                    {post.avatar ? (
                      <img
                        src={`${BASE_URL}/${post.avatar}`}
                        alt={post.username}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    ) : (
                      <span className="text-xl">
                        {post.username.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold">{post.username}</h3>
                    <p className="text-sm text-gray-500">
                      {new Date(post.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {post.privacyLevel !== 'public' && (
                    <div className="ml-auto">
                      <span className="text-sm text-gray-500">
                        {post.privacyLevel === 'almost-private' ? '👥 Followers' : '🔒 Private'}
                      </span>
                    </div>
                  )}
                </div>
                
                <p className="text-gray-800 mb-4">{post.content}</p>
                
                {/* Post Image */}
                {post.imagePath && (
                  <div className="mb-4">
                    <img
                      src={`${BASE_URL}/${post.imagePath}`}
                      alt="Post attachment"
                      className="rounded-lg max-h-96 w-full object-cover"
                    />
                  </div>
                )}
                
                {/* Post Actions */}
                <div className="flex items-center space-x-4 text-gray-500">
                  <button className="flex items-center space-x-1 hover:text-blue-500">
                    <span>👍</span>
                    <span>{post.likeCount || 0}</span>
                  </button>
                  <button className="flex items-center space-x-1 hover:text-red-500">
                    <span>👎</span>
                    <span>{post.dislikeCount || 0}</span>
                  </button>
                  <button className="flex items-center space-x-1 hover:text-green-500">
                    <span>💬</span>
                    <span>Comment</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create Post Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
          <div className="bg-white p-6 rounded-lg w-[500px]">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">Create New Post</h2>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            <div className="mb-4">
              <div className="flex space-x-4 mb-4">
                <button
                  onClick={() => setPostType('post')}
                  className={`px-4 py-2 rounded ${
                    postType === 'post'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Post
                </button>
                <button
                  onClick={() => setPostType('message')}
                  className={`px-4 py-2 rounded ${
                    postType === 'message'
                      ? 'bg-orange-500 text-white'
                      : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Message
                </button>
              </div>

              <textarea
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder={`Write your ${postType} here...`}
                className="w-full h-32 p-2 border rounded focus:outline-none focus:ring-2 focus:ring-orange-500 mb-4"
              />

              {/* Image Upload */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Add Image or GIF
                </label>
                <input
                  type="file"
                  accept="image/*,.gif"
                  onChange={handleImageChange}
                  className="block w-full text-sm text-gray-500
                    file:mr-4 file:py-2 file:px-4
                    file:rounded file:border-0
                    file:text-sm file:font-semibold
                    file:bg-orange-50 file:text-orange-700
                    hover:file:bg-orange-100"
                />
                {imagePreview && (
                  <div className="mt-2 relative">
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="max-h-40 rounded"
                    />
                    <button
                      onClick={() => {
                        setSelectedImage(null);
                        setImagePreview(null);
                      }}
                      className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              {/* Privacy Settings */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Privacy Settings
                </label>
                <select
                  value={privacy}
                  onChange={(e) => setPrivacy(e.target.value as any)}
                  className="w-full p-2 border rounded focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="public">Public - Everyone can see</option>
                  <option value="almost-private">Almost Private - Only followers can see</option>
                  <option value="private">Private - Selected followers only</option>
                </select>

                {privacy === 'private' && (
                  <div className="mt-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Select Followers
                    </label>
                    <div className="max-h-32 overflow-y-auto border rounded p-2">
                      {users.map((user: any) => (
                        <label key={user.id} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={selectedFollowers.includes(user.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedFollowers([...selectedFollowers, user.id]);
                              } else {
                                setSelectedFollowers(selectedFollowers.filter(id => id !== user.id));
                              }
                            }}
                            className="text-orange-500"
                          />
                          <span>{user.username}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={resetForm}
                className="px-4 py-2 text-gray-600 hover:text-gray-800"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    const formData = new FormData();
                    formData.append('postCont', postContent);
                    formData.append('privacyLevel', privacy);
                    formData.append('catCont', JSON.stringify([])); // Add empty categories array
                    if (selectedImage) {
                      formData.append('image', selectedImage);
                    }
                    if (privacy === 'private') {
                      formData.append('selectedFollowers', JSON.stringify(selectedFollowers));
                    }

                    const response = await axios.post(
                      `${BASE_URL}/api/posts/create`,
                      {
                        postCont: postContent,
                        privacyLevel: privacy,
                        catCont: [], // Add empty categories array
                        selectedFollowers: privacy === 'private' ? selectedFollowers : undefined
                      },
                      {
                        withCredentials: true
                      }
                    );

                    if (response.data.success) {
                      if (selectedImage && response.data.postId) {
                        try {
                          // If post was successful and we have an image, upload it
                          const imageFormData = new FormData();
                          imageFormData.append('image', selectedImage);
                          imageFormData.append('postId', response.data.postId.toString());
                          
                          const imageResponse = await axios.post(
                            `${BASE_URL}/api/posts/upload-image`,
                            imageFormData,
                            {
                              withCredentials: true,
                              headers: {
                                'Content-Type': 'multipart/form-data',
                              },
                            }
                          );

                          if (!imageResponse.data.success) {
                            console.error('Error uploading image:', imageResponse.data.error);
                          }
                        } catch (imageErr) {
                          console.error('Error uploading image:', imageErr);
                        }
                      }
                      resetForm();
                      fetchPosts();
                    } else {
                      console.error('Error creating post:', response.data.error);
                    }
                  } catch (err) {
                    console.error('Error creating post:', err);
                  }
                }}
                className="px-4 py-2 bg-orange-500 text-white rounded hover:bg-orange-600"
                disabled={postContent.trim() === '' || (privacy === 'private' && selectedFollowers.length === 0)}
              >
                Share
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}