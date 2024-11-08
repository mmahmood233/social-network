// src/services/comments/LikeDislikeCommentHandler.ts

import api from '../api';

export const likeComment = async (commentId: number) => {
    try {
        const response = await api.post('/comments/like', { commentID: commentId }, { withCredentials: true });
        if (response.data.success) {
            return { likeCount: response.data.likeCount, dislikeCount: response.data.dislikeCount };
        } else {
            console.error('Failed to like comment');
            return null;
        }
    } catch (error) {
        console.error('Error liking comment:', error);
        return null;
    }
};

export const dislikeComment = async (commentId: number) => {
    try {
        const response = await api.post('/comments/dislike', { commentID: commentId }, { withCredentials: true });
        if (response.data.success) {
            return { likeCount: response.data.likeCount, dislikeCount: response.data.dislikeCount };
        } else {
            console.error('Failed to dislike comment');
            return null;
        }
    } catch (error) {
        console.error('Error disliking comment:', error);
        return null;
    }
};