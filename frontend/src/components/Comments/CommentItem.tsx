// src/components/Comments/CommentItem.tsx

import React from 'react';
import { Comment } from '../../types';

interface CommentItemProps {
    comment: Comment;
    onLike: () => void;
    onDislike: () => void;
}

const CommentItem: React.FC<CommentItemProps> = ({ comment, onLike, onDislike }) => {
    return (
        <div className="comment-item">
            <p>
                <strong>{comment.username}</strong>: {comment.commentContent}
            </p>
            <p>
                Likes: {comment.likeCount} | Dislikes: {comment.dislikeCount}
                <button onClick={onLike}>Like</button>
                <button onClick={onDislike}>Dislike</button>
            </p>
            <p>Posted on: {new Date(comment.createdAt).toLocaleString()}</p>
        </div>
    );
};

export default CommentItem;