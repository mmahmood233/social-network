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
        <div>
            <h1>Home Page</h1>
            <button onClick={handleCreatePost}>Create Post</button>
            <button onClick={handleLogout} style={{ marginLeft: '10px' }}>Logout</button>
            {error && <p style={{ color: 'red' }}>{error}</p>}
            
            {/* Render the UserList component */}
            <UserList />

            <div className="posts">
                {posts.length > 0 ? (
                    posts.map(post => (
                        <div key={post.postId} className="post">
                            <h3>{post.username}</h3>
                            <p>{post.content}</p>
                            <p>Categories: {post.categories.join(', ')}</p>
                            <p>Likes: {post.likeCount} | Dislikes: {post.dislikeCount}</p>
                            <p>Posted on: {new Date(post.createdAt).toLocaleString()}</p>

                            {/* Like and Dislike buttons for Post */}
                            <button onClick={() => handleLikePost(post.postId)}>Like</button>
                            <button onClick={() => handleDislikePost(post.postId)}>Dislike</button>

                            <button onClick={() => toggleComments(post.postId)}>
                                {post.comments !== undefined ? 'Hide Comments' : 'Show Comments'}
                            </button>

                            {post.comments !== undefined && (
                                <>
                                    {Array.isArray(post.comments) && post.comments.length > 0 ? (
                                        <CommentList 
                                            comments={post.comments} 
                                            onLike={(commentId) => handleLikeComment(post.postId, commentId)}
                                            onDislike={(commentId) => handleDislikeComment(post.postId, commentId)}
                                        />
                                    ) : (
                                        <p>No comments yet.</p>
                                    )}
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const form = e.target as HTMLFormElement;
                                            const input = form.elements.namedItem('newComment') as HTMLInputElement;
                                            addComment(post.postId, input.value, posts, setPosts);
                                            input.value = '';
                                        }}
                                    >
                                        <input type="text" name="newComment" placeholder="Add a comment" required />
                                        <button type="submit">Comment</button>
                                    </form>
                                </>
                            )}
                        </div>
                    ))
                ) : (
                    <p>No posts available.</p>
                )}
            </div>
        </div>
    );
};

export default Home;