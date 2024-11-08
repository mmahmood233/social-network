// src/services/LikeDislikeHandler.ts
import api from '../api';

export const likePost = async (postId: number): Promise<{ likeCount: number; dislikeCount: number } | null> => {
    try {
        const response = await api.post(
            '/posts/like',
            { postID: postId },
            { withCredentials: true }
        );
        if (response.data.success) {
            return {
                likeCount: response.data.likeCount,
                dislikeCount: response.data.dislikeCount,
            };
        } else {
            console.error('Failed to like post:', response.data.error);
            return null;
        }
    } catch (err) {
        console.error('Error liking post:', err);
        return null;
    }
};

export const dislikePost = async (postId: number): Promise<{ likeCount: number; dislikeCount: number } | null> => {
    try {
        const response = await api.post(
            '/posts/dislike',
            { postID: postId },
            { withCredentials: true }
        );
        if (response.data.success) {
            return {
                likeCount: response.data.likeCount,
                dislikeCount: response.data.dislikeCount,
            };
        } else {
            console.error('Failed to dislike post:', response.data.error);
            return null;
        }
    } catch (err) {
        console.error('Error disliking post:', err);
        return null;
    }
};