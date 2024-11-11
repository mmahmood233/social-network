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
            <div className="comment-header">
                <strong>{comment.username}</strong>
                <span className="comment-date">{new Date(comment.createdAt).toLocaleString()}</span>
            </div>
            <p className="comment-content">{comment.commentContent}</p>
            <div className="like-actions">
                <button 
                    onClick={onLike}
                    className={`like-button ${comment.isLiked ? 'liked' : ''}`}
                >
                    👍 <span className="like-count">{comment.likeCount}</span>
                </button>
                <button 
                    onClick={onDislike}
                    className={`dislike-button ${comment.isDisliked ? 'disliked' : ''}`}
                >
                    👎 <span className="dislike-count">{comment.dislikeCount}</span>
                </button>
            </div>
        </div>
    );
};


export default CommentItem;