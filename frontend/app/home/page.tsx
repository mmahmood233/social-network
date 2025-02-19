'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import CreatePostModal from './components/CreatePostModal'
import { toast } from 'react-hot-toast'

const BASE_URL = 'http://localhost:8080'

interface Post {
  postId: string;
  content: string;
  userId: string;
  createdAt: string;
  likes?: number;
  comments?: any[];
  showComments?: boolean;
  avatar?: string;
  username?: string;
  imagePath?: string;
  likeCount?: number;
  dislikeCount?: number;
  isLiked?: boolean;
  isDisliked?: boolean;
  commentCount?: number;
  privacyLevel?: string;
}

export default function Home() {
  const [users, setUsers] = useState([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [posts, setPosts] = useState<Post[]>([])
  const [isLoading, setIsLoading] = useState(true)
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
      toast.error('Failed to fetch users');
    }
  };

  const fetchPosts = async () => {
    if (!currentUserId) {
      console.log('No currentUserId available, skipping post fetch');
      return;
    }

    try {
      console.log('Fetching posts for user:', currentUserId);
      const response = await axios.get(`${BASE_URL}/api/posts`, {
        params: { requesterId: currentUserId },
        withCredentials: true
      });
      
      console.log('Posts API Response:', response.data);
      
      if (response.data.success) {
        if (Array.isArray(response.data.posts)) {
          console.log('Setting posts:', response.data.posts);
          setPosts(response.data.posts.map((post: Post) => ({ ...post, showComments: false })));
        } else {
          console.error('Posts data is not an array:', response.data.posts);
          setPosts([]);
        }
      } else {
        console.error('Failed to fetch posts:', response.data.error);
        toast.error(response.data.error || 'Failed to fetch posts');
        setPosts([]);
      }
    } catch (err: any) {
      console.error('Error fetching posts:', err.response || err);
      toast.error(err.response?.data?.error || 'Failed to fetch posts');
      setPosts([]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchComments = async (postId: string) => {
    try {
      const response = await axios.get(`${BASE_URL}/api/comments`, {
        params: { postId },
        withCredentials: true
      });

      if (response.data.success) {
        setPosts(posts.map(p => 
          p.postId === postId
            ? { 
                ...p, 
                comments: response.data.comments,
                commentCount: response.data.comments.length 
              }
            : p
        ));
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
      toast.error('Failed to load comments');
    }
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        console.log('Checking authentication...');
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          console.log('User authenticated with ID:', response.data.userId);
          setCurrentUserId(response.data.userId);
        } else {
          console.log('No user ID found, redirecting to login');
          router.push('/login');
          return;
        }
      } catch (err) {
        console.error('Authentication error:', err);
        router.push('/login');
        return;
      }
    };

    checkAuth();
  }, [router]);

  // Separate useEffect for fetching data after authentication
  useEffect(() => {
    if (currentUserId) {
      console.log('Current user ID changed, fetching data...');
      fetchUsers();
      fetchPosts();
    }
  }, [currentUserId]);

  const handleLogout = async () => {
    try {
      await axios.post(`${BASE_URL}/api/logout`, {}, { withCredentials: true });
      router.push('/login');
    } catch (err) {
      console.error('Logout error:', err);
      toast.error('Failed to logout');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-orange-500"></div>
      </div>
    );
  }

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
                {/* Posts Feed */}
                <div className="space-y-6">
                  {posts.length === 0 ? (
                    <div className="bg-white rounded-lg p-6 shadow-sm text-center">
                      <p className="text-gray-600">No posts yet. Create your first post!</p>
                    </div>
                  ) : (
                    posts.map((post: Post) => (
                      <div key={post.postId} className="bg-white rounded-lg shadow p-6">
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
                            {post.avatar ? (
                              <img
                                src={post.avatar}
                                alt={post.username || 'User'}
                                className="w-10 h-10 rounded-full object-cover"
                              />
                            ) : (
                              <span className="text-xl">
                                {post.username ? post.username.charAt(0).toUpperCase() : 'U'}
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
                            <span className="ml-2 text-sm text-gray-500">
                              {post.privacyLevel === 'private' ? '🔒' : '👥'}
                            </span>
                          )}
                        </div>
                        <p className="text-gray-800 mb-4">{post.content}</p>
                        {post.imagePath && (
                          <div className="mb-4">
                            <img
                              src={`${BASE_URL}/${post.imagePath}`}
                              alt="Post image"
                              className="rounded-lg max-h-96 w-auto"
                              onError={(e) => {
                                console.error('Error loading image:', post.imagePath);
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          </div>
                        )}
                        <div className="flex flex-col space-y-4">
                          <div className="flex items-center space-x-4 text-gray-500">
                            <button 
                              onClick={async () => {
                                try {
                                  const response = await axios.post(
                                    `${BASE_URL}/api/posts/like`,
                                    { postId: post.postId },
                                    { withCredentials: true }
                                  );
                                  if (response.data.success) {
                                    setPosts(posts.map(p => 
                                      p.postId === post.postId 
                                        ? { 
                                            ...p, 
                                            likeCount: response.data.likeCount, 
                                            isLiked: true,
                                            isDisliked: false,
                                            dislikeCount: p.isDisliked ? (p.dislikeCount || 1) - 1 : p.dislikeCount
                                          }
                                        : p
                                    ));
                                  }
                                } catch (err) {
                                  console.error('Error liking post:', err);
                                  toast.error('Failed to like post');
                                }
                              }}
                              className="flex items-center space-x-1 hover:text-orange-500"
                            >
                              <span>{post.isLiked ? '❤️' : '🤍'}</span>
                              <span>{post.likeCount || 0}</span>
                            </button>
                            <button 
                              onClick={async () => {
                                try {
                                  const response = await axios.post(
                                    `${BASE_URL}/api/posts/dislike`,
                                    { postId: post.postId },
                                    { withCredentials: true }
                                  );
                                  if (response.data.success) {
                                    setPosts(posts.map(p => 
                                      p.postId === post.postId 
                                        ? { 
                                            ...p, 
                                            dislikeCount: response.data.dislikeCount, 
                                            isDisliked: true,
                                            isLiked: false,
                                            likeCount: p.isLiked ? (p.likeCount || 1) - 1 : p.likeCount
                                          }
                                        : p
                                    ));
                                  }
                                } catch (err) {
                                  console.error('Error disliking post:', err);
                                  toast.error('Failed to dislike post');
                                }
                              }}
                              className="flex items-center space-x-1 hover:text-orange-500"
                            >
                              <span>{post.isDisliked ? '👎' : '👎🏻'}</span>
                              <span>{post.dislikeCount || 0}</span>
                            </button>
                            <button 
                              onClick={() => {
                                // Toggle comment section
                                setPosts(posts.map(p => 
                                  p.postId === post.postId 
                                    ? { ...p, showComments: !p.showComments }
                                    : p
                                ));
                                // Fetch comments if not already loaded
                                if (!post.comments && !post.showComments) {
                                  fetchComments(post.postId);
                                }
                              }}
                              className="flex items-center space-x-1 hover:text-orange-500"
                            >
                              <span>💬</span>
                              <span>{post.commentCount || 0}</span>
                            </button>
                          </div>

                          {/* Comments Section */}
                          {post.showComments && (
                            <div className="mt-4 space-y-4">
                              {/* Add Comment Form */}
                              <form 
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  const form = e.target as HTMLFormElement;
                                  const input = form.elements.namedItem('comment') as HTMLInputElement;
                                  const content = input.value.trim();
                                  
                                  if (!content) {
                                    toast.error('Comment cannot be empty');
                                    return;
                                  }

                                  try {
                                    console.log('Sending comment:', { postId: post.postId, content });
                                    const response = await axios.post(
                                      `${BASE_URL}/api/comments/create`,
                                      {
                                        postId: post.postId,
                                        content: content
                                      },
                                      { withCredentials: true }
                                    );

                                    console.log('Comment response:', response.data);

                                    if (response.data.success) {
                                      console.log('Adding new comment to state:', response.data.comment);
                                      // Add new comment to the post
                                      setPosts(posts.map(p => {
                                        if (p.postId === post.postId) {
                                          const updatedPost = { 
                                            ...p, 
                                            comments: p.comments?.map((c: any) =>
                                              c.commentId === response.data.comment.commentId
                                                ? response.data.comment
                                                : c
                                            ) || [response.data.comment],
                                            commentCount: (p.commentCount || 0) + 1
                                          };
                                          console.log('Updated post:', updatedPost);
                                          return updatedPost;
                                        }
                                        return p;
                                      }));
                                      input.value = ''; // Clear input
                                      toast.success('Comment added successfully');
                                    }
                                  } catch (err: any) {
                                    console.error('Error adding comment:', err.response?.data || err);
                                    toast.error(err.response?.data?.error || 'Failed to add comment');
                                  }
                                }}
                                className="flex space-x-2"
                              >
                                <input
                                  type="text"
                                  name="comment"
                                  placeholder="Write a comment..."
                                  className="flex-1 px-4 py-2 rounded-full border border-gray-300 focus:outline-none focus:border-orange-500"
                                />
                                <button
                                  type="submit"
                                  className="px-4 py-2 bg-orange-500 text-white rounded-full hover:bg-orange-600 focus:outline-none"
                                >
                                  Send
                                </button>
                              </form>

                              {/* Comments List */}
                              <div className="space-y-3">
                                {post.comments && post.comments.map((comment: any) => (
                                  <div key={comment.commentId} className="bg-gray-50 p-4 rounded-lg">
                                    <div className="flex items-center space-x-3 mb-2">
                                      <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                                        {comment.avatar ? (
                                          <img
                                            src={`${BASE_URL}/${comment.avatar}`}
                                            alt={comment.username}
                                            className="w-8 h-8 rounded-full object-cover"
                                          />
                                        ) : (
                                          <span className="text-sm">
                                            {comment.username.charAt(0).toUpperCase()}
                                          </span>
                                        )}
                                      </div>
                                      <div>
                                        <h4 className="font-semibold text-sm">{comment.username}</h4>
                                        <p className="text-xs text-gray-500">
                                          {new Date(comment.createdAt).toLocaleString()}
                                        </p>
                                      </div>
                                    </div>
                                    <p className="text-sm text-gray-700 mb-2">{comment.content}</p>
                                    <div className="flex items-center space-x-4 text-sm text-gray-500">
                                      <button 
                                        onClick={async () => {
                                          try {
                                            const response = await axios.post(
                                              `${BASE_URL}/api/comments/like`,
                                              { commentId: comment.commentId },
                                              { withCredentials: true }
                                            );
                                            if (response.data.success) {
                                              setPosts(posts.map(p => 
                                                p.postId === post.postId
                                                  ? {
                                                      ...p,
                                                      comments: p.comments?.map((c: any) =>
                                                        c.commentId === comment.commentId
                                                          ? {
                                                              ...c,
                                                              likeCount: response.data.likeCount,
                                                              dislikeCount: response.data.dislikeCount,
                                                              isLiked: response.data.isLiked,
                                                              isDisliked: response.data.isDisliked
                                                            }
                                                          : c
                                                      )
                                                    }
                                                  : p
                                              ));
                                            }
                                          } catch (err) {
                                            console.error('Error liking comment:', err);
                                            toast.error('Failed to like comment');
                                          }
                                        }}
                                        className="flex items-center space-x-1 hover:text-orange-500"
                                      >
                                        <span>{comment.isLiked ? '❤️' : '🤍'}</span>
                                        <span>{comment.likeCount || 0}</span>
                                      </button>
                                      <button 
                                        onClick={async () => {
                                          try {
                                            const response = await axios.post(
                                              `${BASE_URL}/api/comments/dislike`,
                                              { commentId: comment.commentId },
                                              { withCredentials: true }
                                            );
                                            if (response.data.success) {
                                              setPosts(posts.map(p => 
                                                p.postId === post.postId
                                                  ? {
                                                      ...p,
                                                      comments: p.comments?.map((c: any) =>
                                                        c.commentId === comment.commentId
                                                          ? {
                                                              ...c,
                                                              likeCount: response.data.likeCount,
                                                              dislikeCount: response.data.dislikeCount,
                                                              isLiked: response.data.isLiked,
                                                              isDisliked: response.data.isDisliked
                                                            }
                                                          : c
                                                      )
                                                    }
                                                  : p
                                              ));
                                            }
                                          } catch (err) {
                                            console.error('Error disliking comment:', err);
                                            toast.error('Failed to dislike comment');
                                          }
                                        }}
                                        className="flex items-center space-x-1 hover:text-orange-500"
                                      >
                                        <span>{comment.isDisliked ? '👎' : '👎🏻'}</span>
                                        <span>{comment.dislikeCount || 0}</span>
                                      </button>
                                    </div>
                                  </div>
                                ))}
                                {!post.comments?.length && (
                                  <p className="text-center text-gray-500">No comments yet</p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Sidebar - User List */}
              <div className="ml-4 w-64">
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <h2 className="text-lg font-semibold mb-4">Users</h2>
                  <div className="space-y-4">
                    {users.map((user: any) => (
                      <div key={user.userId} className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                          {user.avatar ? (
                            <img
                              src={`${BASE_URL}/${user.avatar}`}
                              alt={user.nickName}
                              className="w-8 h-8 rounded-full object-cover"
                            />
                          ) : (
                            <span className="text-sm">
                              {(user.nickName || user.firstName || 'U').charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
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
      </div>

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onPostCreated={() => {
          fetchPosts()
          setIsCreateModalOpen(false)
        }}
        users={users}
      />
    </div>
  )
}