import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Post } from '../types';
import CommentList from './Comments/CommentList';
import UserList from './UserList'; // Import UserList
import loadComments from '../services/comments/loadComments';
import addComment from '../services/comments/addComment';
import { likePost, dislikePost } from '../services/posts/LikeDislikePostHandler';
import { likeComment, dislikeComment } from '../services/comments/LikeDislikeCommentHandler';


const Home: React.FC = () => {
    const [posts, setPosts] = useState<Post[]>([]);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchPosts = async () => {
            try {
                const response = await api.get('/posts', { withCredentials: true });
                if (response.data.success) {
                    setPosts(response.data.posts || []);
                } else {
                    setError('Failed to load posts.');
                }
            } catch (err) {
                setError('An error occurred while fetching posts.');
            }
        };
        
        fetchPosts();
    }, []);

    const handleCreatePost = () => {
        navigate('/create-post');
    };

    const handleLogout = async () => {
        try {
            const response = await api.post('/logout', {}, { withCredentials: true });
            if (response.data.success) {
                navigate('/login'); // Redirect to login after successful logout
            } else {
                console.error('Logout failed');
            }
        } catch (err) {
            console.error('Error logging out', err);
        }
    };

    const toggleComments = async (postId: number) => {
        const post = posts.find((p) => p.postId === postId);
        if (post?.comments !== undefined) {
            setPosts((prevPosts) =>
                prevPosts.map((p) => (p.postId === postId ? { ...p, comments: undefined } : p))
            );
        } else {
            await loadComments(postId, posts, setPosts);
        }
    };

    const handleLikePost = async (postId: number) => {
        const response = await likePost(postId);
        if (response) {
            setPosts(prevPosts =>
                prevPosts.map(post =>
                    post.postId === postId
                        ? { ...post, likeCount: response.likeCount, dislikeCount: response.dislikeCount }
                        : post
                )
            );
        }
    };

    const handleDislikePost = async (postId: number) => {
        const response = await dislikePost(postId);
        if (response) {
            setPosts(prevPosts =>
                prevPosts.map(post =>
                    post.postId === postId
                        ? { ...post, likeCount: response.likeCount, dislikeCount: response.dislikeCount }
                        : post
                )
            );
        }
    };

    const handleLikeComment = async (postId: number, commentId: number) => {
        const response = await likeComment(commentId);
        if (response) {
            setPosts(prevPosts =>
                prevPosts.map(post =>
                    post.postId === postId
                        ? {
                            ...post,
                            comments: post.comments?.map(comment =>
                                comment.commentId === commentId
                                    ? { ...comment, likeCount: response.likeCount, dislikeCount: response.dislikeCount }
                                    : comment
                            ),
                        }
                        : post
                )
            );
        }
    };

    const handleDislikeComment = async (postId: number, commentId: number) => {
        const response = await dislikeComment(commentId);
        if (response) {
            setPosts(prevPosts =>
                prevPosts.map(post =>
                    post.postId === postId
                        ? {
                            ...post,
                            comments: post.comments?.map(comment =>
                                comment.commentId === commentId
                                    ? { ...comment, likeCount: response.likeCount, dislikeCount: response.dislikeCount }
                                    : comment
                            ),
                        }
                        : post
                )
            );
        }
    };

    return (
        <div className="home-container">
            <aside className="sidebar-left">
                <UserList />
            </aside>
           
            <main className="main-content">
                <div className="header-actions">
                    <button className="primary-button" onClick={handleCreatePost}>Create Post</button>
                    <button className="secondary-button" onClick={handleLogout}>Logout</button>
                </div>
               
                {error && <div className="error-message">{error}</div>}
               
                <div className="posts-container">
                    {posts.length > 0 ? (
                        posts.map(post => (
                            <div key={post.postId} className="post-card">
                                <div className="post-header">
                                    <h3 className="post-author">{post.username}</h3>
                                    <span className="post-date">{new Date(post.createdAt).toLocaleString()}</span>
                                </div>
                               
                                <div className="post-content">{post.content}</div>
                               
                                <div className="post-categories">
                                    {post.categories.map(category => (
                                        <span key={category} className="category-tag">{category}</span>
                                    ))}
                                </div>
                               
                                <div className="post-actions">
                                    <div className="like-actions">
                                        <button 
                                            onClick={() => handleLikePost(post.postId)}
                                            className={`like-button ${post.isLiked ? 'liked' : ''}`}
                                        >
                                            👍 <span className="like-count">{post.likeCount}</span>
                                        </button>
                                        <button 
                                            onClick={() => handleDislikePost(post.postId)}
                                            className={`dislike-button ${post.isDisliked ? 'disliked' : ''}`}
                                        >
                                            👎 <span className="dislike-count">{post.dislikeCount}</span>
                                        </button>
                                    </div>

                                    <button
                                        className="comment-toggle"
                                        onClick={() => toggleComments(post.postId)}
                                    >
                                        {post.comments !== undefined ? '💬 Hide Comments' : '💬 Show Comments'}
                                    </button>
                                </div>

                                {post.comments !== undefined && (
                                    <div className="comments-section">
                                        {Array.isArray(post.comments) && post.comments.length > 0 ? (
                                            <CommentList
                                                comments={post.comments}
                                                onLike={(commentId) => handleLikeComment(post.postId, commentId)}
                                                onDislike={(commentId) => handleDislikeComment(post.postId, commentId)}
                                            />
                                        ) : (
                                            <p className="no-comments">No comments yet.</p>
                                        )}
                                       
                                        <form
                                            className="comment-form"
                                            onSubmit={(e) => {
                                                e.preventDefault();
                                                const form = e.target as HTMLFormElement;
                                                const input = form.elements.namedItem('newComment') as HTMLInputElement;
                                                addComment(post.postId, input.value, posts, setPosts);
                                                input.value = '';
                                            }}
                                        >
                                            <input
                                                type="text"
                                                name="newComment"
                                                placeholder="Write a comment..."
                                                className="comment-input"
                                                required
                                            />
                                            <button type="submit" className="comment-submit">
                                                Send
                                            </button>
                                        </form>
                                    </div>
                                )}
                            </div>
                        ))
                    ) : (
                        <div className="no-posts">No posts available.</div>
                    )}
                </div>
            </main>
           
            <aside className="sidebar-right">
                <div className="notifications-panel">
                    <h3>Notifications</h3>
                    {/* Notifications content will go here */}
                </div>
            </aside>
        </div>
    );
};

export default Home;