import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Post } from '../types';
import CommentList from './Comments/CommentList';
import loadComments from '../services/comments/loadComments';
import addComment from '../services/comments/addComment';

const Home: React.FC = () => {
    const [posts, setPosts] = useState<Post[]>([]);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchPosts = async () => {
            try {
                const response = await api.get('/posts', { withCredentials: true });
                if (response.data.success) {
                    setPosts(response.data.posts || []); // Ensure it's always an array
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
                navigate('/login');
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
            // If comments are already loaded, toggle them off
            setPosts((prevPosts) =>
                prevPosts.map((p) => (p.postId === postId ? { ...p, comments: undefined } : p))
            );
        } else {
            // If comments are not loaded, fetch them and display the comment form
            await loadComments(postId, posts, setPosts);
        }
    };

    return (
        <div>
            <h1>Home Page</h1>
            <button onClick={handleCreatePost}>Create Post</button>
            <button onClick={handleLogout} style={{ marginLeft: '10px' }}>Logout</button>
            {error && <p style={{ color: 'red' }}>{error}</p>}
            
            <div className="posts">
                {posts.length > 0 ? (
                    posts.map(post => (
                        <div key={post.postId} className="post">
                            <h3>{post.username}</h3>
                            <p>{post.content}</p>
                            <p>Categories: {post.categories.join(', ')}</p>
                            <p>Likes: {post.likeCount} | Dislikes: {post.dislikeCount}</p>
                            <p>Posted on: {new Date(post.createdAt).toLocaleString()}</p>

                            {/* Show/Hide Comments Button */}
                            <button onClick={() => toggleComments(post.postId)}>
                                {post.comments !== undefined ? 'Hide Comments' : 'Show Comments'}
                            </button>

                            {/* Comments Section */}
                            {post.comments !== undefined && (
                                <>
                                    {/* Display comments if they exist, otherwise show a message */}
                                    {Array.isArray(post.comments) && post.comments.length > 0 ? (
                                        <CommentList comments={post.comments} />
                                    ) : (
                                        <p>No comments yet.</p>
                                    )}
                                    {/* Add New Comment Form */}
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