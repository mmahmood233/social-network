import api from '../api';
import { Post, Comment } from '../../types';

const loadComments = async (
    postId: number,
    posts: Post[],
    setPosts: React.Dispatch<React.SetStateAction<Post[]>>
) => {
    const post = posts.find((p) => p.postId === postId);
    if (post?.comments) {
        // Hide comments if already loaded
        setPosts((prevPosts) =>
            prevPosts.map((p) => (p.postId === postId ? { ...p, comments: undefined } : p))
        );
        return;
    }

    try {
        const response = await api.get(`/comments?postID=${postId}`, { withCredentials: true });
        if (response.data.success) {
            const comments: Comment[] = response.data.comments;
            setPosts((prevPosts) =>
                prevPosts.map((p) =>
                    p.postId === postId ? { ...p, comments } : p
                )
            );
        } else {
            console.error('Failed to load comments.');
        }
    } catch (err) {
        console.error('Error fetching comments:', err);
    }
};

export default loadComments;