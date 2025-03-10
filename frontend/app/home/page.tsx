'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import CreatePostModal from './components/CreatePostModal'
import { toast } from 'react-hot-toast'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface User {
  userId: number;
  nickname?: string;
  firstName?: string;
  email?: string;
  username?: string;
  status?: 'online' | 'offline';
  avatar?: string;
}

export default function Home() {
  const [users, setUsers] = useState<User[]>([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [posts, setPosts] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastStatusUpdate, setLastStatusUpdate] = useState(0)
  const [commentInputs, setCommentInputs] = useState<{ [key: string]: string }>({})
  const router = useRouter()
  const wsRef = useRef<WebSocket | null>(null);
  const wordLimit = 150;

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      if (response.data && response.data.users) {
        console.log('Received users data:', response.data.users);
        // Keep existing status if available, otherwise default to offline
        setUsers(response.data.users.map((user: User) => ({
          ...user,
          status: user.status || 'offline'
        })));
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
          setPosts(response.data.posts.map(post => ({ ...post, showComments: false })));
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

  // WebSocket connection
  useEffect(() => {
    let reconnectTimeout: NodeJS.Timeout;
    let heartbeatInterval: NodeJS.Timeout;
    let connectionAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 5;

    const connectWebSocket = () => {
      if (currentUserId) {
        // Check if we've exceeded reconnection attempts
        if (connectionAttempts >= MAX_RECONNECT_ATTEMPTS) {
          console.log('Maximum reconnection attempts reached. Giving up.');
          setError('Could not connect to chat server after multiple attempts. Please reload the page.');
          return;
        }
        
        connectionAttempts++;
        const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws/chat';
        
        console.log(`Attempting to connect to WebSocket (attempt ${connectionAttempts}):`, wsUrl);
        
        try {
          // Close any existing connection
          if (wsRef.current) {
            wsRef.current.close();
          }
          
          wsRef.current = new WebSocket(wsUrl);
          
          // Shorter timeout for faster feedback
          const connectionTimeout = setTimeout(() => {
            if (wsRef.current && wsRef.current.readyState !== WebSocket.OPEN) {
              console.log('WebSocket connection timeout. Server may be unavailable.');
              setError('Chat server not responding. Please try again later.');
              
              if (wsRef.current) {
                wsRef.current.close();
              }
            }
          }, 5000); // 5 second timeout
          
          wsRef.current.onopen = () => {
            console.log('WebSocket Connected Successfully!');
            clearTimeout(connectionTimeout);
            setError(null);
            connectionAttempts = 0; // Reset counter on successful connection
            
            // Set up heartbeat with retry logic
            heartbeatInterval = setInterval(() => {
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                try {
                  wsRef.current.send(JSON.stringify({ type: 'heartbeat' }));
                } catch (err) {
                  console.error('Error sending heartbeat:', err);
                }
              }
            }, 30000);
            
            // Request user list
            if (wsRef.current.readyState === WebSocket.OPEN) {
              try {
                wsRef.current.send(JSON.stringify({ type: 'getUserList' }));
              } catch (err) {
                console.error('Error requesting user list:', err);
              }
            }
          };

          wsRef.current.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              console.log('WebSocket message received:', data);
              
              if (data.type === 'error') {
                console.error('WebSocket error message:', data.content);
                return;
              }

              if (data.type === 'heartbeat') {
                // Just a ping-pong response, no need to do anything
                return;
              }

              if (data.type === 'status') {
                const statusUpdate = data.content;
                const now = Date.now();
                
                // Throttle status updates to prevent too many rerenders
                if (now - lastStatusUpdate > 300) {
                  setLastStatusUpdate(now);
                  
                  setUsers(prevUsers => {
                    return prevUsers.map(user => {
                      // Handle both string and number user IDs
                      const userId = typeof statusUpdate.userID === 'string' 
                        ? parseInt(statusUpdate.userID, 10) 
                        : statusUpdate.userID;
                        
                      if (user.userId === userId) {
                        return { ...user, status: statusUpdate.status };
                      }
                      return user;
                    });
                  });
                }
                return;
              }

              if (data.type === 'userList') {
                console.log('Received userList update:', data.content);
                
                // Map of online user IDs for quick lookup
                const onlineUsers = new Map();
                if (Array.isArray(data.content)) {
                  data.content.forEach((user: any) => {
                    const userId = typeof user.userID === 'string' 
                      ? parseInt(user.userID, 10) 
                      : user.userID;
                    onlineUsers.set(userId, true);
                  });
                }
                
                setUsers(prevUsers => {
                  return prevUsers.map(user => {
                    return {
                      ...user,
                      status: onlineUsers.has(user.userId) ? 'online' : 'offline'
                    };
                  });
                });
                return;
              }
            } catch (err) {
              console.error('Error processing WebSocket message:', err);
            }
          };

          wsRef.current.onerror = (event: Event) => {
            // Simply log the error event - the onclose handler will handle reconnection
            console.log('WebSocket error event occurred');
          };

          wsRef.current.onclose = (event) => {
            console.log(`WebSocket closed with code ${event.code}, reason: ${event.reason}`);
            clearInterval(heartbeatInterval);
            
            // Don't reconnect if closed normally or we've exceeded attempts
            if (event.code !== 1000 && connectionAttempts < MAX_RECONNECT_ATTEMPTS) {
              const delay = Math.min(1000 * connectionAttempts, 5000); // Exponential backoff with max 5s
              console.log(`Attempting to reconnect in ${delay}ms...`);
              reconnectTimeout = setTimeout(connectWebSocket, delay);
            }
          };
        } catch (error) {
          console.error('Error creating WebSocket connection:', error);
          setError('Unable to initialize chat connection');
          
          // Try again with backoff if we haven't exceeded attempts
          if (connectionAttempts < MAX_RECONNECT_ATTEMPTS) {
            const delay = Math.min(1000 * connectionAttempts, 5000);
            reconnectTimeout = setTimeout(connectWebSocket, delay);
          }
        }
      }
    };

    connectWebSocket();

    return () => {
      // Clean up
      clearTimeout(reconnectTimeout);
      clearInterval(heartbeatInterval);
      if (wsRef.current) {
        wsRef.current.close(1000, "Component unmounting");
      }
    };
  }, [currentUserId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-orange-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex">
      {/* Left Sidebar */}
      <div className="w-72 bg-white shadow-lg rounded-r-2xl transition-all duration-300 hover:shadow-xl">
        <div className="p-6 sticky top-0">
          <h1 className="text-2xl font-bold mb-10 bg-gradient-to-r from-orange-500 to-pink-500 bg-clip-text text-transparent">Social Network</h1>
          <nav className="space-y-7">
            <Link href="/" className="flex items-center space-x-4 text-gray-600 hover:text-orange-500 transition-colors duration-200 p-2 rounded-lg hover:bg-orange-50">
              <span className="text-2xl">🏠</span>
              <span className="font-medium">Home</span>
            </Link>
            <Link href="/search" className="flex items-center space-x-4 text-gray-600 hover:text-blue-500 transition-colors duration-200 p-2 rounded-lg hover:bg-blue-50">
              <span className="text-2xl">🔍</span>
              <span className="font-medium">Search</span>
            </Link>
            <Link href="/chat" className="flex items-center space-x-4 text-gray-600 hover:text-green-500 transition-colors duration-200 p-2 rounded-lg hover:bg-green-50">
              <span className="text-2xl">💬</span>
              <span className="font-medium">Messages</span>
            </Link>
            <Link href="/notifications" className="flex items-center space-x-4 text-gray-600 hover:text-red-500 transition-colors duration-200 p-2 rounded-lg hover:bg-red-50">
              <span className="text-2xl">❤️</span>
              <span className="font-medium">Notifications</span>
            </Link>
            <button 
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center space-x-4 text-gray-600 hover:text-purple-500 transition-colors duration-200 p-2 rounded-lg hover:bg-purple-50 w-full text-left"
            >
              <span className="text-2xl">➕</span>
              <span className="font-medium">Create</span>
            </button>
            <Link href="/profile" className="flex items-center space-x-4 text-gray-600 hover:text-indigo-500 transition-colors duration-200 p-2 rounded-lg hover:bg-indigo-50">
              <span className="text-2xl">👤</span>
              <span className="font-medium">Profile</span>
            </Link>
            <button 
              onClick={handleLogout}
              className="flex items-center space-x-4 text-gray-600 hover:text-rose-500 transition-colors duration-200 p-2 rounded-lg hover:bg-rose-50 w-full text-left"
            >
              <span className="text-2xl">📱</span>
              <span className="font-medium">Logout</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <main className="py-8">
          <div className="max-w-4xl mx-auto px-6">
            {/* Content Area */}
            <div className="flex space-x-8">
              {/* Feed Content */}
              <div className="flex-grow space-y-6">
                {/* Posts Feed */}
                <div className="space-y-8">
                  {posts.length === 0 ? (
                    <div className="bg-white rounded-xl p-8 shadow-lg border border-gray-100 text-center">
                      <div className="flex flex-col items-center space-y-4">
                        <span className="text-4xl">📝</span>
                        <p className="text-gray-600 text-lg">No posts yet. Create your first post!</p>
                        <button
                          onClick={() => setIsCreateModalOpen(true)}
                          className="mt-4 px-6 py-2 bg-gradient-to-r from-orange-500 to-pink-500 text-white rounded-full hover:opacity-90 transition-opacity duration-200"
                        >
                          Create Post
                        </button>
                      </div>
                    </div>
                  ) : (
                    posts.map((post) => (
                      <div key={post.postId} className="bg-white rounded-xl shadow-md hover:shadow-xl transition-shadow duration-300 border border-gray-100">
                        <div className="p-6">
                          <div className="flex items-center space-x-4 mb-6">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-500 to-pink-500 p-[2px]">
                              <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                                {post.avatar ? (
                                  <img
                                    src={`${BASE_URL}/${post.avatar}`}
                                    alt={post.username || 'User'}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-xl font-semibold text-gray-700">
                                    {(post.username || 'U').charAt(0).toUpperCase()}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex-grow">
                              <h3 className="font-semibold text-gray-900">{post.username || 'Anonymous User'}</h3>
                              <div className="flex items-center space-x-2">
                                <p className="text-sm text-gray-500">
                                  {new Date(post.createdAt).toLocaleString()}
                                </p>
                                {post.privacyLevel !== 'public' && (
                                  <span className="text-sm text-gray-500">
                                    {post.privacyLevel === 'private' ? '🔒' : '👥'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          <p className="text-gray-800 text-lg mb-6 leading-relaxed break-all whitespace-normal overflow-wrap-anywhere max-w-full">{post.content}</p>
                          
                          {post.imagePath && (
                            <div className="mb-6 rounded-lg overflow-hidden">
                              <img
                                src={`${BASE_URL}/${post.imagePath}`}
                                alt="Post image"
                                className="w-full h-auto object-cover hover:opacity-95 transition-opacity duration-200"
                                onError={(e) => {
                                  console.error('Error loading image:', post.imagePath);
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>
                          )}

                          <div className="flex flex-col space-y-4">
                            <div className="flex items-center space-x-6 text-gray-600">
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
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.isLiked 
                                    ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                                    : 'hover:bg-gray-100'
                                }`}
                              >
                                <span className="text-xl">{post.isLiked ? '❤️' : '🤍'}</span>
                                <span className="font-medium">{post.likeCount || 0}</span>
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
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.isDisliked 
                                    ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                                    : 'hover:bg-gray-100'
                                }`}
                              >
                                <span className="text-xl">{post.isDisliked ? '👎' : '👎🏻'}</span>
                                <span className="font-medium">{post.dislikeCount || 0}</span>
                              </button>
                              
                              <button 
                                onClick={() => {
                                  setPosts(posts.map(p => 
                                    p.postId === post.postId 
                                      ? { ...p, showComments: !p.showComments }
                                      : p
                                  ));
                                  if (!post.comments && !post.showComments) {
                                    fetchComments(post.postId);
                                  }
                                }}
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.showComments 
                                    ? 'text-blue-500 bg-blue-50 hover:bg-blue-100' 
                                    : 'hover:bg-gray-100'
                                }`}
                              >
                                <span className="text-xl">💬</span>
                                <span className="font-medium">{post.commentCount || 0}</span>
                              </button>
                            </div>

                            {/* Comments Section */}
                            {post.showComments && (
                              <div className="mt-6 space-y-4 bg-gray-50 rounded-xl p-6">
                                {/* Add Comment Form */}
                                <form 
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    const input = e.currentTarget.querySelector('input[name="comment"]') as HTMLInputElement;
                                    const content = input.value.trim();
                                    if (!content) {
                                      toast.error('Comment cannot be empty');
                                      return;
                                    }

                                    const wordCount = getWordCount(content);
                                    if (wordCount > wordLimit) {
                                      toast.error(`Comment cannot exceed ${wordLimit} words`);
                                      return;
                                    }

                                    try {
                                      const response = await axios.post(
                                        `${BASE_URL}/api/comments/create`,
                                        {
                                          postId: post.postId,
                                          content: content
                                        },
                                        { withCredentials: true }
                                      );

                                      if (response.data.success) {
                                        setPosts(posts.map(p => {
                                          if (p.postId === post.postId) {
                                            const updatedPost = { 
                                              ...p, 
                                              comments: p.comments 
                                                ? [...p.comments, response.data.comment]
                                                : [response.data.comment],
                                              commentCount: (p.commentCount || 0) + 1
                                            };
                                            return updatedPost;
                                          }
                                          return p;
                                        }));
                                        
                                        // Clear input
                                        input.value = '';
                                        setCommentInputs(prev => ({ ...prev, [post.postId]: '' }));
                                      }
                                    } catch (err) {
                                      console.error('Error creating comment:', err);
                                      toast.error('Failed to create comment');
                                    }
                                  }}
                                  className="flex flex-col space-y-2"
                                >
                                  <div className="flex space-x-2">
                                    <input
                                      type="text"
                                      name="comment"
                                      placeholder="Write a comment..."
                                      value={commentInputs[post.postId] || ''}
                                      onChange={(e) => {
                                        const newContent = e.target.value;
                                        const wordCount = getWordCount(newContent);
                                        if (wordCount <= wordLimit) {
                                          setCommentInputs(prev => ({ ...prev, [post.postId]: newContent }));
                                        }
                                      }}
                                      className="flex-grow px-4 py-2 rounded-full bg-white border border-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                                    />
                                    <button
                                      type="submit"
                                      className="px-6 py-2 bg-gradient-to-r from-orange-500 to-pink-500 text-white rounded-full hover:opacity-90 transition-opacity duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                      disabled={!commentInputs[post.postId]?.trim() || getWordCount(commentInputs[post.postId] || '') > wordLimit}
                                    >
                                      Post
                                    </button>
                                  </div>
                                  <div className="text-sm text-gray-500 text-right">
                                    {getWordCount(commentInputs[post.postId] || '')}/{wordLimit} words
                                  </div>
                                </form>

                                {/* Comments List */}
                                <div className="space-y-4 mt-4">
                                  {post.comments?.map((comment: any) => (
                                    <div key={comment.commentId} className="bg-white rounded-lg p-4 shadow-sm">
                                      <div className="flex items-center space-x-3 mb-2">
                                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-pink-500 p-[2px]">
                                          <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                                            <span className="text-sm font-semibold">
                                              {(comment.username || 'U').charAt(0).toUpperCase()}
                                            </span>
                                          </div>
                                        </div>
                                        <div>
                                          <p className="font-medium text-sm">{comment.username || 'Anonymous User'}</p>
                                          <p className="text-xs text-gray-500">
                                            {new Date(comment.createdAt).toLocaleString()}
                                          </p>
                                        </div>
                                      </div>
                                      <p className="text-gray-800 ml-11 break-all whitespace-normal overflow-wrap-anywhere max-w-full">{comment.content}</p>
                                      <div className="flex items-center space-x-4 mt-3 ml-11">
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
                                                        comments: p.comments.map((c: any) =>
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
                                          className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                                            comment.isLiked 
                                              ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                                              : 'text-gray-500 hover:bg-gray-100'
                                          }`}
                                        >
                                          <span>{comment.isLiked ? '❤️' : '🤍'}</span>
                                          <span className="font-medium">{comment.likeCount || 0}</span>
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
                                                        comments: p.comments.map((c: any) =>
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
                                          className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                                            comment.isDisliked 
                                              ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                                              : 'text-gray-500 hover:bg-gray-100'
                                          }`}
                                        >
                                          <span>{comment.isDisliked ? '👎' : '👎🏻'}</span>
                                          <span className="font-medium">{comment.dislikeCount || 0}</span>
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
              
              {/* Right Sidebar - Users List */}
              <div className="w-80 shrink-0">
                <div className="bg-white rounded-xl shadow-lg p-6 sticky top-8">
                  <h2 className="text-lg font-semibold mb-4 text-gray-900">
                    Users
                  </h2>
                  <div className="space-y-4">
                    {users.length > 0 ? (
                      users.map((user: User) => (
                        <Link 
                          key={user.userId}
                          href={`/profile/${user.userId}`}
                          className="block group"
                        >
                          <div className="flex items-center space-x-3">
                            <div className="relative">
                              <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center text-gray-500">
                                {user.avatar ? (
                                  <img
                                    src={user.avatar}
                                    alt={user.nickname || user.firstName || 'User'}
                                    className="w-full h-full rounded-full object-cover"
                                  />
                                ) : (
                                  <span className="text-xl">👤</span>
                                )}
                              </div>
                              {/* Online/Offline indicator */}
                              <div 
                                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                                  user.status === 'online' ? 'bg-green-500' : 'bg-gray-400'
                                }`}
                              />
                            </div>
                            <div className="flex-grow">
                              <h3 className="font-medium text-gray-900">{user.nickname || user.firstName || 'Anonymous User'}</h3>
                              <p className="text-sm text-gray-500 truncate">
                                {user.email || user.username || 'No contact info'}
                              </p>
                              <p className="text-sm text-gray-500">
                                {user.status === 'online' ? '🟢 Online' : '⚫ Offline'}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))
                    ) : (
                      error ? (
                        <div className="p-4 text-red-500">
                          <p>{error}</p>
                          <button 
                            onClick={() => window.location.reload()}
                            className="mt-2 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                          >
                            Refresh Page
                          </button>
                        </div>
                      ) : (
                        <div className="p-4 text-gray-500">Loading users...</div>
                      )
                    )}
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